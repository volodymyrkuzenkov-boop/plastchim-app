"use client"

import { useMemo } from "react"

import { useAuth } from "@/lib/auth/session"
import { chatAccess, projectRole } from "@/lib/chat/permissions"
import { useChatStore } from "@/lib/chat/store"
import type { Chat, Project } from "@/lib/chat/types"

/** id поточного користувача (з сесії). */
export function useUserId() {
  return useAuth((s) => s.user?.id ?? "")
}

/** Поточний користувач (з сесії; ПІБ і відділ — з AD). */
export function useMe() {
  return useAuth((s) => s.user) ?? undefined
}

export function useUser(id: string) {
  return useChatStore((s) => s.users.find((u) => u.id === id))
}

const byRecent = (a: Chat, b: Chat) => b.updatedAt - a.updatedAt

/** Чати, які бачить поточний користувач, розкладені по розділах. */
export function useChatTree() {
  const userId = useUserId()
  const chats = useChatStore((s) => s.chats)
  const projects = useChatStore((s) => s.projects)

  return useMemo(() => {
    const myProjects = projects.filter((p) => projectRole(p, userId))
    const myProjectIds = new Set(myProjects.map((p) => p.id))

    const personal = chats
      .filter((c) => c.ownerId === userId && !c.projectId)
      .sort(byRecent)

    const projectGroups: { project: Project; chats: Chat[] }[] = myProjects.map(
      (project) => ({
        project,
        chats: chats.filter((c) => c.projectId === project.id).sort(byRecent),
      })
    )

    const shared = chats
      .filter(
        (c) =>
          c.ownerId !== userId &&
          !(c.projectId && myProjectIds.has(c.projectId)) &&
          chatAccess({ projects }, c, userId)
      )
      .sort(byRecent)

    return { personal, projectGroups, shared }
  }, [chats, projects, userId])
}

export function useChatWithAccess(chatId: string) {
  const userId = useUserId()
  const chat = useChatStore((s) => s.chats.find((c) => c.id === chatId))
  const projects = useChatStore((s) => s.projects)
  const access = chat ? chatAccess({ projects }, chat, userId) : null
  const project = chat?.projectId
    ? projects.find((p) => p.id === chat.projectId)
    : undefined
  return { chat, access, project, userId }
}
