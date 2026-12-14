import { baseApi } from '@/app/api';

export type UserRole = 'FREELANCER' | 'EMPLOYER' | 'ADMIN';

export interface User {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null; // Cloudinary URL (D-014)
  role: UserRole;
  status: 'ACTIVE' | 'SUSPENDED';
  createdAt: string;
  // Created empty at signup. Only the one for the user's role is set (admins have none).
  freelancerProfile: FreelancerProfile | null;
  employerProfile: EmployerProfile | null;
}

export interface FreelancerProfile {
  bio: string;
  skills: string[];
  portfolioLinks: string[];
  location: string;
  // Set only by Stripe (D-015), never by the profile form.
  stripeAccountId: string | null; // null = Stripe not connected yet
  payoutsReady: boolean;
}

export interface EmployerProfile {
  companyName: string | null;
  bio: string;
  location: string;
}

export interface FreelancerProfileRequest extends Omit<
  FreelancerProfile,
  'stripeAccountId' | 'payoutsReady'
> {
  avatarUrl: string | null;
}

export interface EmployerProfileRequest extends Omit<EmployerProfile, 'companyName'> {
  avatarUrl: string | null;
  companyName: string;
}

export interface AuthResponse {
  accessToken: string;
  user: User;
}

export interface SignupRequest {
  fullName: string;
  email: string;
  password: string;
  role: Exclude<UserRole, 'ADMIN'>;
}

export type LoginRequest = Pick<SignupRequest, 'email' | 'password'>;

/** After a save that returns the user, put it into the "me" cache (no refetch needed). */
export async function saveUserToCache(
  dispatch: (action: unknown) => unknown,
  queryFulfilled: Promise<{ data: User }>,
) {
  try {
    const { data: user } = await queryFulfilled;
    dispatch(authApi.util.upsertQueryData('getMe', undefined, user));
  } catch {
    // The save failed: the form shows the error, and the cache stays as it was.
  }
}

export const authApi = baseApi.injectEndpoints({
  endpoints: (build) => ({
    signup: build.mutation<AuthResponse, SignupRequest>({
      query: (data) => ({ url: '/auth/signup', method: 'POST', data }),
    }),
    login: build.mutation<AuthResponse, LoginRequest>({
      query: (data) => ({ url: '/auth/login', method: 'POST', data }),
    }),
    getMe: build.query<User, void>({
      query: () => ({ url: '/auth/me' }),
      transformResponse: (response: { user: User }) => response.user,
      providesTags: ['Me'],
    }),
    // Saving returns the updated user, which replaces the cached "me" (header avatar too).
    updateFreelancerProfile: build.mutation<User, FreelancerProfileRequest>({
      query: (data) => ({ url: '/auth/me/freelancer-profile', method: 'PUT', data }),
      transformResponse: (response: { user: User }) => response.user,
      onQueryStarted: (_request, { dispatch, queryFulfilled }) =>
        saveUserToCache(dispatch, queryFulfilled),
    }),
    updateEmployerProfile: build.mutation<User, EmployerProfileRequest>({
      query: (data) => ({ url: '/auth/me/employer-profile', method: 'PUT', data }),
      transformResponse: (response: { user: User }) => response.user,
      onQueryStarted: (_request, { dispatch, queryFulfilled }) =>
        saveUserToCache(dispatch, queryFulfilled),
    }),
  }),
});

export const {
  useSignupMutation,
  useLoginMutation,
  useGetMeQuery,
  useUpdateFreelancerProfileMutation,
  useUpdateEmployerProfileMutation,
} = authApi;
