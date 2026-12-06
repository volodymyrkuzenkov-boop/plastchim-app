"use client"

import { useMemo } from "react"

import { chatAccess, projectRole } from "@/lib/chat/permissions"
import { useChatStore, useSession } from "@/lib/chat/store"
import type { Chat, Project } from "@/lib/chat/types"

export function useMe() {
  const userId = useSession((s) => s.userId)
  const users = useChatStore((s) => s.users)
  return users.find((u) => u.id === userId) ?? users[0]
}

export function useUser(id: string) {
  return useChatStore((s) => s.users.find((u) => u.id === id))
}

const byRecent = (a: Chat, b: Chat) => b.updatedAt - a.updatedAt

/** Чати, які бачить поточний користувач, розкладені по розділах. */
export function useChatTree() {
  const userId = useSession((s) => s.userId)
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
  const userId = useSession((s) => s.userId)
  const chat = useChatStore((s) => s.chats.find((c) => c.id === chatId))
  const projects = useChatStore((s) => s.projects)
  const access = chat ? chatAccess({ projects }, chat, userId) : null
  const project = chat?.projectId
    ? projects.find((p) => p.id === chat.projectId)
    : undefined
  return { chat, access, project, userId }
}
