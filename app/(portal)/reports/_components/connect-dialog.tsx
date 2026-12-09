"use client"

import { useState } from "react"
import { Database, FlaskConical, LoaderCircle } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { olapApi, type CubeInfo, type OlapConfig } from "./olap-api"
import type { Source } from "./types"
import { useLoad } from "./use-load"

const selectCls =
  "border-input bg-background h-9 w-full rounded-md border px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50"

/** Вікно «Підключити куб»: сервер SSAS → база → куб. Сервери — з білого списку на бекенді. */
export function ConnectDialog({
  open,
  onOpenChange,
  current,
  onConnect,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  current: Source
  onConnect: (source: Source) => void
}) {
  const cfg = useLoad<OlapConfig>(open ? "config" : null, olapApi.config)
  const [server, setServer] = useState(current.kind === "olap" ? current.server : "")
  const [catalog, setCatalog] = useState(current.kind === "olap" ? current.catalog : "")
  const [cube, setCube] = useState(current.kind === "olap" ? current.cube : "")

  const srv = server || cfg.data?.defaultServer || ""
  const catalogs = useLoad<string[]>(open && srv ? `catalogs|${srv}` : null, () => olapApi.catalogs(srv))
  const cat = catalog || (catalogs.data?.includes(cfg.data?.defaultCatalog ?? "") ? cfg.data!.defaultCatalog : catalogs.data?.[0]) || ""
  const cubes = useLoad<CubeInfo[]>(open && srv && cat ? `cubes|${srv}|${cat}` : null, () => olapApi.cubes(srv, cat))
  const cb = cube && cubes.data?.some((c) => c.name === cube) ? cube : ""
  const cubeInfo = cubes.data?.find((c) => c.name === cb)

  const error = cfg.error ?? catalogs.error ?? cubes.error

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Database className="size-4" /> Підключити куб
          </DialogTitle>
          <DialogDescription>
            Analysis Services (OLAP). Підключення від імені облікового запису сервера порталу.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="olap-server">Сервер</Label>
            <select
              id="olap-server"
              className={selectCls}
              value={srv}
              disabled={!cfg.data}
              onChange={(e) => {
                setServer(e.target.value)
                setCatalog("")
                setCube("")
              }}
            >
              {cfg.data?.servers.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="olap-catalog">База</Label>
            <select
              id="olap-catalog"
              className={selectCls}
              value={cat}
              disabled={!catalogs.data}
              onChange={(e) => {
                setCatalog(e.target.value)
                setCube("")
              }}
            >
              {catalogs.data?.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div className="flex flex-col gap-1.5">
            <Label htmlFor="olap-cube">Куб</Label>
            <select id="olap-cube" className={selectCls} value={cb} disabled={!cubes.data} onChange={(e) => setCube(e.target.value)}>
              <option value="" disabled>
                {cubes.loading ? "Завантаження…" : "Оберіть куб"}
              </option>
              {cubes.data?.map((c) => (
                <option key={c.name} value={c.name}>{c.name}</option>
              ))}
            </select>
            {cubeInfo?.lastProcessed && (
              <p className="text-muted-foreground text-xs">
                Оновлено: {new Date(cubeInfo.lastProcessed).toLocaleString("uk-UA")}
                {cubeInfo.description ? ` · ${cubeInfo.description}` : ""}
              </p>
            )}
          </div>

          {(cfg.loading || catalogs.loading || cubes.loading) && (
            <p className="text-muted-foreground flex items-center gap-2 text-xs">
              <LoaderCircle className="size-3.5 animate-spin" /> Звертаюсь до сервера…
            </p>
          )}
          {error && <p className="bg-destructive/10 text-destructive rounded-md px-3 py-2 text-sm">{error}</p>}
        </div>

        <DialogFooter className="sm:justify-between">
          <Button
            variant="ghost"
            onClick={() => {
              onConnect({ kind: "mock" })
              onOpenChange(false)
            }}
          >
            <FlaskConical /> Тестові дані
          </Button>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Скасувати
            </Button>
            <Button
              disabled={!cb}
              onClick={() => {
                onConnect({ kind: "olap", server: srv, catalog: cat, cube: cb })
                onOpenChange(false)
              }}
            >
              Підключити
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
