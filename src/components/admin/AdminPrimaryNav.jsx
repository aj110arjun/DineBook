/** Admin sidebar navigation links. */

import {
  ScanSearch,
  FileText,
  LayoutDashboard,
  Megaphone,
  Settings,
  SlidersHorizontal,
  Store,
  WalletCards,
  UserRound,
} from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import NavGlide from "../motion/NavGlide.jsx";

const groups = [
  {
    label: "Overview",
    items: [
      { label: "Dashboard", icon: LayoutDashboard, path: "/admin/dashboard" },
    ],
  },
  {
    label: "Manage DineBook",
    items: [
      { label: "Restaurants", icon: Store, path: "/admin/restaurants" },
      {
        label: "Restaurant requests",
        icon: SlidersHorizontal,
        path: "/admin/requests",
      },
      { label: "Reviews & reports", icon: FileText, path: "/admin/reviews" },
      { label: "Campaigns", icon: Megaphone, path: "/admin/campaigns" },
    ],
  },
  {
    label: "Money",
    items: [
      { label: "Transactions", icon: FileText, path: "/admin/transactions" },
      { label: "Booking lookup", icon: ScanSearch, path: "/admin/bookings" },
      { label: "Revenue & wallet", icon: WalletCards, path: "/admin/revenue" },
    ],
  },
  {
    label: "Account",
    items: [
      { label: "Profile", icon: UserRound, path: "/admin/profile" },
      { label: "Settings", icon: Settings, path: "/admin/settings" },
    ],
  },
];

/** Render the admin navigation with the current section highlighted. */
export default function AdminPrimaryNav({ onNavigate }) {
  const { pathname } = useLocation();

  return (
    <nav className="admin-nav" aria-label="Administrator navigation">
      <NavGlide activeKey={pathname} />
      {groups.map((group) => (
        <div className="admin-nav-group" key={group.label}>
          <h2 className="admin-nav-group-title">{group.label}</h2>
          {group.items.map(({ label, icon: Icon, path }) => {
            const active = pathname === path || pathname.startsWith(`${path}/`);
            return (
              <Link
                key={path}
                to={path}
                className={`admin-nav-item ${active ? "active" : ""}`}
                aria-current={active ? "page" : undefined}
                onClick={onNavigate}
              >
                <Icon size={16} />
                <span>{label}</span>
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}
