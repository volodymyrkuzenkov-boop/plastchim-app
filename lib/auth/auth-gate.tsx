"use client"

import { useEffect, type ReactNode } from "react"
import { useRouter } from "next/navigation"

import { auth, useAuth } from "./session"

/**
 * Пускає на сторінки порталу лише після входу.
 * proxy.ts уже відправляє на /login, якщо cookie немає взагалі;
 * тут — випадок, коли cookie є, але токен прострочений або недійсний.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const status = useAuth((s) => s.status)
  const router = useRouter()

  useEffect(() => {
    if (useAuth.getState().status === "loading") void auth.load()
  }, [])

  useEffect(() => {
    if (status !== "anonymous") return
    // URL читаємо в ефекті, а не через usePathname(): інакше сторінки не пререндеряться (cacheComponents).
    const next = window.location.pathname + window.location.search
    router.replace(next === "/" ? "/login" : `/login?next=${encodeURIComponent(next)}`)
  }, [status, router])

  if (status !== "authenticated") return null
  return children
}
