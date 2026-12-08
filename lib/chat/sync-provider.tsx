"use client"

import { useEffect, type ReactNode } from "react"

import { auth, useAuth } from "@/lib/auth/session"

import { transport, useChatStore } from "./store"

/** true, коли дані з сервера вже отримані. */
export function useChatHydrated() {
  return useChatStore((s) => s.loaded)
}

/**
 * Підключається до хаба від імені поточного користувача й підписується на події.
 * Завжди рендерить children (Next.js має бачити всі сегменти);
 * компоненти самі показують скелетон, доки useChatHydrated() === false.
 */
export function ChatSyncProvider({ children }: { children: ReactNode }) {
  const userId = useAuth((s) => s.user?.id)

  useEffect(() => transport.subscribe((event) => useChatStore.getState().receive(event)), [])

  useEffect(() => {
    if (!userId) return
    const store = useChatStore.getState()
    useChatStore.setState({ loaded: false })
    return transport.connect({
      onSnapshot: store.setSnapshot,
      onStatus: store.setStatus,
      onError: store.setError,
      onUnauthorized: auth.expired,
    })
  }, [userId])

  return children
}
