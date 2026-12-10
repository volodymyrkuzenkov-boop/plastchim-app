"use client"

import { useEffect, useEffectEvent, useMemo, useRef, useState } from "react"
import { BarChart, FunnelChart, GaugeChart, HeatmapChart, LineChart, PieChart, RadarChart, SankeyChart, ScatterChart, SunburstChart, TreemapChart } from "echarts/charts"
import { GridComponent, LegendComponent, TitleComponent, ToolboxComponent, TooltipComponent, VisualMapComponent } from "echarts/components"
import * as echarts from "echarts/core"
import { LabelLayout } from "echarts/features"
import { CanvasRenderer } from "echarts/renderers"
import type { EChartsOption } from "echarts"

import { chartInfo } from "./chart-catalog"
import { formatValue, type PivotModel, type RowNode } from "./pivot"
import type { ChartConfig, CubeMeta, MeasureField } from "./types"

// Підключаємо лише потрібні модулі ECharts (менший бандл).
echarts.use([
  BarChart, LineChart, PieChart, ScatterChart, HeatmapChart, TreemapChart, SunburstChart, FunnelChart, RadarChart, SankeyChart, GaugeChart,
  GridComponent, TooltipComponent, LegendComponent, VisualMapComponent, TitleComponent, ToolboxComponent,
  LabelLayout, CanvasRenderer,
])

/** Палітра серій — контрастна і в світлій, і в темній темі. */
const PALETTE = ["#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#06b6d4", "#ec4899", "#84cc16", "#f97316", "#64748b"]

interface Theme {
  text: string
  muted: string
  border: string
  surface: string
}

/** CSS-змінна теми → rgb (ECharts не розуміє oklch, тож перетворюємо через canvas). */
function cssColor(name: string, fallback: string) {
  if (typeof document === "undefined") return fallback
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  if (!raw) return fallback
  const ctx = document.createElement("canvas").getContext("2d")
  if (!ctx) return fallback
  ctx.fillStyle = fallback
  ctx.fillStyle = raw
  ctx.fillRect(0, 0, 1, 1)
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data
  return `rgb(${r}, ${g}, ${b})`
}

const readTheme = (): Theme => ({
  text: cssColor("--foreground", "#1f2937"),
  muted: cssColor("--muted-foreground", "#6b7280"),
  border: cssColor("--border", "#e5e7eb"),
  surface: cssColor("--popover", "#ffffff"),
})

/** Тема змінюється перемикачем (клас на <html>) — стежимо, щоб перемалювати діаграму. */
function useTheme() {
  const [theme, setTheme] = useState<Theme | null>(null)
  useEffect(() => {
    const update = () => setTheme(readTheme())
    update()
    const obs = new MutationObserver(update)
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style", "data-theme"] })
    return () => obs.disconnect()
  }, [])
  return theme
}

const compact = (v: number) => v.toLocaleString("uk-UA", { notation: "compact", maximumFractionDigits: 1 })

// Опції збираємо як звичайні об'єкти: строгі типи колбеків ECharts тут більше заважають, ніж допомагають.
type Built = { option: Record<string, unknown> } | { message: string } | { kpi: { title: string; value: string }[] }

