"use client"

import { ChevronDown, Settings2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { chartInfo, pivotInfo } from "./chart-catalog"
import type { ChartConfig, SheetKind } from "./types"

export interface SheetView {
  kind: SheetKind
  chart: ChartConfig | null
}

/** Кнопка на панелі звіту: що показує аркуш (таблиця / діаграма) і налаштування діаграми. */
export function ViewMenu({ value, onChange, onOpen, disabled }: { value: SheetView; onChange: (v: SheetView) => void; onOpen: () => void; disabled?: boolean }) {
  const current = value.kind === "chart" && value.chart ? chartInfo(value.chart.type) : null
  const Icon = current?.icon ?? pivotInfo.icon
  const chart = value.chart
  return (
    <div className="flex items-center gap-1">
      <Button variant="outline" size="sm" onClick={onOpen} disabled={disabled} title="Тип аркуша, показники й виміри">
        <Icon /> {current?.title ?? pivotInfo.title} <ChevronDown />
      </Button>

      {value.kind === "chart" && chart && (
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Налаштування діаграми" title="Налаштування діаграми" />}>
            <Settings2 />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {/* Base UI: заголовок меню має бути всередині Group */}
            <DropdownMenuGroup>
              <DropdownMenuLabel>{chartInfo(chart.type).title}</DropdownMenuLabel>
              <DropdownMenuCheckboxItem checked={chart.legend !== false} onCheckedChange={(v) => onChange({ kind: "chart", chart: { ...chart, legend: v } })}>
                Легенда
              </DropdownMenuCheckboxItem>
              <DropdownMenuCheckboxItem checked={chart.labels === true} onCheckedChange={(v) => onChange({ kind: "chart", chart: { ...chart, labels: v } })}>
                Підписи значень
              </DropdownMenuCheckboxItem>
              {chart.type === "gauge" && (
                <DropdownMenuItem
                  onClick={() => {
                    const raw = prompt("Ціль спідометра (число; порожньо — автоматично):", chart.target ? String(chart.target) : "")
                    if (raw === null) return
                    const n = Number(raw.replace(/\s/g, "").replace(",", "."))
                    onChange({ kind: "chart", chart: { ...chart, target: raw.trim() && Number.isFinite(n) && n > 0 ? n : undefined } })
                  }}
                >
                  Ціль…{chart.target ? ` (${chart.target.toLocaleString("uk-UA")})` : ""}
                </DropdownMenuItem>
              )}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      )}
    </div>
  )
}
