export type User = {
  id: string
  name: string
  department: string
}

/** viewer — бачить історію; editor — може писати в чат. */
export type AccessRole = "viewer" | "editor"

export type Member = { userId: string; role: AccessRole }

export type Project = {
  id: string
  name: string
  ownerId: string
  /** Учасники проєкту бачать усі чати проєкту. */
  members: Member[]
  createdAt: number
}

export type Chat = {
  id: string
  title: string
  ownerId: string
  /** null — особистий чат. */
  projectId: string | null
  /** Індивідуальний доступ до конкретного чату. */
  shares: Member[]
  model: string
  createdAt: number
  updatedAt: number
}

export type Message = {
  id: string
  chatId: string
  role: "user" | "assistant"
  /** Автор повідомлення (для assistant — хто надіслав запит). */
  authorId: string
  model?: string
  text: string
  createdAt: number
}

export type ChatData = {
  users: User[]
  projects: Project[]
  chats: Chat[]
  messages: Message[]
}

export type ModelOption = {
  id: string
  label: string
  hint: string
  /** false — ще не підключено на бекенді. */
  available: boolean
}

/** Ті самі id, що й у бекенді (Assistant/AiModels.cs). */
export const MODELS: ModelOption[] = [
  { id: "auto", label: "Авто", hint: "Модель під складність запиту", available: true },
  { id: "claude-haiku-5-5", label: "Claude Haiku 5.5", hint: "Швидко й дешево — прості питання", available: true },
  { id: "claude-sonnet-5-5", label: "Claude Sonnet 5.5", hint: "Більшість робочих задач", available: true },
  { id: "claude-opus-5-5", label: "Claude Opus 5.5", hint: "Складний аналіз і звіти", available: true },
  { id: "gpt", label: "GPT", hint: "Незабаром", available: false },
  { id: "gemini", label: "Gemini", hint: "Незабаром", available: false },
]

export const DEFAULT_MODEL = "auto"

export function modelLabel(id: string | undefined) {
  if (!id) return "Модель"
  return MODELS.find((m) => m.id === id)?.label ?? id
}
