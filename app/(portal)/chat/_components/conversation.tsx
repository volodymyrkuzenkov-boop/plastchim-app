"use client"

import { Fragment, useEffect, useMemo, useRef, useState } from "react"
import { useParams } from "next/navigation"
import {
  Bot,
  Check,
  ChevronDown,
  Eye,
  Folder,
  SendHorizontal,
  Share2,
  Sparkles,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Textarea } from "@/components/ui/textarea"
import { canManage, canWrite, roleLabel } from "@/lib/chat/permissions"
import { chatActions, useChatStore } from "@/lib/chat/store"
import { useChatHydrated } from "@/lib/chat/sync-provider"
import { MODELS, modelLabel, type Message, type User } from "@/lib/chat/types"
import { cn } from "@/lib/utils"

import { ShareChatDialog } from "./chat-item"
import { useChatWithAccess } from "./hooks"
import { UserAvatar } from "./user-avatar"

const timeFmt = new Intl.DateTimeFormat("uk-UA", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
})

export function Conversation() {
  return useChatHydrated() ? <ConversationView /> : null
}

function ConversationView() {
  const { chatId } = useParams<{ chatId: string }>()
  const { chat, access, project, userId } = useChatWithAccess(chatId)
  const users = useChatStore((s) => s.users)
  const allMessages = useChatStore((s) => s.messages)
  const messages = useMemo(
    () =>
      allMessages
        .filter((m) => m.chatId === chatId)
        .sort((a, b) => a.createdAt - b.createdAt),
    [allMessages, chatId]
  )
  const [input, setInput] = useState("")
  const [shareOpen, setShareOpen] = useState(false)
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" })
  }, [messages.length])

  if (!chat || !access) {
    return (
      <div className="text-muted-foreground flex flex-1 items-center justify-center p-6 text-sm">
        Чат не знайдено або у вас немає до нього доступу.
      </div>
    )
  }

  const writable = canWrite(access)
  const userById = (id: string) => users.find((u) => u.id === id)

  // Усі, хто бачить чат: власник, індивідуальний доступ, учасники проєкту.
  const participantIds = [
    chat.ownerId,
    ...chat.shares.map((s) => s.userId),
    ...(project ? [project.ownerId, ...project.members.map((m) => m.userId)] : []),
  ].filter((id, i, arr) => arr.indexOf(id) === i)

  function send() {
    const text = input.trim()
    if (!text || !chat) return
    chatActions.sendMessage(chat.id, text)
    setInput("")
  }

  return (
    <section className="flex min-w-0 flex-1 flex-col">
      {/* Header */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b px-4 py-2">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium">{chat.title}</p>
          <p className="text-muted-foreground flex items-center gap-1 text-xs">
            {project ? (
              <>
                <Folder className="size-3" /> {project.name}
              </>
            ) : chat.ownerId === userId ? (
              "Особистий чат"
            ) : (
              `Від: ${userById(chat.ownerId)?.name}`
            )}
          </p>
        </div>

        <div className="flex -space-x-1.5">
          {participantIds.slice(0, 5).map((id) => (
            <UserAvatar key={id} user={userById(id)} className="size-6 text-[10px]" />
          ))}
        </div>

        <Badge variant="outline">
          {access === "viewer" && <Eye />}
          {roleLabel[access]}
        </Badge>

        {canManage(access) && (
          <Button variant="outline" size="sm" onClick={() => setShareOpen(true)}>
            <Share2 /> Поділитися
          </Button>
        )}

        <DropdownMenu>
          <DropdownMenuTrigger
            disabled={!writable}
            render={<Button variant="outline" size="sm" />}
          >
            {chat.model === "auto" ? <Sparkles /> : <Bot />} {modelLabel(chat.model)}
            <ChevronDown />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            {MODELS.map((m, i) => (
              <Fragment key={m.id}>
                {/* роздільник після «Авто» і перед ще не підключеними */}
                {(i === 1 || (!m.available && MODELS[i - 1]?.available)) && (
                  <DropdownMenuSeparator />
                )}
                <DropdownMenuItem
                  disabled={!m.available}
                  onClick={() => chatActions.setModel(chat.id, m.id)}
                >
                  {m.id === "auto" ? <Sparkles /> : <Bot />}
                  <div className="flex min-w-0 flex-col">
                    <span>{m.label}</span>
                    <span className="text-muted-foreground text-xs">{m.hint}</span>
                  </div>
                  {m.id === chat.model && <Check className="ml-auto" />}
                </DropdownMenuItem>
              </Fragment>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Messages */}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex max-w-3xl flex-col gap-5 p-4">
          {messages.length === 0 && (
            <p className="text-muted-foreground py-16 text-center text-sm">
              {writable
                ? "Почніть розмову — напишіть повідомлення нижче"
                : "У чаті ще немає повідомлень"}
            </p>
          )}
          {messages.map((m) => (
            <MessageRow
              key={m.id}
              message={m}
              author={userById(m.authorId)}
              mine={m.role === "user" && m.authorId === userId}
            />
          ))}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Composer */}
      <div className="border-t p-4">
        {writable ? (
          <div className="mx-auto flex max-w-3xl items-end gap-2">
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault()
                  send()
                }
              }}
              placeholder="Напишіть повідомлення… (Enter — надіслати, Shift+Enter — новий рядок)"
              className="max-h-40 min-h-11 resize-none"
              rows={1}
            />
            <Button size="icon" onClick={send} disabled={!input.trim()}>
              <SendHorizontal />
            </Button>
          </div>
        ) : (
          <p className="text-muted-foreground flex items-center justify-center gap-2 text-sm">
            <Eye className="size-4" /> Режим перегляду: ви бачите історію, але не можете писати
          </p>
        )}
      </div>

      <ShareChatDialog chat={chat} open={shareOpen} onOpenChange={setShareOpen} />
    </section>
  )
}

function MessageRow({
  message: m,
  author,
  mine,
}: {
  message: Message
  author: User | undefined
  mine: boolean
}) {
  const isAssistant = m.role === "assistant"
  return (
    <div className={cn("flex gap-3", mine && "flex-row-reverse")}>
      {isAssistant ? (
        <span className="bg-primary text-primary-foreground inline-flex size-7 shrink-0 items-center justify-center rounded-full">
          <Bot className="size-4" />
        </span>
      ) : (
        <UserAvatar user={author} />
      )}
      <div className={cn("flex max-w-[80%] flex-col gap-1", mine && "items-end")}>
        <span className="text-muted-foreground text-xs">
          {isAssistant ? modelLabel(m.model) : mine ? "Ви" : author?.name}
          {" · "}
          {timeFmt.format(m.createdAt)}
        </span>
        <div
          className={cn(
            "rounded-2xl px-4 py-2 text-sm whitespace-pre-wrap",
            mine ? "bg-primary text-primary-foreground" : "bg-muted"
          )}
        >
          {m.text}
        </div>
      </div>
    </div>
  )
}
