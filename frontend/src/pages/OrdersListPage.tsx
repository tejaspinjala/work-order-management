import { useEffect, useState } from "react"
import { Link, useNavigate } from "react-router-dom"
import { api, buildQuery } from "@/lib/api"
import {
  PRIORITIES,
  PRIORITY_LABELS,
  STATUSES,
  STATUS_LABELS,
  type WorkOrder,
} from "@/lib/types"
import { formatDate } from "@/lib/utils"
import { useAuth } from "@/context/AuthContext"
import { StatusBadge } from "@/components/StatusBadge"
import { PriorityBadge } from "@/components/PriorityBadge"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

// Radix Select cannot hold an empty string, so "all" stands in for "no filter".
const ALL = "all"

export function OrdersListPage() {
  const { user } = useAuth()
  const navigate = useNavigate()

  const [orders, setOrders] = useState<WorkOrder[]>([])
  const [status, setStatus] = useState(ALL)
  const [priority, setPriority] = useState(ALL)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  useEffect(() => {
    setLoading(true)
    setError("")

    const query = buildQuery({
      status: status === ALL ? undefined : status,
      priority: priority === ALL ? undefined : priority,
    })

    api
      .get<WorkOrder[]>(`/work-orders${query}`)
      .then(setOrders)
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false))
  }, [status, priority])

  const canCreate = user?.role === "requester" || user?.role === "admin"

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Work orders</h1>
          <p className="text-sm text-muted-foreground">
            Orders you have access to, newest information first.
          </p>
        </div>
        {canCreate && (
          <Button asChild>
            <Link to="/orders/new">New Order</Link>
          </Button>
        )}
      </div>

      <div className="flex flex-wrap gap-3">
        <div className="w-44">
          <Select value={status} onValueChange={setStatus}>
            <SelectTrigger>
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All statuses</SelectItem>
              {STATUSES.map((value) => (
                <SelectItem key={value} value={value}>
                  {STATUS_LABELS[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="w-44">
          <Select value={priority} onValueChange={setPriority}>
            <SelectTrigger>
              <SelectValue placeholder="Priority" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All priorities</SelectItem>
              {PRIORITIES.map((value) => (
                <SelectItem key={value} value={value}>
                  {PRIORITY_LABELS[value]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="rounded-xl border bg-white">
        {loading && (
          <p className="p-6 text-sm text-muted-foreground">Loading orders…</p>
        )}

        {error && <p className="p-6 text-sm text-red-600">{error}</p>}

        {!loading && !error && orders.length === 0 && (
          <p className="p-6 text-sm text-muted-foreground">
            No work orders match these filters.
          </p>
        )}

        {!loading && !error && orders.length > 0 && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-16">ID</TableHead>
                <TableHead>Title</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Priority</TableHead>
                <TableHead>Requester</TableHead>
                <TableHead>Assignee</TableHead>
                <TableHead>Created</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orders.map((order) => (
                <TableRow
                  key={order.id}
                  className="cursor-pointer"
                  onClick={() => navigate(`/orders/${order.id}`)}
                >
                  <TableCell className="text-muted-foreground">
                    #{order.id}
                  </TableCell>
                  <TableCell className="font-medium">{order.title}</TableCell>
                  <TableCell>
                    <StatusBadge status={order.status} />
                  </TableCell>
                  <TableCell>
                    <PriorityBadge priority={order.priority} />
                  </TableCell>
                  <TableCell>{order.created_by.full_name}</TableCell>
                  <TableCell>
                    {order.assigned_to ? (
                      order.assigned_to.full_name
                    ) : (
                      <span className="text-muted-foreground">Unassigned</span>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatDate(order.created_at)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  )
}
