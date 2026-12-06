import { PlaceholderSection } from "@/components/placeholder-section"

export default function ReportsPage() {
  return (
    <PlaceholderSection
      title="Звіти"
      description="Аналітика з OLAP-кубів"
      blocks={[
        { title: "Виробництво", text: "Випуск плівки за період" },
        { title: "Продажі", text: "Відвантаження по клієнтах" },
        { title: "Якість", text: "Брак і відхилення" },
      ]}
    />
  )
}
