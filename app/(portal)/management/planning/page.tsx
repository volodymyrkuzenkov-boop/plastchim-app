import { PlaceholderSection } from "@/components/placeholder-section"

export default function PlanningPage() {
  return (
    <PlaceholderSection
      title="Планування"
      description="Планування виробництва"
      blocks={[
        { title: "План виробництва", text: "Графік по лініях і змінах" },
        { title: "Замовлення", text: "Черга замовлень на виробництво" },
        { title: "Завантаження ліній", text: "Потужності та простої" },
      ]}
    />
  )
}