/** Перетворення результату куба (та сама модель, що й у зведеній таблиці) на налаштування ECharts. */
function buildOption(model: PivotModel, meta: CubeMeta, config: ChartConfig, theme: Theme): Built {
  const measureOf = (i: number): MeasureField | undefined => meta.measures.find((m) => m.key === model.measures[i])
  const titleOf = (i: number) => measureOf(i)?.title ?? model.measures[i]
  const fmt = (v: number | null | undefined, i = 0) => formatValue(v ?? null, measureOf(i))
  const showLegend = config.legend !== false
  const label = config.labels === true

  if (model.measures.length === 0) return { message: "Додайте хоча б один показник (Σ) в «Показники»" }

  if (config.type === "kpi") {
    return { kpi: model.measures.map((_, i) => ({ title: titleOf(i), value: fmt(model.value([], null, i), i) || "—" })) }
  }
  if (config.type === "gauge") {
    const v = model.value([], null, 0) ?? 0
    const max = config.target && config.target > 0 ? config.target : niceCeil(Math.abs(v))
    return {
      option: {
        series: [
          {
            type: "gauge",
            min: 0,
            max,
            progress: { show: true, width: 14 },
            axisLine: { lineStyle: { width: 14, color: [[1, theme.border]] } },
            axisLabel: { color: theme.muted, formatter: (x: number) => compact(x) },
            splitLine: { lineStyle: { color: theme.muted } },
            axisTick: { lineStyle: { color: theme.muted } },
            detail: { valueAnimation: true, color: theme.text, fontSize: 22, formatter: () => fmt(v) },
            title: { color: theme.muted },
            data: [{ value: v, name: titleOf(0) }],
          },
        ],
      },
    }
  }

  const cats = model.tree
  if (cats.length === 0) return { message: "Додайте вимір у «Категорії»" }
  const catNames = cats.map((n) => model.caption(n.value))

  // Серії: елементи вимірів у «Серіях» (перший показник) або, якщо серій немає, — кожен показник окремо.
  const series: { name: string; values: (number | null)[]; measure: number }[] =
    model.combos.length > 0
      ? model.combos.map((combo) => ({
          name: combo.map((k) => model.caption(k)).join(" · "),
          values: cats.map((n) => model.value(n.path, combo, 0)),
          measure: 0,
        }))
      : model.measures.map((_, i) => ({ name: titleOf(i), values: cats.map((n) => model.value(n.path, null, i)), measure: i }))

  const tooltip = { trigger: "axis" as const, axisPointer: { type: "shadow" as const }, confine: true, valueFormatter: (v: unknown) => fmt(typeof v === "number" ? v : null) }
  const legend = { show: showLegend && series.length > 1, type: "scroll" as const, top: 0, textStyle: { color: theme.text } }
  const axisCommon = { axisLabel: { color: theme.muted }, axisLine: { lineStyle: { color: theme.border } }, splitLine: { lineStyle: { color: theme.border } } }
  const grid = { left: 8, right: 16, top: legend.show ? 36 : 16, bottom: 8, outerBoundsMode: "same", outerBoundsContain: "axisLabel" }

  switch (config.type) {
    case "bar":
    case "barHorizontal":
    case "barStacked":
    case "bar100":
    case "line":
    case "area":
    case "areaStacked": {
      const horizontal = config.type === "barHorizontal"
      const isLine = config.type === "line" || config.type === "area" || config.type === "areaStacked"
      const stacked = config.type === "barStacked" || config.type === "bar100" || config.type === "areaStacked"
      const percent = config.type === "bar100"
      const totals = cats.map((_, ci) => series.reduce((s, x) => s + Math.abs(x.values[ci] ?? 0), 0))
      const catAxis = { type: "category" as const, data: catNames, ...axisCommon, axisLabel: { color: theme.muted, hideOverlap: true } }
      const valAxis = {
        type: "value" as const,
        ...axisCommon,
        max: percent ? 100 : undefined,
        axisLabel: { color: theme.muted, formatter: (v: number) => (percent ? `${v}%` : compact(v)) },
      }
      return {
        option: {
          color: PALETTE,
          tooltip: percent ? { ...tooltip, valueFormatter: (v: unknown) => `${typeof v === "number" ? v.toFixed(1) : v}%` } : tooltip,
          legend,
          grid,
          xAxis: horizontal ? valAxis : catAxis,
          yAxis: horizontal ? { ...catAxis, inverse: true } : valAxis,
          series: series.map((s) => ({
            name: s.name,
            type: isLine ? ("line" as const) : ("bar" as const),
            stack: stacked ? "total" : undefined,
            smooth: isLine,
            areaStyle: config.type === "area" || config.type === "areaStacked" ? { opacity: 0.25 } : undefined,
            emphasis: { focus: "series" as const },
            label: { show: label, position: stacked ? ("inside" as const) : ("top" as const), formatter: (p: { value: unknown }) => (typeof p.value === "number" ? (percent ? `${p.value.toFixed(0)}%` : compact(p.value)) : "") },
            data: percent ? s.values.map((v, ci) => (totals[ci] ? ((Math.abs(v ?? 0) / totals[ci]) * 100) : 0)) : s.values,
          })),
        },
      }
    }

    case "combo": {
      if (model.measures.length < 2) return { message: "Для комбінованої діаграми потрібні 2+ показники" }
      const measureSeries = model.measures.map((_, i) => ({ name: titleOf(i), values: cats.map((n) => model.value(n.path, null, i)), measure: i }))
      return {
        option: {
          color: PALETTE,
          tooltip: { ...tooltip, valueFormatter: undefined, formatter: undefined },
          legend: { ...legend, show: showLegend },
          grid: { ...grid, top: showLegend ? 36 : 16 },
          xAxis: { type: "category", data: catNames, ...axisCommon },
          yAxis: [
            { type: "value", ...axisCommon, axisLabel: { color: theme.muted, formatter: (v: number) => compact(v) } },
            { type: "value", ...axisCommon, splitLine: { show: false }, axisLabel: { color: theme.muted, formatter: (v: number) => compact(v) } },
          ],
          series: measureSeries.map((s, i) => ({
            name: s.name,
            type: i === 0 ? "bar" : "line",
            yAxisIndex: i === 0 ? 0 : 1,
            smooth: true,
            label: { show: label },
            tooltip: { valueFormatter: (v: unknown) => fmt(typeof v === "number" ? v : null, s.measure) },
            data: s.values,
          })),
        },
      }
    }

    case "pie":
    case "donut":
    case "funnel": {
      const data = cats
        .map((n, i) => ({ name: catNames[i], value: model.value(n.path, null, 0) ?? 0 }))
        .filter((d) => d.value > 0)
      if (data.length === 0) return { message: "Немає додатних значень для цієї діаграми" }
      const total = data.reduce((s, d) => s + d.value, 0)
      const itemTooltip = { trigger: "item" as const, confine: true, formatter: (p: { name: string; value: number; percent?: number }) => `${p.name}<br/><b>${fmt(p.value)}</b>${p.percent !== undefined ? ` (${p.percent}%)` : ""}` }
      if (config.type === "funnel") {
        return {
          option: {
            color: PALETTE,
            tooltip: itemTooltip,
            legend: { ...legend, show: showLegend },
            series: [{ type: "funnel", top: showLegend ? 40 : 10, bottom: 10, left: "10%", width: "80%", sort: "descending", label: { show: true, color: theme.text }, data }],
          },
        }
      }
      return {
        option: {
          color: PALETTE,
          tooltip: itemTooltip,
          legend: { ...legend, show: showLegend, type: "scroll", orient: "vertical", right: 0, top: "middle" },
          title:
            config.type === "donut"
              ? { text: compact(total), subtext: titleOf(0), left: showLegend ? "39%" : "center", top: "center", textAlign: "center", textStyle: { color: theme.text, fontSize: 20 }, subtextStyle: { color: theme.muted } }
              : undefined,
          series: [
            {
              type: "pie",
              radius: config.type === "donut" ? ["45%", "70%"] : "70%",
              center: [showLegend ? "40%" : "50%", "50%"],
              avoidLabelOverlap: true,
              itemStyle: { borderColor: theme.surface, borderWidth: 2 },
              label: { show: label, color: theme.text, formatter: "{b}: {d}%" },
              data,
            },
          ],
        },
      }
    }

    case "waterfall": {
      // Каскад: невидима «основа» + приріст/спад; останній стовпчик — підсумок.
      const deltas = cats.map((n) => model.value(n.path, null, 0) ?? 0)
      const base: number[] = []
      const up: (number | string)[] = []
      const down: (number | string)[] = []
      let acc = 0
      for (const d of deltas) {
        base.push(d >= 0 ? acc : acc + d)
        up.push(d >= 0 ? d : "-")
        down.push(d < 0 ? -d : "-")
        acc += d
      }
      return {
        option: {
          tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true, formatter: (ps: unknown) => {
            const p = (ps as { dataIndex: number }[])[0]
            const i = p?.dataIndex ?? 0
            return i < deltas.length ? `${catNames[i]}<br/><b>${fmt(deltas[i])}</b>` : `Разом<br/><b>${fmt(acc)}</b>`
          } },
          grid: { ...grid, top: 16 },
          xAxis: { type: "category", data: [...catNames, "Разом"], ...axisCommon },
          yAxis: { type: "value", ...axisCommon, axisLabel: { color: theme.muted, formatter: (v: number) => compact(v) } },
          series: [
            { type: "bar", stack: "w", silent: true, itemStyle: { color: "transparent" }, data: [...base, acc >= 0 ? 0 : acc] },
            { type: "bar", stack: "w", name: "Зростання", itemStyle: { color: "#10b981" }, label: { show: label, position: "top", formatter: (p: { value: unknown }) => (typeof p.value === "number" ? compact(p.value) : "") }, data: [...up, "-"] },
            { type: "bar", stack: "w", name: "Зменшення", itemStyle: { color: "#ef4444" }, label: { show: label, position: "bottom", formatter: (p: { value: unknown }) => (typeof p.value === "number" ? compact(-p.value) : "") }, data: [...down, "-"] },
            { type: "bar", stack: "w", name: "Разом", itemStyle: { color: "#3b82f6" }, data: [...deltas.map(() => "-"), Math.abs(acc)] },
          ],
        },
      }
    }

    case "scatter": {
      if (model.measures.length < 2) return { message: "Для точкової діаграми потрібні 2–3 показники: X, Y і розмір" }
      const pts = cats.map((n, i) => [model.value(n.path, null, 0), model.value(n.path, null, 1), model.measures.length > 2 ? model.value(n.path, null, 2) : null, catNames[i]] as const)
      const maxSize = Math.max(1, ...pts.map((p) => Math.abs(p[2] ?? 0)))
      return {
        option: {
          color: PALETTE,
          tooltip: { trigger: "item", confine: true, formatter: (p: { data: readonly [number, number, number | null, string] }) =>
            `${p.data[3]}<br/>${titleOf(0)}: <b>${fmt(p.data[0], 0)}</b><br/>${titleOf(1)}: <b>${fmt(p.data[1], 1)}</b>${p.data[2] !== null ? `<br/>${titleOf(2)}: <b>${fmt(p.data[2], 2)}</b>` : ""}` },
          grid: { ...grid, top: 24 },
          xAxis: { type: "value", name: titleOf(0), nameLocation: "middle", nameGap: 28, ...axisCommon, axisLabel: { color: theme.muted, formatter: (v: number) => compact(v) } },
          yAxis: { type: "value", name: titleOf(1), ...axisCommon, axisLabel: { color: theme.muted, formatter: (v: number) => compact(v) } },
          series: [{ type: "scatter", symbolSize: (d: readonly unknown[]) => (typeof d[2] === "number" ? 8 + (Math.abs(d[2]) / maxSize) * 40 : 12), data: pts as unknown as number[][], label: { show: label, formatter: (p: { data: readonly unknown[] }) => String(p.data[3]), position: "top", color: theme.text } }],
        },
      }
    }

    case "heatmap": {
      if (model.combos.length === 0) return { message: "Для теплової карти додайте вимір і в «Категорії», і в «Серії»" }
      const colNames = model.combos.map((c) => c.map((k) => model.caption(k)).join(" · "))
      const data: [number, number, number | null][] = []
      cats.forEach((n, y) => model.combos.forEach((c, x) => data.push([x, y, model.value(n.path, c, 0)])))
      const values = data.map((d) => d[2]).filter((v): v is number => v !== null)
      return {
        option: {
          tooltip: { position: "top", confine: true, formatter: (p: { data: [number, number, number | null] }) => `${catNames[p.data[1]]} · ${colNames[p.data[0]]}<br/><b>${fmt(p.data[2])}</b>` },
          grid: { ...grid, top: 16, bottom: 48 },
          xAxis: { type: "category", data: colNames, splitArea: { show: true }, axisLabel: { color: theme.muted } },
          yAxis: { type: "category", data: catNames, splitArea: { show: true }, axisLabel: { color: theme.muted } },
          visualMap: { min: Math.min(0, ...values), max: Math.max(0, ...values), calculable: true, orient: "horizontal", left: "center", bottom: 0, textStyle: { color: theme.muted }, inRange: { color: ["#eff6ff", "#3b82f6", "#1e3a8a"] } },
          series: [{ type: "heatmap", data, label: { show: label, formatter: (p: { data: [number, number, number | null] }) => (p.data[2] === null ? "" : compact(p.data[2])) } }],
        },
      }
    }

    case "treemap":
    case "sunburst": {
      const toNode = (n: RowNode): { name: string; value: number; children?: unknown[] } => ({
        name: model.caption(n.value),
        value: Math.abs(model.value(n.path, null, 0) ?? 0),
        children: n.children.length ? n.children.map(toNode) : undefined,
      })
      const data = cats.map(toNode)
      const itemTooltip = { confine: true, formatter: (p: { name: string; value: number }) => `${p.name}<br/><b>${fmt(p.value)}</b>` }
      return config.type === "treemap"
        ? { option: { color: PALETTE, tooltip: itemTooltip, series: [{ type: "treemap", data, roam: false, breadcrumb: { show: true }, label: { show: true }, upperLabel: { show: true, height: 20 }, levels: [{ itemStyle: { borderColor: theme.surface, borderWidth: 2, gapWidth: 2 } }, { itemStyle: { borderColor: theme.surface, borderWidth: 1, gapWidth: 1 } }] }] } }
        : { option: { color: PALETTE, tooltip: itemTooltip, series: [{ type: "sunburst", data, radius: ["12%", "92%"], itemStyle: { borderColor: theme.surface, borderWidth: 1 }, label: { show: label, rotate: "radial", color: theme.text } }] } }
    }

    case "radar": {
      const maxima = cats.map((_, ci) => Math.max(1, ...series.map((s) => Math.abs(s.values[ci] ?? 0))))
      return {
        option: {
          color: PALETTE,
          tooltip: { trigger: "item", confine: true },
          legend: { ...legend, show: showLegend },
          radar: { indicator: catNames.map((name, i) => ({ name, max: niceCeil(maxima[i]) })), axisName: { color: theme.muted }, splitLine: { lineStyle: { color: theme.border } }, axisLine: { lineStyle: { color: theme.border } }, splitArea: { show: false } },
          series: [{ type: "radar", data: series.map((s) => ({ name: s.name, value: s.values.map((v) => v ?? 0) })), areaStyle: { opacity: 0.15 } }],
        },
      }
    }

    case "sankey": {
      if (model.rows.length < 2) return { message: "Для Sankey додайте 2 виміри в «Категорії»: звідки → куди" }
      const nodes = new Map<string, { name: string; depth: number }>()
      const links: { source: string; target: string; value: number }[] = []
      for (const a of cats) {
        const aId = `0|${a.value}`
        for (const b of a.children) {
          const v = Math.abs(model.value(b.path, null, 0) ?? 0)
          if (!v) continue
          const bId = `1|${b.value}`
          nodes.set(aId, { name: model.caption(a.value), depth: 0 })
          nodes.set(bId, { name: model.caption(b.value), depth: 1 })
          links.push({ source: aId, target: bId, value: v })
        }
      }
      if (links.length === 0) return { message: "Немає даних для потоків" }
      return {
        option: {
          color: PALETTE,
          tooltip: { trigger: "item", confine: true, formatter: (p: { dataType: string; data: { source?: string; target?: string; value?: number }; name: string; value: number }) =>
            p.dataType === "edge" ? `${nodes.get(p.data.source!)?.name} → ${nodes.get(p.data.target!)?.name}<br/><b>${fmt(p.data.value)}</b>` : `${nodes.get(p.name)?.name ?? p.name}<br/><b>${fmt(p.value)}</b>` },
          series: [{
            type: "sankey",
            emphasis: { focus: "adjacency" },
            nodeAlign: "justify",
            data: [...nodes.entries()].map(([id, n]) => ({ name: id, depth: n.depth })),
            links,
            label: { color: theme.text, formatter: (p: { name: string }) => nodes.get(p.name)?.name ?? p.name },
            lineStyle: { color: "gradient", opacity: 0.35 },
          }],
        },
      }
    }

    default:
      return { message: "Невідомий тип діаграми" }
  }
}

