// Демо-дані для мініатюр типів діаграм (ескіз у вікні вибору). До куба не звертаються.

import { PivotModel } from "./pivot"
import type { Cells, ChartType, CubeMeta, Layout } from "./types"

const CATS = ["c1", "c2", "c3", "c4", "c5"]
const SERIES = ["s1", "s2", "s3"]
const BASE = [42, 68, 35, 80, 55]
const FACTOR = [0.5, 0.3, 0.2]

export const demoMeta: CubeMeta = {
  title: "demo",
  subtitle: "",
  dimensions: [
    { key: "c", title: "Категорія", folder: "demo" },
    { key: "s", title: "Серія", folder: "demo" },
  ],
  measures: [
    { key: "a", title: "Показник A", group: "demo", format: "#,#0" },
    { key: "b", title: "Показник B", group: "demo", format: "#,#0" },
    { key: "z", title: "Показник C", group: "demo", format: "#,#0" },
  ],
  fixed: [],
}

/** Яка форма даних потрібна типу: категорії + серії, ієрархія з двох рівнів чи лише категорії. */
function demoLayout(type: ChartType): Layout {
  switch (type) {
    case "treemap":
    case "sunburst":
    case "sankey":
      return { filters: [], rows: ["c", "s"], cols: [], values: ["a"] }
    case "pie":
    case "donut":
    case "funnel":
    case "waterfall":
    case "gauge":
      return { filters: [], rows: ["c"], cols: [], values: ["a"] }
    case "combo":
    case "scatter":
    case "kpi":
      return { filters: [], rows: ["c"], cols: [], values: ["a", "b", "z"] }
    default:
      return { filters: [], rows: ["c"], cols: ["s"], values: ["a"] }
  }
}

/** Результат «запиту» з усіма підсумками — як повертає SSAS. */
function demoCells(type: ChartType, layout: Layout): Cells {
  const waterfall = [50, 30, -20, 25, -10]
  const val = (ci: number | null, si: number | null): (number | null)[] => {
    const cat = ci === null ? BASE.reduce((s, x) => s + x, 0) : type === "waterfall" ? waterfall[ci] : BASE[ci]
    const a = si === null ? cat : cat * FACTOR[si]
    return [a, Math.round(a * 0.6 + 10), Math.round(a * 0.3 + 5)]
  }
  const rows: Cells["rows"] = []
  // Як і SSAS, повертаємо лише виміри, що є в макеті (інакше рядки «злипаються» в моделі).
  const usesSeries = layout.rows.includes("s") || layout.cols.includes("s")
  for (const ci of [null, 0, 1, 2, 3, 4]) {
    for (const si of usesSeries ? [null, 0, 1, 2] : [null]) {
      rows.push({ k: [ci === null ? null : CATS[ci], si === null ? null : SERIES[si]], v: val(ci, si).slice(0, layout.values.length) })
    }
  }
  const captions: Record<string, string> = { c1: "Пн", c2: "Вт", c3: "Ср", c4: "Чт", c5: "Пт", s1: "А", s2: "Б", s3: "В" }
  return { dims: ["c", "s"], measures: layout.values, rows, captions }
}

const cache = new Map<ChartType, PivotModel>()

/** Модель для мініатюри типу (кешується — дані не змінюються). */
export function demoModel(type: ChartType): PivotModel {
  let m = cache.get(type)
  if (!m) {
    const layout = demoLayout(type)
    const cells = demoCells(type, layout)
    m = new PivotModel(cells, layout, {}, (k) => cells.captions[k] ?? k)
    cache.set(type, m)
  }
  return m
}
