import { baseApi } from '@/app/api';
import { saveUserToCache, type User } from '@/features/auth/authApi';

/** One payout on the Payouts page: one row per contract with a payout try (D-020). */
export interface Payout {
  contractId: string;
  jobTitle: string;
  amountCents: number; // price − fee
  status: 'PAID' | 'ON_HOLD';
  date: string; // when it was paid, or the latest failed try
}

/** The freelancer's Stripe connection (D-015) and their payouts list (D-020). */
export const payoutsApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    // A one-time link to Stripe's onboarding pages (a new one on every click).
    startStripeOnboarding: build.mutation<string, void>({
      query: () => ({ url: '/stripe/onboarding-link', method: 'POST' }),
      transformResponse: (response: { url: string }) => response.url,
    }),
    // The backend asks Stripe for the real status; the returned user replaces the cached "me".
    refreshPayoutsStatus: build.mutation<User, void>({
      query: () => ({ url: '/stripe/refresh-status', method: 'POST' }),
      transformResponse: (response: { user: User }) => response.user,
      onQueryStarted: (_request, { dispatch, queryFulfilled }) =>
        saveUserToCache(dispatch, queryFulfilled),
    }),
    getMyPayouts: build.query<Payout[], void>({
      query: () => ({ url: '/stripe/payouts' }),
      transformResponse: (response: { payouts: Payout[] }) => response.payouts,
      providesTags: ['Payout'],
    }),
  }),
});

export const {
  useStartStripeOnboardingMutation,
  useRefreshPayoutsStatusMutation,
  useGetMyPayoutsQuery,
} = payoutsApi;
