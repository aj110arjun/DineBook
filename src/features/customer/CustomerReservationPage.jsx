/** Customer reservation booking page: date, time, party size, seating and fee. */

import { journeyReference } from "../../lib/bookingReference.js";
import { BookingReferenceChip } from "../../components/bookings/BookingDetailView.jsx";
import { usePageState } from "../../state/usePageState.js";
import { formatLocalDate, shiftLocalMonth } from "../../lib/localDate.js";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Clock3,
  CreditCard,
  MapPin,
  Minus,
  Plus,
  Users,
  Utensils,
  Wallet,
} from "lucide-react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import QRCode from "qrcode";
import CustomerHeader from "../../components/landing/CustomerHeader.jsx";
import LandingFooter from "../../components/landing/LandingFooter.jsx";
import { requestJson } from "../../lib/authApi.js";
import {
  getPreorderCartDetails,
  mergePreorderVariants,
} from "../../lib/preorderMenu.js";
import { photo } from "../../data/landingData.js";
import { saveReservation } from "../../data/customerReservations.js";
import "../../assets/css/CustomerReservationPage.css";
import BookingProgress from "../../components/BookingProgress.jsx";
import TableFloorPicker from "../../components/TableFloorPicker.jsx";
import HoldCheckoutPanel from "../../components/HoldCheckoutPanel.jsx";
import ReservationOutcomePanel from "../../components/ReservationOutcomePanel.jsx";
import {
  allocationOutcome,
  flexiSelection,
  joinQueueRequest,
  needsOutcomePanel,
} from "../../lib/seatingAllocation.js";
import { loadRazorpayCheckout } from "../../lib/razorpayCheckout.js";
import CampaignBookingOffer from "../../components/campaigns/CampaignBookingOffer.jsx";
import { reservationCampaignFields } from "../../lib/campaignRequests.js";
import {
  sumReservationFees,
  tableBookingFee,
} from "../../lib/reservationPricing.js";
import {
  availabilityPath,
  availabilityQuery,
  bookingRequestHeaders,
  createReservationPayload,
  customerCancelReservationRequest,
  holdStatusPath,
  isValidDuration,
  resumeCheckoutRequest,
} from "../../lib/reservationRequests.js";
import {
  forgetActiveHold,
  holdClockOffset,
  newBookingRequestKey,
  readActiveHold,
  rememberActiveHold,
} from "../../lib/reservationHold.js";

const MAX_VARIANT_COUNT = 5;

