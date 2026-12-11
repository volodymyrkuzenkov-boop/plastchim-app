"use client"

import type { ReactNode } from "react"
import { LoaderCircle } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { chartInfo, chartZoneTitles, pivotInfo } from "./chart-catalog"
import { ChartTypePicker } from "./chart-type-picker"
import { FieldPanel } from "./field-panel"
import type { CubeMeta, Layout } from "./types"
import type { SheetView } from "./view-picker"

/**
 * «Тип і поля аркуша»: угорі — вкладки груп і плитки типів з ескізом, знизу — поля куба та області
 * (Категорії / Серії / Показники) і живий попередній перегляд на даних куба. Зміни видно одразу;
 * «Скасувати» повертає те, що було до відкриття.
 */
export function ChartBuilderDialog({
  open,
  view,
  onViewChange,
  meta,
  layout,
  onLayoutChange,
  preview,
  loading,
  onCancel,
  onDone,
}: {
  open: boolean
  view: SheetView
  onViewChange: (v: SheetView) => void
  meta: CubeMeta
  layout: Layout
  onLayoutChange: (l: Layout) => void
  /** Те, що показує аркуш (таблиця чи діаграма) з поточним макетом. */
  preview: ReactNode
  loading: boolean
  onCancel: () => void
  onDone: () => void
}) {
  const isChart = view.kind === "chart" && !!view.chart
  const info = isChart ? chartInfo(view.chart!.type) : pivotInfo

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onCancel()}>
      {/* DialogContent — grid: явні рядки, щоб нижня частина займала рівно залишок висоти, а не розтягувала вікно */}
      {/* Розміри — inline-стилями: не залежать від порядку класів і від того, чи згенерував їх Tailwind */}
      <DialogContent className="gap-3 overflow-hidden p-4" style={{ width: "min(1200px, 96vw)", maxWidth: "none", height: "92vh", gridTemplateRows: "auto auto minmax(0, 1fr) auto" }}>
        <DialogHeader>
          <DialogTitle>Тип і поля аркуша</DialogTitle>
          <DialogDescription>Виберіть вигляд, потім додайте показники й виміри — попередній перегляд оновлюється одразу.</DialogDescription>
        </DialogHeader>

        <ChartTypePicker value={view} onChange={onViewChange} compact />

        <div className="grid min-h-0 gap-3 overflow-hidden" style={{ gridTemplateColumns: "320px minmax(0, 1fr)", gridTemplateRows: "minmax(0, 1fr)" }}>
          <div className="h-full min-h-0 overflow-auto">
            <FieldPanel
              embedded
              meta={meta}
              layout={layout}
              onLayoutChange={onLayoutChange}
              defer={false}
              onDeferChange={() => {}}
              dirty={false}
              onUpdate={() => {}}
              onClose={onCancel}
              zoneNames={isChart ? chartZoneTitles : undefined}
            />
          </div>
          <div className="flex min-h-0 flex-col overflow-hidden rounded-md border">
            <div className="bg-muted/40 flex items-center gap-2 border-b px-3 py-1.5 text-sm">
              <info.icon className="size-4" />
              <span className="font-medium">{info.title}</span>
              <span className="text-muted-foreground truncate text-xs">— {info.hint}</span>
              {loading && <LoaderCircle className="text-muted-foreground ml-auto size-4 shrink-0 animate-spin" aria-label="Завантаження" />}
            </div>
            <div className="min-h-0 flex-1 overflow-auto">{preview}</div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onCancel}>
            Скасувати
          </Button>
          <Button onClick={onDone}>Готово</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
