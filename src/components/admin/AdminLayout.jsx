/** Admin portal frame: sidebar navigation, header and sign-out. */

import PageTransition from "../ui/PageTransition.jsx";
import { PortalPage, usePortalShell } from "../ui/PortalShell.jsx";
import useNavigationDisclosure from "../../hooks/useNavigationDisclosure.js";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import PortalBreadcrumb from "../PortalBreadcrumb.jsx";
import AdminPrimaryNav from "./AdminPrimaryNav.jsx";
import { requestJson } from "../../lib/authApi.js";
import { LogOut, Menu, X } from "lucide-react";
import NotificationBell from "../notifications/NotificationBell.jsx";
import { useAdminSession } from "./AdminSessionContext.jsx";

/** Render the admin sidebar, header and page content. */
export function AdminFrame({ children, title = "Dashboard" }) {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { admin } = useAdminSession();
  const [failedAvatar, setFailedAvatar] = useState(null);

  const initials =
    admin.name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase() || "AD";
  useNavigationDisclosure(
    sidebarOpen,
    () => setSidebarOpen(false),
    "admin-primary-nav",
  );

  async function handleLogout() {
    try {
      await requestJson("/api/auth/admin/logout", {
        method: "POST",
        fallbackMessage: "Unable to sign out.",
      });
    } finally {
      navigate("/admin/login", { replace: true });
    }
  }

  return (
    <main className="admin-dashboard db-portal-shell">
      {sidebarOpen && (
        <button
          className="admin-sidebar-scrim"
          type="button"
          aria-label="Close navigation"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <aside className={`admin-sidebar${sidebarOpen ? " is-open" : ""}`}>
        <div className="admin-sidebar-brand">
          <div className="admin-brand-mark">
            <UtensilsIcon />
          </div>

          <div>
            <strong>DineBook</strong>
            <span>PLATFORM ADMIN</span>
          </div>
        </div>

        <div id="admin-primary-nav">
          <AdminPrimaryNav onNavigate={() => setSidebarOpen(false)} />
          <button
            type="button"
            className="admin-nav-item"
            onClick={handleLogout}
          >
            <LogOut size={16} />
            <span>Logout</span>
          </button>
        </div>

        <div className="admin-sidebar-user">
          <div className="admin-avatar" aria-hidden="true">
            {admin.avatar_url && failedAvatar !== admin.avatar_url ? (
              <img
                src={admin.avatar_url}
                alt=""
                onError={() => setFailedAvatar(admin.avatar_url)}
              />
            ) : (
              initials
            )}
          </div>

          <div>
            <strong>{admin.name}</strong>
            <span>Admin</span>
          </div>
        </div>
      </aside>

      <section className="admin-dashboard-main db-portal-main">
        <header className="admin-topbar db-portal-topbar">
          <button
            className="admin-mobile-nav-toggle"
            type="button"
            aria-label={sidebarOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={sidebarOpen}
            aria-controls="admin-primary-nav"
            onClick={() => setSidebarOpen((open) => !open)}
          >
            {sidebarOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
          <h1>{title}</h1>

          <div className="admin-topbar-actions">
            <NotificationBell role="admin" />
          </div>
        </header>

        {children}
      </section>
    </main>
  );
}

function UtensilsIcon() {
  return (
    <span className="admin-utensils-icon">
      <span />
      <span />
      <span />
    </span>
  );
}

/** Wrap an admin page in the portal shell, or in a standalone frame outside it. */
export default function AdminLayout(props) {
  const shell = usePortalShell();
  if (shell) return <PortalPage {...props} />;
  return (
    <AdminFrame title={props.title}>
      <PageTransition>
        <PortalBreadcrumb entityLabel={props.breadcrumbLabel} />
        {props.children}
      </PageTransition>
    </AdminFrame>
  );
}
