import { useCallback, useEffect, useState, type FormEvent } from "react"
import { Link, useParams } from "react-router-dom"
import { api } from "@/lib/api"
import type { Comment, Status, User, WorkOrder } from "@/lib/types"
import { formatDateTime } from "@/lib/utils"
import { useAuth } from "@/context/AuthContext"
import { StatusBadge } from "@/components/StatusBadge"
import { PriorityBadge } from "@/components/PriorityBadge"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card"

interface StatusAction {
  label: string
  status: Status
  destructive?: boolean
}

/**
 * Mirrors the backend's transition rules so we only show buttons the user is
 * actually allowed to press. The server re-validates every one of these.
 */
function availableActions(order: WorkOrder, user: User): StatusAction[] {
  const start: StatusAction = { label: "Start work", status: "in_progress" }
  const complete: StatusAction = { label: "Mark completed", status: "completed" }
  const cancel: StatusAction = {
    label: "Cancel order",
    status: "cancelled",
    destructive: true,
  }

  if (user.role === "admin") {
    if (order.status === "open") return [start, cancel]
    if (order.status === "in_progress") return [complete, cancel]
    return []
  }

  if (user.role === "technician") {
    if (order.assigned_to?.id !== user.id) return []
    if (order.status === "open") return [start]
    if (order.status === "in_progress") return [complete]
    return []
  }

  // Requester: may only cancel their own order while nobody has started it.
  if (order.created_by.id === user.id && order.status === "open") {
    return [cancel]
  }
  return []
}

export function OrderDetailPage() {
  const { id } = useParams()
  const { user } = useAuth()

  const [order, setOrder] = useState<WorkOrder | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")

  const [actionError, setActionError] = useState("")
  const [pendingStatus, setPendingStatus] = useState<Status | null>(null)

  useEffect(() => {
    setLoading(true)
    setError("")

    api
      .get<WorkOrder>(`/work-orders/${id}`)
      .then(setOrder)
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false))
  }, [id])

  async function changeStatus(status: Status) {
    setActionError("")
    setPendingStatus(status)
    try {
      setOrder(
        await api.patch<WorkOrder>(`/work-orders/${id}/status`, { status }),
      )
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : "Could not update status",
      )
    } finally {
      setPendingStatus(null)
    }
  }

  if (loading) {
    return <p className="text-sm text-muted-foreground">Loading order…</p>
  }

  if (error || !order || !user) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-red-600">{error || "Order not found."}</p>
        <Link to="/" className="text-sm underline">
          Back to orders
        </Link>
      </div>
    )
  }

  const actions = availableActions(order, user)

  return (
    <div className="space-y-6">
      <Link to="/" className="text-sm text-muted-foreground underline">
        ← Back to orders
      </Link>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center gap-3">
            <CardTitle className="text-xl">
              #{order.id} · {order.title}
            </CardTitle>
            <StatusBadge status={order.status} />
            <PriorityBadge priority={order.priority} />
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <p className="whitespace-pre-wrap text-sm">{order.description}</p>

          <dl className="grid gap-4 text-sm sm:grid-cols-2">
            <Field label="Requester" value={order.created_by.full_name} />
            <Field
              label="Assignee"
              value={order.assigned_to?.full_name ?? "Unassigned"}
            />
            <Field label="Created" value={formatDateTime(order.created_at)} />
            <Field
              label="Last updated"
              value={formatDateTime(order.updated_at)}
            />
          </dl>

          {actions.length > 0 && (
            <div className="space-y-2 border-t pt-4">
              <div className="flex flex-wrap gap-2">
                {actions.map((action) => (
                  <Button
                    key={action.status}
                    variant={action.destructive ? "destructive" : "default"}
                    disabled={pendingStatus !== null}
                    onClick={() => changeStatus(action.status)}
                  >
                    {pendingStatus === action.status
                      ? "Saving…"
                      : action.label}
                  </Button>
                ))}
              </div>
              {actionError && (
                <p className="text-sm text-red-600">{actionError}</p>
              )}
            </div>
          )}

          {user.role === "admin" && (
            <AssignSection order={order} onAssigned={setOrder} />
          )}
        </CardContent>
      </Card>

      <CommentsSection orderId={order.id} />
    </div>
  )
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs uppercase tracking-wide text-muted-foreground">
        {label}
      </dt>
      <dd className="mt-0.5">{value}</dd>
    </div>
  )
}

