import { NextResponse, type NextRequest } from "next/server"

/** Та сама назва, що й Jwt:CookieName у бекенді. */
const AUTH_COOKIE = "plastchim_auth"

/**
 * Без cookie сесії — одразу на сторінку входу (без мигання порожньої сторінки).
 * Справжня перевірка токена — на бекенді; простроченим токеном займається AuthGate.
 */
export function proxy(request: NextRequest) {
  if (request.cookies.has(AUTH_COOKIE)) return NextResponse.next()

  const url = request.nextUrl.clone()
  const next = request.nextUrl.pathname + request.nextUrl.search
  url.pathname = "/login"
  url.search = next === "/" ? "" : `?next=${encodeURIComponent(next)}`
  return NextResponse.redirect(url)
}

export const config = {
  matcher: [
    // Усе, крім входу, проксі на бекенд (/api, /hubs) і статики.
    "/((?!login|api|hubs|_next/static|_next/image|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|ico|webp)$).*)",
  ],
}
