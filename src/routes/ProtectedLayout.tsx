import { Navigate, useLocation } from 'react-router-dom';
import { AppShell } from '@/layouts/AppShell';
import { useAuthStore } from '@/store/useAuthStore';

/**
 * Route boundary for dashboard screens.
 * Checks the frontend-only demonstration session. Visitors without a session are sent to
 * `/login`, and the requested path is remembered so sign-in can return to it.
 */
export default function ProtectedLayout() {
  const session = useAuthStore((state) => state.session);
  const location = useLocation();

  if (!session) {
    const from = `${location.pathname}${location.search}`;
    return <Navigate to="/login" replace state={{ from }} />;
  }

  return <AppShell />;
}
