import {
  BarChart3,
  Briefcase,
  CalendarRange,
  Database,
  LayoutDashboard,
  MessageSquare,
  User,
  Users,
  type LucideIcon,
} from "lucide-react"

export type NavItem = {
  title: string
  href: string
  icon: LucideIcon
  children?: { title: string; href: string; icon: LucideIcon }[]
}

export const navItems: NavItem[] = [
  { title: "Головна", href: "/", icon: LayoutDashboard },
  {
    title: "Менеджмент",
    href: "/management",
    icon: Briefcase,
    children: [
      { title: "Планування", href: "/management/planning", icon: CalendarRange },
      { title: "SAP", href: "/management/sap", icon: Database },
    ],
  },
  {
    title: "Чат Бот",
    href: "/chat",
    icon: MessageSquare,
    children: [
      { title: "Особисті", href: "/chat", icon: User },
      { title: "Спільні", href: "/chat/shared", icon: Users },
    ],
  },
  {
    title: "Звіти",
    href: "/reports",
    icon: BarChart3,
    children: [
      { title: "Особисті", href: "/reports/personal", icon: User },
      { title: "Спільні", href: "/reports/shared", icon: Users },
    ],
  },
]

/** Flat map href -> title, used for breadcrumbs. Батьківський пункт має пріоритет (напр. /chat — «Чат Бот»). */
export const navTitles: Record<string, string> = Object.fromEntries(
  navItems.flatMap((item) => [
    ...(item.children ?? []).map((c) => [c.href, c.title]),
    [item.href, item.title],
  ])
)

/** Активний підпункт: найдовший href, з якого починається шлях (/chat/shared — «Спільні», /chat/123 — «Особисті»). */
export function activeChildHref(pathname: string | null, item: NavItem): string | null {
  if (!pathname || !item.children) return null
  const matches = item.children.filter((c) => pathname === c.href || pathname.startsWith(c.href + "/"))
  return matches.sort((a, b) => b.href.length - a.href.length)[0]?.href ?? null
}
