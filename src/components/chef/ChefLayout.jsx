/** Chef portal frame: sidebar navigation, header and sign-out. */

import PageTransition from "../ui/PageTransition.jsx";
import { PortalPage, usePortalShell } from "../ui/PortalShell.jsx";
import PortalBreadcrumb from "../PortalBreadcrumb.jsx";
import useNavigationDisclosure from "../../hooks/useNavigationDisclosure.js";
import { useState } from "react";
import {
  Bell,
  Check,
  ChartNoAxesColumn,
  Clock3,
  LayoutDashboard,
  List,
  LogOut,
  Menu,
  Settings,
  UserRound,
  X,
} from "lucide-react";
import {
  Link,
  useLocation,
  useNavigate,
  useOutletContext,
} from "react-router-dom";
import { requestJson } from "../../lib/authApi.js";
import NotificationBell from "../notifications/NotificationBell.jsx";
import NavGlide from "../motion/NavGlide.jsx";

const navigation = [
  { label: "Dashboard", icon: LayoutDashboard, to: "/chef/dashboard" },
  { label: "Kitchen Orders", icon: Bell, to: "/chef/orders" },
  { label: "Menu", icon: List, to: "/chef/menu" },
  { label: "Service Hours", icon: Clock3, to: "/chef/service-hours" },
  { label: "Revenue & Wallet", icon: ChartNoAxesColumn, to: "/chef/revenue" },
  { label: "Profile", icon: UserRound, to: "/chef/profile" },
  { label: "Settings", icon: Settings, to: "/chef/settings" },
];

/** Render the chef sidebar, header and page content. */
export function ChefFrame({ title, children }) {
  const navigate = useNavigate();
  const { hash, pathname } = useLocation();
  const { chef } = useOutletContext();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [failedAvatar, setFailedAvatar] = useState(null);
  useNavigationDisclosure(
    sidebarOpen,
    () => setSidebarOpen(false),
    "chef-primary-nav",
  );
  const avatar =
    chef?.name
      ?.trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "CA";

  async function logout() {
    try {
      await requestJson("/api/auth/chef/logout", { method: "POST" });
    } finally {
      navigate("/chef/login", { replace: true });
    }
  }

  return (
    <main className="chef-dashboard-shell db-portal-shell">
      {sidebarOpen && (
        <button
          className="chef-sidebar-scrim"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close navigation"
        />
      )}
      <aside className={`chef-sidebar ${sidebarOpen ? "is-open" : ""}`}>
        <div className="chef-brand">
          <span className="chef-brand-mark">
            <Check size={20} strokeWidth={3} />
          </span>
          <span>DineBook</span>
          <button
            className="chef-mobile-close"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close menu"
          >
            <X size={20} />
          </button>
        </div>
        <div className="chef-identity-card">
          <div className="chef-avatar-large">
            {chef?.avatar_url && failedAvatar !== chef.avatar_url ? (
              <img
                src={chef.avatar_url}
                alt=""
                onError={() => setFailedAvatar(chef.avatar_url)}
              />
            ) : (
              avatar
            )}
          </div>
          <div className="chef-identity-copy">
            <strong>{chef?.name || "Chef"}</strong>
            <span>{chef?.restaurant_name || "Kitchen Team"}</span>
          </div>
        </div>
        <nav
          id="chef-primary-nav"
          className="chef-sidebar-nav"
          aria-label="Chef portal"
        >
          <NavGlide activeKey={`${pathname}${hash}`} />
          {navigation.map(({ label, icon: Icon, to }) => {
            const active =
              to === `${pathname}${hash}` ||
              (to === "/chef/menu" && pathname.startsWith("/chef/menu/"));
            return (
              <Link
                key={label}
                to={to}
                className={`chef-nav-item ${active ? "active" : ""}`}
                aria-current={active ? "page" : undefined}
                onClick={() => setSidebarOpen(false)}
              >
                <Icon size={18} />
                <span>{label}</span>
              </Link>
            );
          })}
        </nav>
        <button
          type="button"
          className="chef-nav-item chef-logout"
          onClick={logout}
        >
          <LogOut size={18} />
          <span>Sign out</span>
        </button>
      </aside>
      <section className="chef-dashboard-main db-portal-main">
        <header className="chef-topbar db-portal-topbar">
          <button
            type="button"
            className="chef-menu-toggle"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open menu"
            aria-expanded={sidebarOpen}
            aria-controls="chef-primary-nav"
          >
            <Menu size={21} />
          </button>
          <div className="chef-topbar-title">
            <h1>{title}</h1>
            <p>
              {chef?.restaurant_name || "Kitchen Team"}
              <span>•</span>Kitchen workspace
            </p>
          </div>
          <div className="chef-topbar-actions">
            <NotificationBell role="chef" enabled={Boolean(chef)} />
          </div>
        </header>
        <div className="chef-kitchen-content">{children}</div>
      </section>
    </main>
  );
}

/** Wrap a chef page in the portal shell, or in a standalone frame outside it. */
export default function ChefLayout(props) {
  const shell = usePortalShell();
  if (shell) return <PortalPage {...props} />;
  return (
    <ChefFrame title={props.title}>
      <PageTransition>
        <PortalBreadcrumb entityLabel={props.breadcrumbLabel} />
        {props.children}
      </PageTransition>
    </ChefFrame>
  );
}
