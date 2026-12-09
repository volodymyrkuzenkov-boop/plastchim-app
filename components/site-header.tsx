"use client"

import { Fragment, Suspense } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "@/components/ui/breadcrumb"
import { Separator } from "@/components/ui/separator"
import { SidebarTrigger } from "@/components/ui/sidebar"
import { ThemeToggle } from "@/components/theme-toggle"
import { navTitles } from "@/lib/nav"

function Crumbs() {
  const pathname = usePathname()
  const segments = pathname.split("/").filter(Boolean)
  // Показуємо лише відомі розділи (без id чату тощо).
  const crumbs = segments
    .map((_, i) => "/" + segments.slice(0, i + 1).join("/"))
    .filter((href) => navTitles[href])
    .map((href) => ({ href, title: navTitles[href] }))

  return (
    <Breadcrumb>
      <BreadcrumbList>
        <BreadcrumbItem>
          {crumbs.length === 0 ? (
            <BreadcrumbPage>Головна</BreadcrumbPage>
          ) : (
            <BreadcrumbLink render={<Link href="/" />}>Головна</BreadcrumbLink>
          )}
        </BreadcrumbItem>
        {crumbs.map((c, i) => (
          <Fragment key={c.href}>
            <BreadcrumbSeparator />
            <BreadcrumbItem>
              {i === crumbs.length - 1 ? (
                <BreadcrumbPage>{c.title}</BreadcrumbPage>
              ) : (
                <BreadcrumbLink render={<Link href={c.href} />}>
                  {c.title}
                </BreadcrumbLink>
              )}
            </BreadcrumbItem>
          </Fragment>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  )
}

export function SiteHeader() {
  return (
    <header className="bg-background/80 sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b px-4 backdrop-blur">
      <SidebarTrigger className="-ml-1" />
      <Separator orientation="vertical" className="mr-2 h-4" />
      <Suspense fallback={null}>
        <Crumbs />
      </Suspense>
      <ThemeToggle className="ml-auto" />
    </header>
  )
}
