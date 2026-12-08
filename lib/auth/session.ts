"use client"

import { create } from "zustand"

/** Поточний користувач (з AD через бекенд). */
export type AuthUser = { id: string; name: string; department: string }

type AuthStatus = "loading" | "authenticated" | "anonymous"

type AuthState = {
  user: AuthUser | null
  status: AuthStatus
}

/**
 * Сесія. Сам JWT лежить у HttpOnly-cookie — JavaScript його не бачить;
 * тут лише дані користувача з GET /api/auth/me.
 * Запити йдуть на той самий сайт (/api → бекенд через rewrites у next.config.ts).
 */
export const useAuth = create<AuthState>()(() => ({ user: null, status: "loading" }))

export class LoginError extends Error {}

async function problemText(res: Response, fallback: string) {
  try {
    const body = await res.json()
    return (body?.detail as string) || fallback
  } catch {
    return fallback
  }
}

export const auth = {
  /** Перевірити cookie на сервері. */
  async load() {
    try {
      const res = await fetch("/api/auth/me", { cache: "no-store" })
      if (res.ok) {
        useAuth.setState({ user: (await res.json()) as AuthUser, status: "authenticated" })
        return
      }
    } catch {
      // Бекенд недоступний — як і з простроченим токеном, показуємо вхід.
    }
    useAuth.setState({ user: null, status: "anonymous" })
  },

  async login(login: string, password: string) {
    let res: Response
    try {
      res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ login, password }),
      })
    } catch {
      throw new LoginError("Сервер недоступний. Перевірте підключення до мережі.")
    }
    if (!res.ok) {
      const fallback = res.status === 401 ? "Невірний логін або пароль" : `Помилка сервера (${res.status})`
      throw new LoginError(await problemText(res, fallback))
    }
    const body = (await res.json()) as { user: AuthUser }
    useAuth.setState({ user: body.user, status: "authenticated" })
  },

  async logout() {
    try {
      await fetch("/api/auth/logout", { method: "POST" })
    } finally {
      useAuth.setState({ user: null, status: "anonymous" })
    }
  },

  /** Сервер відповів 401 (токен прострочений) — на сторінку входу. */
  expired() {
    useAuth.setState({ user: null, status: "anonymous" })
  },
}

export const currentUserId = () => useAuth.getState().user?.id ?? ""
