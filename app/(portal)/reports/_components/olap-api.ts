// Виклики бекенду /api/olap (через проксі Next.js, з HttpOnly-cookie сесії).

import type { Cells, CubeMeta, Filters, Layout, MembersResult } from "./types"

/** Сервер і база SSAS — задаються в конфігу бекенду, тут тільки для показу. */
export interface OlapConfig {
  server: string
  catalog: string
}

export interface CubeInfo {
  name: string
  description: string | null
  lastProcessed: string | null
}

interface FieldsResponse {
  cube: string
  measures: { key: string; title: string; group: string; folder: string; format: string | null }[]
  dimensions: { key: string; hierarchy: string; title: string; dimension: string; folder: string }[]
  fixed: { title: string; caption: string }[]
}

export class OlapError extends Error {}

async function call<T>(url: string, init?: RequestInit): Promise<T> {
  let res: Response
  try {
    res = await fetch(url, { cache: "no-store", ...init })
  } catch {
    throw new OlapError("Бекенд недоступний")
  }
  if (res.ok) return (await res.json()) as T
  let message = `Помилка сервера (${res.status})`
  try {
    const body = await res.json()
    message = body?.error ?? body?.detail ?? message
  } catch {
    // не JSON
  }
  if (res.status === 401) message = "Сесія завершилась — увійдіть знову"
  throw new OlapError(message)
}

const qs = (params: Record<string, string>) => new URLSearchParams(params).toString()

export const olapApi = {
  config: () => call<OlapConfig>("/api/olap/config"),
  cubes: () => call<CubeInfo[]>("/api/olap/cubes"),

  async fields(cube: string, subtitle: string): Promise<CubeMeta> {
    const r = await call<FieldsResponse>(`/api/olap/fields?${qs({ cube })}`)
    return {
      title: r.cube,
      subtitle,
      fixed: r.fixed,
      measures: r.measures.map((m) => ({ key: m.key, title: m.title, group: m.group, folder: m.folder, format: m.format })),
      dimensions: r.dimensions.map((d) => ({ key: d.key, title: d.title, folder: d.dimension, subfolder: d.folder || undefined })),
    }
  },

  members: (cube: string, field: string) => call<MembersResult>(`/api/olap/members?${qs({ cube, field })}`),

  async query(cube: string, layout: Layout, filters: Filters, signal?: AbortSignal): Promise<Cells> {
    const used = [...layout.filters, ...layout.rows, ...layout.cols]
    const r = await call<{
      dims: string[]
      measures: string[]
      cells: { k: (string | null)[]; v: (number | null)[] }[]
      captions: Record<string, string>
      truncated: boolean
      mdx: string
    }>("/api/olap/query", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal,
      body: JSON.stringify({
        cube,
        rows: layout.rows,
        cols: layout.cols,
        measures: layout.values,
        filters: used
          .filter((f) => filters[f]?.include)
          .map((f) => ({ field: f, members: filters[f]!.include })),
      }),
    })
    return { dims: r.dims, measures: r.measures, rows: r.cells, captions: r.captions, truncated: r.truncated, mdx: r.mdx }
  },
}
