"use client"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"

/** Діалог з одним полем: назва папки / звіту / аркуша. */
export function NameDialog({
  open,
  onOpenChange,
  title,
  initial = "",
  submitLabel = "Зберегти",
  maxLength = 200,
  onSubmit,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  initial?: string
  submitLabel?: string
  maxLength?: number
  onSubmit: (value: string) => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <form
          key={open ? "open" : "closed"}
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            const value = String(new FormData(e.currentTarget).get("name") ?? "").trim()
            if (!value) return
            onSubmit(value)
            onOpenChange(false)
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          <Input name="name" defaultValue={initial} maxLength={maxLength} autoFocus required />
          <DialogFooter>
            <Button type="submit">{submitLabel}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
