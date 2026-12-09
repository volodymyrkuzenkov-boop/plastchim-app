"use client"

import { useMemo, useState, type DragEvent, type ReactNode } from "react"
import { cn } from "cn"
import {
  ChevronDown,
  ChevronRight,
  Columns3,
  Filter,
  Folder,
  Rows3,
  Search,
  Sigma,
  X,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { dimensions, fieldTitle, isMeasure, measures, type FieldKey } from "./cube-data"
import type { Layout } from "./pivot"

export type Zone = keyof Layout

const zones: { key: Zone; title: string; icon: ReactNode }[] = [
  { key: "filters", title: "Фільтри", icon: <Filter className="size-3.5" /> },
  { key: "cols", title: "Стовпці", icon: <Columns3 className="size-3.5" /> },
  { key: "rows", title: "Рядки", icon: <Rows3 className="size-3.5" /> },
  { key: "values", title: "Значення", icon: <Sigma className="size-3.5" /> },
]

const zoneTitles: Record<Zone, string> = {
  filters: "до фільтрів звіту",
  cols: "до підписів стовпців",
  rows: "до підписів рядків",
  values: "до значень",
}

const canDrop = (field: FieldKey, zone: Zone) => (zone === "values") === isMeasure(field)

/** Переносить поле в зону (на позицію index або в кінець), прибираючи з інших зон. */
export function moveField(layout: Layout, field: FieldKey, zone: Zone, index?: number): Layout {
  if (!canDrop(field, zone)) return layout
  const next: Layout = {
    filters: layout.filters.filter((f) => f !== field),
    cols: layout.cols.filter((f) => f !== field),
    rows: layout.rows.filter((f) => f !== field),
    values: layout.values.filter((f) => f !== field),
  }
  const list = [...(next[zone] as FieldKey[])]
  list.splice(index ?? list.length, 0, field)
  return { ...next, [zone]: list } as Layout
}

export function removeField(layout: Layout, field: FieldKey): Layout {
  return {
    filters: layout.filters.filter((f) => f !== field),
    cols: layout.cols.filter((f) => f !== field),
    rows: layout.rows.filter((f) => f !== field),
    values: layout.values.filter((f) => f !== field),
  }
}

const zoneOf = (layout: Layout, field: FieldKey) =>
  (Object.keys(layout) as Zone[]).find((z) => (layout[z] as FieldKey[]).includes(field))

const DRAG_TYPE = "application/x-pivot-field"

/** Права панель «Поля зведеної таблиці» — список полів куба і 4 області макета, як в Excel. */
export function FieldPanel({
  layout,
  onLayoutChange,
  defer,
  onDeferChange,
  dirty,
  onUpdate,
  onClose,
}: {
  layout: Layout
  onLayoutChange: (layout: Layout) => void
  defer: boolean
  onDeferChange: (defer: boolean) => void
  dirty: boolean
  onUpdate: () => void
  onClose: () => void
}) {
  const [search, setSearch] = useState("")
  const [closedGroups, setClosedGroups] = useState<Set<string>>(new Set())
  const [dropTarget, setDropTarget] = useState<Zone | null>(null)

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase()
    const match = (t: string) => !q || t.toLowerCase().includes(q)
    const result: { name: string; measure: boolean; fields: FieldKey[] }[] = []
    for (const m of measures) {
      if (!match(m.title)) continue
      let g = result.find((x) => x.measure && x.name === m.group)
      if (!g) result.push((g = { name: m.group, measure: true, fields: [] }))
      g.fields.push(m.key)
    }
    for (const d of dimensions) {
      if (!match(d.title)) continue
      let g = result.find((x) => !x.measure && x.name === d.folder)
      if (!g) result.push((g = { name: d.folder, measure: false, fields: [] }))
      g.fields.push(d.key)
    }
    return result
  }, [search])

  const toggleField = (field: FieldKey, checked: boolean) => {
    if (!checked) onLayoutChange(removeField(layout, field))
    else onLayoutChange(moveField(layout, field, isMeasure(field) ? "values" : "rows"))
  }

  const onDragStart = (e: DragEvent, field: FieldKey) => {
    e.dataTransfer.setData(DRAG_TYPE, field)
    e.dataTransfer.setData("text/plain", field)
    e.dataTransfer.effectAllowed = "move"
  }

  const readDrag = (e: DragEvent) => (e.dataTransfer.getData(DRAG_TYPE) || null) as FieldKey | null

  const drop = (e: DragEvent, zone: Zone, index?: number) => {
    e.preventDefault()
    e.stopPropagation()
    setDropTarget(null)
    const field = readDrag(e)
    if (field) onLayoutChange(moveField(layout, field, zone, index))
  }

  return (
    <aside className="bg-background flex h-full w-[340px] flex-col border-l shadow-xl">
      <div className="flex items-center justify-between border-b px-3 py-2">
        <h2 className="text-primary text-base font-medium">Поля зведеної таблиці</h2>
        <Button variant="ghost" size="icon-sm" onClick={onClose} aria-label="Закрити панель полів">
          <X />
        </Button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-2 p-3">
        <div className="relative">
          <input
            className="border-input bg-background h-8 w-full rounded-md border px-2 pr-8 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
            placeholder="Пошук"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <Search className="text-muted-foreground pointer-events-none absolute top-2 right-2 size-4" />
        </div>

        {/* Список полів куба */}
        <div className="min-h-32 flex-1 overflow-auto rounded-md border py-1 text-sm">
          {groups.map((g) => {
            const id = `${g.measure ? "m" : "d"}:${g.name}`
            const closed = closedGroups.has(id) && !search
            return (
              <div key={id}>
                <button
                  type="button"
                  className="hover:bg-accent flex w-full items-center gap-1 px-2 py-0.5 text-left font-medium"
                  onClick={() => {
                    const next = new Set(closedGroups)
                    if (next.has(id)) next.delete(id)
                    else next.add(id)
                    setClosedGroups(next)
                  }}
                >
                  {closed ? <ChevronRight className="size-3.5" /> : <ChevronDown className="size-3.5" />}
                  {g.measure ? <Sigma className="size-3.5" /> : <Folder className="size-3.5" />}
                  {g.name}
                </button>
                {!closed &&
                  g.fields.map((f) => {
                    const used = !!zoneOf(layout, f)
                    return (
                      <label
                        key={f}
                        draggable
                        onDragStart={(e) => onDragStart(e, f)}
                        className="hover:bg-accent flex cursor-grab items-center gap-2 py-0.5 pr-2 pl-9"
                      >
                        <input
                          type="checkbox"
                          className="accent-primary"
                          checked={used}
                          onChange={(e) => toggleField(f, e.target.checked)}
                        />
                        <span className={cn("truncate", used && "font-semibold")}>{fieldTitle(f)}</span>
                      </label>
                    )
                  })}
              </div>
            )
          })}
          {groups.length === 0 && <p className="text-muted-foreground px-2 py-1">Нічого не знайдено</p>}
        </div>

        <p className="text-muted-foreground text-xs">Перетягніть поля між такими областями:</p>

        {/* Області макета 2×2 */}
        <div className="grid h-72 shrink-0 grid-cols-2 grid-rows-2 gap-2">
          {zones.map((z) => (
            <div
              key={z.key}
              onDragOver={(e) => {
                e.preventDefault()
                setDropTarget(z.key)
              }}
              onDragLeave={() => setDropTarget((t) => (t === z.key ? null : t))}
              onDrop={(e) => drop(e, z.key)}
              className={cn(
                "flex min-h-0 flex-col rounded-md border",
                dropTarget === z.key && "border-primary bg-primary/5"
              )}
            >
              <div className="text-muted-foreground flex items-center gap-1.5 border-b px-2 py-1 text-xs font-medium uppercase">
                {z.icon}
                {z.title}
              </div>
              <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-auto p-1">
                {(layout[z.key] as FieldKey[]).map((f, i, list) => (
                  <div
                    key={f}
                    draggable
                    onDragStart={(e) => onDragStart(e, f)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => drop(e, z.key, i)}
                    className="bg-muted/60 flex cursor-grab items-center rounded border text-xs"
                  >
                    <span className="flex-1 truncate px-2 py-1">
                      {z.key === "values" ? `Σ ${fieldTitle(f)}` : fieldTitle(f)}
                    </span>
                    <DropdownMenu>
                      <DropdownMenuTrigger
                        className="text-muted-foreground hover:text-foreground rounded p-1"
                        aria-label={`Дії з полем ${fieldTitle(f)}`}
                      >
                        <ChevronDown className="size-3.5" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-56">
                        <DropdownMenuItem disabled={i === 0} onClick={() => onLayoutChange(moveField(layout, f, z.key, i - 1))}>
                          Перемістити вгору
                        </DropdownMenuItem>
                        <DropdownMenuItem disabled={i === list.length - 1} onClick={() => onLayoutChange(moveField(layout, f, z.key, i + 1))}>
                          Перемістити вниз
                        </DropdownMenuItem>
                        <DropdownMenuItem disabled={i === 0} onClick={() => onLayoutChange(moveField(layout, f, z.key, 0))}>
                          Перемістити на початок
                        </DropdownMenuItem>
                        <DropdownMenuItem disabled={i === list.length - 1} onClick={() => onLayoutChange(moveField(layout, f, z.key))}>
                          Перемістити в кінець
                        </DropdownMenuItem>
                        {z.key !== "values" && (
                          <>
                            <DropdownMenuSeparator />
                            {(["filters", "rows", "cols"] as Zone[])
                              .filter((target) => target !== z.key)
                              .map((target) => (
                                <DropdownMenuItem key={target} onClick={() => onLayoutChange(moveField(layout, f, target))}>
                                  Перемістити {zoneTitles[target]}
                                </DropdownMenuItem>
                              ))}
                          </>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onClick={() => onLayoutChange(removeField(layout, f))}>
                          Видалити поле
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="flex items-center justify-between gap-2 pt-1">
          <label className="flex items-center gap-2 text-xs">
            <input type="checkbox" className="accent-primary" checked={defer} onChange={(e) => onDeferChange(e.target.checked)} />
            Відкласти оновлення макета
          </label>
          <Button size="sm" variant="outline" disabled={!defer || !dirty} onClick={onUpdate}>
            Оновити
          </Button>
        </div>
      </div>
    </aside>
  )
}