const UNASSIGNED = "unassigned"

function AssignSection({
  order,
  onAssigned,
}: {
  order: WorkOrder
  onAssigned: (order: WorkOrder) => void
}) {
  const [technicians, setTechnicians] = useState<User[]>([])
  const [selected, setSelected] = useState(
    order.assigned_to ? String(order.assigned_to.id) : UNASSIGNED,
  )
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState("")

  useEffect(() => {
    api
      .get<User[]>("/users/technicians")
      .then(setTechnicians)
      .catch((err: Error) => setError(err.message))
  }, [])

  async function handleAssign() {
    setError("")
    setSaving(true)
    try {
      onAssigned(
        await api.patch<WorkOrder>(`/work-orders/${order.id}/assign`, {
          assigned_to_id: selected === UNASSIGNED ? null : Number(selected),
        }),
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not assign order")
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-2 border-t pt-4">
      <Label htmlFor="assignee">Assign technician</Label>
      <div className="flex flex-wrap gap-2">
        <Select value={selected} onValueChange={setSelected}>
          <SelectTrigger id="assignee" className="w-64">
            <SelectValue placeholder="Select a technician" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={UNASSIGNED}>Unassigned</SelectItem>
            {technicians.map((technician) => (
              <SelectItem key={technician.id} value={String(technician.id)}>
                {technician.full_name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button variant="outline" onClick={handleAssign} disabled={saving}>
          {saving ? "Saving…" : "Assign"}
        </Button>
      </div>
      {error && <p className="text-sm text-red-600">{error}</p>}
    </div>
  )
}

function CommentsSection({ orderId }: { orderId: number }) {
  const [comments, setComments] = useState<Comment[]>([])
  const [body, setBody] = useState("")
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState("")

  const loadComments = useCallback(() => {
    setLoading(true)
    setError("")
    api
      .get<Comment[]>(`/work-orders/${orderId}/comments`)
      .then(setComments)
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false))
  }, [orderId])

  useEffect(loadComments, [loadComments])

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setSubmitError("")
    setSubmitting(true)
    try {
      const comment = await api.post<Comment>(
        `/work-orders/${orderId}/comments`,
        { body },
      )
      setComments((current) => [...current, comment])
      setBody("")
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Could not add comment",
      )
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Comments</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        {loading && (
          <p className="text-sm text-muted-foreground">Loading comments…</p>
        )}
        {error && <p className="text-sm text-red-600">{error}</p>}

        {!loading && !error && comments.length === 0 && (
          <p className="text-sm text-muted-foreground">No comments yet.</p>
        )}

        <ul className="space-y-4">
          {comments.map((comment) => (
            <li key={comment.id} className="rounded-lg border p-3">
              <div className="flex flex-wrap items-baseline gap-2">
                <span className="text-sm font-medium">
                  {comment.author.full_name}
                </span>
                <span className="text-xs text-muted-foreground">
                  {formatDateTime(comment.created_at)}
                </span>
              </div>
              <p className="mt-1 whitespace-pre-wrap text-sm">{comment.body}</p>
            </li>
          ))}
        </ul>

        <form onSubmit={handleSubmit} className="space-y-2 border-t pt-4">
          <Label htmlFor="comment">Add a comment</Label>
          <Textarea
            id="comment"
            rows={3}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            required
          />
          {submitError && <p className="text-sm text-red-600">{submitError}</p>}
          <Button type="submit" disabled={submitting}>
            {submitting ? "Posting…" : "Post comment"}
          </Button>
        </form>
      </CardContent>
    </Card>
  )
}
