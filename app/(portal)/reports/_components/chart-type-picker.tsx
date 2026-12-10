"use client"

import { useState } from "react"
import { cn } from "cn"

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

  const card = (key: string, title: string, hint: string, active: boolean, pick: () => void, sketch: React.ReactNode) => (
    <button
      key={key}
      type="button"
      onClick={pick}
      title={hint}
      aria-pressed={active}
      className={cn(
        "hover:border-primary/60 flex flex-col gap-1.5 rounded-lg border p-2 text-left transition-colors",
        active ? "border-primary bg-primary/5 ring-primary/30 ring-2" : "bg-card"
      )}
    >
      <div className={cn("w-full", compact ? "h-16" : "h-20")}>{sketch}</div>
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
            {t}
            {t === currentTab && tab !== t && <span className="bg-primary ml-1.5 inline-block size-1.5 rounded-full align-middle" aria-label="вибрано тут" />}
          </button>
        ))}
      </div>

      <div className={cn("grid gap-2", compact ? "grid-cols-3 sm:grid-cols-4 lg:grid-cols-6" : "grid-cols-2 sm:grid-cols-3")}>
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
