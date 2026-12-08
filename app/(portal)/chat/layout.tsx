import { ChatShell } from "./_components/chat-shell"

export default function ChatLayout({ children }: LayoutProps<"/chat">) {
  return <ChatShell>{children}</ChatShell>
}
