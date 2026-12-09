"use client"

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { createPortal } from "react-dom"
import { cn } from "cn"
import {
  ArrowDownAZ,
  ArrowDownZA,
  ChevronDown,
  ChevronRight,
  Filter,
  FilterX,
  LoaderCircle,
  Search,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { isFilterActive, labelOps, valueOps } from "./pivot"
import type { FieldFilter, LabelOp, MeasureField, MembersResult, ValueOp } from "./types"

export interface MembersState {
  data?: MembersResult
  error?: string
}

/** Завантажує елементи поля для списку фільтра (кеш — на боці звіту). */
export function useMembers(field: string, load: (field: string) => Promise<MembersResult>): MembersState {
  const [state, setState] = useState<{ field: string } & MembersState>({ field: "" })
  useEffect(() => {
    let alive = true
    load(field).then(
      (data) => alive && setState({ field, data }),
      (e: unknown) => alive && setState({ field, error: e instanceof Error ? e.message : String(e) })
    )
    return () => {
      alive = false
    }
  }, [field, load])
  return state.field === field ? state : {}
}

const selectCls =
  "border-input bg-background h-7 w-full rounded-md border px-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
const inputCls = selectCls

/**
 * Редактор фільтра поля, як у Excel: сортування, фільтри підписів і значень,
 * пошук і список елементів з галочками. Використовується в заголовку таблиці й у вікні «Фільтри».
 */
export function FilterEditor({
  title,
  fieldChoices,
  field,
  onFieldChange,
  filter,
  members,
  measures,
  withSort = true,
  withValueFilter = true,
  onApply,
  onCancel,
}: {
  title: string
  /** Поля для «Виділити поле» (кілька полів у рядках/стовпцях). */
  fieldChoices?: { key: string; title: string }[]
  field: string
  onFieldChange?: (field: string) => void
  filter: FieldFilter
  members: MembersState
  measures: MeasureField[]
  withSort?: boolean
  withValueFilter?: boolean
  onApply: (filter: FieldFilter) => void
  onCancel: () => void
}) {
  const all = useMemo(() => members.data?.members ?? [], [members.data])
  const [search, setSearch] = useState("")
  // null = «як у фільтрі» (усі, якщо фільтра немає) — поки список ще вантажиться.
  const [picked, setPicked] = useState<Set<string> | null>(filter.include ? new Set(filter.include) : null)
  const selected = useMemo(() => picked ?? new Set(all.map((m) => m.key)), [picked, all])
  const [labelOpen, setLabelOpen] = useState(!!filter.label)
  const [labelOp, setLabelOp] = useState<LabelOp>(filter.label?.op ?? "contains")
  const [labelText, setLabelText] = useState(filter.label?.text ?? "")
  const [valueOpen, setValueOpen] = useState(!!filter.value)
  const [valueMeasure, setValueMeasure] = useState(filter.value?.measure ?? measures[0]?.key ?? "")
  const [valueOp, setValueOp] = useState<ValueOp>(filter.value?.op ?? "gt")
  const [valueAmount, setValueAmount] = useState(filter.value ? String(filter.value.amount) : "")

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = q ? all.filter((m) => m.caption.toLowerCase().includes(q)) : all
    return list.slice(0, 1000) // великі виміри: показуємо перші 1000, решту — через пошук
  }, [all, search])

  const allShownChecked = shown.length > 0 && shown.every((m) => selected.has(m.key))
  const someShownChecked = shown.some((m) => selected.has(m.key))

  const toggleAll = () => {
    const next = new Set(selected)
    for (const m of shown) {
      if (allShownChecked) next.delete(m.key)
      else next.add(m.key)
    }
    setPicked(next)
  }

  const toggle = (key: string) => {
    const next = new Set(selected)
    if (next.has(key)) next.delete(key)
    else next.add(key)
    setPicked(next)
  }

  const apply = () => {
    let include: string[] | undefined = filter.include
    if (members.data) {
      // Як в Excel: якщо є пошук — лишаються тільки знайдені й відмічені елементи.
      const keys = search.trim() ? shown.filter((m) => selected.has(m.key)).map((m) => m.key) : all.filter((m) => selected.has(m.key)).map((m) => m.key)
      include = keys.length === all.length && !members.data.truncated ? undefined : keys
    }
    const amount = Number(valueAmount.replace(",", "."))
    onApply({
      sort: filter.sort,
      include,
      label: labelOpen && labelText.trim() ? { op: labelOp, text: labelText.trim() } : undefined,
      value:
        withValueFilter && valueOpen && valueAmount.trim() && !Number.isNaN(amount) && valueMeasure
          ? { measure: valueMeasure, op: valueOp, amount }
          : undefined,
    })
  }

  const menuItem = "hover:bg-accent flex w-full items-center gap-2 rounded px-2 py-1.5 text-left text-xs disabled:pointer-events-none disabled:opacity-40"

  return (
    <div className="flex w-full flex-col gap-1 text-xs">
      {fieldChoices && fieldChoices.length > 1 && (
        <label className="mb-1 flex flex-col gap-1">
          <span className="text-muted-foreground">Виділити поле:</span>
          <select className={selectCls} value={field} onChange={(e) => onFieldChange?.(e.target.value)}>
            {fieldChoices.map((f) => (
              <option key={f.key} value={f.key}>{f.title}</option>
            ))}
          </select>
        </label>
      )}

      {withSort && (
        <>
          <button type="button" className={cn(menuItem, filter.sort === "asc" && "font-semibold")} onClick={() => onApply({ ...filter, sort: "asc" })}>
            <ArrowDownAZ className="size-4" /> Сортування від А до Я
          </button>
          <button type="button" className={cn(menuItem, filter.sort === "desc" && "font-semibold")} onClick={() => onApply({ ...filter, sort: "desc" })}>
            <ArrowDownZA className="size-4" /> Сортування від Я до А
          </button>
          <div className="bg-border my-1 h-px" />
        </>
      )}

      <button type="button" className={menuItem} disabled={!isFilterActive(filter)} onClick={() => onApply({ sort: filter.sort })}>
        <FilterX className="size-4" /> Видалити фільтр із «{title}»
      </button>

      <button type="button" className={menuItem} onClick={() => setLabelOpen((o) => !o)}>
        <span className="size-4" />
        <span className="flex-1">Фільтри підписів</span>
        {labelOpen ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
      </button>
      {labelOpen && (
        <div className="bg-muted/50 mx-2 mb-1 grid grid-cols-2 gap-1.5 rounded-md p-2">
          <select className={selectCls} value={labelOp} onChange={(e) => setLabelOp(e.target.value as LabelOp)}>
            {Object.entries(labelOps).map(([k, t]) => (
              <option key={k} value={k}>{t}</option>
            ))}
          </select>
          <input className={inputCls} value={labelText} onChange={(e) => setLabelText(e.target.value)} placeholder="текст" />
        </div>
      )}

      {withValueFilter && measures.length > 0 && (
        <>
          <button type="button" className={menuItem} onClick={() => setValueOpen((o) => !o)}>
            <span className="size-4" />
            <span className="flex-1">Фільтри значень</span>
            {valueOpen ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
          </button>
          {valueOpen && (
            <div className="bg-muted/50 mx-2 mb-1 grid grid-cols-2 gap-1.5 rounded-md p-2">
              <select className={cn(selectCls, "col-span-2")} value={valueMeasure} onChange={(e) => setValueMeasure(e.target.value)}>
                {measures.map((m) => (
                  <option key={m.key} value={m.key}>{m.title}</option>
                ))}
              </select>
              <select className={selectCls} value={valueOp} onChange={(e) => setValueOp(e.target.value as ValueOp)}>
                {Object.entries(valueOps).map(([k, t]) => (
                  <option key={k} value={k}>{t}</option>
                ))}
              </select>
              <input className={inputCls} inputMode="decimal" value={valueAmount} onChange={(e) => setValueAmount(e.target.value)} placeholder="0" />
            </div>
          )}
        </>
      )}

      <div className="relative mt-1">
        <input className={cn(inputCls, "pr-7")} placeholder={`Пошук ${title}`} value={search} onChange={(e) => setSearch(e.target.value)} />
        <Search className="text-muted-foreground pointer-events-none absolute top-1.5 right-2 size-4" />
      </div>

      <div className="max-h-56 overflow-auto rounded-md border py-1">
        {members.error ? (
          <p className="text-destructive px-2 py-1">{members.error}</p>
        ) : !members.data ? (
          <p className="text-muted-foreground flex items-center gap-2 px-2 py-1">
            <LoaderCircle className="size-3.5 animate-spin" /> Завантаження елементів…
          </p>
        ) : (
          <>
            <label className="hover:bg-accent flex cursor-pointer items-center gap-2 px-2 py-1">
              <input
                type="checkbox"
                className="accent-primary"
                checked={allShownChecked}
                ref={(el) => {
                  if (el) el.indeterminate = !allShownChecked && someShownChecked
                }}
                onChange={toggleAll}
              />
              {search.trim() ? "(виділити всі результати пошуку)" : "(виділити все)"}
            </label>
            {shown.map((m) => (
              <label key={m.key} className="hover:bg-accent flex cursor-pointer items-center gap-2 px-2 py-1">
                <input type="checkbox" className="accent-primary" checked={selected.has(m.key)} onChange={() => toggle(m.key)} />
                <span className="truncate">{m.caption}</span>
              </label>
            ))}
            {shown.length === 0 && <p className="text-muted-foreground px-2 py-1">Нічого не знайдено</p>}
            {(members.data.truncated || all.length > shown.length) && (
              <p className="text-muted-foreground px-2 py-1">Показано не всі елементи — скористайтесь пошуком</p>
            )}
          </>
        )}
      </div>

      <div className="mt-2 flex justify-end gap-2">
        <Button size="sm" onClick={apply} disabled={!!members.data && selected.size === 0}>OK</Button>
        <Button size="sm" variant="outline" onClick={onCancel}>Скасувати</Button>
      </div>
    </div>
  )
}

/**
 * Кнопка-фільтр у заголовку таблиці (як ▼ біля «Позначки рядків» в Excel).
 * Панель рендериться в body з position: fixed, щоб її не обрізав скрол таблиці.
 */
export function HeaderFilterButton({
  active,
  label,
  children,
}: {
  active: boolean
  label: string
  children: (close: () => void) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const btnRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (!open || !btnRef.current) return
    const r = btnRef.current.getBoundingClientRect()
    const width = 300
    setPos({
      top: Math.min(r.bottom + 4, window.innerHeight - 40),
      left: Math.max(8, Math.min(r.left, window.innerWidth - width - 8)),
    })
  }, [open])

  useEffect(() => {
    if (!open) return
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node
      if (panelRef.current?.contains(t) || btnRef.current?.contains(t)) return
      setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false)
    document.addEventListener("mousedown", onDown)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("mousedown", onDown)
      document.removeEventListener("keydown", onKey)
    }
  }, [open])

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        aria-label={`Фільтр: ${label}`}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          "bg-background text-muted-foreground hover:text-foreground inline-flex size-5 shrink-0 items-center justify-center rounded border",
          active && "border-primary text-primary",
          open && "ring-ring/50 ring-2"
        )}
      >
        {active ? <Filter className="size-3" /> : <ChevronDown className="size-3" />}
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={panelRef}
            style={{ top: pos.top, left: pos.left, width: 300, maxHeight: window.innerHeight - pos.top - 8 }}
            className="bg-popover text-popover-foreground fixed z-50 overflow-auto rounded-lg p-2 shadow-lg ring-1 ring-foreground/10"
          >
            {children(() => setOpen(false))}
          </div>,
          document.body
        )}
    </>
  )
}
