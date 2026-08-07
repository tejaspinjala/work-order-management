import { useEffect, useState } from "react"
import { api } from "@/lib/api"
import { ROLES, ROLE_LABELS, type Role, type User } from "@/lib/types"
import { formatDate } from "@/lib/utils"
import { useAuth } from "@/context/AuthContext"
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

export function AdminUsersPage() {
  const { user: currentUser } = useAuth()

  const [users, setUsers] = useState<User[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState("")
  const [savingId, setSavingId] = useState<number | null>(null)
  const [saveError, setSaveError] = useState("")

  useEffect(() => {
    api
      .get<User[]>("/users")
      .then(setUsers)
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false))
  }, [])

  async function changeRole(id: number, role: Role) {
    setSaveError("")
    setSavingId(id)
    try {
      const updated = await api.patch<User>(`/users/${id}/role`, { role })
      setUsers((current) =>
        current.map((u) => (u.id === updated.id ? updated : u)),
      )
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : "Could not update role")
    } finally {
      setSavingId(null)
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Users</h1>
        <p className="text-sm text-muted-foreground">
          Change a user's role. You cannot change your own role.
        </p>
      </div>

      {saveError && <p className="text-sm text-red-600">{saveError}</p>}

      <div className="rounded-xl border bg-white">
        {loading && (
          <p className="p-6 text-sm text-muted-foreground">Loading users…</p>
        )}

        {error && <p className="p-6 text-sm text-red-600">{error}</p>}

        {!loading && !error && (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-16">ID</TableHead>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Joined</TableHead>
                <TableHead className="w-48">Role</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((user) => {
                const isSelf = user.id === currentUser?.id
                return (
                  <TableRow key={user.id}>
                    <TableCell className="text-muted-foreground">
                      #{user.id}
                    </TableCell>
                    <TableCell className="font-medium">
                      {user.full_name}
                      {isSelf && (
                        <span className="ml-2 text-xs text-muted-foreground">
                          (you)
                        </span>
                      )}
                    </TableCell>
                    <TableCell>{user.email}</TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatDate(user.created_at)}
                    </TableCell>
                    <TableCell>
                      <Select
                        value={user.role}
                        disabled={isSelf || savingId === user.id}
                        onValueChange={(role) =>
                          changeRole(user.id, role as Role)
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {ROLES.map((role) => (
                            <SelectItem key={role} value={role}>
                              {ROLE_LABELS[role]}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </div>
    </div>
  )
}
