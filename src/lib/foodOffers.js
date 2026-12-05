/** Coupon helpers for menu items and cart pricing. */

import { parseTimestamp } from "./localDate.js";

/** Return true when the offer is a coupon. */
export const isCoupon = (offer) => offer?.application_mode === "COUPON";
/** Return true when the offer is active and within its validity window. */
export function isCurrentOffer(offer, now = Date.now()) {
  return (
    offer.status === "ACTIVE" &&
    offer.is_active !== false &&
    (!offer.starts_at || parseTimestamp(offer.starts_at).getTime() <= now) &&
    (!offer.ends_at || parseTimestamp(offer.ends_at).getTime() >= now) &&
    (offer.remaining_uses == null || offer.remaining_uses > 0) &&
    (offer.customer_remaining_uses == null || offer.customer_remaining_uses > 0)
  );
}
/** Return the current offers that apply to a dish, its category or the whole restaurant. */
export function offersForFood(offers, food, categoryId = food.category_id) {
  return offers.filter(
    (offer) =>
      isCurrentOffer(offer) &&
      (offer.applicability === "RESTAURANT" ||
        (offer.applicability === "ITEMS" &&
          (offer.eligible_food_ids || []).includes(food.id)) ||
        (offer.applicability === "CATEGORIES" &&
          (offer.eligible_category_ids || []).includes(categoryId))),
  );
}
/** Format an offer's saving (percentage or fixed amount). */
export const offerSavingLabel = (offer) =>
  offer.discount_type === "PERCENTAGE"
    ? `${Number(offer.discount_percent)}% off`
    : `₹${Number(offer.discount_percent).toFixed(2)} off`;

/** Return the coupons to display on a dish card. */
export function displayOffersForFood(
  offers,
  food,
  categoryId = food.category_id,
) {
  return offersForFood(offers, food, categoryId).filter(isCoupon);
}

/** Return the ids of offers applied in a cart quote. */
export function appliedOfferIds(result) {
  if (!result?.valid) return [];
  return result.applied_offers?.length
    ? result.applied_offers.map((offer) => offer.id)
    : [result.offer?.id].filter(Boolean);
}

/** Return the label for the coupon applied in a cart quote. */
export function appliedOfferLabel(result) {
  return result?.applied_offers?.[0]?.title || result?.offer?.title || "Coupon";
}
