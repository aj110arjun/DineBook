/** Manager portal frame: sidebar navigation, header, notifications and sign-out. */

import PageTransition from "../ui/PageTransition.jsx";
import { PortalPage, usePortalShell } from "../ui/PortalShell.jsx";
import PortalBreadcrumb from "../PortalBreadcrumb.jsx";
import useNavigationDisclosure from "../../hooks/useNavigationDisclosure.js";
import {
  CalendarDays,
  CircleDollarSign,
  ClipboardList,
  Grid2X2,
  ListOrdered,
  ScanSearch,
  LogOut,
  Megaphone,
  Menu,
  MessageCircle,
  Clock3,
  Settings,
  Table2,
  Tag,
  Utensils,
  Users,
  UserRound,
  X,
} from "lucide-react";
import { useRef, useState } from "react";
import {
  Link,
  useLocation,
  useNavigate,
  useOutletContext,
} from "react-router-dom";
import { requestJson } from "../../lib/authApi.js";
import NotificationBell from "../notifications/NotificationBell.jsx";
import ManagerAiWidget from "./ManagerAiWidget.jsx";
import NavGlide from "../motion/NavGlide.jsx";

const navigationGroups = [
  {
    label: "Today’s work",
    items: [
      { label: "Dashboard", icon: Grid2X2, to: "/manager/dashboard" },
      {
        label: "Reservations",
        icon: CalendarDays,
        to: "/manager/reservations",
      },
      {
        label: "Seating & queue",
        icon: ListOrdered,
        to: "/manager/table-queue",
      },
      {
        label: "Booking lookup",
        icon: ScanSearch,
        to: "/manager/bookings",
      },
      {
        label: "New walk-in order",
        icon: ClipboardList,
        to: "/manager/spot-order",
      },
    ],
  },
  {
    label: "Restaurant setup",
    items: [
      { label: "Opening hours", icon: Clock3, to: "/manager/operating-hours" },
      { label: "Tables & floors", icon: Table2, to: "/manager/tables" },
      { label: "Menu", icon: Utensils, to: "/manager/menu" },
      { label: "Kitchen team", icon: Users, to: "/manager/staff" },
    ],
  },
  {
    label: "Grow your business",
    items: [
      { label: "Coupons", icon: Tag, to: "/manager/coupons" },
      { label: "Campaigns", icon: Megaphone, to: "/manager/campaigns" },
      { label: "Reviews", icon: MessageCircle, to: "/manager/reviews" },
      {
        label: "Revenue & wallet",
        icon: CircleDollarSign,
        to: "/manager/revenue",
      },
      { label: "Payments", icon: ClipboardList, to: "/manager/payments" },
    ],
  },
];

/** Render the manager sidebar, header and page content. */
export function ManagerFrame({
  children,
  title = "Dashboard",
  managerId: providedManagerId,
  hideHeader = false,
}) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const outlet = useOutletContext();
  const managerId = providedManagerId || outlet?.managerId;
  const menuButton = useRef(null);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  useNavigationDisclosure(
    sidebarOpen,
    () => setSidebarOpen(false),
    "manager-primary-nav",
  );

  async function handleLogout() {
    try {
      await requestJson("/api/auth/manager/logout", { method: "POST" });
    } finally {
      navigate("/manager/login", { replace: true });
    }
  }

  return (
    <main className="manager-dashboard db-portal-shell">
      {sidebarOpen && (
        <button
          className="manager-sidebar-overlay"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close navigation"
        />
      )}
      <aside className={`manager-sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="manager-sidebar-brand">
          <div className="manager-brand-mark">
            <Utensils size={16} />
          </div>
          <span>DineBook</span>
          <button
            className="manager-mobile-close"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close menu"
          >
            <X size={19} />
          </button>
        </div>
        <div className="manager-restaurant-card">
          <strong>Restaurant</strong>
          <span>Owner Console</span>
        </div>
        <nav
          id="manager-primary-nav"
          className="manager-nav"
          aria-label="Restaurant workspace"
        >
          <NavGlide activeKey={pathname} />
          {navigationGroups.map((group) => (
            <div className="manager-nav-group" key={group.label}>
              <h2 className="manager-nav-group-title">{group.label}</h2>
              {group.items.map(({ label, icon: Icon, to }) => {
                const active =
                  to === pathname ||
                  pathname.startsWith(`${to}/`) ||
                  (to === "/manager/tables" &&
                    pathname.startsWith("/manager/floors"));
                return (
                  <Link
                    key={label}
                    to={to}
                    className={`manager-nav-item ${active ? "active" : ""}`}
                    onClick={() => setSidebarOpen(false)}
                    aria-current={active ? "page" : undefined}
                  >
                    <Icon size={16} />
                    <span>{label}</span>
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>
        <div className="manager-sidebar-bottom">
          {managerId && (
            <ManagerAiWidget
              key={managerId}
              userId={managerId}
              onOpen={() => setSidebarOpen(false)}
              returnFocusRef={menuButton}
            />
          )}
          <Link
            to="/manager/profile"
            className={`manager-nav-item ${pathname === "/manager/profile" ? "active" : ""}`}
            aria-current={pathname === "/manager/profile" ? "page" : undefined}
            onClick={() => setSidebarOpen(false)}
          >
            <UserRound size={16} />
            <span>Profile</span>
          </Link>
          <Link
            to="/manager/settings"
            className={`manager-nav-item ${pathname === "/manager/settings" ? "active" : ""}`}
            aria-current={pathname === "/manager/settings" ? "page" : undefined}
            onClick={() => setSidebarOpen(false)}
          >
            <Settings size={16} />
            <span>Settings</span>
          </Link>
          <button
            className="manager-nav-item"
            type="button"
            onClick={handleLogout}
          >
            <LogOut size={16} />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      <section className="manager-dashboard-main db-portal-main">
        {!hideHeader && (
          <header className="manager-topbar db-portal-topbar">
            <div className="manager-topbar-left">
              <button
                ref={menuButton}
                className="manager-menu-button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open menu"
                aria-expanded={sidebarOpen}
                aria-controls="manager-primary-nav"
              >
                <Menu size={21} />
              </button>
              <h1>{title}</h1>
            </div>
            <div className="manager-topbar-right">
              <NotificationBell role="manager" />
            </div>
          </header>
        )}
        {children}
      </section>
    </main>
  );
}

/** Wrap a manager page in the portal shell, or in a standalone frame outside it. */
export default function ManagerLayout(props) {
  const shell = usePortalShell();
  if (shell) return <PortalPage {...props} />;
  return (
    <ManagerFrame title={props.title} hideHeader={props.hideHeader}>
      <PageTransition>
        {!props.hideBreadcrumb && (
          <PortalBreadcrumb entityLabel={props.breadcrumbLabel} />
        )}
        {props.children}
      </PageTransition>
    </ManagerFrame>
  );
}
