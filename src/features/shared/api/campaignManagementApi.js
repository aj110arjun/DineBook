import { requestJson } from "../../../lib/authApi.js";
import {
  campaignBannerPath,
  managedCampaignPath,
  managedCampaignsPath,
  managementBase,
} from "../../../lib/campaignRequests.js";
import { queryKeys } from "../../../services/queryKeys.js";

export const campaignManagementKeys = {
  all: queryKeys.campaigns.all,
  list: (scope, filters = {}) => queryKeys.campaigns.managed(scope, filters),
};

export function listManagedCampaigns(scope, filters, { signal } = {}) {
  return requestJson(managedCampaignsPath(scope, filters), {
    signal,
    fallbackMessage: "Campaigns could not be loaded. Please try again.",
  });
}

export function saveCampaign(scope, id, payload) {
  return requestJson(
    id ? managedCampaignPath(scope, id) : managementBase(scope),
    {
      method: id ? "PATCH" : "POST",
      body: payload,
      fallbackMessage: "The campaign could not be saved. Please try again.",
    },
  );
}

export function setCampaignActive(scope, id, isActive) {
  return requestJson(managedCampaignPath(scope, id), {
    method: "PATCH",
    body: { is_active: isActive },
    fallbackMessage: "The campaign status could not be changed.",
  });
}

export function deleteCampaign(scope, id) {
  return requestJson(managedCampaignPath(scope, id), {
    method: "DELETE",
    fallbackMessage: "The campaign could not be deleted.",
  });
}

export function uploadCampaignBanner(scope, id, file) {
  const body = new FormData();
  body.append("image", file);
  return requestJson(campaignBannerPath(scope, id), {
    method: "POST",
    body,
    fallbackMessage: "The banner could not be uploaded.",
  });
}

export function removeCampaignBanner(scope, id) {
  return requestJson(campaignBannerPath(scope, id), {
    method: "DELETE",
    fallbackMessage: "The banner could not be removed.",
  });
}

/** Approved restaurants for the admin audience picker (first 100 by name). */
export async function listCampaignRestaurants({ signal } = {}) {
  const result = await requestJson(
    "/api/admin/restaurants?page=1&page_size=100&sort=name&status=APPROVED",
    { signal, fallbackMessage: "Restaurants could not be loaded." },
  );
  return (result?.items || []).map(({ id, name }) => ({ id, name }));
}
