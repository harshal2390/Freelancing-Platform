import { Loader2Icon } from 'lucide-react';
import { createBrowserRouter, Link, Navigate, Outlet, useLocation } from 'react-router';
import AppLayout from '@/components/AppLayout';
import { Button } from '@/components/ui/button';
import { useGetMeQuery } from '@/features/auth/authApi';
import AuthLayout from '@/features/auth/AuthLayout';
import { selectIsLoggedIn } from '@/features/auth/authSlice';
import LoginPage from '@/features/auth/LoginPage';
import SignupPage from '@/features/auth/SignupPage';
import DashboardPage from '@/features/dashboard/DashboardPage';
import LandingPage from '@/features/landing/LandingPage';
import { useAppSelector } from './store';

/**
 * Only for logged-in users. Without a token: go to /login (and come back here after).
 * With a token: load the user once before showing the page. If the token is expired,
 * the API answers 401, we log out, and this redirects to /login.
 */
function ProtectedRoute() {
  const isLoggedIn = useAppSelector(selectIsLoggedIn);
  const location = useLocation();
  const { isLoading, isError, refetch } = useGetMeQuery(undefined, { skip: !isLoggedIn });

  if (!isLoggedIn) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  if (isLoading) {
    return (
      <div className="flex min-h-svh items-center justify-center">
        <Loader2Icon className="size-6 animate-spin text-muted-foreground" />
      </div>
    );
  }
  if (isError) {
    return (
      <div className="flex min-h-svh flex-col items-center justify-center gap-3">
        <p className="text-muted-foreground">We couldn’t load your account.</p>
        <Button variant="outline" onClick={() => refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  return <Outlet />;
}

/** Only for logged-out users (login, signup). Logged-in users go to where they were heading. */
function GuestRoute() {
  const isLoggedIn = useAppSelector(selectIsLoggedIn);
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;

  return isLoggedIn ? <Navigate to={from ?? '/dashboard'} replace /> : <Outlet />;
}

function NotFoundPage() {
  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-4 text-center">
      <p className="text-6xl font-semibold text-primary">404</p>
      <p className="text-muted-foreground">This page doesn’t exist.</p>
      <Button asChild>
        <Link to="/">Back to home</Link>
      </Button>
    </div>
  );
}

export const router = createBrowserRouter([
  { path: '/', element: <LandingPage /> },
  {
    element: <GuestRoute />,
    children: [
      {
        element: <AuthLayout />,
        children: [
          { path: '/login', element: <LoginPage /> },
          { path: '/signup', element: <SignupPage /> },
        ],
      },
    ],
  },
  {
    element: <ProtectedRoute />,
    children: [
      { element: <AppLayout />, children: [{ path: '/dashboard', element: <DashboardPage /> }] },
    ],
  },
  { path: '*', element: <NotFoundPage /> },
]);
