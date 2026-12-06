import { cn } from "@/lib/utils"

const COLORS = [
  "bg-sky-100 text-sky-800 dark:bg-sky-900 dark:text-sky-100",
  "bg-emerald-100 text-emerald-800 dark:bg-emerald-900 dark:text-emerald-100",
  "bg-amber-100 text-amber-800 dark:bg-amber-900 dark:text-amber-100",
  "bg-violet-100 text-violet-800 dark:bg-violet-900 dark:text-violet-100",
  "bg-rose-100 text-rose-800 dark:bg-rose-900 dark:text-rose-100",
]

function initials(name: string) {
  return name
    .split(" ")
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase()
}

function colorFor(id: string) {
  let h = 0
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) | 0
  return COLORS[Math.abs(h) % COLORS.length]
}

export function UserAvatar({
  user,
  className,
}: {
  user: { id: string; name: string } | undefined
  className?: string
}) {
  return (
    <span
      title={user?.name}
      className={cn(
        "ring-background inline-flex size-7 shrink-0 items-center justify-center rounded-full text-[11px] font-medium ring-2",
        user ? colorFor(user.id) : "bg-muted",
        className
      )}
    >
      {user ? initials(user.name) : "?"}
    </span>
  )
}
