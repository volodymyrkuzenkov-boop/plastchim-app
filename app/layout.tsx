import type { Metadata } from "next";
import { Inter, Geist_Mono } from "next/font/google";
import "./globals.css";

import { TooltipProvider } from "@/components/ui/tooltip";
import { themeScript } from "@/lib/theme";

const inter = Inter({
  variable: "--font-sans",
  subsets: ["latin", "cyrillic"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Plastchim Portal",
  description: "Корпоративний портал: менеджмент, чат-бот, звіти",
};

// Сайдбар і перевірка входу — у app/(portal)/layout.tsx; сторінка входу — app/login.
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="uk"
      className={`${inter.variable} ${geistMono.variable} h-full antialiased`}
      // Інлайн-скрипт теми додає клас .dark і color-scheme до гідрації — React має прийняти DOM як є.
      suppressHydrationWarning
    >
      <head>
        {/* Тема до першого малювання (без «спалаху»), див. lib/theme.ts */}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      {/* suppressHydrationWarning: розширення браузера (напр. ColorZilla — cz-shortcut-listen) дописують атрибути в body до гідрації */}
      <body className="min-h-full" suppressHydrationWarning>
        <TooltipProvider>{children}</TooltipProvider>
      </body>
    </html>
  );
}
