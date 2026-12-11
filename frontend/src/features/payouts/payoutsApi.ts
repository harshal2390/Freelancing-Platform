import { baseApi } from '@/app/api';
import { saveUserToCache, type User } from '@/features/auth/authApi';

/** The freelancer's Stripe connection (D-015). The payouts list comes in Slice 7. */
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
  }),
});

export const { useStartStripeOnboardingMutation, useRefreshPayoutsStatusMutation } = payoutsApi;
