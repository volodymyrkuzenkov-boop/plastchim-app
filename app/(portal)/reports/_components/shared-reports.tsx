"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { FileBarChart, LoaderCircle, TriangleAlert, Users } from "lucide-react"

import { reportsApi, type ReportListItem } from "./reports-api"

/** «Звіти → Спільні»: надані мені (особисто або моєму відділу) і мої, які я зробив спільними. */
export function SharedReports() {
  const [items, setItems] = useState<ReportListItem[] | null>(null)
  const [error, setError] = useState<string>()

  useEffect(() => {
    let alive = true
    reportsApi.shared().then(
      (r) => alive && setItems(r),
      (e: unknown) => alive && setError(e instanceof Error ? e.message : String(e))
    )
    return () => {
      alive = false
    }
  }, [])

  const groups: { title: string; list: ReportListItem[] }[] = [
    { title: "Надані мені", list: items?.filter((r) => !r.isMine) ?? [] },
    { title: "Мої спільні", list: items?.filter((r) => r.isMine) ?? [] },
  ]

  return (
    <div className="flex flex-col gap-4 p-4">
      <div>
        <h1 className="text-lg font-semibold">Спільні звіти</h1>
        <p className="text-muted-foreground text-sm">Структуру звіту змінює автор; фільтри у кожного свої й іншим не заважають.</p>
      </div>

      {error && (
        <div className="bg-destructive/10 text-destructive flex items-start gap-2 rounded-md px-3 py-2 text-sm">
          <TriangleAlert className="mt-0.5 size-4 shrink-0" /> {error}
        </div>
      )}

      {items === null && !error ? (
        <div className="text-muted-foreground flex h-40 items-center justify-center gap-2 text-sm">
          <LoaderCircle className="size-4 animate-spin" /> Завантаження…
        </div>
      ) : (
        groups.map((g) => (
          <section key={g.title} className="flex flex-col gap-2">
            <h2 className="text-muted-foreground text-xs font-medium tracking-wide uppercase">{g.title}</h2>
            {g.list.length === 0 ? (
              <p className="text-muted-foreground rounded-md border border-dashed px-3 py-4 text-sm">
                {g.title === "Мої спільні" ? "В «Особистих» у меню звіту виберіть «Перенести в спільні» або «Скопіювати в спільні»." : "Вам ще не надали жодного звіту."}
              </p>
            ) : (
              <div className="bg-card divide-y rounded-md border">
                {g.list.map((r) => (
                  <Link key={r.id} href={`/reports/shared/${r.id}`} className="hover:bg-accent/60 flex items-center gap-3 px-3 py-2">
                    <FileBarChart className="text-primary size-4 shrink-0" />
                    <span className="min-w-0 flex-1 truncate text-sm">{r.name}</span>
                    <span className="text-muted-foreground flex items-center gap-1 text-xs">
                      <Users className="size-3" /> {r.isMine ? "ви" : (r.ownerName ?? r.ownerLogin)}
                    </span>
                    <span className="text-muted-foreground hidden text-xs sm:block">{new Date(r.updatedAt).toLocaleDateString("uk-UA")}</span>
                  </Link>
                ))}
              </div>
            )}
          </section>
        ))
      )}
    </div>
  )
}
