import { Suspense } from "react"

import { Conversation } from "../_components/conversation"

export default function ChatConversationPage() {
  return (
    <Suspense fallback={null}>
      <Conversation />
    </Suspense>
  )
}