/**
 * Прибирає поля зі значенням undefined: ECharts сприймає їх як «задано порожнє» (напр. center: undefined
 * ламає спідометр), а не як «за замовчуванням».
 */
function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) return value.map(stripUndefined) as T
  if (value && typeof value === "object" && Object.getPrototypeOf(value) === Object.prototype) {
    const out: Record<string, unknown> = {}
    for (const [k, v] of Object.entries(value)) if (v !== undefined) out[k] = stripUndefined(v)
    return out as T
  }
  return value
}

/** Мініатюра: без осей, підписів, легенди й підказок — тільки форма діаграми. */
function miniOption(o: Record<string, unknown>): Record<string, unknown> {
  const hideAxis = (axis: unknown): unknown =>
    Array.isArray(axis)
      ? axis.map(hideAxis)
      : axis && typeof axis === "object"
        ? { ...axis, name: undefined, axisLabel: { show: false }, axisTick: { show: false }, splitLine: { show: false } }
        : axis
  const series = Array.isArray(o.series) ? o.series : o.series ? [o.series] : []
  return {
    ...o,
    animation: false,
    tooltip: { show: false },
    legend: { show: false },
    title: undefined,
    toolbox: undefined,
    visualMap: o.visualMap ? { ...(o.visualMap as object), show: false } : undefined,
    grid: { left: 4, right: 4, top: 4, bottom: 4, outerBoundsMode: "none" },
    xAxis: hideAxis(o.xAxis),
    yAxis: hideAxis(o.yAxis),
    radar: o.radar ? { ...(o.radar as object), axisName: { show: false }, radius: "75%" } : undefined,
    series: series.map((x) => {
      const ser = x as Record<string, unknown>
      return {
        ...ser,
        silent: true,
        label: { show: false },
        upperLabel: { show: false },
        breadcrumb: { show: false },
        ...(ser.type === "gauge"
          ? {
              detail: { show: false },
              title: { show: false },
              axisLabel: { show: false },
              axisTick: { show: false },
              splitLine: { show: false },
              progress: { show: true, width: 6 },
              axisLine: { lineStyle: { width: 6, color: [[1, "rgba(128,128,128,0.25)"]] } },
              pointer: { width: 3, length: "60%" },
              anchor: { show: false },
            }
          : {}),
        center: ser.type === "pie" ? ["50%", "50%"] : ser.center,
        top: ser.type === "funnel" || ser.type === "treemap" ? 4 : ser.top,
        bottom: ser.type === "funnel" || ser.type === "treemap" ? 4 : ser.bottom,
        // Бульбашки в мініатюрі — утричі менші.
        symbolSize: typeof ser.symbolSize === "function" ? (d: unknown) => (ser.symbolSize as (d: unknown) => number)(d) / 3 : ser.symbolSize,
      }
    }),
  }
}

