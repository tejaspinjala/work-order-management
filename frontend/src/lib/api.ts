const BASE_URL = import.meta.env.VITE_API_URL ?? "http://localhost:8000"

const TOKEN_KEY = "token"

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string) {
  localStorage.setItem(TOKEN_KEY, token)
}

export function clearToken() {
  localStorage.removeItem(TOKEN_KEY)
}

/**
 * Single place where every request goes out. Attaches the JWT, unwraps JSON,
 * and turns an error response into a thrown Error carrying the API's `detail`.
 */
async function request<T>(
  method: string,
  path: string,
  body?: unknown,
): Promise<T> {
  const token = getToken()

  const response = await fetch(`${BASE_URL}${path}`, {
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })

  // An expired or invalid token means the session is over: drop it and start
  // again at the login screen.
  if (response.status === 401) {
    clearToken()
    if (window.location.pathname !== "/login") {
      window.location.href = "/login"
    }
    throw new Error("Your session has expired. Please log in again.")
  }

  if (!response.ok) {
    throw new Error(await readErrorDetail(response))
  }

  if (response.status === 204) {
    return undefined as T
  }

  return (await response.json()) as T
}

/** FastAPI errors look like {detail: string}, but never assume it parsed. */
async function readErrorDetail(response: Response): Promise<string> {
  try {
    const data = await response.json()
    if (typeof data?.detail === "string") {
      return data.detail
    }
  } catch {
    // Fall through to the generic message below.
  }
  return `Request failed with status ${response.status}`
}

/** Builds a `?a=b` string, skipping empty values. */
export function buildQuery(params: Record<string, string | undefined>): string {
  const search = new URLSearchParams()
  for (const [key, value] of Object.entries(params)) {
    if (value) {
      search.set(key, value)
    }
  }
  const query = search.toString()
  return query ? `?${query}` : ""
}

export const api = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T>(path: string, body?: unknown) => request<T>("POST", path, body),
  patch: <T>(path: string, body?: unknown) => request<T>("PATCH", path, body),
}
