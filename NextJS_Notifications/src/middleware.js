import { NextResponse } from 'next/server'

// Edge-compatible JWT decode (no crypto — just base64 decode for routing)
function parseJWT(token) {
  try {
    const base64 = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/')
    return JSON.parse(atob(base64))
  } catch {
    return null
  }
}

export function middleware(request) {
  const { pathname } = request.nextUrl
  const token = request.cookies.get('auth_token')?.value
  const payload = token ? parseJWT(token) : null

  // Clear expired tokens
  if (payload && payload.exp && Date.now() / 1000 > payload.exp) {
    const res = NextResponse.redirect(new URL('/login', request.url))
    res.cookies.delete('auth_token')
    return res
  }

  const isAdmin = payload?.role === 'ADMIN'
  const isApproved = payload?.accountStatus === 'APPROVED'
  const isPending = payload?.accountStatus === 'PENDING' || payload?.accountStatus === 'REJECTED' || payload?.accountStatus === 'SUSPENDED'

  // ── Public pages: login / register ────────────────────────────────────────
  if (pathname === '/login' || pathname === '/register') {
    if (!payload) return NextResponse.next()
    if (isAdmin) return NextResponse.redirect(new URL('/admin', request.url))
    if (isApproved) return NextResponse.redirect(new URL('/chat', request.url))
    return NextResponse.redirect(new URL('/pending', request.url))
  }

  // ── All other pages require auth ───────────────────────────────────────────
  if (!payload) return NextResponse.redirect(new URL('/login', request.url))

  // ── Admin pages ────────────────────────────────────────────────────────────
  if (pathname.startsWith('/admin')) {
    if (!isAdmin) return NextResponse.redirect(new URL('/chat', request.url))
    return NextResponse.next()
  }

  // ── Chat ───────────────────────────────────────────────────────────────────
  if (pathname.startsWith('/chat')) {
    if (isAdmin) return NextResponse.next()
    if (!isApproved) return NextResponse.redirect(new URL('/pending', request.url))
    return NextResponse.next()
  }

  // ── Pending page ───────────────────────────────────────────────────────────
  if (pathname.startsWith('/pending')) {
    if (isAdmin) return NextResponse.redirect(new URL('/admin', request.url))
    if (isApproved) return NextResponse.redirect(new URL('/chat', request.url))
    return NextResponse.next()
  }

  return NextResponse.next()
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|favicon\\.ico).*)'],
}
