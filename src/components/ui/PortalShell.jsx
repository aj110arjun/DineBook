/**
 * Shared portal shell for the admin, manager and chef portals: page title, breadcrumb and
 * transitions.
 */

import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  useState,
} from "react";
import { Outlet, useLocation, useOutletContext } from "react-router-dom";
import PageTransition from "./PageTransition.jsx";
import PortalBreadcrumb from "../PortalBreadcrumb.jsx";
import { breadcrumbsFor } from "../../lib/routeMetadata.js";

const ShellContext = createContext(null);
/** Return the portal shell context used by pages to register their title and breadcrumb. */
export function usePortalShell() {
  return useContext(ShellContext);
}

// Existing page wrappers keep their API; the actual frame lives at the route level.
export function PortalPage({
  title,
  breadcrumbLabel,
  hideHeader,
  hideBreadcrumb,
  children,
}) {
  const shell = usePortalShell();
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    shell.setPage({
      pathname,
      title,
      breadcrumbLabel,
      hideHeader,
      hideBreadcrumb,
    });
  }, [
    shell.setPage,
    pathname,
    title,
    breadcrumbLabel,
    hideHeader,
    hideBreadcrumb,
  ]);
  return children;
}

/**
 * Layout route that wraps a portal `Frame` around the active page with breadcrumb and transitions.
 */
export default function PortalShell({ Frame }) {
  const { pathname } = useLocation();
  const outlet = useOutletContext();
  const [page, setPage] = useState(null);
  const context = useMemo(() => ({ setPage }), []);
  const current = page?.pathname === pathname ? page : null;
  const crumbs = breadcrumbsFor(pathname, current?.breadcrumbLabel);
  return (
    <Frame
      title={current?.title || crumbs.at(-1)?.label || "Dashboard"}
      hideHeader={current?.hideHeader}
    >
      <ShellContext.Provider value={context}>
        <PageTransition>
          {!current?.hideBreadcrumb && (
            <PortalBreadcrumb entityLabel={current?.breadcrumbLabel} />
          )}
          <Outlet context={outlet} />
        </PageTransition>
      </ShellContext.Provider>
    </Frame>
  );
}
