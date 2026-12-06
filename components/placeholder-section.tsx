import { Construction } from "lucide-react"

import { PageHeader } from "@/components/page-header"
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

export function PlaceholderSection({
  title,
  description,
  blocks,
}: {
  title: string
  description: string
  blocks: { title: string; text: string }[]
}) {
  return (
    <div className="flex flex-col gap-6 p-6">
      <PageHeader title={title} description={description} />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {blocks.map((b) => (
          <Card key={b.title}>
            <CardHeader>
              <CardTitle>{b.title}</CardTitle>
              <CardDescription>{b.text}</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="text-muted-foreground flex h-28 items-center justify-center gap-2 rounded-md border border-dashed text-sm">
                <Construction className="size-4" />В розробці
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
