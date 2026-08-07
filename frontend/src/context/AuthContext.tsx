import {
  createContext,
  useContext,
  useEffect,
  useState,
  type ReactNode,
} from "react"
import { api, clearToken, getToken, setToken } from "@/lib/api"
import type { LoginResponse, User } from "@/lib/types"

interface AuthContextValue {
  user: User | null
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  register: (
    fullName: string,
    email: string,
    password: string,
  ) => Promise<void>
  logout: () => void
}

const AuthContext = createContext<AuthContextValue | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)

  // On a page load we only have a token in localStorage, so ask the API who it
  // belongs to before rendering any protected route.
  useEffect(() => {
    if (!getToken()) {
      setLoading(false)
      return
    }

    api
      .get<User>("/auth/me")
      .then(setUser)
      .catch(() => clearToken())
      .finally(() => setLoading(false))
  }, [])

  async function login(email: string, password: string) {
    const data = await api.post<LoginResponse>("/auth/login", {
      email,
      password,
    })
    setToken(data.access_token)
    setUser(await api.get<User>("/auth/me"))
  }

  async function register(fullName: string, email: string, password: string) {
    await api.post<User>("/auth/register", {
      email,
      password,
      full_name: fullName,
    })
    await login(email, password)
  }

  function logout() {
    clearToken()
    setUser(null)
  }

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout }}>
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error("useAuth must be used inside an AuthProvider")
  }
  return context
}
