"use client"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { roleLabel } from "@/lib/chat/permissions"
import { useChatStore } from "@/lib/chat/store"
import type { AccessRole, Member } from "@/lib/chat/types"

import { RolePicker } from "./role-picker"
import { UserAvatar } from "./user-avatar"

/** Керування доступом користувачів до чату або проєкту. */
export function AccessDialog({
  open,
  onOpenChange,
  title,
  description,
  ownerId,
  members,
  onSet,
  note,
  readOnly = false,
}: {
  readOnly?: boolean
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  ownerId: string
  members: Member[]
  onSet: (userId: string, role: AccessRole | null) => void
  note?: string
}) {
  const users = useChatStore((s) => s.users)
  const owner = users.find((u) => u.id === ownerId)

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <ul className="flex flex-col gap-1">
          <li className="flex items-center gap-3 rounded-md px-2 py-1.5">
            <UserAvatar user={owner} />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{owner?.name}</p>
              <p className="text-muted-foreground text-xs">{owner?.department}</p>
            </div>
            <span className="text-muted-foreground px-3 text-xs">Власник</span>
          </li>
          {users
            .filter((u) => u.id !== ownerId)
            .map((u) => (
              <li
                key={u.id}
                className="hover:bg-muted/50 flex items-center gap-3 rounded-md px-2 py-1.5"
              >
                <UserAvatar user={u} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{u.name}</p>
                  <p className="text-muted-foreground text-xs">{u.department}</p>
                </div>
                {readOnly ? (
                  <span className="text-muted-foreground px-3 text-xs">
                    {(() => {
                      const r = members.find((m) => m.userId === u.id)?.role
                      return r ? roleLabel[r] : "Немає доступу"
                    })()}
                  </span>
                ) : (
                  <RolePicker
                    value={members.find((m) => m.userId === u.id)?.role ?? null}
                    onChange={(role) => onSet(u.id, role)}
                  />
                )}
              </li>
            ))}
        </ul>

        {note && <p className="text-muted-foreground text-xs">{note}</p>}
      </DialogContent>
    </Dialog>
  )
}
