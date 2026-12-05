/** TanStack Query hook for customer campaigns. */

import { useQuery } from "@tanstack/react-query";
import {
  campaignKeys,
  getCampaigns,
} from "../features/customer/api/campaignsApi.js";

/**
 * Customer-facing campaigns. The list is fetched once and the countdown runs
 * client-side; it is re-fetched (re-anchoring the server clock) when the tab
 * regains focus, on reconnect, and every few minutes so newly scheduled or
 * deactivated campaigns appear without a reload. No request is made per second.
 */
export default function useCampaigns(
  { restaurantId, status = "CURRENT", pageSize = 12 } = {},
  { enabled = true } = {},
) {
  const filters = { restaurantId: restaurantId || null, status, pageSize };
  const query = useQuery({
    queryKey: campaignKeys.list(filters),
    queryFn: ({ signal }) => getCampaigns(filters, { signal }),
    enabled,
    staleTime: 60_000,
    refetchOnWindowFocus: true,
    refetchInterval: 5 * 60_000,
    refetchIntervalInBackground: false,
  });
  return {
    campaigns: query.data?.items ?? [],
    clockOffsetMs: query.data?.clockOffsetMs ?? 0,
    loading: query.isPending && enabled,
    error: query.error ?? null,
    refetch: query.refetch,
  };
}
