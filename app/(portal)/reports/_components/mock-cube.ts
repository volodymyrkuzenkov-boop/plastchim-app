// Тестовий «куб продажів» у пам'яті — щоб дивитися інтерфейс без підключення до SSAS.

import type { Cells, CubeMeta, Filters, Layout, MembersResult } from "./types"

type Fact = Record<string, string | number>

const MONTHS = [
  "Січень", "Лютий", "Березень", "Квітень", "Травень", "Червень",
  "Липень", "Серпень", "Вересень", "Жовтень", "Листопад", "Грудень",
]

const formatters: Record<string, (v: string) => string> = {
  month: (v) => `${MONTHS[Number(v.slice(5, 7)) - 1]} ${v.slice(0, 4)}`,
  day: (v) => `${v.slice(8, 10)}.${v.slice(5, 7)}.${v.slice(0, 4)}`,
}

const avgMeasures = new Set(["rateUsd", "rateEur"])

export const mockMeta: CubeMeta = {
  title: "Продажі",
  subtitle: "Тестові дані (без підключення до куба)",
  dimensions: [
    { key: "company", title: "Компанія", folder: "Компанія" },
    { key: "year", title: "Рік", folder: "Календар" },
    { key: "month", title: "Місяць", folder: "Календар" },
    { key: "day", title: "День", folder: "Календар" },
    { key: "account", title: "Рахунок ГК", folder: "Рахунок ГК" },
    { key: "customer", title: "Клієнт", folder: "Клієнт" },
    { key: "group", title: "Група матеріалів", folder: "Матеріал" },
    { key: "invoice", title: "Фактура", folder: "Документи" },
  ],
  measures: [
    { key: "kgOrder", title: "Кг замовл", group: "Показники замовлень", format: "#,#0" },
    { key: "qtyOrder", title: "К-ть замовл", group: "Показники замовлень", format: "#,#0" },
    { key: "rateUsd", title: "Курс Дол", group: "Показники курсів", format: "#,#0.0000" },
    { key: "rateEur", title: "Курс Євро", group: "Показники курсів", format: "#,#0.0000" },
    { key: "costEur", title: "Sum Loc Cost Zo Eur", group: "Показники продаж", format: "#,#0.00" },
    { key: "salesEur", title: "Прод Eur", group: "Показники продаж", format: "#,#0.00" },
    { key: "salesUsd", title: "Прод Usd", group: "Показники продаж", format: "#,#0.00" },
  ],
}

export const mockInitialLayout: Layout = {
  filters: ["company", "year"],
  cols: [],
  rows: ["account", "day", "invoice"],
  values: ["salesEur"],
}

export const mockInitialFilters: Filters = {
  company: { include: ["PLASTCHIM UKRAINE"] },
  year: { include: ["2026"] },
}

// Детермінований генератор, щоб дані не «стрибали» між перезавантаженнями.
function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const COMPANIES = ["PLASTCHIM UKRAINE", "PLASTCHIM-T", "PLASTCHIM POLAND"]
const ACCOUNTS = ["70100000 ДохідРеалізГП", "70200000 ДохідРеалізТовар", "70300000 ДохідПослуги", "70400000 ДохідРеалізВідходів"]
const CUSTOMERS = ["ТОВ «Пакпром»", "ТОВ «Флексо-Друк»", "ПрАТ «Етикетка»", "ТОВ «Укрпак»", "Amcor Flexibles", "Constantia", "ТОВ «Новапак»", "ТОВ «Галпак»"]
const GROUPS = ["BOPP прозора", "BOPP біла", "BOPP металізована", "CPP", "Кромка"]

