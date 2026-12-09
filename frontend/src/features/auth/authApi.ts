import { baseApi } from '@/app/api';

export type UserRole = 'FREELANCER' | 'EMPLOYER' | 'ADMIN';

export interface User {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  status: 'ACTIVE' | 'SUSPENDED';
  createdAt: string;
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
  }),
});

export const { useSignupMutation, useLoginMutation, useGetMeQuery } = authApi;
