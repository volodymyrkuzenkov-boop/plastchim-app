"use client"

import { useMemo, useState, type DragEvent, type ReactNode } from "react"
import { cn } from "cn"
import { ChevronDown, ChevronRight, Columns3, Filter, Folder, Rows3, Search, Sigma, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import type { CubeMeta, Layout } from "./types"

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

/** Переносить поле в зону (на позицію index або в кінець), прибираючи з інших зон. */
export function moveField(layout: Layout, field: string, zone: Zone, isMeasure: boolean, index?: number): Layout {
  if ((zone === "values") !== isMeasure) return layout
  const next = removeField(layout, field)
  const list = [...next[zone]]
  list.splice(index ?? list.length, 0, field)
  return { ...next, [zone]: list }
}

export function removeField(layout: Layout, field: string): Layout {
  return {
    filters: layout.filters.filter((f) => f !== field),
    cols: layout.cols.filter((f) => f !== field),
    rows: layout.rows.filter((f) => f !== field),
    values: layout.values.filter((f) => f !== field),
  }
}

const zoneOf = (layout: Layout, field: string) => (Object.keys(layout) as Zone[]).find((z) => layout[z].includes(field))

const DRAG_TYPE = "application/x-pivot-field"

interface Group {
  id: string
  name: string
  measure: boolean
  fields: { key: string; title: string }[]
}

/** Права панель «Поля зведеної таблиці» — список полів куба і 4 області макета, як в Excel. */
export function FieldPanel({
  meta,
  layout,
  onLayoutChange,
  defer,
  onDeferChange,
  dirty,
  onUpdate,
  onClose,
  title = "Поля зведеної таблиці",
  zoneNames,
  embedded = false,
}: {
  meta: CubeMeta
  layout: Layout
  onLayoutChange: (layout: Layout) => void
  defer: boolean
  onDeferChange: (defer: boolean) => void
  dirty: boolean
  onUpdate: () => void
  onClose: () => void
  /** Заголовок панелі (для діаграми — «Поля діаграми»). */
  title?: string
  /** Інші назви областей (для діаграми: Категорії / Серії / Показники). */
  zoneNames?: Partial<Record<Zone, string>>
  /** Усередині іншого вікна (конструктор аркуша): без заголовка, тіні й «Відкласти оновлення». */
  embedded?: boolean
}) {
  const [search, setSearch] = useState("")
  const [dropTarget, setDropTarget] = useState<Zone | null>(null)

  const measureKeys = useMemo(() => new Set(meta.measures.map((m) => m.key)), [meta])
  const isMeasure = (k: string) => measureKeys.has(k)
  const titleOf = useMemo(() => {
    const map = new Map<string, string>()
    meta.measures.forEach((m) => map.set(m.key, m.title))
    meta.dimensions.forEach((d) => map.set(d.key, d.title))
    return (k: string) => map.get(k) ?? k
  }, [meta])

  const allGroups = useMemo(() => {
    const result: Group[] = []
    const add = (id: string, name: string, measure: boolean, field: { key: string; title: string }) => {
      let g = result.find((x) => x.id === id)
      if (!g) result.push((g = { id, name, measure, fields: [] }))
      g.fields.push(field)
    }
    for (const m of meta.measures) {
      const name = m.folder ? `${m.group} › ${m.folder}` : m.group
      add(`m:${name}`, name, true, m)
    }
    for (const d of meta.dimensions) {
      const name = d.subfolder ? `${d.folder} › ${d.subfolder}` : d.folder
      add(`d:${name}`, name, false, d)
    }
    return result
  }, [meta])

  // Великий куб — групи згорнуті; маленький (тестовий) — розгорнуті.
  const [closedGroups, setClosedGroups] = useState<Set<string>>(() =>
    meta.measures.length + meta.dimensions.length > 40 ? new Set(allGroups.map((g) => g.id)) : new Set()
  )

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return allGroups
    return allGroups
      .map((g) => ({ ...g, fields: g.fields.filter((f) => f.title.toLowerCase().includes(q) || g.name.toLowerCase().includes(q)) }))
      .filter((g) => g.fields.length > 0)
  }, [allGroups, search])

  const change = (fn: (l: Layout) => Layout) => onLayoutChange(fn(layout))

  const toggleField = (field: string, checked: boolean) =>
    change((l) => (checked ? moveField(l, field, isMeasure(field) ? "values" : "rows", isMeasure(field)) : removeField(l, field)))

  const onDragStart = (e: DragEvent, field: string) => {
    e.dataTransfer.setData(DRAG_TYPE, field)
    e.dataTransfer.setData("text/plain", titleOf(field))
    e.dataTransfer.effectAllowed = "move"
  }

  const drop = (e: DragEvent, zone: Zone, index?: number) => {
    e.preventDefault()
    e.stopPropagation()
    setDropTarget(null)
    const field = e.dataTransfer.getData(DRAG_TYPE)
    if (field) change((l) => moveField(l, field, zone, isMeasure(field), index))
  }

  return (
    <aside className={embedded ? "bg-background flex h-full min-h-0 flex-col rounded-md border" : "bg-background flex h-full w-[340px] flex-col border-l shadow-xl"}>
      <div className={cn("flex items-center justify-between border-b px-3 py-2", embedded && "hidden")}>
        <h2 className="text-primary text-base font-medium">{title}</h2>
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
        <div className={cn("overflow-y-auto rounded-md border py-1 text-sm", embedded ? "shrink-0" : "min-h-24 flex-1")} style={embedded ? { maxHeight: 200 } : undefined}>
          {groups.map((g) => {
            const closed = closedGroups.has(g.id) && !search
            const usedCount = g.fields.filter((f) => zoneOf(layout, f.key)).length
            return (
              <div key={g.id}>
                <button
                  type="button"
                  className="hover:bg-accent flex w-full items-center gap-1 px-2 py-0.5 text-left font-medium"
                  onClick={() => {
                    const next = new Set(closedGroups)
                    if (next.has(g.id)) next.delete(g.id)
                    else next.add(g.id)
                    setClosedGroups(next)
                  }}
                >
                  {closed ? <ChevronRight className="size-3.5 shrink-0" /> : <ChevronDown className="size-3.5 shrink-0" />}
                  {g.measure ? <Sigma className="size-3.5 shrink-0" /> : <Folder className="size-3.5 shrink-0" />}
                  <span className="truncate">{g.name}</span>
                  {usedCount > 0 && <span className="text-primary ml-auto text-xs">{usedCount}</span>}
                </button>
                {!closed &&
                  g.fields.map((f) => {
                    const used = !!zoneOf(layout, f.key)
                    return (
                      <label
                        key={f.key}
                        draggable
                        onDragStart={(e) => onDragStart(e, f.key)}
                        title={f.key}
                        className="hover:bg-accent flex cursor-grab items-center gap-2 py-0.5 pr-2 pl-9"
                      >
                        <input type="checkbox" className="accent-primary" checked={used} onChange={(e) => toggleField(f.key, e.target.checked)} />
                        <span className={cn("truncate", used && "font-semibold")}>{f.title}</span>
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
        <div className={cn("grid shrink-0 grid-cols-2 grid-rows-2 gap-2", embedded ? "h-56" : "h-72")}>
          {zones.map((z) => (
            <div
              key={z.key}
              onDragOver={(e) => {
                e.preventDefault()
                setDropTarget(z.key)
              }}
              onDragLeave={() => setDropTarget((t) => (t === z.key ? null : t))}
              onDrop={(e) => drop(e, z.key)}
              className={cn("flex min-h-0 flex-col rounded-md border", dropTarget === z.key && "border-primary bg-primary/5")}
            >
              <div className="text-muted-foreground flex items-center gap-1.5 border-b px-2 py-1 text-xs font-medium uppercase">
                {z.icon}
                {zoneNames?.[z.key] ?? z.title}
              </div>
              <div className="flex min-h-0 flex-1 flex-col gap-1 overflow-auto p-1">
                {layout[z.key].map((f, i, list) => (
                  <div
                    key={f}
                    draggable
                    onDragStart={(e) => onDragStart(e, f)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => drop(e, z.key, i)}
                    className="bg-muted/60 flex cursor-grab items-center rounded border text-xs"
                  >
                    <span className="flex-1 truncate px-2 py-1" title={titleOf(f)}>
                      {z.key === "values" ? `Σ ${titleOf(f)}` : titleOf(f)}
                    </span>
                    <DropdownMenu>
                      <DropdownMenuTrigger className="text-muted-foreground hover:text-foreground rounded p-1" aria-label={`Дії з полем ${titleOf(f)}`}>
                        <ChevronDown className="size-3.5" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-56">
                        <DropdownMenuItem disabled={i === 0} onClick={() => change((l) => moveField(l, f, z.key, isMeasure(f), i - 1))}>
                          Перемістити вгору
                        </DropdownMenuItem>
                        <DropdownMenuItem disabled={i === list.length - 1} onClick={() => change((l) => moveField(l, f, z.key, isMeasure(f), i + 1))}>
                          Перемістити вниз
                        </DropdownMenuItem>
                        <DropdownMenuItem disabled={i === 0} onClick={() => change((l) => moveField(l, f, z.key, isMeasure(f), 0))}>
                          Перемістити на початок
                        </DropdownMenuItem>
                        <DropdownMenuItem disabled={i === list.length - 1} onClick={() => change((l) => moveField(l, f, z.key, isMeasure(f)))}>
                          Перемістити в кінець
                        </DropdownMenuItem>
                        {z.key !== "values" && (
                          <>
                            <DropdownMenuSeparator />
                            {(["filters", "rows", "cols"] as Zone[])
                              .filter((target) => target !== z.key)
                              .map((target) => (
                                <DropdownMenuItem key={target} onClick={() => change((l) => moveField(l, f, target, false))}>
                                  Перемістити {zoneTitles[target]}
                                </DropdownMenuItem>
                              ))}
                          </>
                        )}
                        <DropdownMenuSeparator />
                        <DropdownMenuItem variant="destructive" onClick={() => change((l) => removeField(l, f))}>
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

        <div className={cn("flex items-center justify-between gap-2 pt-1", embedded && "hidden")}>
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
