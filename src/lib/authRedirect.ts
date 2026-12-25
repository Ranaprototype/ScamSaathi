/** Auth screens never bounce a freshly signed-in visitor back to another auth screen. */
function isAuthPath(pathname: string): boolean {
  return ['/login', '/register', '/forgot-password', '/reset-password', '/verify-email'].some(
    (authPath) => pathname === authPath || pathname.startsWith(`${authPath}/`),
  );
}

/**
 * Resolves where a visitor should land after signing in.
 * Uses the protected path remembered by `ProtectedLayout` when it is a safe internal
 * dashboard path; otherwise falls back to the Overview workspace.
 */
export function resolvePostAuthDestination(from: unknown): string {
  if (typeof from === 'string' && from.startsWith('/') && !from.startsWith('//')) {
    const pathname = from.split(/[?#]/, 1)[0];
    if (!isAuthPath(pathname)) return from;
  }
  return '/overview';
}
