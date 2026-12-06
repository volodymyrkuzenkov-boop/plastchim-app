import type { AccessRole, Chat, ChatData, Project } from "./types"

export type ChatAccess = "owner" | AccessRole | null

export function projectRole(project: Project, userId: string): ChatAccess {
  if (project.ownerId === userId) return "owner"
  return project.members.find((m) => m.userId === userId)?.role ?? null
}

/** Найвищий рівень доступу користувача до чату. */
export function chatAccess(
  data: Pick<ChatData, "projects">,
  chat: Chat,
  userId: string
): ChatAccess {
  if (chat.ownerId === userId) return "owner"

  const roles: ChatAccess[] = []
  roles.push(chat.shares.find((s) => s.userId === userId)?.role ?? null)
  if (chat.projectId) {
    const project = data.projects.find((p) => p.id === chat.projectId)
    if (project) {
      const r = projectRole(project, userId)
      roles.push(r === "owner" ? "editor" : r)
    }
  }
  if (roles.includes("editor")) return "editor"
  if (roles.includes("viewer")) return "viewer"
  return null
}

export const canWrite = (a: ChatAccess) => a === "owner" || a === "editor"
export const canManage = (a: ChatAccess) => a === "owner"

/** Проєкти, куди користувач може перенести чат. */
export function movableProjects(projects: Project[], userId: string) {
  return projects.filter((p) => {
    const r = projectRole(p, userId)
    return r === "owner" || r === "editor"
  })
}

export const roleLabel: Record<"owner" | AccessRole, string> = {
  owner: "Власник",
  editor: "Редагування",
  viewer: "Перегляд",
}
