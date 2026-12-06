import {
  BarChart3,
  Briefcase,
  CalendarRange,
  Database,
  LayoutDashboard,
  MessageSquare,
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
  { title: "Чат Бот", href: "/chat", icon: MessageSquare },
  { title: "Звіти", href: "/reports", icon: BarChart3 },
]

/** Flat map href -> title, used for breadcrumbs. */
export const navTitles: Record<string, string> = Object.fromEntries(
  navItems.flatMap((item) => [
    [item.href, item.title],
    ...(item.children ?? []).map((c) => [c.href, c.title]),
  ])
)
