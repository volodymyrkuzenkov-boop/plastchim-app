"use client"

import { Fragment, useCallback, useEffect, useMemo, useState, type DragEvent, type ReactNode } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { cn } from "cn"
import {
  ChevronRight,
  FileBarChart,
  Folder,
  FolderInput,
  FolderOpen,
  FolderPlus,
  LoaderCircle,
  MoreHorizontal,
  Pencil,
  Plus,
  Copy,
  Share2,
  Trash2,
  TriangleAlert,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { NameDialog } from "./name-dialog"
import { reportsApi, type ReportFolder, type ReportListItem } from "./reports-api"

type Item = { type: "folder" | "report"; id: number }
const DRAG_TYPE = "application/x-plastchim-report-item"

type Dialog =
  | { kind: "newFolder" }
  | { kind: "newReport" }
  | { kind: "renameFolder"; folder: ReportFolder }
  | { kind: "renameReport"; report: ReportListItem }
  | null

/** «Звіти → Особисті»: свої папки (з вкладенням) і звіти; перенесення між папками — перетягуванням або через меню. */
export function PersonalReports() {
  const router = useRouter()
  const [folders, setFolders] = useState<ReportFolder[] | null>(null)
  const [reports, setReports] = useState<ReportListItem[]>([])
  const [error, setError] = useState<string>()
  const [current, setCurrent] = useState<number | null>(null)
  const [dialog, setDialog] = useState<Dialog>(null)
  const [dropTarget, setDropTarget] = useState<string | null>(null)

  const reload = useCallback(
    () =>
      reportsApi.personal().then(
        (d) => {
          setFolders(d.folders)
          setReports(d.reports)
          setError(undefined)
        },
        (e: unknown) => setError(e instanceof Error ? e.message : String(e))
      ),
    []
  )

  useEffect(() => {
    void reload()
  }, [reload])

  const showError = (e: unknown) => setError(e instanceof Error ? e.message : String(e))

  /** Виконати дію і перечитати дерево; помилку показати над списком. */
  const run = (action: () => Promise<unknown>) =>
    action().then(reload, (e: unknown) => setError(e instanceof Error ? e.message : String(e)))

  const byParent = useMemo(() => {
    const map = new Map<number | null, ReportFolder[]>()
    for (const f of folders ?? []) map.set(f.parentId, [...(map.get(f.parentId) ?? []), f])
    return map
  }, [folders])

  // Поточна папка могла зникнути (видалили) — тоді показуємо корінь.
  const currentFolder = folders?.find((f) => f.id === current) ?? null
  const currentId = currentFolder?.id ?? null

  const path = useMemo(() => {
    const result: ReportFolder[] = []
    for (let f = currentFolder; f; f = folders?.find((x) => x.id === f!.parentId) ?? null) result.unshift(f)
    return result
  }, [currentFolder, folders])

  /** id папки та всіх її підпапок — туди саму папку переносити не можна. */
  const descendants = (id: number) => {
    const set = new Set<number>([id])
    const walk = (pid: number) => byParent.get(pid)?.forEach((c) => (set.add(c.id), walk(c.id)))
    walk(id)
    return set
  }

  const moveItem = (item: Item, folderId: number | null) => {
    if (item.type === "folder") {
      if (folderId !== null && descendants(item.id).has(folderId)) return
      void run(() => reportsApi.moveFolder(item.id, folderId))
    } else {
      void run(() => reportsApi.move(item.id, folderId))
    }
  }

  // ── Перетягування ──
  const dragProps = (item: Item) => ({
    draggable: true,
    onDragStart: (e: DragEvent) => {
      e.dataTransfer.setData(DRAG_TYPE, JSON.stringify(item))
      e.dataTransfer.effectAllowed = "move"
    },
  })
  const dropProps = (folderId: number | null) => {
    const key = String(folderId)
    return {
      onDragOver: (e: DragEvent) => {
        if (!e.dataTransfer.types.includes(DRAG_TYPE)) return
        e.preventDefault()
        e.dataTransfer.dropEffect = "move"
        if (dropTarget !== key) setDropTarget(key)
      },
      onDragLeave: () => setDropTarget((t) => (t === key ? null : t)),
      onDrop: (e: DragEvent) => {
        e.preventDefault()
        setDropTarget(null)
        const raw = e.dataTransfer.getData(DRAG_TYPE)
        if (raw) moveItem(JSON.parse(raw) as Item, folderId)
      },
      "data-drop": dropTarget === key ? "" : undefined,
    }
  }

  /** Пункти «Перемістити в…»: корінь і всі папки з відступами; виключено поточне місце й (для папки) її гілку. */
  const moveMenu = (item: Item, currentParent: number | null) => {
    const blocked = item.type === "folder" ? descendants(item.id) : new Set<number>()
    const options: { id: number | null; name: string; depth: number }[] = [{ id: null, name: "Особисті (корінь)", depth: 0 }]
    const walk = (pid: number | null, depth: number) =>
      byParent.get(pid)?.forEach((f) => {
        if (blocked.has(f.id)) return
        options.push({ id: f.id, name: f.name, depth })
        walk(f.id, depth + 1)
      })
    walk(null, 1)
    return (
      <DropdownMenuSub>
        <DropdownMenuSubTrigger>
          <FolderInput /> Перемістити в…
        </DropdownMenuSubTrigger>
        <DropdownMenuSubContent className="max-h-80 overflow-auto">
          {options.map((o) => (
            <DropdownMenuItem key={String(o.id)} disabled={o.id === currentParent} onClick={() => moveItem(item, o.id)}>
              <span style={{ paddingLeft: o.depth * 12 }} className="flex items-center gap-2">
                <Folder className="size-3.5" /> {o.name}
              </span>
            </DropdownMenuItem>
          ))}
        </DropdownMenuSubContent>
      </DropdownMenuSub>
    )
  }

  const renderFolder = (folder: ReportFolder, depth: number): ReactNode => {
    const children = byParent.get(folder.id) ?? []
    const open = path.some((p) => p.id === folder.id)
    return (
      <Fragment key={folder.id}>
        <button
          type="button"
          {...dragProps({ type: "folder", id: folder.id })}
          {...dropProps(folder.id)}
          onClick={() => setCurrent(folder.id)}
          style={{ paddingLeft: 8 + depth * 14 }}
          className={cn(
            "hover:bg-accent data-drop:bg-primary/10 data-drop:ring-primary/40 flex w-full items-center gap-1.5 rounded-md py-1 pr-2 text-left text-sm data-drop:ring-1",
            currentId === folder.id && "bg-accent font-medium"
          )}
        >
          <ChevronRight className={cn("text-muted-foreground size-3.5 shrink-0", children.length === 0 && "invisible", open && "rotate-90")} />
          {open ? <FolderOpen className="size-4 shrink-0" /> : <Folder className="size-4 shrink-0" />}
          <span className="truncate">{folder.name}</span>
        </button>
        {open && children.map((c) => renderFolder(c, depth + 1))}
      </Fragment>
    )
  }

  const subfolders = byParent.get(currentId) ?? []
  const items = reports.filter((r) => r.folderId === currentId)

  return (
    <div className="flex h-[calc(100svh-3.5rem)] min-h-0">
      {/* Дерево папок */}
      <aside className="bg-sidebar/40 hidden w-64 shrink-0 flex-col gap-1 overflow-auto border-r p-2 md:flex">
        <button
          type="button"
          {...dropProps(null)}
          onClick={() => setCurrent(null)}
          className={cn(
            "hover:bg-accent data-drop:bg-primary/10 data-drop:ring-primary/40 flex items-center gap-2 rounded-md px-2 py-1 text-left text-sm data-drop:ring-1",
            currentId === null && "bg-accent font-medium"
          )}
        >
          <FileBarChart className="size-4" /> Особисті звіти
        </button>
        {(byParent.get(null) ?? []).map((f) => renderFolder(f, 1))}
      </aside>

      {/* Вміст папки */}
      <section className="flex min-w-0 flex-1 flex-col gap-3 overflow-auto p-4">
        <div className="flex flex-wrap items-center gap-2">
          <nav className="flex min-w-0 items-center gap-1 text-lg font-semibold">
            <button type="button" className="hover:underline" onClick={() => setCurrent(null)} {...dropProps(null)}>
              Особисті
            </button>
            {path.map((f) => (
              <span key={f.id} className="flex min-w-0 items-center gap-1">
                <ChevronRight className="text-muted-foreground size-4 shrink-0" />
                <button type="button" className="truncate hover:underline" onClick={() => setCurrent(f.id)} {...dropProps(f.id)}>
                  {f.name}
                </button>
              </span>
            ))}
          </nav>
          <div className="ml-auto flex gap-2">
            <Button variant="outline" size="sm" onClick={() => setDialog({ kind: "newFolder" })}>
              <FolderPlus /> Нова папка
            </Button>
            <Button size="sm" onClick={() => setDialog({ kind: "newReport" })}>
              <Plus /> Новий звіт
            </Button>
          </div>
        </div>

        {error && (
          <div className="bg-destructive/10 text-destructive flex items-start gap-2 rounded-md px-3 py-2 text-sm">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" /> {error}
          </div>
        )}

        {folders === null && !error ? (
          <div className="text-muted-foreground flex h-40 items-center justify-center gap-2 text-sm">
            <LoaderCircle className="size-4 animate-spin" /> Завантаження…
          </div>
        ) : subfolders.length + items.length === 0 ? (
          <div className="text-muted-foreground flex h-40 flex-col items-center justify-center gap-1 rounded-md border border-dashed text-sm">
            <p>Тут поки порожньо.</p>
            <p>Створіть звіт або папку; звіти й папки можна перетягувати між папками.</p>
          </div>
        ) : (
          <div className="bg-card divide-y rounded-md border">
            {subfolders.map((f) => (
              <div
                key={`f${f.id}`}
                {...dragProps({ type: "folder", id: f.id })}
                {...dropProps(f.id)}
                className="hover:bg-accent/60 data-drop:bg-primary/10 flex items-center gap-3 px-3 py-2"
              >
                <button type="button" className="flex min-w-0 flex-1 items-center gap-3 text-left" onClick={() => setCurrent(f.id)}>
                  <Folder className="text-muted-foreground size-4 shrink-0" />
                  <span className="truncate text-sm font-medium">{f.name}</span>
                </button>
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Дії з папкою" />}>
                    <MoreHorizontal />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => setDialog({ kind: "renameFolder", folder: f })}>
                      <Pencil /> Перейменувати
                    </DropdownMenuItem>
                    {moveMenu({ type: "folder", id: f.id }, f.parentId)}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => {
                        if (confirm(`Видалити папку «${f.name}»? Її вміст переміститься на рівень вище.`))
                          void run(() => reportsApi.deleteFolder(f.id))
                      }}
                    >
                      <Trash2 /> Видалити папку
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ))}
            {items.map((r) => (
              <div key={`r${r.id}`} {...dragProps({ type: "report", id: r.id })} className="hover:bg-accent/60 flex items-center gap-3 px-3 py-2">
                <Link href={`/reports/personal/${r.id}`} draggable={false} className="flex min-w-0 flex-1 items-center gap-3">
                  <FileBarChart className="text-primary size-4 shrink-0" />
                  <span className="truncate text-sm">{r.name}</span>
                </Link>
                <span className="text-muted-foreground hidden text-xs sm:block">{new Date(r.updatedAt).toLocaleDateString("uk-UA")}</span>
                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Дії зі звітом" />}>
                    <MoreHorizontal />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    <DropdownMenuItem onClick={() => setDialog({ kind: "renameReport", report: r })}>
                      <Pencil /> Перейменувати
                    </DropdownMenuItem>
                    {moveMenu({ type: "report", id: r.id }, r.folderId)}
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      onClick={() => {
                        if (confirm(`Перенести «${r.name}» у «Спільні»? В «Особистих» його більше не буде.`))
                          reportsApi.moveToShared(r.id).then(() => router.push(`/reports/shared/${r.id}`), showError)
                      }}
                    >
                      <Share2 /> Перенести в спільні
                    </DropdownMenuItem>
                    <DropdownMenuItem onClick={() => reportsApi.copy(r.id, "shared").then((c) => router.push(`/reports/shared/${c.id}`), showError)}>
                      <Copy /> Скопіювати в спільні
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      variant="destructive"
                      onClick={() => {
                        if (confirm(`Видалити звіт «${r.name}»?`))
                          void run(() => reportsApi.remove(r.id))
                      }}
                    >
                      <Trash2 /> Видалити звіт
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            ))}
          </div>
        )}
      </section>

      <NameDialog
        open={dialog?.kind === "newFolder"}
        onOpenChange={(o) => !o && setDialog(null)}
        title="Нова папка"
        submitLabel="Створити"
        onSubmit={(name) => void run(() => reportsApi.createFolder(name, currentId))}
      />
      <NameDialog
        open={dialog?.kind === "newReport"}
        onOpenChange={(o) => !o && setDialog(null)}
        title="Новий звіт"
        submitLabel="Створити"
        onSubmit={(name) =>
          reportsApi.createReport(name, currentId).then(
            (r) => router.push(`/reports/personal/${r.id}`),
            (e: unknown) => setError(e instanceof Error ? e.message : String(e))
          )
        }
      />
      <NameDialog
        open={dialog?.kind === "renameFolder"}
        onOpenChange={(o) => !o && setDialog(null)}
        title="Перейменувати папку"
        initial={dialog?.kind === "renameFolder" ? dialog.folder.name : ""}
        onSubmit={(name) => dialog?.kind === "renameFolder" && void run(() => reportsApi.renameFolder(dialog.folder.id, name))}
      />
      <NameDialog
        open={dialog?.kind === "renameReport"}
        onOpenChange={(o) => !o && setDialog(null)}
        title="Перейменувати звіт"
        initial={dialog?.kind === "renameReport" ? dialog.report.name : ""}
        onSubmit={(name) => dialog?.kind === "renameReport" && void run(() => reportsApi.rename(dialog.report.id, name))}
      />
    </div>
  )
}
