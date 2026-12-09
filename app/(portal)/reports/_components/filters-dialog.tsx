"use client"

import { useMemo, useState } from "react"
import { cn } from "cn"
import { Filter } from "lucide-react"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { fieldTitle, type DimKey, type Fact } from "./cube-data"
import { FilterEditor } from "./filter-editor"
import { distinctValues, isFilterActive, type FieldFilter, type Filters } from "./pivot"

/** Модальне вікно фільтрів звіту (поля з області «Фільтри»), як поля над зведеною таблицею в Excel. */
export function FiltersDialog({
  open,
  onOpenChange,
  fields,
  initialField,
  filters,
  allFacts,
  onFilterChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  fields: DimKey[]
  initialField?: DimKey
  filters: Filters
  allFacts: Fact[]
  onFilterChange: (field: DimKey, filter: FieldFilter) => void
}) {
  const [picked, setPicked] = useState<DimKey | undefined>(initialField)
  const field = picked && fields.includes(picked) ? picked : fields[0]
  const values = useMemo(() => (field ? distinctValues(allFacts, field) : []), [allFacts, field])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Фільтри звіту</DialogTitle>
          <DialogDescription>
            Відбір даних куба за полями з області «Фільтри». Інші поля фільтруються кнопкою ▼ у заголовку таблиці.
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
                  className={cn(
                    "hover:bg-accent flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm",
                    f === field && "bg-accent font-medium"
                  )}
                >
                  <span className="flex-1 truncate">{fieldTitle(f)}</span>
                  {isFilterActive(filters[f]) && <Filter className="text-primary size-3.5" />}
                </button>
              ))}
            </nav>
            {field && (
              <FilterEditor
                key={field}
                field={field}
                filter={filters[field] ?? {}}
                values={values}
                withSort={false}
                withValueFilter={false}
                onApply={(f) => {
                  onFilterChange(field, f)
                  onOpenChange(false)
                }}
                onCancel={() => onOpenChange(false)}
              />
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
