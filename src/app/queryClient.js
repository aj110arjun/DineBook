/** Shared TanStack Query client and its retry policy. Plain JS so Node tests can import it. */

import { QueryClient } from "@tanstack/react-query";

/** Client errors (4xx) are deterministic, so only transient failures retry. */
export function shouldRetry(failureCount, error) {
  if (error?.status >= 400 && error?.status < 500) return false;
  return failureCount < 2;
}

/** Create a QueryClient with DineBook's defaults (retry policy, stale times, focus refetch). */
export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        retry: shouldRetry,
        refetchOnWindowFocus: false,
        refetchOnReconnect: true,
      },
      mutations: { retry: false },
    },
  });
}

// Deliberately shared: authentication helpers clear this client after logout so
// a later account cannot render data cached for the previous cookie session.
export const queryClient = createQueryClient();
