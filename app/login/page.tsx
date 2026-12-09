"use client"

import { Suspense, useState, type FormEvent } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { Layers, LoaderCircle } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { ThemeToggle } from "@/components/theme-toggle"
import { auth, LoginError } from "@/lib/auth/session"

/** Лише внутрішні шляхи — щоб ?next= не перекидав на чужий сайт. */
function safeNext(next: string | null) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/"
}

function LoginForm() {
  const router = useRouter()
  const next = safeNext(useSearchParams().get("next"))
  const [login, setLogin] = useState("")
  const [password, setPassword] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      await auth.login(login, password)
      router.replace(next)
    } catch (err) {
      setError(err instanceof LoginError ? err.message : "Не вдалося увійти")
      setPassword("")
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <Label htmlFor="login">Логін</Label>
        <Input
          id="login"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="a12345"
          value={login}
          onChange={(e) => setLogin(e.target.value)}
          required
          autoFocus
        />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="password">Пароль</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="Пароль"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </div>
      {error && (
        <p role="alert" className="bg-destructive/10 text-destructive rounded-md px-3 py-2 text-sm">
          {error}
        </p>
      )}
      <Button type="submit" disabled={busy || !login || !password}>
        {busy && <LoaderCircle className="animate-spin" />}
        Увійти
      </Button>
    </form>
  )
}

export default function LoginPage() {
  return (
    <main className="bg-muted/40 relative flex min-h-svh items-center justify-center p-4">
      <ThemeToggle className="absolute top-3 right-3" />
      <Card className="w-full max-w-sm">
        <CardHeader className="items-center text-center">
          <div className="bg-primary text-primary-foreground mx-auto mb-2 flex size-10 items-center justify-center rounded-lg">
            <Layers className="size-5" />
          </div>
          <CardTitle>Plastchim</CardTitle>
          <CardDescription>Увійдіть корпоративним логіном і паролем (як у Windows)</CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense fallback={null}>
            <LoginForm />
          </Suspense>
        </CardContent>
      </Card>
    </main>
  )
}
