"use client"

import { useEffect, useSyncExternalStore, type ReactNode } from "react"

import { transport, useChatStore, useSession } from "./store"

const isServer = transport.mode === "server"

function subscribeHydration(cb: () => void) {
  const a = useChatStore.persist.onFinishHydration(cb)
  const b = useSession.persist.onFinishHydration(cb)
  return () => {
    a()
    b()
  }
}

const isPersistHydrated = () =>
  useChatStore.persist.hasHydrated() && useSession.persist.hasHydrated()

function usePersistHydrated() {
  return useSyncExternalStore(subscribeHydration, isPersistHydrated, () => false)
}

/** true, коли дані готові: з браузера (демо) або з сервера (SignalR). */
export function useChatHydrated() {
  const hydrated = usePersistHydrated()
  const loaded = useChatStore((s) => s.loaded)
  return hydrated && loaded
}

/**
 * Підтягує дані й підписується на події інших клієнтів.
 * Завжди рендерить children (Next.js має бачити всі сегменти);
 * компоненти самі показують скелетон, доки useChatHydrated() === false.
 */
export function ChatSyncProvider({ children }: { children: ReactNode }) {
  const hydrated = usePersistHydrated()
  const userId = useSession((s) => s.userId)

  useEffect(() => {
    void useChatStore.persist.rehydrate()
    void useSession.persist.rehydrate()
    return transport.subscribe((event) => useChatStore.getState().receive(event))
  }, [])

  // Сервер: підключення від імені поточного користувача; перепідключення при зміні.
  useEffect(() => {
    if (!isServer || !hydrated) return
    const store = useChatStore.getState()
    useChatStore.setState({ loaded: false })
    return transport.connect(userId, {
      onSnapshot: store.setSnapshot,
      onStatus: store.setStatus,
      onError: store.setError,
    })
  }, [hydrated, userId])

  return children
}
