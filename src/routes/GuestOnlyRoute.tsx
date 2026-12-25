import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { resolvePostAuthDestination } from '@/lib/authRedirect';
import { useAuthStore } from '@/store/useAuthStore';

/**
 * Guest-only boundary for the sign-in and registration screens.
 * A visitor with an active demonstration session is sent to the Overview workspace,
 * or to the protected page they originally requested before being redirected to sign in.
 */
export default function GuestOnlyRoute() {
  const session = useAuthStore((state) => state.session);
  const location = useLocation();

  if (session) {
    const destination = resolvePostAuthDestination(
      (location.state as { from?: unknown } | null)?.from,
    );
    return <Navigate to={destination} replace />;
  }

  return <Outlet />;
}
