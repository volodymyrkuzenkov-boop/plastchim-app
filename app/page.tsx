import Link from "next/link"
import { ArrowRight } from "lucide-react"

import { PageHeader } from "@/components/page-header"
import { Badge } from "@/components/ui/badge"
import {
  Card,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"
import { navItems } from "@/lib/nav"

const descriptions: Record<string, string> = {
  "/management/planning": "Планування виробництва плівки",
  "/management/sap": "Дані та інтеграція з SAP",
  "/chat": "Чат з AI-моделями, синхронізація чатів",
  "/reports": "Аналітика з OLAP-кубів",
}

export default function HomePage() {
  const sections = navItems
    .flatMap((item) => item.children ?? [item])
    .filter((s) => s.href !== "/")

  return (
    <div className="flex flex-col gap-6 p-6">
      <PageHeader
        title="Вітаємо 👋"
        description="Корпоративний портал Plastchim — оберіть розділ"
      />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {sections.map((s) => (
          <Link key={s.href} href={s.href} className="group">
            <Card className="hover:border-primary/40 h-full transition-colors">
              <CardHeader>
                <div className="bg-muted mb-2 flex size-10 items-center justify-center rounded-lg">
                  <s.icon className="size-5" />
                </div>
                <CardTitle className="flex items-center justify-between">
                  {s.title}
                  <ArrowRight className="text-muted-foreground size-4 transition-transform group-hover:translate-x-1" />
                </CardTitle>
                <CardDescription>{descriptions[s.href]}</CardDescription>
              </CardHeader>
            </Card>
          </Link>
        ))}
      </div>
      <div>
        <Badge variant="secondary">Каркас · дані ще не підключені</Badge>
      </div>
    </div>
  )
}
