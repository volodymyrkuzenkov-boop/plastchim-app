import {
  HubConnectionBuilder,
  LogLevel,
  type HubConnection,
} from "@microsoft/signalr"

import type { ChatEvent } from "./events"
import type { ChatData } from "./types"

export type SyncStatus = "connecting" | "online" | "offline"

export type ConnectCallbacks = {
  onSnapshot: (data: ChatData) => void
  onStatus: (status: SyncStatus) => void
  onError: (message: string) => void
}

/**
 * Канал синхронізації подій між клієнтами.
 *  - "server": SignalR-хаб (.NET). Сервер перевіряє права, зберігає в БД і розсилає.
 *  - "demo":   BroadcastChannel — лише між вкладками одного браузера, дані в localStorage.
 */
export interface SyncTransport {
  readonly kind: string
  readonly mode: "demo" | "server"
  publish(event: ChatEvent): void
  subscribe(handler: (event: ChatEvent) => void): () => void
  /** Лише для "server": підключитись від імені користувача. Повертає функцію відключення. */
  connect(userId: string, cb: ConnectCallbacks): () => void
}

export function createBroadcastTransport(): SyncTransport {
  const channel =
    typeof window !== "undefined" && "BroadcastChannel" in window
      ? new BroadcastChannel("plastchim-chat")
      : null

  return {
    kind: "BroadcastChannel (демо)",
    mode: "demo",
    publish(event) {
      channel?.postMessage(event)
    },
    subscribe(handler) {
      if (!channel) return () => {}
      const listener = (e: MessageEvent<ChatEvent>) => handler(e.data)
      channel.addEventListener("message", listener)
      return () => channel.removeEventListener("message", listener)
    },
    connect() {
      return () => {}
    },
  }
}

export function createSignalRTransport(hubUrl: string): SyncTransport {
  const handlers = new Set<(event: ChatEvent) => void>()
  let connection: HubConnection | null = null
  let callbacks: ConnectCallbacks | null = null

  async function loadSnapshot(conn: HubConnection) {
    try {
      const data = await conn.invoke<ChatData>("GetSnapshot")
      if (conn === connection) callbacks?.onSnapshot(data)
    } catch (err) {
      callbacks?.onError(errorText(err))
    }
  }

  return {
    kind: "SignalR",
    mode: "server",

    publish(event) {
      const conn = connection
      if (!conn) return
      conn.invoke("Publish", event).catch((err) => {
        // Сервер відхилив дію (немає прав тощо) — відкотити оптимістичну зміну.
        callbacks?.onError(errorText(err))
        void loadSnapshot(conn)
      })
    },

    subscribe(handler) {
      handlers.add(handler)
      return () => handlers.delete(handler)
    },

    connect(userId, cb) {
      callbacks = cb
      // ДЕМО-АВТОРИЗАЦІЯ: userId у query. Пізніше — токен / Windows-авторизація.
      const conn = new HubConnectionBuilder()
        .withUrl(`${hubUrl}?userId=${encodeURIComponent(userId)}`)
        .withAutomaticReconnect()
        .configureLogging(LogLevel.Warning)
        .build()
      connection = conn

      conn.on("event", (event: ChatEvent) => handlers.forEach((h) => h(event)))
      conn.on("resync", () => void loadSnapshot(conn))
      conn.onreconnecting(() => cb.onStatus("connecting"))
      conn.onreconnected(() => {
        cb.onStatus("online")
        void loadSnapshot(conn) // могли пропустити події, поки не було зв'язку
      })
      conn.onclose(() => {
        if (conn === connection) cb.onStatus("offline")
      })

      cb.onStatus("connecting")
      conn
        .start()
        .then(() => {
          cb.onStatus("online")
          return loadSnapshot(conn)
        })
        .catch((err) => {
          if (conn !== connection) return
          cb.onStatus("offline")
          cb.onError(`Не вдалося підключитися до сервера: ${errorText(err)}`)
        })

      return () => {
        if (connection === conn) connection = null
        void conn.stop()
      }
    },
  }
}

function errorText(err: unknown) {
  const text = err instanceof Error ? err.message : String(err)
  // HubException приходить як "An unexpected error occurred invoking 'Publish' on the server. HubException: <текст>"
  return text.split("HubException: ").pop() ?? text
}

const HUB_URL = process.env.NEXT_PUBLIC_CHAT_HUB_URL

export const transport: SyncTransport = HUB_URL
  ? createSignalRTransport(HUB_URL)
  : createBroadcastTransport()
