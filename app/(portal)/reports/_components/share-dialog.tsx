"use client"

import { useState } from "react"
import { Building2, LoaderCircle, User, X } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { reportsApi, type ReportDetail, type ShareEntry, type ShareTargets } from "./reports-api"
import { useLoad } from "./use-load"

const selectCls =
  "border-input bg-background h-9 min-w-0 flex-1 rounded-md border px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50"

/**
 * «Доступ до спільного звіту»: кому показувати — відділам і/або окремим людям.
 * Отримувачі бачать структуру автора, а фільтри в кожного свої.
 */
export function ShareDialog({
  open,
  onOpenChange,
  report,
  onSaved,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  report: ReportDetail
  onSaved: (shares: ShareEntry[]) => void
}) {
  const targets = useLoad<ShareTargets>(open ? "share-targets" : null, reportsApi.shareTargets)
  const [shares, setShares] = useState<ShareEntry[]>(report.shares ?? [])
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string>()

  const has = (kind: ShareEntry["kind"], target: string) => shares.some((s) => s.kind === kind && s.target === target)
  const add = (kind: ShareEntry["kind"], target: string) => target && !has(kind, target) && setShares((list) => [...list, { kind, target }])
  const userName = (login: string) => targets.data?.users.find((u) => u.login === login)?.name ?? login

  const save = async () => {
    setSaving(true)
    setError(undefined)
    try {
      const saved = await reportsApi.setShares(report.id, shares)
      onSaved(saved)
      onOpenChange(false)
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Доступ до звіту</DialogTitle>
          <DialogDescription>
            Структуру звіту (аркуші, поля, макет) бачать усі отримувачі, а змінюєте тільки ви. Фільтри кожен налаштовує під себе.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-3">
          <div className="grid gap-1.5">
            <Label>Відділ</Label>
            <select className={selectCls} value="" disabled={!targets.data} onChange={(e) => add("department", e.target.value)}>
              <option value="">{targets.loading ? "Завантаження…" : "Додати відділ…"}</option>
              {targets.data?.departments.filter((d) => !has("department", d)).map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-1.5">
            <Label>Користувач</Label>
            <select className={selectCls} value="" disabled={!targets.data} onChange={(e) => add("user", e.target.value)}>
              <option value="">{targets.loading ? "Завантаження…" : "Додати користувача…"}</option>
              {targets.data?.users.filter((u) => u.login !== report.ownerLogin && !has("user", u.login)).map((u) => (
                <option key={u.login} value={u.login}>
                  {u.name ?? u.login}
                  {u.department ? ` — ${u.department}` : ""}
                </option>
              ))}
            </select>
          </div>

          <div className="flex min-h-10 flex-wrap gap-1.5 rounded-md border p-2">
            {shares.length === 0 ? (
              <span className="text-muted-foreground text-xs">Ще нікому не надано — звіт бачите тільки ви</span>
            ) : (
              shares.map((s) => (
                <span key={`${s.kind}|${s.target}`} className="bg-muted flex items-center gap-1 rounded-md px-2 py-0.5 text-xs">
                  {s.kind === "department" ? <Building2 className="size-3" /> : <User className="size-3" />}
                  {s.kind === "department" ? s.target : userName(s.target)}
                  <button
                    type="button"
                    aria-label="Прибрати"
                    className="hover:text-destructive"
                    onClick={() => setShares((list) => list.filter((x) => x !== s))}
                  >
                    <X className="size-3" />
                  </button>
                </span>
              ))
            )}
          </div>
        </div>

        {(error ?? targets.error) && <p className="text-destructive text-sm">{error ?? targets.error}</p>}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Скасувати
          </Button>
          <Button onClick={() => void save()} disabled={saving}>
            {saving && <LoaderCircle className="animate-spin" />} Зберегти
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
