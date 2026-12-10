import {
  HttpError,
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
  /** Сервер відповів 401 — токен прострочений. */
  onUnauthorized: () => void
}

/**
 * Синхронізація через SignalR-хаб (.NET): сервер перевіряє права, зберігає в БД і розсилає.
 * Хаб доступний на тому ж сайті (/hubs → бекенд), користувача сервер бере з HttpOnly-cookie.
 */
export interface SyncTransport {
  publish(event: ChatEvent): void
  subscribe(handler: (event: ChatEvent) => void): () => void
  /** Підключитись від імені користувача з cookie. Повертає функцію відключення. */
  connect(cb: ConnectCallbacks): () => void
}

const HUB_PATH = "/hubs/chat"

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

    connect(cb) {
      callbacks = cb
      const conn = new HubConnectionBuilder()
        .withUrl(hubUrl)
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
      const started = conn
        .start()
        .then(() => {
          if (conn !== connection) return // вже закрите (перемонтування)
          cb.onStatus("online")
          return loadSnapshot(conn)
        })
        .catch((err) => {
          if (conn !== connection) return
          cb.onStatus("offline")
          if (err instanceof HttpError && err.statusCode === 401) cb.onUnauthorized()
          else cb.onError(`Не вдалося підключитися до сервера: ${errorText(err)}`)
        })

      return () => {
        if (connection === conn) connection = null
        // Зупиняємо лише після завершення старту: stop() під час negotiate SignalR логує як помилку
        // (у dev React монтує ефект двічі, і перше підключення одразу закривається).
        void started.finally(() => conn.stop())
      }
    },
  }
}

function errorText(err: unknown) {
  const text = err instanceof Error ? err.message : String(err)
  // HubException приходить як "An unexpected error occurred invoking 'Publish' on the server. HubException: <текст>"
  return text.split("HubException: ").pop() ?? text
}

export const transport: SyncTransport = createSignalRTransport(HUB_PATH)
