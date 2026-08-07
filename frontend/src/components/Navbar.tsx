import type { ReactNode } from "react"
import { Link, NavLink, useNavigate } from "react-router-dom"
import { useAuth } from "@/context/AuthContext"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { ROLE_LABELS } from "@/lib/types"

export function Navbar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  if (!user) {
    return null
  }

  const canCreate = user.role === "requester" || user.role === "admin"

  function handleLogout() {
    logout()
    navigate("/login")
  }

  return (
    <header className="border-b bg-white">
      <nav className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-4">
        <Link to="/" className="font-semibold tracking-tight">
          WorkOrders
        </Link>

        <div className="flex items-center gap-4 text-sm">
          <NavItem to="/">Orders</NavItem>
          {canCreate && <NavItem to="/orders/new">New Order</NavItem>}
          {user.role === "admin" && <NavItem to="/admin/users">Users</NavItem>}
        </div>

        <div className="ml-auto flex items-center gap-3">
          <span className="text-sm text-muted-foreground">
            {user.full_name}
          </span>
          <Badge variant="secondary">{ROLE_LABELS[user.role]}</Badge>
          <Button variant="outline" size="sm" onClick={handleLogout}>
            Log out
          </Button>
        </div>
      </nav>
    </header>
  )
}

function NavItem({ to, children }: { to: string; children: ReactNode }) {
  return (
    <NavLink
      to={to}
      end
      className={({ isActive }) =>
        cn(
          "text-muted-foreground transition-colors hover:text-foreground",
          isActive && "font-medium text-foreground",
        )
      }
    >
      {children}
    </NavLink>
  )
}
