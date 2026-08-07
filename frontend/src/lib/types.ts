export type Role = "requester" | "technician" | "admin"

export type Status = "open" | "in_progress" | "completed" | "cancelled"

export type Priority = "low" | "medium" | "high"

export interface User {
  id: number
  email: string
  full_name: string
  role: Role
  created_at: string
}

export interface WorkOrder {
  id: number
  title: string
  description: string
  status: Status
  priority: Priority
  created_by: User
  assigned_to: User | null
  created_at: string
  updated_at: string
}

export interface Comment {
  id: number
  body: string
  author: User
  created_at: string
}

export interface LoginResponse {
  access_token: string
  token_type: string
}

export const STATUSES: Status[] = [
  "open",
  "in_progress",
  "completed",
  "cancelled",
]

export const PRIORITIES: Priority[] = ["low", "medium", "high"]

export const ROLES: Role[] = ["requester", "technician", "admin"]

/** Human-readable labels for the snake_case values the API uses. */
export const STATUS_LABELS: Record<Status, string> = {
  open: "Open",
  in_progress: "In progress",
  completed: "Completed",
  cancelled: "Cancelled",
}

export const PRIORITY_LABELS: Record<Priority, string> = {
  low: "Low",
  medium: "Medium",
  high: "High",
}

export const ROLE_LABELS: Record<Role, string> = {
  requester: "Requester",
  technician: "Technician",
  admin: "Admin",
}
