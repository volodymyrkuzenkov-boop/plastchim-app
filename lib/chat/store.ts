"use client"

import { create } from "zustand"

import { currentUserId } from "@/lib/auth/session"

import { applyEvent, type ChatEvent } from "./events"
import { transport, type SyncStatus } from "./transport"
import { DEFAULT_MODEL, type AccessRole, type ChatData, type Message } from "./types"

export { transport }

const emptyData: ChatData = { users: [], projects: [], chats: [], messages: [] }

/* ---------- Дані (джерело правди — БД на сервері; у браузері нічого не зберігаємо) ---------- */

type DataState = ChatData & {
  /** Дані з сервера вже отримані. */
  loaded: boolean
  status: SyncStatus
  error: string | null
  /** Локальна зміна: застосувати одразу (оптимістично) й надіслати. */
  dispatch: (event: ChatEvent) => void
  /** Подія від сервера: лише застосувати. */
  receive: (event: ChatEvent) => void
  setSnapshot: (data: ChatData) => void
  setStatus: (status: SyncStatus) => void
  setError: (error: string | null) => void
}

function pickData(s: ChatData): ChatData {
  return { users: s.users, projects: s.projects, chats: s.chats, messages: s.messages }
}

export const useChatStore = create<DataState>()((set) => ({
  ...emptyData,
  loaded: false,
  status: "connecting",
  error: null,
  dispatch: (event) => {
    set((s) => applyEvent(pickData(s), event))
    transport.publish(event)
  },
  receive: (event) => set((s) => applyEvent(pickData(s), event)),
  setSnapshot: (data) => set({ ...data, loaded: true }),
  setStatus: (status) => set({ status }),
  setError: (error) => set({ error }),
}))

/* ---------- Дії ---------- */

const id = () => crypto.randomUUID()
const me = currentUserId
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

    // Модель обирає й викликає бекенд (ModelRouter); відповідь прийде подією від сервера.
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
