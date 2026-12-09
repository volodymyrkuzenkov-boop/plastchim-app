"use client"

import { useState } from "react"
import { cn } from "cn"
import { Filter } from "lucide-react"

import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { FilterEditor, useMembers } from "./filter-editor"
import { isFilterActive } from "./pivot"
import type { CubeMeta, FieldFilter, Filters, MembersResult } from "./types"

function FieldEditor({
  field,
  meta,
  filters,
  loadMembers,
  onFilterChange,
  close,
}: {
  field: string
  meta: CubeMeta
  filters: Filters
  loadMembers: (field: string) => Promise<MembersResult>
  onFilterChange: (field: string, filter: FieldFilter) => void
  close: () => void
}) {
  const members = useMembers(field, loadMembers)
  return (
    <FilterEditor
      key={field}
      title={meta.dimensions.find((d) => d.key === field)?.title ?? field}
      field={field}
      filter={filters[field] ?? {}}
      members={members}
      measures={meta.measures}
      withSort={false}
      withValueFilter={false}
      onApply={(f) => {
        onFilterChange(field, f)
        close()
      }}
      onCancel={close}
    />
  )
}

/** Модальне вікно фільтрів звіту (поля з області «Фільтри»), як поля над зведеною таблицею в Excel. */
export function FiltersDialog({
  open,
  onOpenChange,
  fields,
  initialField,
  meta,
  filters,
  loadMembers,
  onFilterChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  fields: string[]
  initialField?: string
  meta: CubeMeta
  filters: Filters
  loadMembers: (field: string) => Promise<MembersResult>
  onFilterChange: (field: string, filter: FieldFilter) => void
}) {
  const [picked, setPicked] = useState(initialField)
  const field = picked && fields.includes(picked) ? picked : fields[0]
  const title = (k: string) => meta.dimensions.find((d) => d.key === k)?.title ?? k

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Фільтри звіту</DialogTitle>
          <DialogDescription>
            Відбір даних куба за полями з області «Фільтри». Поля в рядках і стовпцях фільтруються кнопкою ▼ у заголовку таблиці.
          </DialogDescription>
        </DialogHeader>

        {fields.length === 0 ? (
          <p className="text-muted-foreground rounded-md border border-dashed p-6 text-center text-sm">
            Перетягніть поле в область «Фільтри» на панелі полів
          </p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-[170px_1fr]">
            <nav className="flex flex-row flex-wrap gap-1 sm:flex-col">
              {fields.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setPicked(f)}
                  className={cn("hover:bg-accent flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm", f === field && "bg-accent font-medium")}
                >
                  <span className="flex-1 truncate">{title(f)}</span>
                  {isFilterActive(filters[f]) && <Filter className="text-primary size-3.5" />}
                </button>
              ))}
            </nav>
            {field && (
              <FieldEditor
                key={field}
                field={field}
                meta={meta}
                filters={filters}
                loadMembers={loadMembers}
                onFilterChange={onFilterChange}
                close={() => onOpenChange(false)}
              />
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
