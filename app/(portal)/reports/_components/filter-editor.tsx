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
  Search,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  dimByKey,
  fieldTitle,
  formatDim,
  measures,
  type DimKey,
  type MeasureKey,
} from "./cube-data"
import {
  isFilterActive,
  labelOps,
  valueOps,
  type FieldFilter,
  type LabelOp,
  type ValueOp,
} from "./pivot"

const selectCls =
  "border-input bg-background h-7 w-full rounded-md border px-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/50"
const inputCls =
  "border-input bg-background h-7 w-full rounded-md border px-2 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring/50"

/**
 * Редактор фільтра поля, як у Excel: сортування, фільтри підписів і значень,
 * пошук і список значень з галочками. Використовується в заголовку таблиці й у вікні «Фільтри».
 */
export function FilterEditor({
  field,
  fieldChoices,
  onFieldChange,
  filter,
  values,
  withSort = true,
  withValueFilter = true,
  onApply,
  onCancel,
}: {
  field: DimKey
  /** Поля для «Виділити поле» (кілька полів у рядках/стовпцях). */
  fieldChoices?: DimKey[]
  onFieldChange?: (field: DimKey) => void
  filter: FieldFilter
  values: string[]
  withSort?: boolean
  withValueFilter?: boolean
  onApply: (filter: FieldFilter) => void
  onCancel: () => void
}) {
  const [search, setSearch] = useState("")
  const [selected, setSelected] = useState(() => new Set(filter.include ?? values))
  const [labelOpen, setLabelOpen] = useState(!!filter.label)
  const [labelOp, setLabelOp] = useState<LabelOp>(filter.label?.op ?? "contains")
  const [labelText, setLabelText] = useState(filter.label?.text ?? "")
  const [valueOpen, setValueOpen] = useState(!!filter.value)
  const [valueMeasure, setValueMeasure] = useState<MeasureKey>(filter.value?.measure ?? "salesEur")
  const [valueOp, setValueOp] = useState<ValueOp>(filter.value?.op ?? "gt")
  const [valueAmount, setValueAmount] = useState(filter.value ? String(filter.value.amount) : "")

  const title = dimByKey[field].title
  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    return q ? values.filter((v) => formatDim(field, v).toLowerCase().includes(q)) : values
  }, [values, search, field])

  const allShownChecked = shown.length > 0 && shown.every((v) => selected.has(v))
  const someShownChecked = shown.some((v) => selected.has(v))

  const toggleAll = () => {
    const next = new Set(selected)
    for (const v of shown) {
      if (allShownChecked) next.delete(v)
      else next.add(v)
    }
    setSelected(next)
  }

  const toggle = (v: string) => {
    const next = new Set(selected)
    if (next.has(v)) next.delete(v)
    else next.add(v)
    setSelected(next)
  }

  const apply = () => {
    // Як в Excel: якщо є пошук — лишаються тільки знайдені й відмічені значення.
    const picked = search.trim() ? shown.filter((v) => selected.has(v)) : values.filter((v) => selected.has(v))
    const amount = Number(valueAmount.replace(",", "."))
    onApply({
      sort: filter.sort,
      include: picked.length === values.length ? undefined : picked,
      label: labelOpen && labelText.trim() ? { op: labelOp, text: labelText.trim() } : undefined,
      value:
        withValueFilter && valueOpen && valueAmount.trim() && !Number.isNaN(amount)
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
          <select className={selectCls} value={field} onChange={(e) => onFieldChange?.(e.target.value as DimKey)}>
            {fieldChoices.map((f) => (
              <option key={f} value={f}>{fieldTitle(f)}</option>
            ))}
          </select>
        </label>
      )}

      {withSort && (
        <>
          <button type="button" className={cn(menuItem, filter.sort !== "desc" && "font-medium")} onClick={() => onApply({ ...filter, sort: "asc" })}>
            <ArrowDownAZ className="size-4" /> Сортування від А до Я
          </button>
          <button type="button" className={cn(menuItem, filter.sort === "desc" && "font-medium")} onClick={() => onApply({ ...filter, sort: "desc" })}>
            <ArrowDownZA className="size-4" /> Сортування від Я до А
          </button>
          <div className="bg-border my-1 h-px" />
        </>
      )}

      <button
        type="button"
        className={menuItem}
        disabled={!isFilterActive(filter)}
        onClick={() => onApply({ sort: filter.sort })}
      >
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

      {withValueFilter && (
        <>
          <button type="button" className={menuItem} onClick={() => setValueOpen((o) => !o)}>
            <span className="size-4" />
            <span className="flex-1">Фільтри значень</span>
            {valueOpen ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
          </button>
          {valueOpen && (
            <div className="bg-muted/50 mx-2 mb-1 grid grid-cols-2 gap-1.5 rounded-md p-2">
              <select className={cn(selectCls, "col-span-2")} value={valueMeasure} onChange={(e) => setValueMeasure(e.target.value as MeasureKey)}>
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
        <input
          className={cn(inputCls, "pr-7")}
          placeholder={`Пошук ${title}`}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <Search className="text-muted-foreground pointer-events-none absolute top-1.5 right-2 size-4" />
      </div>

      <div className="max-h-56 overflow-auto rounded-md border py-1">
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
        {shown.map((v) => (
          <label key={v} className="hover:bg-accent flex cursor-pointer items-center gap-2 px-2 py-1">
            <input type="checkbox" className="accent-primary" checked={selected.has(v)} onChange={() => toggle(v)} />
            <span className="truncate">{formatDim(field, v)}</span>
          </label>
        ))}
        {shown.length === 0 && <p className="text-muted-foreground px-2 py-1">Нічого не знайдено</p>}
      </div>

      <div className="mt-2 flex justify-end gap-2">
        <Button size="sm" onClick={apply} disabled={selected.size === 0}>OK</Button>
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
          "inline-flex size-5 shrink-0 items-center justify-center rounded border bg-background text-muted-foreground hover:text-foreground",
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