function niceCeil(v: number) {
  if (v <= 0) return 1
  const p = 10 ** Math.floor(Math.log10(v))
  return Math.ceil(v / p) * p
}

/** Діаграма ECharts по результату куба. Дані й фільтри — ті самі, що в зведеній таблиці. */
export function ChartView({ model, meta, config, mini = false }: { model: PivotModel; meta: CubeMeta; config: ChartConfig; mini?: boolean }) {
  const theme = useTheme()
  const ref = useRef<HTMLDivElement>(null)
  const chartRef = useRef<echarts.ECharts | null>(null)

  const built = useMemo(() => (theme ? buildOption(model, meta, config, theme) : null), [model, meta, config, theme])
  const option = useMemo(
    () => (built && "option" in built ? stripUndefined(mini ? miniOption(built.option) : built.option) : null),
    [built, mini]
  )

  // Останні налаштування; малюємо, лише коли блок має розмір (у вікні, що відкривається, спершу 0×0).
  const pending = useRef<Record<string, unknown> | null>(null)
  const render = useEffectEvent(() => {
    const el = ref.current
    const opt = pending.current
    if (!el || !opt || el.clientWidth === 0 || el.clientHeight === 0) return
    const chart = chartRef.current ?? echarts.init(el, undefined, { renderer: "canvas" })
    chartRef.current = chart
    chart.setOption({ backgroundColor: "transparent", animationDuration: mini ? 0 : 300, textStyle: { fontFamily: "inherit" }, ...opt } as EChartsOption, { notMerge: true })
  })

  useEffect(() => {
    pending.current = option
    render()
  }, [option])

  useEffect(() => {
    const el = ref.current
    if (!el) return
    const obs = new ResizeObserver(() => {
      if (chartRef.current) chartRef.current.resize()
      else render()
    })
    obs.observe(el)
    return () => {
      obs.disconnect()
      chartRef.current?.dispose()
      chartRef.current = null
    }
  }, [])

  return (
    <div className={mini ? "pointer-events-none relative h-full w-full" : "relative h-full min-h-[320px] w-full"}>
      {/* KPI — не ECharts, а картки; полотно діаграми лишається змонтованим (приховане) */}
      {mini && built && "kpi" in built && (
        <div className="absolute inset-0 flex items-center justify-center gap-2">
          {built.kpi.slice(0, 2).map((k) => (
            <div key={k.title} className="rounded border px-2 py-1 text-sm font-semibold tabular-nums">
              {k.value}
            </div>
          ))}
        </div>
      )}
      {!mini && built && "kpi" in built && (
        <div className="absolute inset-0 grid content-start gap-3 overflow-auto p-4 sm:grid-cols-2 xl:grid-cols-4">
          {built.kpi.map((k) => (
            <div key={k.title} className="bg-card rounded-lg border p-4">
              <p className="text-muted-foreground truncate text-sm">{k.title}</p>
              <p className="mt-1 truncate text-2xl font-semibold tabular-nums">{k.value}</p>
            </div>
          ))}
        </div>
      )}
      {!mini && built && "message" in built && (
        <div className="text-muted-foreground absolute inset-0 flex flex-col items-center justify-center gap-1 text-center text-sm">
          <p>{built.message}</p>
          <p className="text-xs">{chartInfo(config.type).hint}</p>
        </div>
      )}
      <div ref={ref} className="absolute inset-0" style={{ visibility: option ? "visible" : "hidden" }} aria-label={`Діаграма: ${chartInfo(config.type).title}`} role="img" />
    </div>
  )
}
