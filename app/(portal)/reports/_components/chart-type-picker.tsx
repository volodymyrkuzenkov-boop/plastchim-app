"use client"

import { useState, type ReactNode } from "react"
import { cn } from "cn"
import { Check } from "lucide-react"

import { chartCatalog, chartGroups, chartInfo, pivotInfo } from "./chart-catalog"
import { demoMeta, demoModel } from "./chart-demo"
import { ChartView } from "./chart-view"
import type { SheetView } from "./view-picker"

const TABLE_TAB = "Таблиця"

/** Ескіз зведеної таблиці для плитки «Зведена таблиця». */
function PivotSketch() {
  return (
    <div className="grid h-full w-full grid-cols-4 grid-rows-5 gap-px overflow-hidden rounded-sm border bg-[var(--border)] p-px">
      {Array.from({ length: 20 }, (_, i) => (
        <div key={i} className={cn("bg-card", (i < 4 || i % 4 === 0) && "bg-muted", i === 0 && "bg-muted/60")} />
      ))}
    </div>
  )
}

/**
 * Вибір вигляду аркуша, як «Вставлення діаграми» в Excel: вкладки груп, під ними плитки з ескізом типу.
 * Ескізи малюються на демо-даних (до куба не звертаються).
 */
export function ChartTypePicker({ value, onChange, compact = false }: { value: SheetView; onChange: (v: SheetView) => void; compact?: boolean }) {
  const currentTab = value.kind === "chart" && value.chart ? chartInfo(value.chart.type).group : TABLE_TAB
  const [tab, setTab] = useState(currentTab)
  const tabs = [TABLE_TAB, ...chartGroups]

  const card = (key: string, title: string, hint: string, active: boolean, pick: () => void, sketch: ReactNode) => (
    <button
      key={key}
      type="button"
      onClick={pick}
      title={hint}
      style={{ width: compact ? 150 : 170 }}
      aria-pressed={active}
      className={cn(
        "hover:border-primary/60 flex shrink-0 flex-col gap-1.5 rounded-lg border p-2 text-left transition-colors",
        active ? "border-primary bg-primary/5 ring-primary/30 ring-2" : "bg-card"
      )}
    >
      <div className="relative w-full" style={{ height: compact ? 64 : 80 }}>
        {sketch}
      </div>
      <span className={cn("truncate text-xs", active && "font-semibold")}>{title}</span>
    </button>
  )

  return (
    <div className="flex flex-col gap-2">
      <div role="tablist" aria-label="Групи діаграм" className="flex gap-1 overflow-x-auto overflow-y-hidden border-b">
        {tabs.map((t) => (
          <button
            key={t}
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cn(
              "-mb-px shrink-0 border-b-2 px-3 py-1.5 text-sm",
              tab === t ? "border-primary text-foreground font-medium" : "text-muted-foreground hover:text-foreground border-transparent"
            )}
          >
            <span className="inline-flex items-center gap-1">
              {/* Галочка — у цій групі тип, вибраний зараз */}
              {t === currentTab && <Check className="text-primary" style={{ width: 14, height: 14 }} aria-label="вибраний тип у цій групі" />}
              {t}
            </span>
          </button>
        ))}
      </div>

      {/* Плитки в ряд з переносом */}
      <div className="flex flex-wrap gap-2">
        {tab === TABLE_TAB
          ? card("pivot", pivotInfo.title, pivotInfo.hint, value.kind === "pivot", () => onChange({ kind: "pivot", chart: value.chart }), <PivotSketch />)
          : chartCatalog
              .filter((c) => c.group === tab)
              .map((c) =>
                card(
                  c.type,
                  c.title,
                  c.hint,
                  value.kind === "chart" && value.chart?.type === c.type,
                  () => onChange({ kind: "chart", chart: { ...(value.chart ?? {}), type: c.type } }),
                  <ChartView model={demoModel(c.type)} meta={demoMeta} config={{ type: c.type, legend: false }} mini />
                )
              )}
      </div>
    </div>
  )
}
