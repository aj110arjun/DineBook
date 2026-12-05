/** Per-user cache of the customer's recent reservations kept in `localStorage`. */

const storageKey = (email) =>
  `dinebook-reservations:${String(email || "guest").toLowerCase()}`;

/**
 * Return the reservations saved for the given email, or an empty list if storage is unavailable or
 * invalid.
 */
export function getSavedReservations(email) {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey(email)) || "[]");
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

/** Save or replace a reservation in the given user's local reservation cache. */
export function saveReservation(email, reservation) {
  if (!reservation?.id) return;
  const current = getSavedReservations(email).filter(
    (item) => item.id !== reservation.id,
  );
  localStorage.setItem(
    storageKey(email),
    JSON.stringify([reservation, ...current]),
  );
}
