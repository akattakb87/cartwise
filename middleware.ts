import { NextResponse, type NextRequest } from 'next/server';

// Basic auth for /admin. Any username; password = ADMIN_PASSWORD.
export function middleware(req: NextRequest) {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return new NextResponse('Admin is disabled: set ADMIN_PASSWORD.', { status: 503 });
  const header = req.headers.get('authorization') ?? '';
  if (header.startsWith('Basic ')) {
    const decoded = atob(header.slice(6));
    const given = decoded.slice(decoded.indexOf(':') + 1);
    if (given.length === password.length && timingSafeEqual(given, password)) return NextResponse.next();
  }
  return new NextResponse('Authentication required', {
    status: 401, headers: { 'WWW-Authenticate': 'Basic realm="CartWise admin"' },
  });
}

function timingSafeEqual(a: string, b: string) {
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

export const config = { matcher: ['/admin', '/admin/:path*'] };
