"use client"

import { useState } from "react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ChartTypePicker } from "./chart-type-picker"
import type { SheetView } from "./view-picker"

/** «Новий аркуш»: назва і що показувати — зведену таблицю або діаграму. Куб підключається вже на аркуші. */
export function AddSheetDialog({
  open,
  onOpenChange,
  defaultName,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  defaultName: string
  onSubmit: (name: string, view: SheetView) => void
}) {
  const [name, setName] = useState(defaultName)
  const [view, setView] = useState<SheetView>({ kind: "pivot", chart: null })

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            if (!name.trim()) return
            onSubmit(name.trim(), view)
            onOpenChange(false)
          }}
        >
          <DialogHeader>
            <DialogTitle>Новий аркуш</DialogTitle>
            <DialogDescription>Виберіть, що показувати. Поля й тип налаштуєте на аркуші кнопкою «Тип і поля».</DialogDescription>
          </DialogHeader>
          <div className="grid gap-1.5">
            <Label htmlFor="sheet-name">Назва</Label>
            <Input id="sheet-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} autoFocus required />
          </div>
          <ChartTypePicker value={view} onChange={setView} />
          <DialogFooter>
            <Button type="submit">Додати</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
