"use client"

import { useEffect, useState } from "react"

type Loadable<T> = { key: string; data?: T; error?: string }

/**
 * Асинхронне завантаження за ключем. Дані показуються лише для поточного ключа;
 * key = null — нічого не вантажити. Функцію load викликаємо тільки при зміні ключа.
 */
export function useLoad<T>(key: string | null, load: () => Promise<T>): { data?: T; error?: string; loading: boolean } {
  const [state, setState] = useState<Loadable<T>>({ key: "" })
  useEffect(() => {
    if (!key) return
    let alive = true
    load().then(
      (data) => alive && setState({ key, data }),
      (e: unknown) => alive && setState({ key, error: e instanceof Error ? e.message : String(e) })
    )
    return () => {
      alive = false
    }
    // load залежить лише від key
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  if (!key) return { loading: false }
  return state.key === key ? { ...state, loading: false } : { loading: true }
}
