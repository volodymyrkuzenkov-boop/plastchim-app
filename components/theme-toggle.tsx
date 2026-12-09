"use client"

import { useLayoutEffect, useSyncExternalStore } from "react"
import { Check, Monitor, Moon, Sun } from "lucide-react"

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { applyTheme, readTheme, setTheme, subscribeTheme, type Theme } from "@/lib/theme"

const options: { value: Theme; label: string; icon: typeof Sun }[] = [
  { value: "light", label: "Світла", icon: Sun },
  { value: "dark", label: "Темна", icon: Moon },
  { value: "system", label: "Як у системі", icon: Monitor },
]

/** Перемикач теми (світла / темна / системна). */
export function ThemeToggle({ className }: { className?: string }) {
  // На сервері теми не знаємо — "system"; у браузері читаємо з localStorage.
  const theme = useSyncExternalStore(subscribeTheme, readTheme, () => "system" as Theme)

  // У dev React Strict Mode скидає атрибути <html>, які виставив інлайн-скрипт, — відновлюємо до малювання.
  useLayoutEffect(() => {
    applyTheme(readTheme())
  }, [])

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Тема оформлення"
        className={`text-muted-foreground hover:text-foreground hover:bg-accent inline-flex size-8 items-center justify-center rounded-md ${className ?? ""}`}
      >
        <Sun className="size-4 dark:hidden" />
        <Moon className="hidden size-4 dark:block" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-44">
        {options.map(({ value, label, icon: Icon }) => (
          <DropdownMenuItem key={value} onClick={() => setTheme(value)}>
            <Icon /> {label}
            {theme === value && <Check className="ml-auto" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
