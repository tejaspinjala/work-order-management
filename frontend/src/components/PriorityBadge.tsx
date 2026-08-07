import { Badge } from "@/components/ui/badge"
import { PRIORITY_LABELS, type Priority } from "@/lib/types"

const PRIORITY_STYLES: Record<Priority, string> = {
  low: "bg-gray-100 text-gray-700 border-gray-200",
  medium: "bg-amber-100 text-amber-800 border-amber-200",
  high: "bg-red-100 text-red-800 border-red-200",
}

export function PriorityBadge({ priority }: { priority: Priority }) {
  return (
    <Badge variant="outline" className={PRIORITY_STYLES[priority]}>
      {PRIORITY_LABELS[priority]}
    </Badge>
  )
}
