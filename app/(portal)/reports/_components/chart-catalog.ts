// Каталог типів аркуша: зведена таблиця і діаграми ECharts.
// Для діаграм області макета перейменовуються: Рядки → Категорії, Стовпці → Серії, Значення → Показники.

import {
  ChartArea,
  ChartBar,
  ChartBarStacked,
  ChartColumn,
  ChartColumnStacked,
  ChartLine,
  ChartNoAxesCombined,
  ChartPie,
  ChartScatter,
  ChartColumnIncreasing,
  Donut,
  Funnel,
  Gauge,
  Grid3x3,
  Hash,
  LayoutGrid,
  Radar,
  Sun,
  Table2,
  Waypoints,
  type LucideIcon,
} from "lucide-react"

import type { ChartType, Layout } from "./types"

export interface ChartInfo {
  type: ChartType
  title: string
  group: string
  icon: LucideIcon
  /** Що класти в області макета. */
  hint: string
}

export const chartCatalog: ChartInfo[] = [
  { type: "bar", title: "Стовпчикова", group: "Порівняння", icon: ChartColumn, hint: "Категорії — 1 вимір; Серії — вимір або кілька показників" },
  { type: "barHorizontal", title: "Горизонтальна", group: "Порівняння", icon: ChartBar, hint: "Зручно для довгих назв (контрагенти, відповідальні)" },
  { type: "barStacked", title: "З накопиченням", group: "Порівняння", icon: ChartColumnStacked, hint: "Категорії — вимір; Серії — вимір, що складається в стовпчик" },
  { type: "bar100", title: "Нормована 100%", group: "Порівняння", icon: ChartBarStacked, hint: "Частки серій усередині кожної категорії" },
  { type: "combo", title: "Комбінована", group: "Порівняння", icon: ChartNoAxesCombined, hint: "2+ показники: перший — стовпці, решта — лінії на другій осі" },
  { type: "radar", title: "Радар", group: "Порівняння", icon: Radar, hint: "Категорії — осі радара; Серії — що порівнюємо" },

  { type: "line", title: "Лінійна", group: "Динаміка", icon: ChartLine, hint: "Категорії — період (місяць, рік); Серії — вимір або показники" },
  { type: "area", title: "З областю", group: "Динаміка", icon: ChartArea, hint: "Як лінійна, із заливкою" },
  { type: "areaStacked", title: "Область з накопиченням", group: "Динаміка", icon: ChartArea, hint: "Внесок кожної серії в загальну суму за періодами" },
  { type: "waterfall", title: "Каскадна", group: "Динаміка", icon: ChartColumnIncreasing, hint: "Категорії — кроки; 1 показник (зміни +/−); у кінці — разом" },

  { type: "pie", title: "Кругова", group: "Структура", icon: ChartPie, hint: "Категорії — 1 вимір; 1 показник (лише додатні значення)" },
  { type: "donut", title: "Кільцева", group: "Структура", icon: Donut, hint: "Як кругова, з загальною сумою в центрі" },
  { type: "treemap", title: "Treemap", group: "Структура", icon: LayoutGrid, hint: "Категорії — 1–3 виміри (ієрархія); 1 показник" },
  { type: "sunburst", title: "Sunburst", group: "Структура", icon: Sun, hint: "Категорії — 2–3 виміри (ієрархія кільцями); 1 показник" },
  { type: "funnel", title: "Воронка", group: "Структура", icon: Funnel, hint: "Категорії — етапи; 1 показник" },

  { type: "scatter", title: "Точкова / бульбашкова", group: "Зв'язки", icon: ChartScatter, hint: "Категорії — точки; Показники: X, Y і (необов'язково) розмір" },
  { type: "heatmap", title: "Теплова карта", group: "Зв'язки", icon: Grid3x3, hint: "Категорії — рядки; Серії — стовпці; 1 показник — колір" },
  { type: "sankey", title: "Потоки (Sankey)", group: "Зв'язки", icon: Waypoints, hint: "Категорії — 2 виміри: звідки → куди; 1 показник" },

  { type: "kpi", title: "KPI-картки", group: "Показники", icon: Hash, hint: "Лише показники: загальний підсумок кожного великим числом" },
  { type: "gauge", title: "Спідометр", group: "Показники", icon: Gauge, hint: "1 показник; ціль — у налаштуваннях діаграми" },
]

export const pivotInfo = { title: "Зведена таблиця", icon: Table2, hint: "Рядки, стовпці, значення — як в Excel" }

export const chartInfo = (type: ChartType) => chartCatalog.find((c) => c.type === type) ?? chartCatalog[0]

export const chartGroups = [...new Set(chartCatalog.map((c) => c.group))]

/** Назви областей макета для діаграм. */
export const chartZoneTitles: Partial<Record<keyof Layout, string>> = {
  rows: "Категорії",
  cols: "Серії",
  values: "Показники",
}
