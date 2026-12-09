// Тема інтерфейсу: світла / темна / як у системі. Вибір зберігається в localStorage (це не секрет).
// Клас .dark на <html> вмикає темні змінні з app/globals.css.

export type Theme = "light" | "dark" | "system"

export const THEME_KEY = "theme"
const CHANGE_EVENT = "plastchim-theme-change"

/**
 * Інлайн-скрипт для <head>: виставляє тему ще до першого малювання, щоб не було «спалаху» світлої теми.
 * Логіка має збігатися з applyTheme().
 */
export const themeScript = `(function(){try{var t=localStorage.getItem("${THEME_KEY}");var d=t==="dark"||((!t||t==="system")&&matchMedia("(prefers-color-scheme: dark)").matches);var e=document.documentElement;e.classList.toggle("dark",d);e.style.colorScheme=d?"dark":"light"}catch(_){}})()`

const media = () => window.matchMedia("(prefers-color-scheme: dark)")

export function readTheme(): Theme {
  try {
    const t = localStorage.getItem(THEME_KEY)
    return t === "light" || t === "dark" ? t : "system"
  } catch {
    return "system"
  }
}

export function applyTheme(theme: Theme) {
  const dark = theme === "dark" || (theme === "system" && media().matches)
  const root = document.documentElement
  root.classList.toggle("dark", dark)
  root.style.colorScheme = dark ? "dark" : "light"
}

export function setTheme(theme: Theme) {
  try {
    if (theme === "system") localStorage.removeItem(THEME_KEY)
    else localStorage.setItem(THEME_KEY, theme)
  } catch {
    // приватний режим тощо — тема просто не збережеться
  }
  applyTheme(theme)
  window.dispatchEvent(new Event(CHANGE_EVENT))
}

/** Підписка для useSyncExternalStore: зміна в цій вкладці, в інших вкладках і системної теми. */
export function subscribeTheme(onChange: () => void) {
  const onSystem = () => {
    if (readTheme() === "system") applyTheme("system")
    onChange()
  }
  const onStorage = (e: StorageEvent) => {
    if (e.key !== THEME_KEY) return
    applyTheme(readTheme())
    onChange()
  }
  const mq = media()
  window.addEventListener(CHANGE_EVENT, onChange)
  window.addEventListener("storage", onStorage)
  mq.addEventListener("change", onSystem)
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange)
    window.removeEventListener("storage", onStorage)
    mq.removeEventListener("change", onSystem)
  }
}
