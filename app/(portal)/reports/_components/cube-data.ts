// ПРОТОТИП: тестовий «куб продажів» у пам'яті. Пізніше дані й перелік полів прийдуть з OLAP через API.

export type DimKey =
  | "company"
  | "year"
  | "month"
  | "day"
  | "account"
  | "customer"
  | "group"
  | "invoice"

export type MeasureKey =
  | "kgOrder"
  | "qtyOrder"
  | "rateUsd"
  | "rateEur"
  | "costEur"
  | "salesEur"
  | "salesUsd"

export type FieldKey = DimKey | MeasureKey

export interface Dimension {
  key: DimKey
  title: string
  folder: string
  /** Як показувати значення (сирі значення лишаються ключем для сортування). */
  format?: (value: string) => string
}

export interface Measure {
  key: MeasureKey
  title: string
  group: string
  agg: "sum" | "avg"
  digits: number
}

export type Fact = Record<DimKey, string> & Record<MeasureKey, number>

const MONTHS = [
  "Січень", "Лютий", "Березень", "Квітень", "Травень", "Червень",
  "Липень", "Серпень", "Вересень", "Жовтень", "Листопад", "Грудень",
]

export const dimensions: Dimension[] = [
  { key: "company", title: "Компанія", folder: "Компанія" },
  { key: "year", title: "Рік", folder: "Календар" },
  {
    key: "month",
    title: "Місяць",
    folder: "Календар",
    format: (v) => `${MONTHS[Number(v.slice(5, 7)) - 1]} ${v.slice(0, 4)}`,
  },
  {
    key: "day",
    title: "День",
    folder: "Календар",
    format: (v) => `${v.slice(8, 10)}.${v.slice(5, 7)}.${v.slice(0, 4)}`,
  },
  { key: "account", title: "Рахунок ГК", folder: "Рахунок ГК" },
  { key: "customer", title: "Клієнт", folder: "Клієнт" },
  { key: "group", title: "Група матеріалів", folder: "Матеріал" },
  { key: "invoice", title: "Фактура", folder: "Документи" },
]

export const measures: Measure[] = [
  { key: "kgOrder", title: "Кг замовл", group: "Показники замовлень", agg: "sum", digits: 0 },
  { key: "qtyOrder", title: "К-ть замовл", group: "Показники замовлень", agg: "sum", digits: 0 },
  { key: "rateUsd", title: "Курс Дол", group: "Показники курсів", agg: "avg", digits: 4 },
  { key: "rateEur", title: "Курс Євро", group: "Показники курсів", agg: "avg", digits: 4 },
  { key: "costEur", title: "Sum Loc Cost Zo Eur", group: "Показники продаж", agg: "sum", digits: 2 },
  { key: "salesEur", title: "Прод Eur", group: "Показники продаж", agg: "sum", digits: 2 },
  { key: "salesUsd", title: "Прод Usd", group: "Показники продаж", agg: "sum", digits: 2 },
]

export const dimByKey = Object.fromEntries(dimensions.map((d) => [d.key, d])) as Record<DimKey, Dimension>
export const measureByKey = Object.fromEntries(measures.map((m) => [m.key, m])) as Record<MeasureKey, Measure>

export const isMeasure = (key: FieldKey): key is MeasureKey => key in measureByKey

export const fieldTitle = (key: FieldKey) =>
  isMeasure(key) ? measureByKey[key].title : dimByKey[key].title

export const formatDim = (key: DimKey, value: string) => dimByKey[key].format?.(value) ?? value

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
const ACCOUNTS = [
  "70100000 ДохідРеалізГП",
  "70200000 ДохідРеалізТовар",
  "70300000 ДохідПослуги",
  "70400000 ДохідРеалізВідходів",
]
const CUSTOMERS = [
  "ТОВ «Пакпром»", "ТОВ «Флексо-Друк»", "ПрАТ «Етикетка»", "ТОВ «Укрпак»",
  "Amcor Flexibles", "Constantia", "ТОВ «Новапак»", "ТОВ «Галпак»",
]
const GROUPS = ["BOPP прозора", "BOPP біла", "BOPP металізована", "CPP", "Кромка"]

function generateFacts(): Fact[] {
  const rnd = mulberry32(2026)
  const pick = <T,>(arr: T[]) => arr[Math.floor(rnd() * arr.length)]
  const facts: Fact[] = []
  for (let i = 0; i < 900; i++) {
    const year = rnd() < 0.3 ? 2025 : 2026
    const month = 1 + Math.floor(rnd() * 12)
    const day = 1 + Math.floor(rnd() * 28)
    const iso = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`
    const kg = Math.round(500 + rnd() * 20000)
    const price = 1.6 + rnd() * 1.4
    const sign = rnd() < 0.04 ? -1 : 1 // зрідка сторно, як -72,12 у прикладі
    const rateEur = 44 + rnd() * 3
    const rateUsd = 40 + rnd() * 2.5
    const salesEur = Math.round(sign * kg * price * 100) / 100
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

export const facts: Fact[] = generateFacts()
