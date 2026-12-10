import { Users } from "lucide-react"

/** Заготовка: «Чат Бот → Спільні». Логіка спільних чатів буде окремою (не як у звітах). */
export default function SharedChatsPage() {
  return (
    <div className="text-muted-foreground flex h-full flex-col items-center justify-center gap-2 p-6 text-center text-sm">
      <Users className="size-8" />
      <p className="text-foreground font-medium">Спільні чати</p>
      <p>Розділ у розробці: тут будуть чати й проєкти, якими з вами поділились колеги.</p>
    </div>
  )
}
