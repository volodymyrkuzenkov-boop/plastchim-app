"use client"

import { useState } from "react"
import { Database, LoaderCircle } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { olapApi, type CubeInfo, type OlapConfig } from "./olap-api"
import type { Source } from "./types"
import { useLoad } from "./use-load"

const selectCls =
  "border-input bg-background h-9 w-full rounded-md border px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:opacity-50"

/** Вікно «Підключити куб»: вибір куба. Сервер і база SSAS — з конфігу бекенду (тут тільки показуємо). */
export function ConnectDialog({
  open,
  onOpenChange,
  current,
  onConnect,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  current: Source | null
  onConnect: (source: Source) => void
}) {
  const cfg = useLoad<OlapConfig>(open ? "config" : null, olapApi.config)
  const [cube, setCube] = useState(current?.cube ?? "")
  const cubes = useLoad<CubeInfo[]>(open ? "cubes" : null, olapApi.cubes)
  const cb = cube && cubes.data?.some((c) => c.name === cube) ? cube : ""
  const cubeInfo = cubes.data?.find((c) => c.name === cb)

  const error = cfg.error ?? cubes.error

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
          <p className="text-muted-foreground text-xs">
            Сервер: <span className="text-foreground font-medium">{cfg.data?.server ?? "…"}</span>
            {" · "}База: <span className="text-foreground font-medium">{cfg.data?.catalog ?? "…"}</span>
          </p>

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

          {(cfg.loading || cubes.loading) && (
            <p className="text-muted-foreground flex items-center gap-2 text-xs">
              <LoaderCircle className="size-3.5 animate-spin" /> Звертаюсь до сервера…
            </p>
          )}
          {error && <p className="bg-destructive/10 text-destructive rounded-md px-3 py-2 text-sm">{error}</p>}
        </div>

        <DialogFooter>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Скасувати
            </Button>
            <Button
              disabled={!cb || !cfg.data}
              onClick={() => {
                onConnect({ server: cfg.data!.server, catalog: cfg.data!.catalog, cube: cb })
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
