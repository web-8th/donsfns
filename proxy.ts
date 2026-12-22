import { type NextRequest, NextResponse } from 'next/server';
import { updateSession } from '@/utils/supabase/proxy';
import { AUTH_ENABLED } from '@/config/auth';

export async function proxy(request: NextRequest) {
  const pathname = request.nextUrl.pathname;

  // Admin API uses the secret key, so it must never answer anonymous requests.
  if (pathname.startsWith('/api/invoicing')) {
    const { user, supabaseResponse } = await updateSession(request);
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    return supabaseResponse;
  }

  // Same for the admin pages. Without this they render before the layout's redirect
  // and the redirect's body carries the data. /quote/[token] stays public: customers
  // sign there without an account.
  if (pathname === '/invoicing' || pathname.startsWith('/invoicing/')) {
    const { user, supabaseResponse } = await updateSession(request);
    if (!user) return NextResponse.redirect(new URL('/', request.url));
    return supabaseResponse;
  }

  if (!AUTH_ENABLED) {
    return NextResponse.next();
  }

  const { user, supabaseResponse } = await updateSession(request);

  const protectedRoutes = ['/admin'];
  const authRoutes = ['/login'];

  if (!user && protectedRoutes.some((route) => pathname.startsWith(route))) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    return NextResponse.redirect(url);
  }

  if (user && authRoutes.some((route) => pathname.startsWith(route))) {
    const url = request.nextUrl.clone();
    url.pathname = '/admin';
    return NextResponse.redirect(url);
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    // Listed on their own so the file-extension exclusion below can't skip them
    // (/api/invoicing/invoices/x.png)
    '/invoicing/:path*',
    '/api/invoicing/:path*',
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - favicon.ico (favicon file)
     * - public folder
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
