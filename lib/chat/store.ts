"use client"

import { create } from "zustand"
import { createJSONStorage, persist } from "zustand/middleware"

import { applyEvent, type ChatEvent } from "./events"
import { seedData } from "./seed"
import { transport, type SyncStatus } from "./transport"
import { DEFAULT_MODEL, modelLabel, type AccessRole, type ChatData, type Message } from "./types"

export { transport }

const isServer = transport.mode === "server"
const emptyData: ChatData = { users: [], projects: [], chats: [], messages: [] }

/* ---------- Дані ---------- */

type DataState = ChatData & {
  /** server: дані з сервера вже отримані. demo: завжди true. */
  loaded: boolean
  status: SyncStatus
  error: string | null
  /** Локальна зміна: застосувати одразу (оптимістично) й надіслати. */
  dispatch: (event: ChatEvent) => void
  /** Подія від сервера / іншої вкладки: лише застосувати. */
  receive: (event: ChatEvent) => void
  setSnapshot: (data: ChatData) => void
  setStatus: (status: SyncStatus) => void
  setError: (error: string | null) => void
  reset: () => void
}

function pickData(s: ChatData): ChatData {
  return { users: s.users, projects: s.projects, chats: s.chats, messages: s.messages }
}

export const useChatStore = create<DataState>()(
  persist<DataState, [], [], Partial<ChatData>>(
    (set) => ({
      ...(isServer ? emptyData : seedData),
      loaded: !isServer,
      status: isServer ? "connecting" : "online",
      error: null,
      dispatch: (event) => {
        set((s) => applyEvent(pickData(s), event))
        transport.publish(event)
      },
      receive: (event) => set((s) => applyEvent(pickData(s), event)),
      setSnapshot: (data) => set({ ...data, loaded: true }),
      setStatus: (status) => set({ status }),
      setError: (error) => set({ error }),
      reset: () => set(seedData),
    }),
    {
      name: "plastchim-chat-data",
      // v2: нові id моделей ("auto", "claude-…") — старі демо-дані замінюємо початковими.
      version: 2,
      migrate: () => (isServer ? {} : seedData),
      storage: createJSONStorage(() => localStorage),
      // З сервером джерело правди — БД; у браузері нічого не зберігаємо.
      partialize: (s) => (isServer ? {} : pickData(s)),
      skipHydration: true,
    }
  )
)

/* ---------- Сесія вкладки: хто «залогінений» (демо, до появи авторизації) ---------- */

type SessionState = { userId: string; setUserId: (id: string) => void }

export const useSession = create<SessionState>()(
  persist(
    (set) => ({ userId: "u1", setUserId: (userId) => set({ userId }) }),
    {
      name: "plastchim-chat-session",
      storage: createJSONStorage(() => sessionStorage),
      skipHydration: true,
    }
  )
)

/* ---------- Дії ---------- */

const id = () => crypto.randomUUID()
const me = () => useSession.getState().userId
const dispatch = (e: ChatEvent) => useChatStore.getState().dispatch(e)

export const chatActions = {
  createChat(projectId: string | null = null, model = DEFAULT_MODEL) {
    const now = Date.now()
    const chatId = id()
    dispatch({
      type: "chat/created",
      chat: {
        id: chatId,
        title: "Новий чат",
        ownerId: me(),
        projectId,
        shares: [],
        model,
        createdAt: now,
        updatedAt: now,
      },
    })
    return chatId
  },

  sendMessage(chatId: string, text: string) {
    const chat = useChatStore.getState().chats.find((c) => c.id === chatId)
    if (!chat) return
    const isFirst = !useChatStore.getState().messages.some((m) => m.chatId === chatId)

    const userMsg: Message = {
      id: id(),
      chatId,
      role: "user",
      authorId: me(),
      text,
      createdAt: Date.now(),
    }
    dispatch({ type: "message/added", message: userMsg })
    if (isFirst && chat.title === "Новий чат") {
      dispatch({ type: "chat/renamed", chatId, title: text.slice(0, 48) })
    }

    // З сервером модель обирає й викликає бекенд. У демо — локальна заглушка
    // зі спрощеним «Авто»: короткий запит → Haiku, інакше → Sonnet.
    if (isServer) return
    const model =
      chat.model !== "auto"
        ? chat.model
        : text.trim().length <= 25
          ? "claude-haiku-5-5"
          : "claude-sonnet-5-5"
    setTimeout(() => {
      dispatch({
        type: "message/added",
        message: {
          id: id(),
          chatId,
          role: "assistant",
          authorId: userMsg.authorId,
          model,
          text: `Демо-відповідь від ${modelLabel(model)}. Сервер моделей не підключений.`,
          createdAt: Date.now(),
        },
      })
    }, 700)
  },

  rename: (chatId: string, title: string) =>
    dispatch({ type: "chat/renamed", chatId, title }),
  move: (chatId: string, projectId: string | null) =>
    dispatch({ type: "chat/moved", chatId, projectId }),
  setModel: (chatId: string, model: string) =>
    dispatch({ type: "chat/modelChanged", chatId, model }),
  share: (chatId: string, userId: string, role: AccessRole | null) =>
    dispatch({ type: "chat/shareSet", chatId, userId, role }),
  remove: (chatId: string) => dispatch({ type: "chat/deleted", chatId }),

  createProject(name: string) {
    const projectId = id()
    dispatch({
      type: "project/created",
      project: { id: projectId, name, ownerId: me(), members: [], createdAt: Date.now() },
    })
    return projectId
  },
  renameProject: (projectId: string, name: string) =>
    dispatch({ type: "project/renamed", projectId, name }),
  setProjectMember: (projectId: string, userId: string, role: AccessRole | null) =>
    dispatch({ type: "project/memberSet", projectId, userId, role }),
  removeProject: (projectId: string) =>
    dispatch({ type: "project/deleted", projectId }),
}
