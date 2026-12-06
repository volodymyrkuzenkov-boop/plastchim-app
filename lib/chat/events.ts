import type { AccessRole, Chat, ChatData, Message, Project } from "./types"

/**
 * Усі зміни даних чату описуються подіями. Ті самі події піде через
 * SignalR-хаб: клієнт надсилає подію → сервер перевіряє права, зберігає в БД
 * → розсилає всім учасникам, а кожен клієнт застосовує її через applyEvent.
 */
export type ChatEvent =
  | { type: "chat/created"; chat: Chat }
  | { type: "chat/renamed"; chatId: string; title: string }
  | { type: "chat/moved"; chatId: string; projectId: string | null }
  | { type: "chat/modelChanged"; chatId: string; model: string }
  | { type: "chat/shareSet"; chatId: string; userId: string; role: AccessRole | null }
  | { type: "chat/deleted"; chatId: string }
  | { type: "message/added"; message: Message }
  | { type: "project/created"; project: Project }
  | { type: "project/renamed"; projectId: string; name: string }
  | { type: "project/memberSet"; projectId: string; userId: string; role: AccessRole | null }
  | { type: "project/deleted"; projectId: string }

function setMember(
  list: { userId: string; role: AccessRole }[],
  userId: string,
  role: AccessRole | null
) {
  const rest = list.filter((m) => m.userId !== userId)
  return role ? [...rest, { userId, role }] : rest
}

function touch(chats: Chat[], chatId: string, patch: Partial<Chat> = {}) {
  return chats.map((c) =>
    c.id === chatId ? { ...c, ...patch, updatedAt: Date.now() } : c
  )
}

export function applyEvent(data: ChatData, e: ChatEvent): ChatData {
  switch (e.type) {
    case "chat/created":
      if (data.chats.some((c) => c.id === e.chat.id)) return data
      return { ...data, chats: [e.chat, ...data.chats] }
    case "chat/renamed":
      return { ...data, chats: touch(data.chats, e.chatId, { title: e.title }) }
    case "chat/moved":
      return { ...data, chats: touch(data.chats, e.chatId, { projectId: e.projectId }) }
    case "chat/modelChanged":
      return { ...data, chats: touch(data.chats, e.chatId, { model: e.model }) }
    case "chat/shareSet":
      return {
        ...data,
        chats: data.chats.map((c) =>
          c.id === e.chatId
            ? { ...c, shares: setMember(c.shares, e.userId, e.role) }
            : c
        ),
      }
    case "chat/deleted":
      return {
        ...data,
        chats: data.chats.filter((c) => c.id !== e.chatId),
        messages: data.messages.filter((m) => m.chatId !== e.chatId),
      }
    case "message/added":
      if (data.messages.some((m) => m.id === e.message.id)) return data
      return {
        ...data,
        messages: [...data.messages, e.message],
        chats: touch(data.chats, e.message.chatId),
      }
    case "project/created":
      if (data.projects.some((p) => p.id === e.project.id)) return data
      return { ...data, projects: [...data.projects, e.project] }
    case "project/renamed":
      return {
        ...data,
        projects: data.projects.map((p) =>
          p.id === e.projectId ? { ...p, name: e.name } : p
        ),
      }
    case "project/memberSet":
      return {
        ...data,
        projects: data.projects.map((p) =>
          p.id === e.projectId
            ? { ...p, members: setMember(p.members, e.userId, e.role) }
            : p
        ),
      }
    case "project/deleted":
      // Чати видаленого проєкту повертаються в особисті чати власників.
      return {
        ...data,
        projects: data.projects.filter((p) => p.id !== e.projectId),
        chats: data.chats.map((c) =>
          c.projectId === e.projectId ? { ...c, projectId: null } : c
        ),
      }
  }
}
