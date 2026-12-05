/** TanStack Query hook for the manager dashboard, refreshed by realtime events. */

import { useCallback, useEffect, useRef } from "react";
import { useQuery } from "@tanstack/react-query";
import { useRealtimeEvents } from "../lib/useRealtimeEvents.js";
import {
  getManagerDashboard,
  managerDashboardKeys,
} from "../features/manager/api/managerDashboardApi.js";

/** Load the manager dashboard and refetch it when restaurant events arrive. */
export default function useManagerDashboard(params, valid = true) {
  const query = useQuery({
    queryKey: managerDashboardKeys.detail(params),
    queryFn: ({ signal }) => getManagerDashboard(params, { signal }),
    enabled: valid,
  });
  const { refetch } = query;
  const timer = useRef(null);
  const queueRefresh = useCallback(() => {
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      if (document.visibilityState === "visible") refetch();
    }, 600);
  }, [refetch]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useRealtimeEvents({
    enabled: valid,
    onReady: () => {},
    onReconnect: queueRefresh,
    onEvent: (event) => {
      if (
        [
          "order.status_changed",
          "booking.updated",
          "payment.status_changed",
        ].includes(event.event_type)
      )
        queueRefresh();
    },
  });
  return {
    data: query.data ?? null,
    loading: query.isLoading,
    error: query.error?.message || "",
    refresh: query.refetch,
  };
}
