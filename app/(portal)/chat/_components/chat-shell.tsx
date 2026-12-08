"use client"

import { Suspense, type ReactNode } from "react"

import { Skeleton } from "@/components/ui/skeleton"
import { useChatStore } from "@/lib/chat/store"
import { ChatSyncProvider, useChatHydrated } from "@/lib/chat/sync-provider"

import { ChatSidebar } from "./chat-sidebar"

export function ChatSidebarSkeleton({ message }: { message?: string | null }) {
  return (
    <div className="hidden w-72 shrink-0 flex-col gap-2 border-r p-3 md:flex">
      <Skeleton className="h-9" />
      <Skeleton className="h-6 w-2/3" />
      <Skeleton className="h-6" />
      <Skeleton className="h-6" />
      {message && <p className="text-destructive mt-2 text-xs">{message}</p>}
    </div>
  )
}

function HydratedSidebar() {
  const ready = useChatHydrated()
  const error = useChatStore((s) => s.error)
  return ready ? <ChatSidebar /> : <ChatSidebarSkeleton message={error} />
}

export function ChatShell({ children }: { children: ReactNode }) {
  return (
    <ChatSyncProvider>
      <div className="flex h-[calc(100svh-3.5rem)] min-h-0">
        {/* Сайдбар читає id чату з URL — тому за Suspense. */}
        <Suspense fallback={<ChatSidebarSkeleton />}>
          <HydratedSidebar />
        </Suspense>
        <div className="flex min-w-0 flex-1 flex-col">{children}</div>
      </div>
    </ChatSyncProvider>
  )
}
