/** TanStack Query key factory shared by every data hook. */

/** Query keys grouped by resource. */
export const queryKeys = {
  restaurants: {
    all: ["restaurants"],
    list: (filters = {}) => ["restaurants", "list", filters],
    detail: (id) => ["restaurants", "detail", id],
    menu: (id, filters = {}) => ["restaurants", "detail", id, "menu", filters],
  },
  reservations: {
    all: ["reservations"],
    list: (filters = {}) => ["reservations", "list", filters],
    detail: (id) => ["reservations", "detail", id],
  },
  orders: {
    all: ["orders"],
    list: (filters = {}) => ["orders", "list", filters],
    detail: (id) => ["orders", "detail", id],
  },
  customer: { profile: ["customer", "profile"] },
  campaigns: {
    all: ["campaigns"],
    list: (filters = {}) => ["campaigns", "list", filters],
    managed: (scope, filters = {}) => ["campaigns", "managed", scope, filters],
  },
  reviews: {
    all: ["reviews"],
    restaurant: (id, filters = {}) => ["reviews", "restaurant", id, filters],
  },
  notifications: {
    all: ["notifications"],
    list: (filters = {}) => ["notifications", "list", filters],
    unread: ["notifications", "unread"],
  },
  // Single source for dashboard keys; feature APIs (`features/*/api`) wrap these.
  dashboards: {
    all: (portal) => ["dashboard", portal],
    admin: (resource, filters = {}) => [
      "dashboard",
      "admin",
      resource,
      filters,
    ],
    manager: (filters = {}) => ["dashboard", "manager", filters],
    chef: (filters = {}) => ["dashboard", "chef", filters],
  },
};
