import { PlaceholderSection } from "@/components/placeholder-section"

export default function SapPage() {
  return (
    <PlaceholderSection
      title="SAP"
      description="Дані та інтеграція з SAP"
      blocks={[
        { title: "Матеріали", text: "Довідник матеріалів і залишки" },
        { title: "Замовлення клієнтів", text: "Sales orders із SAP" },
        { title: "Синхронізація", text: "Статус обміну даними" },
      ]}
    />
  )
}
