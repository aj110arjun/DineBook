import LoadingState from "../../components/ui/LoadingState.jsx";
import { usePageState } from "../../state/usePageState.js";
import { formatLocalDateTime } from "../../lib/localDate.js";
import CustomForm from "../../components/forms/CustomForm.jsx";
import { useCallback, useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import { requestJson } from "../../lib/authApi.js";
import ManagerLayout from "../../components/manager/ManagerLayout.jsx";
import ChefLayout from "../../components/chef/ChefLayout.jsx";
import AdminLayout from "../../components/admin/AdminLayout.jsx";
import { useRealtimeEvents } from "../../lib/useRealtimeEvents.js";
import "../../assets/css/RevenueWalletPage.css";

const money = (amount) =>
  `₹${Number(amount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

function loadRazorpayCheckout() {
  if (window.Razorpay) return Promise.resolve();
  return new Promise((resolve, reject) => {
    let script = document.querySelector("script[data-razorpay-checkout]");
    if (!script) {
      script = document.createElement("script");
      script.src = "https://checkout.razorpay.com/v1/checkout.js";
      script.async = true;
      script.dataset.razorpayCheckout = "true";
      document.body.appendChild(script);
    }
    script.addEventListener("load", resolve, { once: true });
    script.addEventListener("error", reject, { once: true });
  });
}

export function ChefRevenuePage() {
  const [
    { data, wallet, error },
    { data: setData, wallet: setWallet, error: setError },
  ] = usePageState("ChefRevenuePage", () => ({
    data: null,
    wallet: null,
    error: "",
  }));
  const mounted = useRef(false);
  const refreshTimer = useRef(null);
  const refreshInFlight = useRef(null);
  const refreshPending = useRef(false);

  const refresh = useCallback(() => {
    if (!mounted.current) {
      return Promise.resolve();
    }

    // Never run overlapping wallet/revenue refreshes.
    if (refreshInFlight.current) {
      refreshPending.current = true;
      return refreshInFlight.current;
    }

    const run = async () => {
      do {
        refreshPending.current = false;

        const [result, walletResult] = await Promise.all([
          requestJson("/api/chef/revenue"),
          requestJson("/api/chef/wallet"),
        ]);

        if (!mounted.current) return;

        setData(result);
        setWallet(walletResult);
        setError("");

        // Events arriving during a request require at most
        // one pending refresh, rather than one per event.
      } while (mounted.current && refreshPending.current);
    };

    refreshInFlight.current = run().finally(() => {
      refreshInFlight.current = null;
    });

    return refreshInFlight.current;
  }, []);

  const scheduleRefresh = useCallback(() => {
    if (!mounted.current || refreshTimer.current !== null) {
      return;
    }

    // Combine events arriving within this window.
    refreshTimer.current = window.setTimeout(() => {
      refreshTimer.current = null;

      refresh().catch((reason) => {
        if (mounted.current) {
          setError(reason.message);
        }
      });
    }, 400);
  }, [refresh]);

  useEffect(() => {
    mounted.current = true;

    return () => {
      mounted.current = false;
      refreshPending.current = false;

      window.clearTimeout(refreshTimer.current);
      refreshTimer.current = null;
    };
  }, []);

  useRealtimeEvents({
    enabled: true,

    // Initial loading happens after the stream establishes
    // its cursor, preventing a startup snapshot gap.
    onReady: scheduleRefresh,

    onEvent: scheduleRefresh,
    onReconnect: scheduleRefresh,
  });
  return (
    <ChefLayout title="Revenue & Wallet">
      <RevenueContent
        data={data}
        error={error}
        title="Your earnings"
        description="Amounts your manager has transferred to your DineBook wallet."
      />
      {data && (
        <WalletTopUpPanel role="chef" wallet={wallet} onRefresh={refresh} />
      )}
    </ChefLayout>
  );
}

export function ManagerRevenuePage() {
  const [
    { data, wallet, topupAmount, error, notice, walletBusy },
    {
      data: setData,
      wallet: setWallet,
      topupAmount: setTopupAmount,
      error: setError,
      notice: setNotice,
      walletBusy: setWalletBusy,
    },
  ] = usePageState("ManagerRevenuePage", () => ({
    data: null,
    wallet: null,
    topupAmount: "500",
    error: "",
    notice: "",
    walletBusy: false,
  }));
  const refresh = useCallback(async () => {
    const [result, walletResult] = await Promise.all([
      requestJson("/api/manager/revenue"),
      requestJson("/api/manager/wallet"),
    ]);
    setData(result);
    setWallet(walletResult);
  }, []);
  useEffect(() => {
    refresh().catch((reason) => setError(reason.message));
  }, [refresh]);
  useRealtimeEvents({
    enabled: true,
    onEvent: () => refresh().catch(() => {}),
    onReconnect: () => refresh().catch(() => {}),
  });
  async function addWalletMoney(event) {
    event.preventDefault();
    setWalletBusy(true);
    setError("");
    setNotice("");
    try {
      const amount = Number(topupAmount);
      const order = await requestJson("/api/manager/wallet/topups/order", {
        method: "POST",
        body: JSON.stringify({ amount }),
      });
      await loadRazorpayCheckout();
      const checkout = new window.Razorpay({
        key: order.key_id,
        amount: order.amount,
        currency: order.currency,
        name: order.name,
        description: order.description,
        order_id: order.order_id,
        theme: { color: "#641d2c" },
        handler: async (payment) => {
          try {
            await requestJson("/api/manager/wallet/topups/verify", {
              method: "POST",
              body: JSON.stringify(payment),
            });
            await refresh();
            setNotice(`${money(amount)} added to your manager wallet.`);
          } catch (reason) {
            setError(reason.message);
          } finally {
            setWalletBusy(false);
          }
        },
        modal: { ondismiss: () => setWalletBusy(false) },
      });
      checkout.on("payment.failed", async (response) => {
        const payment = response.error?.metadata || {};
        try {
          await requestJson("/api/manager/wallet/topups/failure", {
            method: "POST",
            body: JSON.stringify({
              razorpay_order_id: payment.order_id || order.order_id,
              ...(payment.payment_id
                ? { razorpay_payment_id: payment.payment_id }
                : {}),
            }),
          });
          setError(
            response.error?.description ||
              "Payment failed. No funds were added.",
          );
        } catch (reason) {
          setError(reason.message);
        } finally {
          setWalletBusy(false);
        }
      });
      checkout.open();
    } catch (reason) {
      setError(reason.message);
      setWalletBusy(false);
    }
  }
  async function settleCommission() {
    setWalletBusy(true);
    setError("");
    setNotice("");
    try {
      const result = await requestJson(
        "/api/manager/revenue/commission-payouts",
        { method: "POST" },
      );
      await refresh();
      setNotice(
        `${money(result.amount)} in outstanding commission settled to the admin wallet.`,
      );
    } catch (reason) {
      setError(reason.message);
    } finally {
      setWalletBusy(false);
    }
  }
  return (
    <ManagerLayout title="Revenue & wallets">
      <RevenueContent
        data={data}
        error={error}
        title="Restaurant revenue"
        description="Paid reservations and food orders, with the admin share tracked separately."
      />
      {data && (
        <section className="revenue-card commission-card">
          <div>
            <h2>Admin commission</h2>
            <p>
              {Number(data.commission_percent).toFixed(2)}% of each confirmed
              reservation fee, preorder, and food order is recorded as platform
              commission. Digital purchases settle automatically.
              Pay-at-restaurant commission stays outstanding until you settle it
              from your wallet.
            </p>
          </div>
          <div className="commission-due">
            <span>Transferred after refunds</span>
            <strong>{money(data.admin_commission_paid_out)}</strong>
          </div>
          {Number(data.admin_commission_outstanding) > 0 && (
            <div>
              <p>
                Commission awaiting settlement:{" "}
                {money(data.admin_commission_outstanding)}
              </p>
              <button
                className="wallet-topup-button"
                type="button"
                disabled={walletBusy}
                onClick={settleCommission}
              >
                {walletBusy ? "Please wait…" : "Settle outstanding commission"}
              </button>
            </div>
          )}
          <CommissionActivity data={data} />
        </section>
      )}
      {data && (
        <div className="manager-wallet-workflow">
          <section
            className="revenue-card manager-wallet-section"
            id="manager-wallet"
          >
            <div className="revenue-card-heading">
              <div>
                <h2>Restaurant wallet</h2>
                <p>
                  Customer online payments are recorded here. Add funds with
                  Razorpay when needed for staff payments.
                </p>
              </div>
              <strong className="revenue-wallet-balance">
                {money(wallet?.balance)}
              </strong>
            </div>
            <CustomForm className="revenue-rate-form" onSubmit={addWalletMoney}>
              <label>
                Top-up amount{" "}
                <span>
                  ₹
                  <input
                    type="number"
                    min="100"
                    max="50000"
                    step="0.01"
                    value={topupAmount}
                    onChange={(event) => setTopupAmount(event.target.value)}
                  />
                </span>
              </label>
              <button type="submit" disabled={walletBusy}>
                {walletBusy ? "Processing…" : "Add money with Razorpay"}
              </button>
            </CustomForm>
            {notice && (
              <p className="revenue-notice" role="status">
                {notice}
              </p>
            )}
            <section
              className="revenue-wallet-recent"
              aria-labelledby="wallet-recent-transactions-title"
            >
              <div className="revenue-wallet-transactions-heading">
                <div>
                  <span>WALLET ACTIVITY</span>
                  <h3 id="wallet-recent-transactions-title">
                    Recent transactions
                  </h3>
                </div>
                <Link to="/manager/payments">View transactions</Link>
              </div>
              {wallet?.transactions?.length ? (
                <div className="revenue-wallet-table-wrap">
                  <table className="revenue-wallet-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Transaction</th>
                        <th>Type</th>
                        <th>Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {wallet.transactions.slice(0, 5).map((transaction) => (
                        <tr key={transaction.id}>
                          <td>{formatLocalDateTime(transaction.created_at)}</td>
                          <td>
                            {transaction.description || "Wallet activity"}
                          </td>
                          <td>
                            {String(transaction.type || "—").toLowerCase()}
                          </td>
                          <td
                            className={
                              transaction.amount < 0 ? "is-debit" : "is-credit"
                            }
                          >
                            {transaction.amount < 0 ? "−" : "+"}
                            {money(Math.abs(transaction.amount))}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="revenue-empty">No wallet transactions yet.</p>
              )}
            </section>
          </section>
        </div>
      )}
    </ManagerLayout>
  );
}

export function AdminRevenuePage() {
  const [
    { data, wallet, rate, error, notice, saving },
    {
      data: setData,
      wallet: setWallet,
      rate: setRate,
      error: setError,
      notice: setNotice,
      saving: setSaving,
    },
  ] = usePageState("AdminRevenuePage", () => ({
    data: null,
    wallet: null,
    rate: "10",
    error: "",
    notice: "",
    saving: false,
  }));
  const refresh = useCallback(async () => {
    const [result, walletResult] = await Promise.all([
      requestJson("/api/admin/revenue"),
      requestJson("/api/admin/wallet"),
    ]);
    setData(result);
    setWallet(walletResult);
    setRate(String(result.commission_percent ?? 10));
  }, []);
  useEffect(() => {
    refresh().catch((reason) => setError(reason.message));
  }, [refresh]);
  useRealtimeEvents({
    enabled: true,
    onEvent: () => refresh().catch(() => {}),
    onReconnect: () => refresh().catch(() => {}),
  });
  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const result = await requestJson("/api/admin/revenue/settings", {
        method: "PATCH",
        body: JSON.stringify({ commission_percent: Number(rate) }),
      });
      setRate(String(result.commission_percent));
      setNotice("Commission rate updated.");
      await refresh();
    } catch (reason) {
      setError(reason.message);
    } finally {
      setSaving(false);
    }
  }
  return (
    <AdminLayout title="Revenue & wallets" activePath="/admin/revenue">
      <RevenueContent
        data={data}
        error={error}
        title="Platform revenue"
        description="Commission earned from paid reservations and restaurant orders."
      />
      {data && (
        <section className="revenue-card commission-card">
          <div>
            <h2>Commission activity</h2>
            <p>
              Digital-purchase commission settles automatically.
              Pay-at-restaurant commission remains receivable until the manager
              settles it. Refund reversals are reflected in the net amount.
            </p>
          </div>
          <CommissionActivity data={data} />
        </section>
      )}
      {data && (
        <section className="revenue-card">
          <h2>Platform commission</h2>
          <p>
            Set the percentage for future paid reservations, pre-orders, and
            orders. Recorded commission amounts keep the rate they were
            originally given.
          </p>
          <CustomForm className="revenue-rate-form" onSubmit={save}>
            <label>
              Commission rate{" "}
              <span>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="0.01"
                  value={rate}
                  onChange={(event) => setRate(event.target.value)}
                />{" "}
                %
              </span>
            </label>
            <button type="submit" disabled={saving}>
              {saving ? "Saving…" : "Save rate"}
            </button>
          </CustomForm>
          {notice && (
            <p className="revenue-notice" role="status">
              {notice}
            </p>
          )}
        </section>
      )}
      {data && (
        <WalletTopUpPanel role="admin" wallet={wallet} onRefresh={refresh} />
      )}
    </AdminLayout>
  );
}

function WalletTopUpPanel({ role, wallet, onRefresh }) {
  const [
    { amount, busy, error, notice },
    { amount: setAmount, busy: setBusy, error: setError, notice: setNotice },
  ] = usePageState("WalletTopUpPanel", () => ({
    amount: "500",
    busy: false,
    error: "",
    notice: "",
  }));
  async function addMoney(event) {
    event.preventDefault();
    const numericAmount = Number(amount);
    if (
      !Number.isFinite(numericAmount) ||
      numericAmount < 100 ||
      numericAmount > 50000
    ) {
      setError("Choose an amount between ₹100 and ₹50,000.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    const base = `/api/${role}/wallet/topups`;
    try {
      const order = await requestJson(`${base}/order`, {
        method: "POST",
        body: JSON.stringify({ amount: numericAmount }),
      });
      await loadRazorpayCheckout();
      const checkout = new window.Razorpay({
        key: order.key_id,
        amount: order.amount,
        currency: order.currency,
        name: order.name,
        description: order.description,
        order_id: order.order_id,
        theme: { color: "#641d2c" },
        handler: async (payment) => {
          try {
            const result = await requestJson(`${base}/verify`, {
              method: "POST",
              body: JSON.stringify(payment),
            });
            await onRefresh();
            setNotice(
              `${money(numericAmount)} added to your ${role} wallet. New balance ${money(result.balance)}.`,
            );
          } catch (reason) {
            setError(
              reason.message ||
                "Payment could not be verified. Contact support before retrying.",
            );
          } finally {
            setBusy(false);
          }
        },
        modal: { ondismiss: () => setBusy(false) },
      });
      checkout.on("payment.failed", async (response) => {
        const payment = response.error?.metadata || {};
        try {
          await requestJson(`${base}/failure`, {
            method: "POST",
            body: JSON.stringify({
              razorpay_order_id: payment.order_id || order.order_id,
              ...(payment.payment_id
                ? { razorpay_payment_id: payment.payment_id }
                : {}),
            }),
          });
          await onRefresh();
          setError(
            response.error?.description ||
              "Payment failed. No funds were added.",
          );
        } catch (reason) {
          setError(reason.message);
        } finally {
          setBusy(false);
        }
      });
      checkout.open();
    } catch (reason) {
      setError(reason.message);
      setBusy(false);
    }
  }
  return (
    <section
      className="revenue-card manager-wallet-section"
      aria-labelledby={`${role}-wallet-title`}
    >
      <div className="revenue-card-heading">
        <div>
          <h2 id={`${role}-wallet-title`}>
            {role === "admin" ? "Admin wallet" : "Chef wallet"}
          </h2>
          <p>
            Add funds securely through Razorpay. Wallet activity is recorded
            after the payment is verified.
          </p>
        </div>
        <strong className="revenue-wallet-balance">
          {money(wallet?.balance)}
        </strong>
      </div>
      <CustomForm className="revenue-rate-form" onSubmit={addMoney}>
        <label>
          Top-up amount{" "}
          <span>
            ₹
            <input
              type="number"
              min="100"
              max="50000"
              step="0.01"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
          </span>
        </label>
        <button type="submit" disabled={busy}>
          {busy ? "Processing…" : "Add money with Razorpay"}
        </button>
      </CustomForm>
      {error && (
        <p className="revenue-error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="revenue-notice" role="status">
          {notice}
        </p>
      )}
      <section
        className="revenue-wallet-recent"
        aria-label="Recent wallet transactions"
      >
        <div className="revenue-wallet-transactions-heading">
          <div>
            <span>WALLET ACTIVITY</span>
            <h3>Recent transactions</h3>
          </div>
        </div>
        {wallet?.transactions?.length ? (
          <div className="revenue-wallet-table-wrap">
            <table className="revenue-wallet-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Transaction</th>
                  <th>Type</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
                {wallet.transactions.slice(0, 5).map((transaction) => (
                  <tr key={transaction.id}>
                    <td>{formatLocalDateTime(transaction.created_at)}</td>
                    <td>{transaction.description || "Wallet activity"}</td>
                    <td>{String(transaction.type || "—").toLowerCase()}</td>
                    <td
                      className={
                        transaction.amount < 0 ? "is-debit" : "is-credit"
                      }
                    >
                      {transaction.amount < 0 ? "−" : "+"}
                      {money(Math.abs(transaction.amount))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="revenue-empty">No wallet transactions yet.</p>
        )}
      </section>
    </section>
  );
}

function CommissionActivity({ data }) {
  const payouts = data.commission_payouts || [];
  return (
    <div className="commission-activity">
      <div className="commission-records">
        <h3>
          {data.role === "ADMIN"
            ? "Commission transfer history"
            : "Commission transfers to admin"}
        </h3>
        {payouts.length ? (
          <div className="revenue-wallet-table-wrap">
            <table className="revenue-wallet-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Restaurant manager</th>
                  <th>Transferred</th>
                  <th>Refunded</th>
                  <th>Net amount</th>
                </tr>
              </thead>
              <tbody>
                {payouts.map((row) => (
                  <tr key={row.id}>
                    <td>{formatLocalDateTime(row.created_at)}</td>
                    <td>
                      {data.role === "ADMIN"
                        ? row.manager_name || "Manager"
                        : "You"}
                    </td>
                    <td>{money(row.amount)}</td>
                    <td>{money(row.refunded_amount || 0)}</td>
                    <td className="is-credit">
                      {money(row.net_amount ?? row.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="revenue-empty">No commission transfers yet.</p>
        )}
      </div>
    </div>
  );
}

function RevenueContent({ data, error, title, description }) {
  return (
    <div className="revenue-page">
      <header className="revenue-heading">
        <div>
          <span>WALLET OVERVIEW</span>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
      </header>
      {error && (
        <p className="revenue-error" role="alert">
          {error}
        </p>
      )}
      {!data && !error && (
        <LoadingState variant="dashboard" label="Loading revenue…" />
      )}
      {data && (
        <div className="revenue-stat-grid">
          <article>
            <span>Wallet balance</span>
            <strong>{money(data.balance)}</strong>
            <small>
              {data.role === "ADMIN"
                ? "Available commission balance"
                : data.role === "MANAGER"
                  ? "Available to transfer"
                  : "Transfers received"}
            </small>
          </article>
          {data.role !== "CHEF" && (
            <article>
              <span>Paid revenue this month</span>
              <strong>{money(data.gross_this_month)}</strong>
              <small>Current calendar month</small>
            </article>
          )}
          <article>
            <span>Earned this month</span>
            <strong>{money(data.earned_this_month)}</strong>
            <small>
              {data.role === "ADMIN"
                ? `${Number(data.commission_percent).toFixed(2)}% commission`
                : data.role === "CHEF"
                  ? "Wallet transfers received"
                  : "After platform commission"}
            </small>
          </article>
          <article>
            <span>Earned this year</span>
            <strong>{money(data.earned_this_year)}</strong>
            <small>Current calendar year</small>
          </article>
          {data.role === "MANAGER" && (
            <article>
              <span>Sent to chefs this month</span>
              <strong>{money(data.transferred_to_chefs_this_month)}</strong>
              <small>{data.chefs?.length || 0} active chefs</small>
            </article>
          )}
          {data.role === "ADMIN" && (
            <article>
              <span>Commission this month</span>
              <strong>{money(data.admin_commission_this_month)}</strong>
              <small>After refunded payments</small>
            </article>
          )}
          {data.role === "ADMIN" && (
            <article>
              <span>Commission outstanding</span>
              <strong>{money(data.admin_commission_outstanding)}</strong>
              <small>Awaiting settlement</small>
            </article>
          )}
          {data.role === "ADMIN" && (
            <article>
              <span>Received this month</span>
              <strong>{money(data.admin_received_this_month)}</strong>
              <small>Credited to admin wallet</small>
            </article>
          )}
        </div>
      )}
    </div>
  );
}
