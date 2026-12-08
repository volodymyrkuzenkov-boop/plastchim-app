"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import {
  ChevronRight,
  Folder,
  MoreHorizontal,
  Pencil,
  Plus,
  Trash2,
  UserPlus,
} from "lucide-react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { projectRole } from "@/lib/chat/permissions"
import { chatActions } from "@/lib/chat/store"
import type { Chat, Project } from "@/lib/chat/types"

import { AccessDialog } from "./access-dialog"
import { ChatItem } from "./chat-item"
import { useUserId } from "./hooks"
import { NameDialog } from "./name-dialog"

export function ProjectGroup({
  project,
  chats,
  activeChatId,
}: {
  project: Project
  chats: Chat[]
  activeChatId: string | null
}) {
  const router = useRouter()
  const userId = useUserId()
  const role = projectRole(project, userId)
  const isOwner = role === "owner"
  const canAddChat = role === "owner" || role === "editor"

  const [open, setOpen] = useState(true)
  const [renameOpen, setRenameOpen] = useState(false)
  const [membersOpen, setMembersOpen] = useState(false)

  return (
    <div>
      <div className="group/proj hover:bg-muted flex items-center rounded-md">
        <button
          onClick={() => setOpen((v) => !v)}
          className="flex min-w-0 flex-1 items-center gap-1.5 px-2 py-1.5 text-sm font-medium"
        >
          <ChevronRight
            className={`text-muted-foreground size-3.5 shrink-0 transition-transform ${open ? "rotate-90" : ""}`}
          />
          <Folder className="text-muted-foreground size-4 shrink-0" />
          <span className="truncate">{project.name}</span>
          <span className="text-muted-foreground ml-auto text-xs font-normal">
            {chats.length}
          </span>
        </button>

        <DropdownMenu>
          <DropdownMenuTrigger
            className="text-muted-foreground hover:text-foreground mr-1 rounded p-1 opacity-0 group-hover/proj:opacity-100 focus-visible:opacity-100 data-popup-open:opacity-100"
            aria-label="Дії з проєктом"
          >
            <MoreHorizontal className="size-4" />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-52">
            {canAddChat && (
              <DropdownMenuItem
                onClick={() => {
                  setOpen(true)
                  router.push(`/chat/${chatActions.createChat(project.id)}`)
                }}
              >
                <Plus /> Новий чат у проєкті
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={() => setMembersOpen(true)}>
              <UserPlus /> {isOwner ? "Учасники" : "Хто має доступ"}
            </DropdownMenuItem>
            {isOwner && (
              <>
                <DropdownMenuItem onClick={() => setRenameOpen(true)}>
                  <Pencil /> Перейменувати
                </DropdownMenuItem>
                <DropdownMenuSeparator />
                <DropdownMenuItem
                  variant="destructive"
                  onClick={() => {
                    if (
                      confirm(
                        `Видалити проєкт «${project.name}»? Чати повернуться в особисті чати їхніх авторів.`
                      )
                    )
                      chatActions.removeProject(project.id)
                  }}
                >
                  <Trash2 /> Видалити проєкт
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {open && (
        <div className="ml-4 flex flex-col gap-0.5 border-l pl-1">
          {chats.length === 0 && (
            <p className="text-muted-foreground px-3 py-1.5 text-xs">Чатів ще немає</p>
          )}
          {chats.map((c) => (
            <ChatItem key={c.id} chat={c} active={c.id === activeChatId} />
          ))}
        </div>
      )}

      <NameDialog
        open={renameOpen}
        onOpenChange={setRenameOpen}
        title="Перейменувати проєкт"
        initial={project.name}
        onSubmit={(name) => chatActions.renameProject(project.id, name)}
      />
      <AccessDialog
        open={membersOpen}
        onOpenChange={setMembersOpen}
        title={`Учасники: ${project.name}`}
        description={
          isOwner
            ? "Учасники бачать усі чати проєкту. «Редагування» — можуть писати й додавати чати."
            : "Змінювати учасників може лише власник проєкту."
        }
        ownerId={project.ownerId}
        members={project.members}
        readOnly={!isOwner}
        onSet={(uid, r) => chatActions.setProjectMember(project.id, uid, r)}
      />
    </div>
  )
}