function generateFacts(): Fact[] {
  const rnd = mulberry32(2026)
  const pick = <T,>(arr: T[]) => arr[Math.floor(rnd() * arr.length)]
  const facts: Fact[] = []
  for (let i = 0; i < 900; i++) {
    const year = rnd() < 0.3 ? 2025 : 2026
    const iso = `${year}-${String(1 + Math.floor(rnd() * 12)).padStart(2, "0")}-${String(1 + Math.floor(rnd() * 28)).padStart(2, "0")}`
    const kg = Math.round(500 + rnd() * 20000)
    const sign = rnd() < 0.04 ? -1 : 1
    const rateEur = 44 + rnd() * 3
    const rateUsd = 40 + rnd() * 2.5
    const salesEur = Math.round(sign * kg * (1.6 + rnd() * 1.4) * 100) / 100
    facts.push({
      company: rnd() < 0.7 ? COMPANIES[0] : pick(COMPANIES.slice(1)),
      year: String(year),
      month: iso.slice(0, 7),
      day: iso,
      account: rnd() < 0.75 ? ACCOUNTS[0] : pick(ACCOUNTS.slice(1)),
      customer: pick(CUSTOMERS),
      group: pick(GROUPS),
      invoice: String(2095200000 + Math.floor(rnd() * 99999)),
      kgOrder: sign * kg,
      qtyOrder: 1,
      rateUsd,
      rateEur,
      costEur: Math.round(salesEur * (0.7 + rnd() * 0.2) * 100) / 100,
      salesEur,
      salesUsd: Math.round(((salesEur * rateEur) / rateUsd) * 100) / 100,
    })
  }
  return facts
}

const facts = generateFacts()

const caption = (field: string, v: string) => formatters[field]?.(v) ?? v

export function mockMembers(field: string): MembersResult {
  const values = [...new Set(facts.map((f) => String(f[field])))].sort((a, b) => a.localeCompare(b, "uk", { numeric: true }))
  return { members: values.map((v) => ({ key: v, caption: caption(field, v) })), truncated: false }
}

/** Рахує клітинки так само, як їх віддав би SSAS: листові комбінації + підсумки за префіксами рядків. */
export function mockQuery(layout: Layout, filters: Filters): Cells {
  const rows = layout.rows
  const cols = layout.cols.filter((c) => !rows.includes(c))
  const dims = [...rows, ...cols]
  const measures = layout.values
  const include = Object.entries(filters)
    .filter(([k, f]) => f?.include && [...layout.filters, ...dims].includes(k))
    .map(([k, f]) => [k, new Set(f!.include)] as const)

  const acc = new Map<string, { k: (string | null)[]; sum: number[]; n: number }>()
  const captions: Record<string, string> = {}

  for (const fact of facts) {
    if (!include.every(([k, set]) => set.has(String(fact[k])))) continue
    const colModes = cols.length ? [false, true] : [false]
    for (let depth = 0; depth <= rows.length; depth++) {
      for (const leafCols of colModes) {
        const k: (string | null)[] = [
          ...rows.map((r, i) => (i < depth ? String(fact[r]) : null)),
          ...cols.map((c) => (leafCols ? String(fact[c]) : null)),
        ]
        const id = k.map((x) => x ?? "\u0000").join("\u0001")
        let a = acc.get(id)
        if (!a) acc.set(id, (a = { k, sum: measures.map(() => 0), n: 0 }))
        measures.forEach((m, i) => (a!.sum[i] += Number(fact[m])))
        a.n++
      }
    }
    dims.forEach((d) => (captions[String(fact[d])] ??= caption(d, String(fact[d]))))
  }

  // Порядок як у SSAS: за ключем елемента.
  const sorted = [...acc.values()].sort((a, b) => {
    for (let i = 0; i < a.k.length; i++) {
      const x = a.k[i] ?? "", y = b.k[i] ?? ""
      if (x !== y) return x.localeCompare(y, "uk", { numeric: true })
    }
    return 0
  })

  return {
    dims,
    measures,
    rows: sorted.map((a) => ({ k: a.k, v: measures.map((m, i) => (avgMeasures.has(m) ? a.sum[i] / a.n : a.sum[i])) })),
    captions,
  }
}
