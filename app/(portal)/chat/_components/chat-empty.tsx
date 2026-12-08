"use client"

import { useRouter } from "next/navigation"
import { MessageSquare, Plus } from "lucide-react"

import { Button } from "@/components/ui/button"
import { chatActions } from "@/lib/chat/store"

export function ChatEmpty() {
  const router = useRouter()
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <div className="bg-muted flex size-12 items-center justify-center rounded-full">
        <MessageSquare className="size-6" />
      </div>
      <div className="space-y-1">
        <p className="font-medium">Оберіть чат зліва або створіть новий</p>
        <p className="text-muted-foreground text-sm">
          Чати можна групувати в проєкти та ділитися ними з колегами.
        </p>
      </div>
      <Button onClick={() => router.push(`/chat/${chatActions.createChat()}`)}>
        <Plus /> Новий чат
      </Button>
    </div>
  )
}
