import type { Stage } from "./pipeline"

// The review queue's filters and row shape, shared by the server loaders and the client list.

export type QueueFilter = "waiting" | "approved" | "suspended" | "rejected" | "draft"
export const QUEUE_FILTERS: { key: QueueFilter; label: string }[] = [
  { key: "waiting", label: "Waiting" },
  { key: "approved", label: "Approved" },
  { key: "suspended", label: "Suspended" },
  { key: "rejected", label: "Rejected" },
  { key: "draft", label: "Not sent" },
]
export type QueueRow = { id: string; name: string; area: string | null; status: Stage; since: string; done: number | null; total: number }
