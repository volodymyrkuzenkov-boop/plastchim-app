"use client"

import { useState, type ReactNode } from "react"
import { useParams, useRouter } from "next/navigation"
import { ChevronsUpDown, FolderPlus, LogOut, Plus } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { auth } from "@/lib/auth/session"
import { chatActions, useChatStore } from "@/lib/chat/store"

import { ChatItem } from "./chat-item"
import { useChatTree, useMe } from "./hooks"
import { NameDialog } from "./name-dialog"
import { ProjectGroup } from "./project-group"
import { UserAvatar } from "./user-avatar"

function Section({
  title,
  action,
  children,
}: {
  title: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <div className="text-muted-foreground flex h-7 items-center justify-between px-2 text-xs font-medium">
        {title}
        {action}
      </div>
      {children}
    </div>
  )
}

export function ChatSidebar() {
  const router = useRouter()
  const params = useParams<{ chatId?: string }>()
  const activeChatId = params.chatId ?? null
  const { personal, projectGroups, shared } = useChatTree()
  const [projectOpen, setProjectOpen] = useState(false)

  return (
    <aside className="bg-sidebar/40 hidden w-72 shrink-0 flex-col border-r md:flex">
      <div className="flex gap-2 p-3">
        <Button
          className="flex-1"
          onClick={() => router.push(`/chat/${chatActions.createChat()}`)}
        >
          <Plus /> Новий чат
        </Button>
        <Button
          variant="outline"
          size="icon"
          title="Новий проєкт"
          onClick={() => setProjectOpen(true)}
        >
          <FolderPlus />
        </Button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-2 pb-3">
        <Section
          title="Проєкти"
          action={
            <button
              className="hover:text-foreground rounded p-0.5"
              title="Новий проєкт"
              onClick={() => setProjectOpen(true)}
            >
              <Plus className="size-3.5" />
            </button>
          }
        >
          {projectGroups.length === 0 && (
            <p className="text-muted-foreground px-2 py-1 text-xs">
              Немає проєктів. Створіть проєкт, щоб працювати над чатами разом.
            </p>
          )}
          {projectGroups.map((g) => (
            <ProjectGroup
              key={g.project.id}
              project={g.project}
              chats={g.chats}
              activeChatId={activeChatId}
            />
          ))}
        </Section>

        <Section title="Особисті чати">
          {personal.length === 0 && (
            <p className="text-muted-foreground px-2 py-1 text-xs">Порожньо</p>
          )}
          {personal.map((c) => (
            <ChatItem key={c.id} chat={c} active={c.id === activeChatId} />
          ))}
        </Section>

        {shared.length > 0 && (
          <Section title="Поділились зі мною">
            {shared.map((c) => (
              <ChatItem key={c.id} chat={c} active={c.id === activeChatId} />
            ))}
          </Section>
        )}
      </div>

      <UserPanel />

      <NameDialog
        open={projectOpen}
        onOpenChange={setProjectOpen}
        title="Новий проєкт"
        submitLabel="Створити"
        onSubmit={(name) => chatActions.createProject(name)}
      />
    </aside>
  )
}

/** Поточний користувач, стан з'єднання з сервером і вихід. */
function UserPanel() {
  const me = useMe()
  const status = useChatStore((s) => s.status)
  const error = useChatStore((s) => s.error)
  const setError = useChatStore((s) => s.setError)
  const router = useRouter()

  const statusLabel = { online: "Сервер: онлайн", connecting: "Підключення…", offline: "Сервер: офлайн" }[status]
  const statusColor = {
    online: "bg-emerald-500",
    connecting: "bg-amber-500",
    offline: "bg-red-500",
  }[status]

  return (
    <div className="border-t p-2">
      {error && (
        <button
          onClick={() => setError(null)}
          className="bg-destructive/10 text-destructive mb-2 w-full rounded-md px-3 py-2 text-left text-xs"
          title="Закрити"
        >
          {error}
        </button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger className="hover:bg-muted flex w-full items-center gap-2 rounded-md p-2 text-left">
          <UserAvatar user={me} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{me?.name}</p>
            <p className="text-muted-foreground flex items-center gap-1.5 truncate text-xs">
              <span className={`size-1.5 shrink-0 rounded-full ${statusColor}`} />
              {statusLabel}
            </p>
          </div>
          <ChevronsUpDown className="text-muted-foreground size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" side="top" className="w-64">
          <DropdownMenuGroup>
            <DropdownMenuLabel>
              <p className="truncate">{me?.name}</p>
              <p className="text-muted-foreground truncate text-xs font-normal">
                {[me?.id, me?.department].filter(Boolean).join(" · ")}
              </p>
            </DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={async () => {
              await auth.logout()
              router.replace("/login")
            }}
          >
            <LogOut /> Вийти
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