const weekDays = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
];
const isoDate = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
const todayInRestaurantTimezone = () => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const values = Object.fromEntries(
    parts.map(({ type, value }) => [type, value]),
  );
  return `${values.year}-${values.month}-${values.day}`;
};
function to24Hour(value) {
  if (/^\d{2}:\d{2}$/.test(value)) return value;
  const [clock, period] = value.split(" ");
  let [hour, minute] = clock.split(":").map(Number);
  if (period === "PM" && hour !== 12) hour += 12;
  if (period === "AM" && hour === 12) hour = 0;
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}
function displayTime(value) {
  if (!value) return "-";
  const [hour, minute] = value.split(":").map(Number);
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${hour >= 12 ? "PM" : "AM"}`;
}
function paymentMethodLabel(method) {
  if (method === "WALLET") return "DineBook wallet";
  if (method === "RAZORPAY") return "Razorpay";
  if (method === "PAY_AT_DESK") return "Pay at restaurant";
  return "—";
}
function reservationPaymentLabel(reservation) {
  return reservation.payment_status === "PAID"
    ? `Paid via ${paymentMethodLabel(reservation.payment_method)}`
    : reservation.payment_status === "FAILED"
      ? "Payment failed"
      : "Payment pending";
}
function preorderPaymentLabel(reservation) {
  if (reservation.fulfillment_type !== "PREORDER") return "Not applicable";
  if (reservation.preorder_payment_status === "PAID")
    return `Paid via ${paymentMethodLabel(reservation.preorder_payment_method)}`;
  if (
    reservation.preorder_payment_method === "PAY_AT_DESK" &&
    reservation.preorder_payment_status === "PENDING"
  )
    return "Pay at restaurant";
  return reservation.preorder_payment_status === "FAILED"
    ? "Payment failed"
    : "Payment pending";
}
function shortTime(value) {
  if (!value) return "—";
  const [hour, minute] = value.slice(0, 5).split(":").map(Number);
  const period = hour >= 12 ? "PM" : "AM";
  return `${hour % 12 || 12}:${String(minute).padStart(2, "0")} ${period}`;
}
// The booking reference (DBR) is the reservation's one public reference.
const reservationCode = (reservation) => journeyReference(reservation);
function makePassImage(qrData, reservation, restaurant) {
  return new Promise((resolve, reject) => {
    const qr = new Image();
    qr.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = 640;
        canvas.height = 860;
        const ctx = canvas.getContext("2d");
        if (!ctx) throw new Error("Canvas unavailable");
        ctx.fillStyle = "#f8f4ef";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = "#ffffff";
        ctx.beginPath();
        ctx.roundRect(28, 28, 584, 804, 20);
        ctx.fill();
        ctx.fillStyle = "#4f101d";
        ctx.beginPath();
        ctx.roundRect(28, 28, 584, 112, 20);
        ctx.fill();
        ctx.fillRect(28, 112, 584, 28);
        ctx.fillStyle = "#d7b96c";
        ctx.font = "700 17px Arial, sans-serif";
        ctx.fillText("DINEBOOK", 58, 72);
        ctx.font = "700 12px Arial, sans-serif";
        ctx.fillText("RESERVATION PASS", 58, 104);
        ctx.textAlign = "right";
        ctx.fillStyle =
          reservation.status === "CONFIRMED" ? "#b4e5bf" : "#ffdfa1";
        ctx.fillText(
          reservation.status === "CONFIRMED" ? "CONFIRMED" : "PAYMENT PENDING",
          580,
          78,
        );
        ctx.textAlign = "center";
        ctx.fillStyle = "#342825";
        ctx.font = "700 23px Arial, sans-serif";
        ctx.fillText(reservation.customer_name || "Guest", 320, 184);
        ctx.font = "16px Arial, sans-serif";
        ctx.fillStyle = "#776b65";
        ctx.fillText(restaurant?.name || "Restaurant", 320, 211);
        const qrSize = 210;
        ctx.drawImage(qr, (canvas.width - qrSize) / 2, 267, qrSize, qrSize);
        const drawRow = (label, value, y, bold = false) => {
          ctx.textAlign = "left";
          ctx.fillStyle = "#938781";
          ctx.font = "13px Arial, sans-serif";
          ctx.fillText(label, 65, y);
          ctx.textAlign = "right";
          ctx.fillStyle = "#382d2a";
          ctx.font = `${bold ? "700 " : ""}14px Arial, sans-serif`;
          ctx.fillText(String(value || "—"), 575, y);
        };
        ctx.strokeStyle = "#eee5e1";
        ctx.beginPath();
        ctx.moveTo(60, 535);
        ctx.lineTo(580, 535);
        ctx.stroke();
        drawRow("Booking reference", reservationCode(reservation), 558, true);
        drawRow(
          "Date and time",
          `${formatLocalDate(reservation.reservation_date)} · ${shortTime(reservation.start_time)} – ${shortTime(reservation.end_time)}`,
          585,
        );
        drawRow("Guests", `${reservation.number_of_guests}`, 612);
        drawRow(
          "Table",
          reservation.tables
            ?.map((table) => `${table.floor_name} · ${table.table_number}`)
            .join(", ") ||
            (reservation.allocation_type === "FLEXI"
              ? "Flexi Seating (assigned by the restaurant)"
              : "—"),
          639,
        );
        drawRow(
          "Reservation fee",
          `₹${Number(reservation.fee_amount).toFixed(2)}`,
          666,
          true,
        );
        drawRow(
          "Reservation payment",
          reservationPaymentLabel(reservation),
          693,
          true,
        );
        drawRow(
          "Preorder",
          reservation.fulfillment_type === "PREORDER"
            ? `₹${Number(reservation.preorder_total || 0).toFixed(2)}`
            : "Not ordered",
          720,
        );
        drawRow(
          "Preorder payment",
          preorderPaymentLabel(reservation),
          747,
          true,
        );
        ctx.textAlign = "center";
        ctx.fillStyle = "#938781";
        ctx.font = "11px Arial, sans-serif";
        ctx.fillText(
          reservation.status === "CONFIRMED"
            ? "Present this pass when you arrive."
            : "Entry is valid after the restaurant confirms payment.",
          320,
          795,
        );
        resolve(canvas.toDataURL("image/png"));
      } catch (error) {
        reject(error);
      }
    };
    qr.onerror = reject;
    qr.src = qrData;
  });
}

/** Reservation booking form for one restaurant. */
export default function CustomerReservationPage() {
  const { restaurantId } = useParams();
  // Server-quoted campaign discount on the reservation fee (preview only; the API re-prices it).
  const [appliedCampaign, setAppliedCampaign] = useState(null);
  const location = useLocation();
  const navigate = useNavigate();
  const [
    {
      restaurant,
      hoursExceptions,
      hoursLoaded,
      user,
      date,
      monthTime,
      guests,
      time,
      walletBalance,
      walletLoading,
      paymentMethod,
      fulfillmentType,
      preorderPaymentMethod,
      orderTaxPercent,
      menuCategories,
      menuItems,
      menuTotal,
      menuQuery,
      menuError,
      menuRetry,
      preorderVariants,
      menuLoading,
      preorderCart,
      preorderCustomerNote,
      availableOffers,
      offerCode,
      offerPreview,
      offerBusy,
      durationMinutes,
    },
    {
      restaurant: setRestaurant,
      hoursExceptions: setHoursExceptions,
      hoursLoaded: setHoursLoaded,
      user: setUser,
      date: setDate,
      monthTime: setMonthTime,
      guests: setGuests,
      time: setTime,
      walletBalance: setWalletBalance,
      walletLoading: setWalletLoading,
      paymentMethod: setPaymentMethod,
      fulfillmentType: setFulfillmentType,
      preorderPaymentMethod: setPreorderPaymentMethod,
      orderTaxPercent: setOrderTaxPercent,
      menuCategories: setMenuCategories,
      menuItems: setMenuItems,
      menuTotal: setMenuTotal,
      menuQuery: setMenuQuery,
      menuError: setMenuError,
      menuRetry: setMenuRetry,
      preorderVariants: setPreorderVariants,
      menuLoading: setMenuLoading,
      preorderCart: setPreorderCart,
      preorderCustomerNote: setPreorderCustomerNote,
      availableOffers: setAvailableOffers,
      offerCode: setOfferCode,
      offerPreview: setOfferPreview,
      offerBusy: setOfferBusy,
      durationMinutes: setDurationMinutes,
    },
  ] = usePageState("CustomerReservationPage", () => ({
    restaurant: null,
    hoursExceptions: [],
    hoursLoaded: false,
    user: null,
    date: location.state?.date || todayInRestaurantTimezone(),
    monthTime: shiftLocalMonth(
      `${location.state?.date || todayInRestaurantTimezone()}T12:00:00`,
    ),
    guests: Number(location.state?.guests || 2),
    time: to24Hour(location.state?.time || "20:00"),
    walletBalance: 0,
    walletLoading: true,
    paymentMethod: "WALLET",
    fulfillmentType: "TABLE_ONLY",
    preorderPaymentMethod: "PAY_AT_DESK",
    orderTaxPercent: 18,
    menuCategories: [],
    menuItems: [],
    menuTotal: 0,
    menuQuery: {
      search: "",
      category: "",
      diet: "",
      sort: "name",
      page: 1,
      pageSize: 8,
    },
    menuError: "",
    menuRetry: 0,
    preorderVariants: {},
    menuLoading: true,
    preorderCart: [],
    preorderCustomerNote: "",
    availableOffers: [],
    offerCode: "",
    offerPreview: null,
    offerBusy: false,
    durationMinutes: 90,
  }));
  const durationValid = isValidDuration(durationMinutes);
  const [
    {
      availabilityResult,
      availabilityRefreshKey,
      step,
      selectedTableIds,
      reservation,
      paymentFailureMessage,
      busy,
      error,
    },
    {
      availabilityResult: setAvailabilityResult,
      availabilityRefreshKey: setAvailabilityRefreshKey,
      step: setStep,
      selectedTableIds: setSelectedTableIds,
      reservation: setReservation,
      paymentFailureMessage: setPaymentFailureMessage,
      busy: setBusy,
      error: setError,
    },
  ] = usePageState("CustomerReservationPage", () => ({
    availabilityResult: null,
    availabilityRefreshKey: 0,
    step: 1,
    selectedTableIds: [],
    reservation: null,
    paymentFailureMessage: "",
    busy: false,
    error: "",
  }));
  const [qrCode, setQrCode] = useState("");
  // Server-minus-device clock offset for the hold countdown, and the notice
  // shown when the payment sheet is closed while the hold is still running.
  const [holdOffsetMs, setHoldOffsetMs] = useState(0);
  const [holdNotice, setHoldNotice] = useState("");
  // Flexi Seating: the restaurant allocates the seat (no table picked here).
  const [flexiQuote, setFlexiQuote] = useState(null);
  const [queueJoin, setQueueJoin] = useState({
    busy: false,
    entry: null,
    error: "",
  });
  const bookingRequestKey = useRef(null);
  const [passDownload, setPassDownload] = useState("");
  const [{ qrError }, { qrError: setQrError }] = usePageState(
    "CustomerReservationPage",
    () => ({
      qrError: "",
    }),
  );
  const isPreorder = fulfillmentType === "PREORDER";
  const preorderStep = isPreorder ? 2 : null;
  const tableStep = isPreorder ? 3 : 2;
  const checkoutStep = tableStep + 1;
  const resultStep = checkoutStep + 1;
  const previousStep = useRef(step);
  const [
    { selectedPreorderFood, draftPreorderQuantities },
    {
      selectedPreorderFood: setSelectedPreorderFood,
      draftPreorderQuantities: setDraftPreorderQuantities,
    },
  ] = usePageState("CustomerReservationPage", () => ({
    selectedPreorderFood: null,
    draftPreorderQuantities: {},
  }));
  const month = useMemo(() => new Date(monthTime), [monthTime]);
  const preorderDialogRef = useRef(null);

  useEffect(() => {
    const dialog = preorderDialogRef.current;
    if (selectedPreorderFood && dialog && !dialog.open) {
      dialog.showModal();
    }
  }, [selectedPreorderFood]);

  useEffect(() => {
    if (previousStep.current === step) return;
    previousStep.current = step;
    const frame = window.requestAnimationFrame(() => {
      const heading = document.querySelector(
        ".customer-booking-main h2, .customer-booking-main h3",
      );
      heading?.setAttribute("tabindex", "-1");
      heading?.focus({ preventScroll: true });
      heading?.scrollIntoView({ block: "start", behavior: "instant" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [step]);

  const operatingHours = useMemo(() => restaurant?.hours || [], [restaurant]);
  const hoursByDay = useMemo(
    () =>
      Object.fromEntries(
        operatingHours.map((item) => [item.day.toLowerCase(), item]),
      ),
    [operatingHours],
  );
  const hasConfiguredHours = operatingHours.length > 0;

  function isOpenDate(value) {
    const exception = hoursExceptions.find(
      (item) => item.start_date <= value && item.end_date >= value,
    );
    if (exception) return !exception.is_closed && exception.periods?.length > 0;
    const day = new Date(`${value}T12:00:00`).getDay();
    return Boolean(hoursByDay[weekDays[day]]?.enabled);
  }

  useEffect(() => {
    let active = true;
    requestJson(`/api/customer/restaurants/${restaurantId}`)
      .then((value) => active && setRestaurant(value))
      .catch((reason) => active && setError(reason.message));
    requestJson(`/api/customer/restaurants/${restaurantId}/operating-hours`)
      .then((value) => {
        if (active) {
          setHoursExceptions(value.exceptions || []);
          setHoursLoaded(true);
        }
      })
      .catch(() => {
        if (active) {
          setHoursExceptions([]);
          setHoursLoaded(true);
        }
      });
    requestJson("/api/customer/me")
      .then((value) => active && setUser(value))
      .catch(() => active && navigate("/customer/login", { replace: true }));
    return () => {
      active = false;
    };
  }, [restaurantId, navigate]);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setMenuLoading(true);
    setMenuError("");
    const params = new URLSearchParams({
      page: String(menuQuery.page),
      page_size: String(menuQuery.pageSize),
      search: menuQuery.search.trim(),
      sort: menuQuery.sort,
    });
    if (menuQuery.category) params.set("category_id", menuQuery.category);
    if (menuQuery.diet) params.set("is_vegetarian", menuQuery.diet);
    const timer = window.setTimeout(() => {
      requestJson(
        `/api/customer/restaurants/${restaurantId}/preorder-menu?${params}`,
        {
          signal: controller.signal,
        },
      )
        .then((menu) => {
          if (!active) return;
          const lastPage = Math.max(
            1,
            Math.ceil(menu.total / menuQuery.pageSize),
          );
          if (menuQuery.page > lastPage) {
            setMenuQuery((current) => ({ ...current, page: lastPage }));
            return;
          }
          setMenuItems(menu.items);
          setMenuCategories(menu.categories);
          setMenuTotal(menu.total);
          // Keep metadata for earlier pages so cart totals and offers stay correct.
          setPreorderVariants((current) =>
            mergePreorderVariants(current, menu.items),
          );
        })
        .catch((reason) => {
          if (active) {
            setMenuItems([]);
            setMenuError(reason.message || "Could not load the preorder menu.");
          }
        })
        .finally(() => active && setMenuLoading(false));
    }, 250);
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [restaurantId, menuQuery, menuRetry]);

  useEffect(() => {
    // A different restaurant must start with an empty cart and menu selection.
    setPreorderCart([]);
    preorderDialogRef.current?.close();
    setSelectedPreorderFood(null);
    setPreorderVariants({});
    setOfferPreview(null);
    setMenuQuery({
      search: "",
      category: "",
      diet: "",
      sort: "name",
      page: 1,
      pageSize: 8,
    });
    setMenuItems([]);
    setMenuCategories([]);
    setMenuTotal(0);
    let active = true;
    requestJson(
      `/api/customer/orders/offers?restaurant_id=${encodeURIComponent(restaurantId)}`,
    )
      .then((offers) => active && setAvailableOffers(offers))
      .catch(() => active && setAvailableOffers([]));
    return () => {
      active = false;
    };
  }, [restaurantId]);

  useEffect(() => {
    let active = true;
    requestJson("/api/customer/wallet")
      .then((wallet) => active && setWalletBalance(Number(wallet.balance || 0)))
      .catch(() => active && setWalletBalance(0))
      .finally(() => active && setWalletLoading(false));
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    requestJson("/api/customer/orders/tax-rate")
      .then(
        (result) =>
          active && setOrderTaxPercent(Number(result.tax_percent ?? 18)),
      )
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!hasConfiguredHours || !hoursLoaded || isOpenDate(date)) return;
    const start = new Date(`${date}T12:00:00`);
    for (let offset = 1; offset <= 370; offset += 1) {
      const candidate = new Date(
        start.getFullYear(),
        start.getMonth(),
        start.getDate() + offset,
      );
      const candidateKey = isoDate(candidate);
      if (isOpenDate(candidateKey)) {
        setDate(candidateKey);
        setMonthTime(shiftLocalMonth(candidate));
        break;
      }
    }
  }, [hasConfiguredHours, hoursLoaded, hoursExceptions, hoursByDay, date]);

  const availabilityParams = availabilityQuery({
    restaurantId,
    date,
    time,
    guests,
    durationMinutes,
  });

  const availabilityKey = `${availabilityRefreshKey}:${availabilityParams}`;

  // A new date, time, party size or refresh invalidates a Flexi Seating choice.
  useEffect(() => {
    setFlexiQuote(null);
    setQueueJoin({ busy: false, entry: null, error: "" });
  }, [availabilityKey]);

  useEffect(() => {
    setAvailabilityResult(null);
    if (!availabilityParams) return;

    let active = true;
    let controller = null;

    async function refreshAvailability() {
      if (controller) return;

      const request = new AbortController();
      controller = request;
      const timeout = window.setTimeout(() => request.abort(), 12000);

      try {
        const result = await requestJson(availabilityPath(availabilityParams), {
          signal: request.signal,
        });

        if (active) {
          setAvailabilityResult({
            ...result,
            key: availabilityKey,
            loading: false,
          });
        }
      } catch (error) {
        if (active) {
          setAvailabilityResult({
            key: availabilityKey,
            loading: false,
            available: false,
            tables: [],
            error: request.signal.aborted
              ? "Checking table availability timed out. Please try again."
              : error.message,
          });
        }
      } finally {
        window.clearTimeout(timeout);
        controller = null;
      }
    }

    const firstCheck = window.setTimeout(refreshAvailability, 250);
    const refreshTimer = window.setInterval(refreshAvailability, 30000);
    window.addEventListener("focus", refreshAvailability);

    return () => {
      active = false;
      controller?.abort();
      window.clearTimeout(firstCheck);
      window.clearInterval(refreshTimer);
      window.removeEventListener("focus", refreshAvailability);
    };
  }, [availabilityParams, availabilityKey]);

  // After a refresh, bring back an online booking whose table hold is still
  // running, with its server-timed countdown (the timer never restarts).
  useEffect(() => {
    const saved = readActiveHold(restaurantId);
    if (!saved || reservation?.id === saved.reservationId) return undefined;
    let active = true;
    (async () => {
      try {
        const startedAt = Date.now();
        const hold = await requestJson(holdStatusPath(saved.reservationId));
        if (!active) return;
        if (!hold.hold_active) {
          forgetActiveHold();
          return;
        }
        setHoldOffsetMs(holdClockOffset(hold, startedAt, Date.now()));
        const latest = await requestJson(
          `/api/customer/reservations/${saved.reservationId}`,
        );
        if (!active) return;
        setFulfillmentType(latest.fulfillment_type || "TABLE_ONLY");
        setReservation(latest);
        setHoldNotice(
          "You have an unfinished booking. Complete payment before the timer ends or release the tables.",
        );
        const restoredResultStep =
          latest.fulfillment_type === "PREORDER" ? 5 : 4;
        setStep(restoredResultStep);
      } catch {
        if (active) forgetActiveHold();
      }
    })();
    return () => {
      active = false;
    };
    // Only on entering the page for this restaurant.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restaurantId]);

  useEffect(() => {
    if (
      step !== resultStep ||
      !reservation?.id ||
      reservation.status !== "CONFIRMED"
    )
      return undefined;
    let active = true;
    setPassDownload("");
    setQrCode("");
    QRCode.toDataURL(JSON.stringify({ reservation_id: reservation.id }), {
      errorCorrectionLevel: "M",
      margin: 4,
      width: 220,
      color: { dark: "#111111", light: "#ffffff" },
    })
      .then(async (value) => {
        if (!active) return;
        setQrCode(value);
        setQrError("");
        setPassDownload(await makePassImage(value, reservation, restaurant));
      })
      .catch(() => {
        if (active)
          setQrError(
            "Could not generate the reservation pass. Refresh to try again.",
          );
      });
    return () => {
      active = false;
    };
  }, [step, resultStep, reservation, restaurant]);

  useEffect(() => {
    if (
      step !== resultStep ||
      !reservation?.id ||
      reservation.status !== "PENDING_PAYMENT"
    )
      return undefined;
    let active = true;
    const refresh = async () => {
      try {
        const latest = await requestJson(
          `/api/customer/reservations/${reservation.id}`,
        );
        if (active) setReservation(latest);
      } catch {
        /* Keep the last displayed reservation while briefly offline. */
      }
    };
    const timer = window.setInterval(refresh, 10000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [step, resultStep, reservation?.id, reservation?.status]);

  const calendarDays = useMemo(() => {
    const first = new Date(month.getFullYear(), month.getMonth(), 1);
    const start = new Date(
      first.getFullYear(),
      first.getMonth(),
      1 - first.getDay(),
    );
    return Array.from(
      { length: 42 },
      (_, index) =>
        new Date(
          start.getFullYear(),
          start.getMonth(),
          start.getDate() + index,
        ),
    );
  }, [month]);
  const selectedAvailability =
    availabilityResult?.key === availabilityKey
      ? availabilityResult
      : {
          loading: Boolean(availabilityParams),
          available: false,
          tables: [],
        };
  const reservationPaymentFailed =
    Boolean(paymentFailureMessage) ||
    reservation?.status === "CANCELLED" ||
    reservation?.status === "EXPIRED" ||
    reservation?.payment_status === "FAILED";
  const holdWasLost =
    reservation?.status === "EXPIRED" ||
    paymentFailureMessage.toLowerCase().includes("hold expired") ||
    paymentFailureMessage.toLowerCase().includes("released the tables");
  const paymentWasCancelled = paymentFailureMessage
    .toLowerCase()
    .includes("cancelled");
  const availableTables = selectedAvailability.tables || [];
  const selectedTables = availableTables.filter((table) =>
    selectedTableIds.includes(table.id),
  );

  const selectionValid =
    selectedTables.length > 0 &&
    selectedTables.every((table) => table.status === "available") &&
    selectedTables.length === selectedTableIds.length &&
    selectedTables.reduce((sum, table) => sum + table.capacity, 0) >=
      Number(guests);

  // Preserve the shape used by checkout and the existing booking request.
  const manualSelectedTable = selectionValid
    ? {
        table_ids: selectedTables.map((table) => table.id),
        table_number: selectedTables
          .map((table) => table.table_number)
          .join(" + "),
        floor_name: [
          ...new Set(selectedTables.map((table) => table.floor_name)),
        ].join(" / "),
        capacity: selectedTables.reduce(
          (sum, table) => sum + table.capacity,
          0,
        ),
        ...sumReservationFees(selectedTables),
      }
    : null;
  const flexiMode = Boolean(flexiQuote);
  const selectedTable = flexiMode ? flexiQuote : manualSelectedTable;
  const showOutcomePanel =
    !selectedAvailability.loading && needsOutcomePanel(selectedAvailability);

  function chooseFlexiSeating() {
    const quote = flexiSelection(
      allocationOutcome(selectedAvailability),
      guests,
    );
    if (!quote) return;
    setError("");
    setSelectedTableIds([]);
    setFlexiQuote(quote);
    setStep(isPreorder ? preorderStep : checkoutStep);
  }

  async function joinTableQueue() {
    setQueueJoin({ busy: true, entry: null, error: "" });
    try {
      const request = joinQueueRequest({
        restaurantId,
        date,
        time,
        durationMinutes,
        guests,
      });
      const entry = await requestJson(request.path, request.options);
      setQueueJoin({ busy: false, entry, error: "" });
    } catch (reason) {
      setQueueJoin({
        busy: false,
        entry: null,
        error: reason?.message || "You could not join the Table Queue.",
      });
    }
  }

  const {
    subtotal: preorderSubtotal,
    foodIds: preorderFoodIds,
    categoryIds: preorderCategoryIds,
  } = getPreorderCartDetails(preorderCart, preorderVariants);
  const preorderNet = Math.max(
    0,
    preorderSubtotal -
      (offerPreview?.valid ? Number(offerPreview.discount_amount) : 0),
  );
  const preorderTaxAmount = Math.round(preorderNet * orderTaxPercent) / 100;
  const preorderTotalWithTax = preorderNet + preorderTaxAmount;
  const relevantOffers = availableOffers.filter(
    (offer) =>
      offer.status === "ACTIVE" &&
      (offer.applicability === "RESTAURANT" ||
        (offer.applicability === "ITEMS" &&
          (offer.eligible_food_ids || []).some((id) =>
            preorderFoodIds.has(id),
          )) ||
        (offer.applicability === "CATEGORIES" &&
          (offer.eligible_category_ids || []).some((id) =>
            preorderCategoryIds.has(id),
          ))),
  );
  const lowestPricedTable = availableTables
    .filter((table) => table.status === "available")
    .reduce(
      (lowest, table) =>
        !lowest || tableBookingFee(table) < tableBookingFee(lowest)
          ? table
          : lowest,
      null,
    );
  const feeQuote =
    step === resultStep && reservation
      ? reservation
      : step < tableStep
        ? lowestPricedTable
        : selectedTable;
  const quotedFee = feeQuote ? tableBookingFee(feeQuote) : 0;
  const campaignDiscount =
    step < resultStep && appliedCampaign?.valid
      ? Math.min(quotedFee, Number(appliedCampaign.discount_amount || 0))
      : 0;
  const checkoutTotal =
    quotedFee -
    campaignDiscount +
    (fulfillmentType === "PREORDER" ? preorderTotalWithTax : 0);
  const summaryCheckoutTotal =
    step === resultStep && reservation
      ? Number(reservation.fee_amount || 0) +
        (reservation.fulfillment_type === "PREORDER"
          ? Number(reservation.preorder_total || 0)
          : 0)
      : checkoutTotal;
  const dueAtRestaurant =
    fulfillmentType === "PREORDER" && preorderPaymentMethod === "PAY_AT_DESK"
      ? preorderTotalWithTax
      : 0;
  const payNow = checkoutTotal - dueAtRestaurant;
  const summaryPaid =
    step === resultStep && reservation
      ? (reservation.payment_status === "PAID"
          ? Number(reservation.fee_amount || 0)
          : 0) +
        (reservation.fulfillment_type === "PREORDER" &&
        reservation.preorder_payment_status === "PAID"
          ? Number(reservation.preorder_total || 0)
          : 0)
      : 0;
  const summaryDueAtRestaurant =
    step === resultStep && reservation
      ? reservation.fulfillment_type === "PREORDER" &&
        reservation.preorder_payment_method === "PAY_AT_DESK" &&
        reservation.preorder_payment_status === "PENDING"
        ? Number(reservation.preorder_total || 0)
        : 0
      : dueAtRestaurant;
  const walletRequired =
    (paymentMethod === "WALLET" ? quotedFee - campaignDiscount : 0) +
    (fulfillmentType === "PREORDER" && preorderPaymentMethod === "WALLET"
      ? preorderTotalWithTax
      : 0);
  const monthTitle = new Intl.DateTimeFormat("en-IN", {
    month: "long",
    year: "numeric",
  }).format(month);
  const selectedDateException = hoursExceptions.find(
    (item) => item.start_date <= date && item.end_date >= date,
  );

  function selectPaymentMethod(method) {
    setPaymentMethod(method);
    setPreorderPaymentMethod((current) =>
      current === "PAY_AT_DESK" ? current : method,
    );
  }

  function chooseDate(value) {
    setDate(value);
    setMonthTime(shiftLocalMonth(`${value}T12:00:00`));
  }

  function continueFromVisit() {
    if (selectedAvailability.loading || !selectedAvailability.available) {
      return;
    }

    setError("");
    setSelectedTableIds([]);
    setStep(isPreorder ? preorderStep : tableStep);
  }

  function continueToTables() {
    if (isPreorder && (menuLoading || preorderCart.length === 0)) {
      setError("Add at least one menu item to your preorder.");
      return;
    }

    setError("");
    setStep(flexiMode ? checkoutStep : tableStep);
  }

  function continueFromTable() {
    const selectedSeats = selectedTables.reduce(
      (sum, table) => sum + table.capacity,
      0,
    );
    if (selectedSeats < Number(guests)) {
      setError(
        `Select more tables to seat all ${guests} guests. ${Number(guests) - selectedSeats} more seats needed.`,
      );
      return;
    }
    if (!selectedTable) {
      setError("Select available tables with enough seats for your party.");
      return;
    }
    if (fulfillmentType === "PREORDER" && preorderCart.length === 0) {
      setError("Add at least one menu item to your preorder.");
      return;
    }
    setError("");
    setStep(checkoutStep);
  }

  function updateMenuQuery(changes) {
    setMenuLoading(true);
    setMenuQuery((current) => ({ ...current, page: 1, ...changes }));
  }

  function changePreorderQuantity(variantId, delta) {
    setOfferPreview(null);
    setPreorderCart((current) => {
      const existing = current.find((line) => line.variant_id === variantId);
      if (!existing && delta > 0)
        return [...current, { variant_id: variantId, quantity: 1 }];
      return current
        .map((line) =>
          line.variant_id === variantId
            ? {
                ...line,
                quantity: Math.min(MAX_VARIANT_COUNT, line.quantity + delta),
              }
            : line,
        )
        .filter((line) => line.quantity > 0);
    });
  }
  const selectablePreorderVariants =
    selectedPreorderFood?.variants?.filter((variant) => variant.is_available) ??
    [];

  const draftPreorderLines = selectablePreorderVariants
    .map((variant) => ({
      variant_id: variant.id,
      quantity: draftPreorderQuantities[variant.id] ?? 0,
    }))
    .filter((line) => line.quantity > 0);

  const savedDishLines = selectedPreorderFood
    ? preorderCart.filter(
        (line) =>
          preorderVariants[line.variant_id]?.food_id ===
          selectedPreorderFood.id,
      )
    : [];

  function openPreorderVariantPicker(food) {
    const quantities = {};

    for (const line of preorderCart) {
      if (preorderVariants[line.variant_id]?.food_id === food.id) {
        quantities[line.variant_id] = line.quantity;
      }
    }

    setDraftPreorderQuantities(quantities);
    setSelectedPreorderFood(food);
  }

  function changeDraftPreorderQuantity(variantId, delta) {
    setDraftPreorderQuantities((current) => ({
      ...current,
      [variantId]: Math.max(
        0,
        Math.min(MAX_VARIANT_COUNT, (current[variantId] ?? 0) + delta),
      ),
    }));
  }

  function confirmPreorderVariants() {
    if (!selectedPreorderFood) return;

    setPreorderCart((current) => [
      ...current.filter(
        (line) =>
          preorderVariants[line.variant_id]?.food_id !==
          selectedPreorderFood.id,
      ),
      ...draftPreorderLines,
    ]);
    setOfferPreview(null);
    preorderDialogRef.current?.close();
  }

  async function previewPreorderOffer(code = offerCode) {
    if (!code.trim() || preorderCart.length === 0) {
      setError("Add preorder items and enter an offer code first.");
      return;
    }
    setOfferBusy(true);
    setError("");
    setOfferPreview(null);
    const normalizedCode = code.trim().toUpperCase();
    setOfferCode(normalizedCode);
    try {
      const result = await requestJson("/api/customer/orders/offers/preview", {
        method: "POST",
        body: JSON.stringify({
          restaurant_id: restaurantId,
          offer_code: normalizedCode,
          items: preorderCart,
        }),
      });
      setOfferPreview(result);
      if (!result.valid)
        setError(result.reason || "This offer cannot be applied.");
    } catch (reason) {
      setError(reason.message);
    } finally {
      setOfferBusy(false);
    }
  }

  function rememberReservation(value) {
    setReservation(value);
    saveReservation(user?.email, {
      ...value,
      restaurant_name: restaurant?.name,
      restaurant_location: restaurant?.location || restaurant?.address,
    });
  }

  /** Request helper that also records the server clock offset for the hold timer. */
  async function timedRequest(path, options) {
    const startedAt = Date.now();
    const result = await requestJson(path, options);
    if (result?.server_now)
      setHoldOffsetMs(holdClockOffset(result, startedAt, Date.now()));
    return result;
  }

  async function refreshReservation(reservationId) {
    const latest = await timedRequest(
      `/api/customer/reservations/${reservationId}`,
    );
    rememberReservation(latest);
    return latest;
  }

  /**
   * Open Razorpay for a held booking. Closing the sheet keeps the hold: the
   * guest can pay again (same order) or release the tables until the timer
   * ends. A failed payment still cancels, matching the backend's
   * payment.failed policy.
   */
  async function openRazorpayCheckout(heldReservation, checkoutConfig) {
    await loadRazorpayCheckout();
    let paymentHandled = false;
    let cancellationStarted = false;
    const cancelFailedPayment = async (message) => {
      if (paymentHandled || cancellationStarted) return;
      cancellationStarted = true;
      setPaymentFailureMessage(message);
      try {
        const cancellation = customerCancelReservationRequest(
          heldReservation.id,
        );
        await requestJson(cancellation.path, cancellation.options);
      } catch {
        // A webhook or the payment callback may already have completed the state change.
      }
      try {
        await refreshReservation(heldReservation.id);
      } catch {
        // The reservation is still cancelled server-side when the cancel request succeeded.
      }
      forgetActiveHold();
      setError("");
      setStep(resultStep);
      setBusy(false);
    };
    const checkout = new window.Razorpay({
      key: checkoutConfig.key_id,
      amount: checkoutConfig.amount,
      currency: checkoutConfig.currency,
      name: checkoutConfig.name,
      description: checkoutConfig.description,
      order_id: checkoutConfig.order_id,
      prefill: { name: user?.name || "", email: user?.email || "" },
      theme: { color: "#641d2c" },
      retry: { enabled: true },
      handler: async (payment) => {
        paymentHandled = true;
        setBusy(true);
        try {
          const verified = await timedRequest(
            `/api/customer/reservations/${heldReservation.id}/payment/verify`,
            { method: "POST", body: payment },
          );
          rememberReservation(verified);
          setPaymentFailureMessage("");
          setHoldNotice("");
          forgetActiveHold();
          setError("");
        } catch (reason) {
          setError(
            reason.message ||
              "Payment is still being confirmed. Refresh the reservation status shortly.",
          );
          try {
            await refreshReservation(heldReservation.id);
          } catch {
            // Keep the last known state; the webhook will settle the payment.
          }
        } finally {
          setStep(resultStep);
          setBusy(false);
        }
      },
      modal: {
        ondismiss: () => {
          if (paymentHandled || cancellationStarted) return;
          setHoldNotice(
            "Payment was not completed. Your tables stay held until the timer ends — pay now or release them.",
          );
          setStep(resultStep);
          setBusy(false);
        },
      },
    });
    checkout.on("payment.failed", () => {
      const cancellation = cancelFailedPayment(
        "Payment failed. Your tables were released. Please try again.",
      );
      checkout.close();
      void cancellation;
    });
    checkout.open();
  }

  async function submitReservation() {
    if (!selectedTable) return;
    setBusy(true);
    setError("");
    setPaymentFailureMessage("");
    setHoldNotice("");
    // One key per booking attempt: a double click or network retry replays
    // the same booking instead of creating (or 409-ing) a second one.
    if (!bookingRequestKey.current)
      bookingRequestKey.current = newBookingRequestKey();
    try {
      if (paymentMethod === "RAZORPAY") await loadRazorpayCheckout();
      const result = await timedRequest("/api/customer/reservations", {
        method: "POST",
        headers: bookingRequestHeaders(bookingRequestKey.current),
        body: {
          ...createReservationPayload({
            restaurantId,
            date,
            time,
            durationMinutes,
            quotedFee,
            guests,
            tableIds: selectedTable.table_ids,
            fulfillmentType,
            paymentMethod,
            preorderPaymentMethod,
            preorderItems: preorderCart,
            preorderNote: preorderCustomerNote,
            offerCode,
            offerValid: offerPreview?.valid,
            allocationMode: flexiMode ? "AUTO" : "TABLES",
          }),
          ...reservationCampaignFields(appliedCampaign),
        },
      });
      bookingRequestKey.current = null;
      rememberReservation(result);
      if (result.payment_checkout) {
        rememberActiveHold({ reservationId: result.id, restaurantId });
        await openRazorpayCheckout(result, result.payment_checkout);
        return;
      }
      setStep(resultStep);
    } catch (reason) {
      // A definitive answer (4xx) ends this attempt; a network error keeps the
      // key so retrying cannot create a duplicate booking.
      if (reason?.status) bookingRequestKey.current = null;
      setError(
        reason?.message || "The booking could not be completed. Try again.",
      );
      const message = String(reason?.message || "").toLowerCase();
      if (
        flexiMode &&
        (reason?.status === 409 || message.includes("fully booked"))
      ) {
        // Flexi Seating was taken or repriced meanwhile: re-check the visit.
        setAvailabilityRefreshKey((current) => current + 1);
        setStep(1);
      } else if (
        message.includes("no longer available") ||
        message.includes("no suitable table")
      ) {
        setSelectedTableIds([]);
        setAvailabilityRefreshKey((current) => current + 1);
        setStep(tableStep);
      }
    } finally {
      setBusy(false);
    }
  }

  async function resumeHeldPayment() {
    if (!reservation?.id) return;
    setBusy(true);
    setError("");
    setHoldNotice("");
    try {
      const resume = resumeCheckoutRequest(reservation.id);
      const checkoutConfig = await timedRequest(resume.path, resume.options);
      await openRazorpayCheckout(reservation, checkoutConfig);
    } catch (reason) {
      setError(reason.message);
      setBusy(false);
      try {
        await refreshReservation(reservation.id);
      } catch {
        // Keep the current view.
      }
    }
  }

  async function releaseHeldTables() {
    if (!reservation?.id) return;
    setBusy(true);
    setError("");
    try {
      const cancellation = customerCancelReservationRequest(reservation.id);
      await requestJson(cancellation.path, cancellation.options);
      setPaymentFailureMessage(
        "You released the tables. The reservation was not confirmed.",
      );
      forgetActiveHold();
      setHoldNotice("");
      setAvailabilityRefreshKey((current) => current + 1);
      await refreshReservation(reservation.id);
    } catch (reason) {
      setError(reason.message);
    } finally {
      setBusy(false);
    }
  }

  async function handleHoldExpired() {
    if (!reservation?.id) return;
    let latest = reservation;
    try {
      // A webhook may have confirmed the payment at the last moment.
      latest = await refreshReservation(reservation.id);
    } catch {
      // Fall back to the local view; the server has released the tables anyway.
    }
    if (latest.status === "CONFIRMED" || latest.payment_status === "PAID") {
      forgetActiveHold();
      return;
    }
    forgetActiveHold();
    setHoldNotice("");
    setPaymentFailureMessage(
      "Your table hold expired and the tables were released. Choose your tables again to book.",
    );
    setSelectedTableIds([]);
    setAvailabilityRefreshKey((current) => current + 1);
  }

  const selectedDateLabel = formatLocalDate(date);
  const bookingBreadcrumbLabels = useMemo(
    () => ({ restaurant: restaurant?.name }),
    [restaurant?.name],
  );
  const restaurantPhoto =
    restaurant?.images?.[0] ||
    restaurant?.image ||
    photo("photo-1517248135467-4c7edcad34c4", 600);

  return (
    <div className="customer-home">
      <CustomerHeader
        breadcrumbLabels={bookingBreadcrumbLabels}
        user={user}
        onLogout={() => setUser(null)}
      />
      <main className="customer-reservation-page">
        {error && step === 1 && (
          <p className="reservation-page-error" role="alert">
            {error}
          </p>
        )}
        {!restaurant ? (
          <p className="customer-reservation-loading">Loading restaurant…</p>
        ) : (
          <>
            <section className="booking-restaurant-summary">
              <img
                src={restaurantPhoto}
                alt={`${restaurant.name} dining room`}
              />
              <div>
                <h1>{restaurant.name}</h1>
                <p>
                  {restaurant.cuisine ||
                    restaurant.cuisine_type ||
                    "Restaurant"}{" "}
                  · ₹₹
                </p>
                <span>
                  <MapPin size={14} /> {restaurant.address || restaurant.city}
                </span>
              </div>
            </section>
            <BookingProgress
              step={step}
              busy={busy}
              preorder={isPreorder}
              onBack={(next) => {
                setError("");
                setStep(next);
              }}
            />
            <div className="customer-booking-layout">
              <section className="customer-booking-main">
                {step === 1 && (
                  <>
                    <section className="booking-calendar-panel">
                      <header>
                        <div>
                          <span className="booking-step-label">
                            RESERVATION STEP 1 OF {checkoutStep}
                          </span>
                          <h2>Select Date</h2>
                        </div>
                        <div className="booking-month-controls">
                          <button
                            type="button"
                            aria-label="Previous month"
                            onClick={() =>
                              setMonthTime((current) =>
                                shiftLocalMonth(current, -1),
                              )
                            }
                          >
                            <ArrowLeft size={16} />
                          </button>
                          <strong>{monthTitle}</strong>
                          <button
                            type="button"
                            aria-label="Next month"
                            onClick={() =>
                              setMonthTime((current) =>
                                shiftLocalMonth(current, 1),
                              )
                            }
                          >
                            <ArrowRight size={16} />
                          </button>
                        </div>
                      </header>
                      <div className="booking-calendar-grid">
                        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(
                          (day) => (
                            <span
                              className="booking-calendar-weekday"
                              key={day}
                            >
                              {day}
                            </span>
                          ),
                        )}
                        {calendarDays.map((day) => {
                          const key = isoDate(day);
                          const outside = day.getMonth() !== month.getMonth();
                          const past = key <= todayInRestaurantTimezone();
                          const closed = hasConfiguredHours && !isOpenDate(key);
                          return (
                            <button
                              type="button"
                              disabled={outside || past || closed}
                              aria-label={formatLocalDate(day)}
                              title={
                                closed ? "Restaurant is closed" : undefined
                              }
                              key={key}
                              className={`${outside ? "outside " : ""}${past ? "past " : ""}${closed ? "closed " : ""}${date === key ? "selected" : ""}`}
                              onClick={() => chooseDate(key)}
                            >
                              {day.getDate()}
                            </button>
                          );
                        })}
                      </div>
                      {date <= todayInRestaurantTimezone() && (
                        <p className="booking-hours-message">
                          Reservations must be made at least one day in advance.
                          Please choose a future date.
                        </p>
                      )}
                      {!hasConfiguredHours && (
                        <p className="booking-hours-message">
                          This restaurant has not configured operating hours, so
                          reservations are unavailable.
                        </p>
                      )}
                    </section>
                    <section className="booking-guest-panel">
                      <div>
                        <h3>Number of Guests</h3>
                        <p>
                          For parties larger than 16, please contact the
                          restaurant.
                        </p>
                      </div>
                      <div className="booking-guest-stepper">
                        <button
                          type="button"
                          aria-label="Remove guest"
                          disabled={guests <= 1}
                          onClick={() =>
                            setGuests((value) => Math.max(1, value - 1))
                          }
                        >
                          <Minus size={16} />
                        </button>
                        <strong>
                          {guests} {guests === 1 ? "Guest" : "Guests"}
                        </strong>
                        <button
                          type="button"
                          aria-label="Add guest"
                          disabled={guests >= 16}
                          onClick={() =>
                            setGuests((value) => Math.min(16, value + 1))
                          }
                        >
                          <Plus size={16} />
                        </button>
                      </div>
                    </section>
                    <section className="booking-intent-panel">
                      <h3>Choose your booking option</h3>
                      <p>
                        Reserve a table only, or preorder food so the restaurant
                        can prepare it for your visit.
                      </p>
                      <div
                        className="booking-intent-options"
                        role="group"
                        aria-label="Booking option"
                      >
                        <button
                          type="button"
                          className={
                            fulfillmentType === "PREORDER" ? "selected" : ""
                          }
                          aria-pressed={fulfillmentType === "PREORDER"}
                          onClick={() => {
                            setFulfillmentType("PREORDER");
                            setError("");
                          }}
                        >
                          <span className="booking-intent-icon">
                            <Utensils size={18} />
                          </span>
                          <strong>Preorder food</strong>
                          <small>Choose your food on the next page.</small>
                        </button>
                        <button
                          type="button"
                          className={
                            fulfillmentType === "TABLE_ONLY" ? "selected" : ""
                          }
                          aria-pressed={fulfillmentType === "TABLE_ONLY"}
                          onClick={() => {
                            setFulfillmentType("TABLE_ONLY");
                            setError("");
                            setOfferPreview(null);
                          }}
                        >
                          <span className="booking-intent-icon">
                            <CalendarDays size={18} />
                          </span>
                          <strong>Reservation only</strong>
                          <small>
                            Book a table and order food at the restaurant.
                          </small>
                        </button>
                      </div>
                    </section>
                    <section className="booking-slots-panel">
                      <h3>Dining period</h3>
                      <div className="booking-dining-times">
                        <label className="booking-duration-field">
                          Start time
                          <input
                            type="time"
                            step="60"
                            value={time}
                            onChange={(event) => {
                              setTime(event.target.value);
                              setSelectedTableIds([]);
                              setError("");
                            }}
                          />
                        </label>
                        <label className="booking-duration-field">
                          End time
                          <input
                            type="time"
                            step="60"
                            value={
                              durationMinutes !== "" && time
                                ? (() => {
                                    const [hours, minutes] = time
                                      .split(":")
                                      .map(Number);
                                    const end =
                                      (hours * 60 +
                                        minutes +
                                        Number(durationMinutes)) %
                                      1440;
                                    return `${String(Math.floor(end / 60)).padStart(2, "0")}:${String(end % 60).padStart(2, "0")}`;
                                  })()
                                : ""
                            }
                            onChange={(event) => {
                              const [startHour, startMinute] = time
                                .split(":")
                                .map(Number);
                              const [endHour, endMinute] = event.target.value
                                .split(":")
                                .map(Number);
                              const duration =
                                event.target.value && time
                                  ? (endHour * 60 +
                                      endMinute -
                                      startHour * 60 -
                                      startMinute +
                                      1440) %
                                    1440
                                  : "";
                              setDurationMinutes(duration);
                              setSelectedTableIds([]);
                              setError("");
                            }}
                          />
                        </label>
                      </div>
                      {durationValid && time && (
                        <p className="booking-hours-message">
                          Dining duration:{" "}
                          {Math.floor(Number(durationMinutes) / 60)} hr{" "}
                          {Number(durationMinutes) % 60} min.
                          {(() => {
                            const [hours, minutes] = time
                              .split(":")
                              .map(Number);
                            return hours * 60 +
                              minutes +
                              Number(durationMinutes) >=
                              1440
                              ? " Ends the following day."
                              : "";
                          })()}
                        </p>
                      )}
                      <h3>Available start times</h3>
                      <p className="booking-hours-message">
                        Choose a start time in 30-minute intervals. Tables must
                        remain available for your entire dining period for{" "}
                        {guests} {guests === 1 ? "guest" : "guests"}.
                      </p>
                      {selectedDateException && (
                        <p className="booking-hours-message">
                          Special schedule:{" "}
                          {selectedDateException.is_closed
                            ? "Closed"
                            : selectedDateException.periods
                                .map(
                                  (period) =>
                                    `${period.opens}–${period.closes}`,
                                )
                                .join(" · ")}
                          {selectedDateException.reason
                            ? ` · ${selectedDateException.reason}`
                            : ""}
                        </p>
                      )}
                      <p
                        className={
                          time &&
                          (!durationValid ||
                            selectedAvailability.error ||
                            selectedAvailability.reason)
                            ? "reservation-page-error"
                            : "booking-hours-message"
                        }
                        role="status"
                      >
                        {!time
                          ? "Choose a start time."
                          : !durationValid
                            ? "Choose an end time between 30 minutes and 12 hours after your start time."
                            : selectedAvailability.loading
                              ? "Checking table availability…"
                              : selectedAvailability.error ||
                                selectedAvailability.reason ||
                                (selectedAvailability.available
                                  ? "Tables are available for this dining period."
                                  : showOutcomePanel
                                    ? "No table is free to pick for this dining period. See your options below."
                                    : "No tables are available for this dining period. Try another time.")}
                      </p>
                      {time && durationValid && showOutcomePanel && (
                        <ReservationOutcomePanel
                          availability={selectedAvailability}
                          guests={guests}
                          busy={queueJoin.busy}
                          joinedEntry={queueJoin.entry}
                          error={queueJoin.error}
                          onChooseFlexi={chooseFlexiSeating}
                          onJoinQueue={joinTableQueue}
                          onPickTime={(value) => setTime(value)}
                        />
                      )}
                    </section>
                  </>
                )}

                {isPreorder && step === preorderStep && (
                  <section className="booking-preorder-panel">
                    <span className="booking-step-label">
                      RESERVATION STEP {preorderStep} OF {checkoutStep}
                    </span>
                    <h2>Choose preorder items</h2>
                    <div className="booking-menu-controls">
                      <label className="booking-menu-search">
                        Search menu
                        <input
                          type="search"
                          placeholder="Food, description or option"
                          maxLength={100}
                          value={menuQuery.search}
                          onChange={(event) =>
                            updateMenuQuery({ search: event.target.value })
                          }
                        />
                      </label>
                      <label>
                        Category
                        <select
                          value={menuQuery.category}
                          onChange={(event) =>
                            updateMenuQuery({ category: event.target.value })
                          }
                        >
                          <option value="">All categories</option>
                          {menuCategories.map((category) => (
                            <option key={category.id} value={category.id}>
                              {category.name} ({category.count})
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Dietary preference
                        <select
                          value={menuQuery.diet}
                          onChange={(event) =>
                            updateMenuQuery({ diet: event.target.value })
                          }
                        >
                          <option value="">All food</option>
                          <option value="true">Vegetarian</option>
                          <option value="false">Non-vegetarian</option>
                        </select>
                      </label>
                      <label>
                        Sort by
                        <select
                          value={menuQuery.sort}
                          onChange={(event) =>
                            updateMenuQuery({ sort: event.target.value })
                          }
                        >
                          <option value="name">Name: A–Z</option>
                          <option value="name-desc">Name: Z–A</option>
                          <option value="price-low">Price: low to high</option>
                          <option value="price-high">Price: high to low</option>
                        </select>
                      </label>
                      <label>
                        Items per page
                        <select
                          value={menuQuery.pageSize}
                          onChange={(event) =>
                            updateMenuQuery({
                              pageSize: Number(event.target.value),
                            })
                          }
                        >
                          {[8, 16, 24].map((size) => (
                            <option key={size} value={size}>
                              {size}
                            </option>
                          ))}
                        </select>
                      </label>
                    </div>
                    {(menuQuery.search ||
                      menuQuery.category ||
                      menuQuery.diet) && (
                      <button
                        type="button"
                        className="booking-back-button"
                        onClick={() =>
                          updateMenuQuery({
                            search: "",
                            category: "",
                            diet: "",
                          })
                        }
                      >
                        Clear filters
                      </button>
                    )}
                    <div role="status" aria-live="polite">
                      {menuLoading
                        ? "Loading menu…"
                        : menuError
                          ? ""
                          : `${menuTotal} menu ${menuTotal === 1 ? "item" : "items"} found`}
                    </div>
                    {menuLoading ? null : menuError ? (
                      <div role="alert">
                        <p className="reservation-page-error">{menuError}</p>
                        <button
                          type="button"
                          className="booking-back-button"
                          onClick={() => {
                            setMenuLoading(true);
                            setMenuRetry((value) => value + 1);
                          }}
                        >
                          Retry menu
                        </button>
                      </div>
                    ) : menuItems.length === 0 ? (
                      <p>
                        {menuQuery.search ||
                        menuQuery.category ||
                        menuQuery.diet
                          ? "No menu items match your filters. Try another search or clear the filters."
                          : "The restaurant menu is unavailable for preorder right now."}
                      </p>
                    ) : (
                      <div className="booking-preorder-grid">
                        {menuItems.map((food) => (
                          <article
                            className="booking-preorder-food"
                            key={food.id}
                          >
                            <div className="booking-preorder-food-media">
                              {food.image_url ? (
                                <img
                                  src={food.image_url}
                                  alt=""
                                  loading="lazy"
                                />
                              ) : (
                                <Utensils size={34} aria-hidden="true" />
                              )}
                            </div>
                            <div className="booking-preorder-food-copy">
                              <small>
                                {food.category_name} ·{" "}
                                {food.is_vegetarian
                                  ? "Vegetarian"
                                  : "Non-vegetarian"}
                              </small>
                              <h4>{food.name}</h4>
                              {food.description && (
                                <small>{food.description}</small>
                              )}
                              <button
                                type="button"
                                className="booking-primary-action booking-preorder-card-add"
                                aria-haspopup="dialog"
                                aria-controls="booking-preorder-variant-dialog"
                                aria-label={`Add variants for ${food.name}, ${food.category_name}`}
                                disabled={
                                  !food.variants?.some(
                                    (variant) => variant.is_available,
                                  )
                                }
                                onClick={() => openPreorderVariantPicker(food)}
                              >
                                Add
                              </button>
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                    {!menuLoading && !menuError && menuTotal > 0 && (
                      <nav
                        className="booking-menu-pagination"
                        aria-label="Preorder menu pages"
                      >
                        <button
                          type="button"
                          className="booking-back-button"
                          disabled={menuQuery.page <= 1}
                          onClick={() =>
                            updateMenuQuery({ page: menuQuery.page - 1 })
                          }
                        >
                          Previous
                        </button>
                        <span>
                          Page {menuQuery.page} of{" "}
                          {Math.max(
                            1,
                            Math.ceil(menuTotal / menuQuery.pageSize),
                          )}
                        </span>
                        <button
                          type="button"
                          className="booking-back-button"
                          disabled={
                            menuQuery.page * menuQuery.pageSize >= menuTotal
                          }
                          onClick={() =>
                            updateMenuQuery({ page: menuQuery.page + 1 })
                          }
                        >
                          Next
                        </button>
                      </nav>
                    )}
                    <dialog
                      ref={preorderDialogRef}
                      id="booking-preorder-variant-dialog"
                      className="booking-preorder-dialog"
                      aria-labelledby="booking-preorder-variant-title"
                      onClose={() => setSelectedPreorderFood(null)}
                    >
                      <h2 id="booking-preorder-variant-title">
                        {selectedPreorderFood?.name}
                      </h2>
                      <p>Choose your variants and quantities.</p>

                      <div className="booking-preorder-variants">
                        {selectablePreorderVariants.map((variant) => {
                          const quantity =
                            draftPreorderQuantities[variant.id] ?? 0;

                          return (
                            <div
                              className="booking-preorder-variant"
                              key={variant.id}
                            >
                              <span className="booking-preorder-variant-details">
                                <span>{variant.name}</span>
                                <b>₹{Number(variant.price).toFixed(2)}</b>
                              </span>

                              <div>
                                <button
                                  type="button"
                                  disabled={quantity === 0}
                                  aria-label={`Remove one ${variant.name}`}
                                  onClick={() =>
                                    changeDraftPreorderQuantity(variant.id, -1)
                                  }
                                >
                                  <Minus size={13} aria-hidden="true" />
                                </button>

                                <strong aria-live="polite">{quantity}</strong>

                                <button
                                  type="button"
                                  disabled={quantity >= MAX_VARIANT_COUNT}
                                  aria-label={`Add one ${variant.name}`}
                                  onClick={() =>
                                    changeDraftPreorderQuantity(variant.id, 1)
                                  }
                                >
                                  <Plus size={13} aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      <div className="booking-preorder-dialog-actions">
                        <button
                          type="button"
                          className="booking-back-button"
                          onClick={() => preorderDialogRef.current?.close()}
                        >
                          Cancel
                        </button>

                        <button
                          type="button"
                          className="booking-primary-action"
                          disabled={
                            draftPreorderLines.length === 0 &&
                            savedDishLines.length === 0
                          }
                          onClick={confirmPreorderVariants}
                        >
                          Confirm selection
                        </button>
                      </div>
                    </dialog>
                    {preorderCart.length > 0 && (
                      <section
                        className="booking-menu-selection"
                        aria-label="Selected preorder items"
                      >
                        <h3>Selected items</h3>
                        {preorderCart.map((line) => {
                          const variant = preorderVariants[line.variant_id];
                          return (
                            <div
                              className="booking-preorder-variant"
                              key={line.variant_id}
                            >
                              <span className="booking-preorder-variant-details">
                                <span>
                                  {variant?.food_name} · {variant?.name}
                                </span>
                                <b>
                                  ₹
                                  {(
                                    Number(variant?.price || 0) * line.quantity
                                  ).toFixed(2)}
                                </b>
                              </span>
                              <div>
                                <button
                                  type="button"
                                  aria-label={`Remove one selected ${variant?.food_name}, ${variant?.name}`}
                                  onClick={() =>
                                    changePreorderQuantity(line.variant_id, -1)
                                  }
                                >
                                  <Minus size={13} />
                                </button>
                                <strong>{line.quantity}</strong>
                                <button
                                  type="button"
                                  disabled={line.quantity >= MAX_VARIANT_COUNT}
                                  aria-label={`Add one selected ${variant?.food_name}, ${variant?.name}`}
                                  onClick={() =>
                                    changePreorderQuantity(line.variant_id, 1)
                                  }
                                >
                                  <Plus size={13} />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </section>
                    )}
                    <section
                      className="booking-preorder-customer-note"
                      aria-labelledby="preorder-customer-note-title"
                    >
                      <div className="booking-preorder-note-heading">
                        <h3 id="preorder-customer-note-title">Customer note</h3>
                        <span>{preorderCustomerNote.length}/500</span>
                      </div>
                      <p>
                        Share allergies, dietary concerns, or preparation
                        requests with the manager or chef.
                      </p>
                      <textarea
                        id="preorder-customer-note"
                        value={preorderCustomerNote}
                        maxLength={500}
                        rows={3}
                        placeholder="Example: Peanut allergy — please use separate utensils."
                        onChange={(event) =>
                          setPreorderCustomerNote(event.target.value)
                        }
                      />
                    </section>
                    <button
                      type="button"
                      className="booking-back-button"
                      onClick={() => {
                        setError("");
                        setStep(1);
                      }}
                    >
                      Back to date & time
                    </button>
                  </section>
                )}

                {step === tableStep && (
                  <section className="booking-table-panel">
                    <span className="booking-step-label">
                      RESERVATION STEP {tableStep} OF {checkoutStep}
                    </span>
                    <p>
                      {selectedDateLabel} at {displayTime(time)} · {guests}{" "}
                      guests
                    </p>
                    <TableFloorPicker
                      tables={availableTables}
                      selectedIds={selectedTableIds}
                      onChange={(ids) => {
                        setError("");
                        setSelectedTableIds(ids);
                      }}
                      guests={guests}
                      recommendations={
                        selectedAvailability.recommendations || []
                      }
                    />
                    <button
                      type="button"
                      className="booking-back-button"
                      onClick={() => {
                        setError("");
                        setStep(isPreorder ? preorderStep : 1);
                      }}
                    >
                      {isPreorder ? "Back to preorder" : "Back to date & time"}
                    </button>
                  </section>
                )}

                {step === checkoutStep && (
                  <section className="booking-checkout-panel">
                    <header className="booking-checkout-heading">
                      <span className="booking-step-label">
                        RESERVATION STEP {checkoutStep} OF {checkoutStep}
                      </span>
                      <h2>Checkout</h2>
                      <p>
                        Review your visit and payment details before confirming.
                      </p>
                    </header>
                    <section
                      className="booking-checkout-payment"
                      aria-labelledby="checkout-payment-title"
                    >
                      <div className="booking-checkout-section-heading">
                        <div>
                          <span className="booking-checkout-kicker">
                            PAYMENT
                          </span>
                          <h3 id="checkout-payment-title">Reservation fee</h3>
                        </div>
                        <span className="booking-checkout-due">
                          Required · Pay now
                        </span>
                      </div>
                      <div
                        className="booking-payment-methods"
                        role="group"
                        aria-label="Choose payment method"
                      >
                        <button
                          type="button"
                          className={`booking-payment-option${paymentMethod === "WALLET" ? " selected" : ""}`}
                          aria-pressed={paymentMethod === "WALLET"}
                          onClick={() => selectPaymentMethod("WALLET")}
                        >
                          <Wallet size={19} />
                          <span>
                            <strong>DineBook wallet</strong>
                            <small>
                              {walletLoading
                                ? "Checking balance…"
                                : `Available balance ₹${walletBalance.toFixed(2)}`}
                            </small>
                          </span>
                        </button>
                        <button
                          type="button"
                          className={`booking-payment-option${paymentMethod === "RAZORPAY" ? " selected" : ""}`}
                          aria-pressed={paymentMethod === "RAZORPAY"}
                          onClick={() => selectPaymentMethod("RAZORPAY")}
                        >
                          <CreditCard size={19} />
                          <span>
                            <strong>Pay online</strong>
                            <small>
                              Cards, UPI and net banking via Razorpay
                            </small>
                          </span>
                        </button>
                      </div>
                      {isPreorder && (
                        <div className="booking-preorder-payment">
                          <strong>Preorder payment</strong>
                          <p>
                            Pay at the restaurant, or use the same method
                            selected for the reservation.
                          </p>
                          <div
                            className="booking-payment-methods"
                            role="group"
                            aria-label="Preorder payment method"
                          >
                            <button
                              type="button"
                              className={`booking-payment-option booking-payment-option-desk${preorderPaymentMethod === "PAY_AT_DESK" ? " selected" : ""}`}
                              aria-pressed={
                                preorderPaymentMethod === "PAY_AT_DESK"
                              }
                              onClick={() =>
                                setPreorderPaymentMethod("PAY_AT_DESK")
                              }
                            >
                              <span>
                                <strong>Pay at restaurant</strong>
                                <small>Food total due when you dine</small>
                              </span>
                            </button>
                            <button
                              type="button"
                              className={`booking-payment-option${preorderPaymentMethod === paymentMethod ? " selected" : ""}`}
                              aria-pressed={
                                preorderPaymentMethod === paymentMethod
                              }
                              onClick={() =>
                                setPreorderPaymentMethod(paymentMethod)
                              }
                            >
                              {paymentMethod === "WALLET" ? (
                                <Wallet size={19} />
                              ) : (
                                <CreditCard size={19} />
                              )}
                              <span>
                                <strong>
                                  {paymentMethod === "WALLET"
                                    ? "Pay from wallet"
                                    : "Pay online with Razorpay"}
                                </strong>
                                <small>
                                  {paymentMethod === "WALLET"
                                    ? "Charge food total from your wallet now"
                                    : "Reservation and food are paid in one checkout"}
                                </small>
                              </span>
                            </button>
                          </div>
                        </div>
                      )}
                      {isPreorder && (
                        <div className="booking-offers-checkout">
                          <strong>Offers for your preorder</strong>
                          <small className="booking-offer-scope">
                            Discounts apply to eligible food items only. Your
                            table reservation fee is unchanged.
                          </small>
                          {relevantOffers.length ? (
                            relevantOffers.map((offer) => (
                              <article key={offer.id}>
                                <div>
                                  <b>{offer.title}</b>
                                  <span>
                                    {offer.discount_type === "PERCENTAGE"
                                      ? `${offer.discount_percent}% off${offer.max_discount ? ` up to ₹${Number(offer.max_discount).toFixed(2)}` : ""}`
                                      : `₹${Number(offer.discount_percent).toFixed(2)} off`}
                                  </span>
                                  <small>
                                    {offer.code} · Minimum ₹
                                    {Number(offer.minimum_subtotal).toFixed(2)}
                                  </small>
                                </div>
                                <button
                                  type="button"
                                  disabled={offerBusy}
                                  onClick={() =>
                                    previewPreorderOffer(offer.code)
                                  }
                                >
                                  {offerPreview?.valid &&
                                  offerPreview.offer.id === offer.id
                                    ? "Applied"
                                    : "Apply"}
                                </button>
                              </article>
                            ))
                          ) : (
                            <small>
                              No active offers match the selected preorder
                              items.
                            </small>
                          )}
                          <div className="booking-offer-code">
                            <input
                              aria-label="Offer code"
                              placeholder="Enter offer code"
                              value={offerCode}
                              onChange={(event) => {
                                setOfferCode(event.target.value.toUpperCase());
                                setOfferPreview(null);
                              }}
                            />
                            <button
                              type="button"
                              disabled={offerBusy}
                              onClick={() => previewPreorderOffer()}
                            >
                              {offerBusy ? "Checking…" : "Apply code"}
                            </button>
                          </div>
                          {offerPreview?.valid && (
                            <small className="booking-offer-success">
                              {offerPreview.offer.title} applied · save ₹
                              {Number(offerPreview.discount_amount).toFixed(2)}
                            </small>
                          )}
                        </div>
                      )}
                      <div className="booking-required-fee">
                        <div>
                          <strong>Reservation fee</strong>
                          <small>
                            {paymentMethod === "WALLET"
                              ? "Charged from your DineBook wallet"
                              : "Secure checkout hosted by Razorpay"}
                          </small>
                        </div>
                        <b>₹{(quotedFee - campaignDiscount).toFixed(2)}</b>
                      </div>
                      {walletRequired > 0 &&
                        !walletLoading &&
                        walletBalance < walletRequired && (
                          <p className="booking-wallet-warning">
                            Add ₹{(walletRequired - walletBalance).toFixed(2)}{" "}
                            to your wallet to cover the selected wallet
                            payments.
                          </p>
                        )}
                      <CampaignBookingOffer
                        restaurantId={restaurantId}
                        tableIds={selectedTable?.table_ids || []}
                        durationMinutes={durationMinutes}
                        initialCampaignId={new URLSearchParams(
                          location.search,
                        ).get("campaign")}
                        onChange={setAppliedCampaign}
                      />
                    </section>
                    <section
                      className="booking-checkout-summary"
                      aria-labelledby="checkout-summary-title"
                    >
                      <div className="booking-checkout-section-heading">
                        <div>
                          <span className="booking-checkout-kicker">
                            YOUR VISIT
                          </span>
                          <h3 id="checkout-summary-title">
                            Reservation details
                          </h3>
                        </div>
                        <span className="booking-detail-step">
                          {fulfillmentType === "PREORDER"
                            ? "WITH PREORDER"
                            : "TABLE ONLY"}
                        </span>
                      </div>
                      <div className="booking-checkout-visit-grid">
                        <div>
                          <CalendarDays />
                          <span>Date</span>
                          <strong>{selectedDateLabel}</strong>
                        </div>
                        <div>
                          <Clock3 />
                          <span>Time</span>
                          <strong>{displayTime(time)}</strong>
                        </div>
                        <div>
                          <Users />
                          <span>Party</span>
                          <strong>
                            {guests} {guests === 1 ? "guest" : "guests"}
                          </strong>
                        </div>
                        <div>
                          <MapPin />
                          <span>Table</span>
                          <strong>
                            {selectedTable?.floor_name} ·{" "}
                            {selectedTable?.table_number}
                          </strong>
                        </div>
                      </div>
                      <div className="booking-checkout-costs">
                        <div className="booking-checkout-cost-line">
                          <span>Table reservation fee</span>
                          <strong>₹{quotedFee.toFixed(2)}</strong>
                        </div>
                        {campaignDiscount > 0 && (
                          <div className="booking-checkout-cost-line">
                            <span>
                              Offer ·{" "}
                              {appliedCampaign.campaign?.title || "Campaign"}
                            </span>
                            <strong>−₹{campaignDiscount.toFixed(2)}</strong>
                          </div>
                        )}
                        {isPreorder &&
                          (preorderCart.length > 0 || step === resultStep) && (
                            <>
                              <div className="booking-checkout-cost-line">
                                <span>Preorder subtotal</span>
                                <strong>₹{preorderSubtotal.toFixed(2)}</strong>
                              </div>
                              {offerPreview?.valid && (
                                <div className="booking-checkout-cost-line">
                                  <span>Food order discount · {offerCode}</span>
                                  <strong>
                                    −₹
                                    {Number(
                                      offerPreview.discount_amount,
                                    ).toFixed(2)}
                                  </strong>
                                </div>
                              )}
                              <div className="booking-checkout-cost-line">
                                <span>
                                  Food tax after discount · GST (
                                  {orderTaxPercent}
                                  %)
                                </span>
                                <strong>₹{preorderTaxAmount.toFixed(2)}</strong>
                              </div>
                              <div className="booking-checkout-cost-line">
                                <span>
                                  Food total including GST ·{" "}
                                  {preorderPaymentMethod === "WALLET"
                                    ? "wallet"
                                    : preorderPaymentMethod === "RAZORPAY"
                                      ? "Razorpay"
                                      : "pay at restaurant"}
                                </span>
                                <strong>
                                  ₹{preorderTotalWithTax.toFixed(2)}
                                </strong>
                              </div>
                            </>
                          )}
                        <div className="booking-checkout-cost-line">
                          <span>Order total · reservation + food</span>
                          <strong>₹{checkoutTotal.toFixed(2)}</strong>
                        </div>
                        {fulfillmentType === "PREORDER" && (
                          <div className="booking-checkout-cost-line">
                            <span>Due at restaurant</span>
                            <strong>₹{dueAtRestaurant.toFixed(2)}</strong>
                          </div>
                        )}
                        <div className="booking-checkout-grand-total">
                          <span>
                            Pay now
                            <small>
                              {dueAtRestaurant > 0
                                ? "Reservation fee only. Your food is payable at the restaurant."
                                : fulfillmentType === "PREORDER"
                                  ? "Reservation fee and preorder food, including GST."
                                  : "Reservation fee only."}
                            </small>
                          </span>
                          <strong>₹{payNow.toFixed(2)}</strong>
                        </div>
                      </div>
                    </section>
                    <div className="booking-checkout-actions">
                      <button
                        type="button"
                        className="booking-back-button"
                        onClick={() => {
                          setError("");
                          if (flexiMode) {
                            setFlexiQuote(null);
                            setStep(isPreorder ? preorderStep : 1);
                          } else {
                            setStep(tableStep);
                          }
                        }}
                      >
                        Back
                      </button>
                    </div>
                  </section>
                )}
                {step === resultStep &&
                  reservation &&
                  (reservationPaymentFailed ? (
                    <section className="booking-result-panel booking-payment-failed-panel">
                      <span className="booking-step-label">
                        PAYMENT NOT COMPLETED
                      </span>
                      <div
                        className="booking-result-icon failed"
                        aria-hidden="true"
                      >
                        ×
                      </div>
                      <h2>
                        {holdWasLost
                          ? "Tables released"
                          : "Reservation cancelled"}
                      </h2>
                      <p>
                        {paymentFailureMessage ||
                          (reservation.status === "EXPIRED"
                            ? "Your table hold expired before payment was completed. Choose your tables again to book."
                            : "Payment failed. Please try again later.")}
                      </p>
                      <div className="booking-payment-note">
                        <strong>
                          {holdWasLost
                            ? "No payment was taken"
                            : paymentWasCancelled
                              ? "Payment cancelled"
                              : "Payment failed"}
                        </strong>
                        <p>
                          No reservation pass was issued. Please try again or
                          choose another payment method.
                        </p>
                      </div>
                      <button
                        type="button"
                        className="booking-primary-action"
                        onClick={() => {
                          setPaymentFailureMessage("");
                          setReservation(null);
                          setSelectedTableIds([]);
                          setError("");
                          setAvailabilityRefreshKey((current) => current + 1);
                          setStep(1);
                        }}
                      >
                        Try again
                      </button>
                      <Link
                        to={`/customer/restaurants/${restaurantId}`}
                        className="booking-back-button"
                      >
                        Back to restaurant
                      </Link>
                    </section>
                  ) : (
                    <section className="booking-result-panel">
                      <span className="booking-step-label">
                        {reservation.status === "CONFIRMED"
                          ? "RESERVATION PASS"
                          : "PAYMENT STATUS"}
                      </span>
                      <div
                        className={`booking-result-icon ${reservation.status === "CONFIRMED" ? "paid" : "pending"}`}
                      >
                        {reservation.status === "CONFIRMED" ? "✓" : "!"}
                      </div>
                      <h2>
                        {reservation.status === "CONFIRMED"
                          ? "Reservation Confirmed"
                          : reservation.status === "PENDING_PAYMENT" &&
                              reservation.hold_active
                            ? "Your tables are on hold"
                            : "Reservation Request Received"}
                      </h2>
                      {reservation.status === "PENDING_PAYMENT" &&
                      reservation.payment_method === "RAZORPAY" &&
                      reservation.payment_status !== "PAID" &&
                      reservation.hold_expires_at ? (
                        <HoldCheckoutPanel
                          reservation={reservation}
                          clockOffsetMs={holdOffsetMs}
                          amountDue={
                            Number(reservation.fee_amount || 0) +
                            (reservation.preorder_payment_method === "RAZORPAY"
                              ? Number(reservation.preorder_total || 0)
                              : 0)
                          }
                          busy={busy}
                          notice={holdNotice}
                          onPay={resumeHeldPayment}
                          onRelease={releaseHeldTables}
                          onExpire={handleHoldExpired}
                        />
                      ) : (
                        <p>
                          {reservation.status === "CONFIRMED"
                            ? "Your reservation fee is paid. Show this QR pass at the restaurant when you arrive. Food orders are handled by the manager at reception."
                            : "Payment is awaiting confirmation. Use Check payment status below, or open your reservation details. Check the status before paying again."}
                        </p>
                      )}
                      {error && reservation.status === "PENDING_PAYMENT" && (
                        <p className="reservation-page-error" role="alert">
                          {error}
                        </p>
                      )}
                      {reservation.status === "CONFIRMED" && (
                        <>
                          <div className="booking-pass-layout">
                            <div className="booking-review-lines">
                              <ReviewLine
                                label="Booking reference"
                                value={reservationCode(reservation)}
                                bold
                              />
                              <ReviewLine
                                label="Date & time"
                                value={`${formatLocalDate(reservation.reservation_date)} · ${shortTime(reservation.start_time)} – ${shortTime(reservation.end_time)}`}
                              />
                              <ReviewLine
                                label="Table"
                                value={
                                  reservation.tables
                                    ?.map(
                                      (table) =>
                                        `${table.floor_name} · ${table.table_number}`,
                                    )
                                    .join(", ") ||
                                  (reservation.allocation_type === "FLEXI"
                                    ? "Flexi Seating · assigned by the restaurant"
                                    : "Pending")
                                }
                              />
                              <ReviewLine
                                label="Guests"
                                value={`${reservation.number_of_guests}`}
                              />
                              <ReviewLine
                                label="Reservation fee"
                                value={`₹${Number(reservation.fee_amount).toFixed(2)}`}
                              />
                              <ReviewLine
                                label="Reservation payment"
                                value={reservationPaymentLabel(reservation)}
                                bold
                              />
                              {reservation.fulfillment_type === "PREORDER" && (
                                <>
                                  <ReviewLine
                                    label="Preorder subtotal"
                                    value={`₹${(Number(reservation.preorder_total || 0) - Number(reservation.preorder_tax_amount || 0) + Number(reservation.preorder_discount || 0)).toFixed(2)}`}
                                  />
                                  <ReviewLine
                                    label={`GST (${Number(reservation.preorder_tax_percent || 0)}%)`}
                                    value={`₹${Number(reservation.preorder_tax_amount || 0).toFixed(2)}`}
                                  />
                                  <ReviewLine
                                    label="Preorder total"
                                    value={`₹${Number(reservation.preorder_total || 0).toFixed(2)}`}
                                  />
                                  <ReviewLine
                                    label="Preorder payment"
                                    value={preorderPaymentLabel(reservation)}
                                    bold
                                  />
                                </>
                              )}
                              {reservation.razorpay_payment_id && (
                                <ReviewLine
                                  label="Payment reference"
                                  value={reservation.razorpay_payment_id}
                                />
                              )}
                            </div>
                            <div className="booking-qr-card">
                              <div className="booking-qr-caption">
                                <BookingReferenceChip
                                  reference={reservationCode(reservation)}
                                />
                              </div>
                              {qrCode ? (
                                <img
                                  src={qrCode}
                                  alt="QR code for this booking"
                                />
                              ) : (
                                <span className="booking-qr-placeholder">
                                  {qrError || "Generating QR…"}
                                </span>
                              )}
                              <small>
                                Show this code or your booking reference at the
                                restaurant.
                              </small>
                              <a
                                className={`booking-download-pass${passDownload ? " ready" : ""}`}
                                href={passDownload || undefined}
                                download={`DineBook-pass-${reservationCode(reservation)}.png`}
                                aria-disabled={!passDownload}
                              >
                                {passDownload
                                  ? "Download reservation pass"
                                  : "Preparing download…"}
                              </a>
                            </div>
                          </div>
                          {qrError && (
                            <p className="reservation-page-error">{qrError}</p>
                          )}
                        </>
                      )}
                      <button
                        type="button"
                        className="booking-back-button"
                        onClick={async () => {
                          try {
                            const latest = await requestJson(
                              `/api/customer/reservations/${reservation.id}`,
                            );
                            setReservation(latest);
                          } catch (reason) {
                            setError(reason.message);
                          }
                        }}
                      >
                        {reservation.status === "CONFIRMED"
                          ? "Refresh reservation status"
                          : "Check payment status"}
                      </button>{" "}
                      <Link
                        to={`/customer/restaurants/${restaurantId}`}
                        className="booking-back-button"
                      >
                        Back to restaurant
                      </Link>
                    </section>
                  ))}
              </section>

              <aside className="booking-summary-column">
                <section className="booking-summary-card">
                  <span className="booking-step-label">
                    {step <= checkoutStep
                      ? `RESERVATION STEP ${step} OF ${checkoutStep}`
                      : "BOOKING STATUS"}
                  </span>
                  <h2>
                    {step === 1
                      ? "Booking Summary"
                      : isPreorder && step === preorderStep
                        ? "Preorder Summary"
                        : step === tableStep
                          ? "Dine-in Details"
                          : step === checkoutStep
                            ? "Checkout Summary"
                            : step === resultStep
                              ? "Reservation Status"
                              : "Reservation Summary"}
                  </h2>
                  <div className="booking-summary-lines">
                    <ReviewLine
                      label="Selected date"
                      value={selectedDateLabel}
                    />
                    <ReviewLine
                      label="Guests"
                      value={`${guests} ${guests === 1 ? "Guest" : "Guests"}`}
                    />
                    <ReviewLine
                      label="Dining period"
                      value={
                        step === resultStep && reservation
                          ? `${displayTime(reservation.start_time)} – ${displayTime(reservation.end_time)}`
                          : `${displayTime(time)}${selectedAvailability.end_time ? ` – ${displayTime(selectedAvailability.end_time)}` : ""}`
                      }
                    />
                    {step >= tableStep && (
                      <ReviewLine
                        label="Selected table"
                        value={
                          selectedTable
                            ? selectedTable.flexi
                              ? "Flexi Seating · assigned by the restaurant"
                              : `Table ${selectedTable.table_number}`
                            : "Choose a table"
                        }
                      />
                    )}
                    <ReviewLine
                      label={
                        step === resultStep &&
                        reservation?.payment_status === "PAID"
                          ? "Reservation fee · Paid"
                          : step < tableStep
                            ? "Table fee from"
                            : "Reservation fee"
                      }
                      value={
                        selectedAvailability.loading && step === 1
                          ? "Checking…"
                          : feeQuote
                            ? `₹${quotedFee.toFixed(2)}`
                            : "Choose tables"
                      }
                    />
                    {campaignDiscount > 0 && (
                      <ReviewLine
                        label={`Offer · ${appliedCampaign.campaign?.title || "Campaign"}`}
                        value={`−₹${campaignDiscount.toFixed(2)}`}
                      />
                    )}
                    {step === resultStep &&
                      Number(reservation?.campaign_discount_amount) > 0 && (
                        <ReviewLine
                          label={`Offer savings · ${reservation.campaign_code || reservation.campaign_title || "Campaign"}`}
                          value={`−₹${Number(reservation.campaign_discount_amount).toFixed(2)} (included)`}
                        />
                      )}
                    {feeQuote && Number(feeQuote.extra_hours) > 0 && (
                      <>
                        <ReviewLine
                          label="Base table fee · first hour"
                          value={`₹${Number(feeQuote.base_fee_amount ?? quotedFee - Number(feeQuote.extra_fee_amount || 0)).toFixed(2)}`}
                        />
                        <ReviewLine
                          label={`Extra time · ${feeQuote.extra_hours} hr × ₹${Number(feeQuote.extra_hour_rate || 0).toFixed(2)}`}
                          value={`₹${Number(feeQuote.extra_fee_amount || 0).toFixed(2)}`}
                        />
                        <p className="booking-summary-footnote">
                          Each started hour after the first is charged at the
                          manager’s table rate.
                        </p>
                      </>
                    )}
                    {isPreorder &&
                      (preorderCart.length > 0 || step === resultStep) && (
                        <>
                          {offerPreview?.valid && (
                            <>
                              <ReviewLine
                                label="Original preorder amount"
                                value={`₹${preorderSubtotal.toFixed(2)}`}
                              />
                              <ReviewLine
                                label={`Offer discount · ${offerPreview.offer.title}`}
                                value={`−₹${Number(offerPreview.discount_amount).toFixed(2)}`}
                              />
                            </>
                          )}
                          <ReviewLine
                            label={`Food tax after discount · GST (${orderTaxPercent}%)`}
                            value={`₹${step === resultStep ? Number(reservation?.preorder_tax_amount || 0).toFixed(2) : preorderTaxAmount.toFixed(2)}`}
                          />
                          <ReviewLine
                            label="Preorder total including GST"
                            value={`₹${step === resultStep ? Number(reservation?.preorder_total || 0).toFixed(2) : preorderTotalWithTax.toFixed(2)}`}
                          />
                        </>
                      )}
                    <ReviewLine
                      label="Order total"
                      value={`₹${summaryCheckoutTotal.toFixed(2)}`}
                      bold
                    />
                    {step >= checkoutStep && (
                      <>
                        {(fulfillmentType === "PREORDER" ||
                          reservation?.fulfillment_type === "PREORDER") && (
                          <ReviewLine
                            label="Due at restaurant"
                            value={`₹${summaryDueAtRestaurant.toFixed(2)}`}
                          />
                        )}
                        <ReviewLine
                          label={
                            step === resultStep ? "Amount paid" : "Pay now"
                          }
                          value={`₹${(step === resultStep ? summaryPaid : payNow).toFixed(2)}`}
                          bold
                        />
                        {step === checkoutStep && dueAtRestaurant > 0 && (
                          <p className="booking-summary-footnote">
                            You are paying only the reservation fee now. Pay for
                            your preorder food at the restaurant.
                          </p>
                        )}
                      </>
                    )}
                  </div>
                  {step === 1 && (
                    <button
                      type="button"
                      className="booking-primary-action"
                      disabled={
                        selectedAvailability.loading ||
                        !selectedAvailability.available
                      }
                      onClick={continueFromVisit}
                    >
                      {selectedAvailability.loading
                        ? "Checking table availability…"
                        : !selectedAvailability.available
                          ? "Continue when available"
                          : isPreorder
                            ? "Continue to preorder"
                            : "Continue to table selection"}
                    </button>
                  )}
                  {isPreorder && step === preorderStep && (
                    <button
                      type="button"
                      className="booking-primary-action"
                      disabled={menuLoading || preorderCart.length === 0}
                      onClick={continueToTables}
                    >
                      {menuLoading
                        ? "Loading menu…"
                        : preorderCart.length === 0
                          ? "Add preorder items to continue"
                          : "Continue to table selection"}
                    </button>
                  )}
                  {step === tableStep && (
                    <button
                      type="button"
                      className="booking-primary-action"
                      disabled={
                        !selectedTable ||
                        (fulfillmentType === "PREORDER" &&
                          preorderCart.length === 0)
                      }
                      onClick={continueFromTable}
                    >
                      Continue to checkout
                    </button>
                  )}
                  {step === checkoutStep && (
                    <button
                      type="button"
                      className="booking-primary-action"
                      disabled={
                        busy ||
                        (walletRequired > 0 &&
                          (walletLoading || walletBalance < walletRequired)) ||
                        (fulfillmentType === "PREORDER" &&
                          preorderCart.length === 0) ||
                        offerBusy
                      }
                      onClick={submitReservation}
                      aria-busy={busy}
                    >
                      {busy ? (
                        <>
                          <span
                            className="db-inline-spinner"
                            aria-hidden="true"
                          />
                          {paymentMethod === "RAZORPAY"
                            ? "Opening secure payment…"
                            : "Confirming with the restaurant…"}
                        </>
                      ) : paymentMethod === "RAZORPAY" ? (
                        `Pay ₹${payNow.toFixed(2)} securely`
                      ) : (
                        `Pay ₹${payNow.toFixed(2)} & confirm`
                      )}
                    </button>
                  )}
                  {step === resultStep && (
                    <Link
                      to={
                        reservation?.id
                          ? `/customer/profile/reservations/${reservation.id}`
                          : "/customer/profile/reservations"
                      }
                      className="booking-primary-action booking-link-action"
                    >
                      View reservation details
                    </Link>
                  )}
                </section>
                <p className="booking-summary-footnote">
                  Choose wallet or securely pay online with Razorpay. Preorder
                  food can be paid now or at the restaurant.
                </p>
                {step === tableStep && !selectedTable && (
                  <p className="ux-action-hint" role="status">
                    {selectedTables.some(
                      (table) => table.status !== "available",
                    )
                      ? "A selected table is no longer available. Clear your selection and choose again."
                      : `Select tables with at least ${guests} seats to continue. You have ${selectedTables.reduce((total, table) => total + table.capacity, 0)} seats selected.`}
                  </p>
                )}
                {step === checkoutStep &&
                  walletRequired > 0 &&
                  !walletLoading &&
                  walletBalance < walletRequired && (
                    <p className="ux-action-hint" role="status">
                      Your wallet needs ₹
                      {(walletRequired - walletBalance).toFixed(2)} more for
                      this payment. Choose Razorpay above or{" "}
                      <Link
                        to="/customer/profile/wallet"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        top up your wallet in a new tab
                      </Link>
                      .
                    </p>
                  )}
                {error && step > 1 && (
                  <p className="reservation-page-error" role="alert">
                    {error}
                  </p>
                )}
              </aside>
            </div>
          </>
        )}
      </main>
      <LandingFooter />
    </div>
  );
}

function ReviewLine({ label, value, bold = false }) {
  return (
    <div className={bold ? "booking-review-line bold" : "booking-review-line"}>
      <span>{label}</span>
      <strong>{value}</strong>
    </div>
  );
}
