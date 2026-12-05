/** Customer campaigns API: query keys, listing and server-side fee quotes. */

import { requestJson } from "../../../lib/authApi.js";
import { estimateClockOffset } from "../../../lib/campaignCountdown.js";
import {
  campaignQuotePath,
  campaignQuotePayload,
  publicCampaignsPath,
} from "../../../lib/campaignRequests.js";
import { queryKeys } from "../../../services/queryKeys.js";

/** Query keys for customer campaigns. */
export const campaignKeys = {
  all: queryKeys.campaigns.all,
  list: (filters = {}) => queryKeys.campaigns.list(filters),
};

/**
 * Live and upcoming campaigns plus `clockOffsetMs` (server clock − device
 * clock) measured on this very request, so countdowns never trust the device clock.
 */
export async function getCampaigns(
  filters = {},
  { signal, now = () => Date.now() } = {},
) {
  const requestStartedAt = now();
  const data = await requestJson(publicCampaignsPath(filters), {
    signal,
    fallbackMessage: "Offers could not be loaded right now.",
  });
  const responseReceivedAt = now();
  return {
    items: Array.isArray(data?.items) ? data.items : [],
    total: Number(data?.total || 0),
    serverTime: data?.server_time ?? null,
    clockOffsetMs: estimateClockOffset({
      serverTime: data?.server_time,
      requestStartedAt,
      responseReceivedAt,
    }),
  };
}

/** Ask the server to price the reservation fee for a selection, including any campaign discount. */
export function quoteCampaign(selection, { signal } = {}) {
  return requestJson(campaignQuotePath(), {
    method: "POST",
    body: campaignQuotePayload(selection),
    signal,
    fallbackMessage: "This offer could not be checked. Please try again.",
  });
}
