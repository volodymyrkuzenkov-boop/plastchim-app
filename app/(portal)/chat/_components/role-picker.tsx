"use client"

import { Check, ChevronDown } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { roleLabel } from "@/lib/chat/permissions"
import type { AccessRole } from "@/lib/chat/types"

const ROLES: AccessRole[] = ["viewer", "editor"]

export function RolePicker({
  value,
  onChange,
}: {
  value: AccessRole | null
  onChange: (role: AccessRole | null) => void
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="sm" className="text-xs" />}
      >
        {value ? roleLabel[value] : "Немає доступу"}
        <ChevronDown />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {ROLES.map((r) => (
          <DropdownMenuItem key={r} onClick={() => onChange(r)}>
            {roleLabel[r]}
            {value === r && <Check className="ml-auto" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onClick={() => onChange(null)}>
          Немає доступу
          {value === null && <Check className="ml-auto" />}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
