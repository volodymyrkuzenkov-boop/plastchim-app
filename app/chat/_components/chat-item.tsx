"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  FolderInput,
  MoreHorizontal,
  Pencil,
  Share2,
  Trash2,
  User,
  Users,
} from "lucide-react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { canManage, movableProjects } from "@/lib/chat/permissions"
import { chatActions, useChatStore } from "@/lib/chat/store"
import type { Chat } from "@/lib/chat/types"
import { cn } from "@/lib/utils"

import { AccessDialog } from "./access-dialog"
import { useChatWithAccess } from "./hooks"
import { NameDialog } from "./name-dialog"

export function ChatItem({ chat, active }: { chat: Chat; active: boolean }) {
  const router = useRouter()
  const { access, userId } = useChatWithAccess(chat.id)
  const projects = useChatStore((s) => s.projects)
  const [renameOpen, setRenameOpen] = useState(false)
  const [shareOpen, setShareOpen] = useState(false)

  const manage = canManage(access)
  const targets = manage ? movableProjects(projects, userId) : []
  const isShared = chat.shares.length > 0

  return (
    <div
      className={cn(
        "group/item hover:bg-muted relative flex items-center rounded-md",
        active && "bg-muted"
      )}
    >
      <Link
        href={`/chat/${chat.id}`}
        className={cn(
          "flex min-w-0 flex-1 items-center gap-1.5 py-1.5 pr-8 pl-3 text-sm",
          active && "font-medium"
        )}
      >
        <span className="truncate">{chat.title}</span>
        {isShared && (
          <Users className="text-muted-foreground size-3 shrink-0" aria-label="Спільний" />
        )}
      </Link>

      {manage && (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger
              className="text-muted-foreground hover:text-foreground absolute right-1 rounded p-1 opacity-0 group-hover/item:opacity-100 focus-visible:opacity-100 data-popup-open:opacity-100"
              aria-label="Дії з чатом"
            >
              <MoreHorizontal className="size-4" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-52">
              <DropdownMenuItem onClick={() => setRenameOpen(true)}>
                <Pencil /> Перейменувати
              </DropdownMenuItem>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>
                  <FolderInput /> Перемістити
                </DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <DropdownMenuItem
                    disabled={!chat.projectId}
                    onClick={() => chatActions.move(chat.id, null)}
                  >
                    <User /> Особисті чати
                  </DropdownMenuItem>
                  {targets.length > 0 && <DropdownMenuSeparator />}
                  {targets.map((p) => (
                    <DropdownMenuItem
                      key={p.id}
                      disabled={chat.projectId === p.id}
                      onClick={() => chatActions.move(chat.id, p.id)}
                    >
                      {p.name}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuSubContent>
              </DropdownMenuSub>
              <DropdownMenuItem onClick={() => setShareOpen(true)}>
                <Share2 /> Поділитися
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                variant="destructive"
                onClick={() => {
                  if (!confirm(`Видалити чат «${chat.title}» для всіх учасників?`)) return
                  chatActions.remove(chat.id)
                  if (active) router.push("/chat")
                }}
              >
                <Trash2 /> Видалити
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <NameDialog
            open={renameOpen}
            onOpenChange={setRenameOpen}
            title="Перейменувати чат"
            initial={chat.title}
            onSubmit={(title) => chatActions.rename(chat.id, title)}
          />
          <ShareChatDialog chat={chat} open={shareOpen} onOpenChange={setShareOpen} />
        </>
      )}
    </div>
  )
}

export function ShareChatDialog({
  chat,
  open,
  onOpenChange,
}: {
  chat: Chat
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const project = useChatStore((s) =>
    s.projects.find((p) => p.id === chat.projectId)
  )
  return (
    <AccessDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Поділитися чатом"
      description={`«${chat.title}» — оберіть, хто бачить історію і хто може писати.`}
      ownerId={chat.ownerId}
      members={chat.shares}
      onSet={(userId, role) => chatActions.share(chat.id, userId, role)}
      note={
        project
          ? `Чат у проєкті «${project.name}»: учасники проєкту мають доступ автоматично.`
          : undefined
      }
    />
  )
}
