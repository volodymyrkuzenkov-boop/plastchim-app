// Виклики бекенду /api/reports: особисті папки й звіти, спільні звіти, аркуші, особисті фільтри.

import type { ChartConfig, Filters, Layout, SheetKind } from "./types"

export interface ReportFolder {
  id: number
  parentId: number | null
  name: string
  sortOrder: number
}

export interface ReportListItem {
  id: number
  folderId: number | null
  name: string
  description: string | null
  isShared: boolean
  ownerLogin: string
  ownerName: string | null
  isMine: boolean
  updatedAt: string
}

export interface ShareEntry {
  kind: "user" | "department"
  target: string
}

export interface ReportSheet {
  id: number
  name: string
  sortOrder: number
  cube: string | null
  /** Спільна структура аркуша. */
  layout: Layout | null
  /** Мої особисті фільтри. */
  filters: Filters | null
  /** Зведена таблиця або діаграма. */
  kind: SheetKind
  chart: ChartConfig | null
}

export interface ReportDetail {
  id: number
  name: string
  description: string | null
  isShared: boolean
  ownerLogin: string
  ownerName: string | null
  /** true — можу змінювати структуру (зараз — тільки автор). */
  canEdit: boolean
  shares: ShareEntry[] | null
  sheets: ReportSheet[]
}

export interface ShareTargets {
  users: { login: string; name: string | null; department: string | null }[]
  departments: string[]
}

export class ReportsError extends Error {}

async function call<T>(url: string, method = "GET", body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(url, {
      method,
      cache: "no-store",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ReportsError("Бекенд недоступний")
  }
  if (res.status === 204) return undefined as T
  if (res.ok) return (await res.json()) as T
  let message = `Помилка сервера (${res.status})`
  try {
    const data = await res.json()
    message = data?.detail ?? data?.error ?? message
  } catch {
    // не JSON
  }
  if (res.status === 401) message = "Сесія завершилась — увійдіть знову"
  throw new ReportsError(message)
}

export const reportsApi = {
  personal: () => call<{ folders: ReportFolder[]; reports: ReportListItem[] }>("/api/reports/personal"),
  shared: () => call<ReportListItem[]>("/api/reports/shared"),
  shareTargets: () => call<ShareTargets>("/api/reports/share-targets"),

  createFolder: (name: string, parentId: number | null) => call<ReportFolder>("/api/reports/folders", "POST", { name, parentId }),
  renameFolder: (id: number, name: string) => call<ReportFolder>(`/api/reports/folders/${id}`, "PATCH", { name }),
  moveFolder: (id: number, parentId: number | null) =>
    call<ReportFolder>(`/api/reports/folders/${id}`, "PATCH", parentId === null ? { moveToRoot: true } : { parentId }),
  deleteFolder: (id: number) => call<void>(`/api/reports/folders/${id}`, "DELETE"),

  createReport: (name: string, folderId: number | null) => call<ReportDetail>("/api/reports", "POST", { name, folderId }),
  get: (id: number) => call<ReportDetail>(`/api/reports/${id}`),
  rename: (id: number, name: string) => call<ReportListItem>(`/api/reports/${id}`, "PATCH", { name }),
  move: (id: number, folderId: number | null) =>
    call<ReportListItem>(`/api/reports/${id}`, "PATCH", folderId === null ? { moveToRoot: true } : { folderId }),
  /** Перенести той самий звіт між «Особистими» і «Спільними» (без копії). */
  moveToShared: (id: number) => call<ReportListItem>(`/api/reports/${id}`, "PATCH", { isShared: true }),
  moveToPersonal: (id: number) => call<ReportListItem>(`/api/reports/${id}`, "PATCH", { isShared: false }),
  /** Незалежна копія (без синхронізації з оригіналом). */
  copy: (id: number, target: "personal" | "shared") => call<ReportDetail>(`/api/reports/${id}/copy`, "POST", { target }),
  remove: (id: number) => call<void>(`/api/reports/${id}`, "DELETE"),
  setShares: (id: number, shares: ShareEntry[]) => call<ShareEntry[]>(`/api/reports/${id}/shares`, "PUT", { shares }),

  addSheet: (reportId: number, name: string, kind: SheetKind, chart: ChartConfig | null) =>
    call<ReportSheet>(`/api/reports/${reportId}/sheets`, "POST", { name, kind, chart }),
  setSheetView: (sheetId: number, kind: SheetKind, chart: ChartConfig | null) =>
    call<ReportSheet>(`/api/reports/sheets/${sheetId}`, "PATCH", chart ? { kind, chart } : { kind }),
  reorderSheets: (reportId: number, sheetIds: number[]) => call<void>(`/api/reports/${reportId}/sheets/order`, "PUT", { sheetIds }),
  renameSheet: (sheetId: number, name: string) => call<ReportSheet>(`/api/reports/sheets/${sheetId}`, "PATCH", { name }),
  setSheetCube: (sheetId: number, cube: string) =>
    call<ReportSheet>(`/api/reports/sheets/${sheetId}`, "PATCH", { cube, layout: { filters: [], cols: [], rows: [], values: [] } }),
  setSheetLayout: (sheetId: number, layout: Layout) => call<ReportSheet>(`/api/reports/sheets/${sheetId}`, "PATCH", { layout }),
  deleteSheet: (sheetId: number) => call<void>(`/api/reports/sheets/${sheetId}`, "DELETE"),
  saveSheetFilters: (sheetId: number, filters: Filters) => call<void>(`/api/reports/sheets/${sheetId}/state`, "PUT", { filters }),
}
