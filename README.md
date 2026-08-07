# WorkOrders — Work Order Management Platform

A full-stack work order management app: requesters submit maintenance requests, admins
assign them to technicians, and technicians work them to completion. Built to demonstrate
user authentication, role-based access control, client-server communication, and a
server-enforced status workflow.

**Stack:** FastAPI + SQLAlchemy + SQLite · React + TypeScript + Vite + Tailwind + shadcn/ui · JWT auth · Docker Compose

## Quick start

```bash
docker compose up --build
```

- Frontend: http://localhost:5173
- API: http://localhost:8000 (interactive docs at http://localhost:8000/docs)

Both containers bind-mount the source, so code changes hot-reload without rebuilding.
To reset the database, run `docker compose down -v` (the SQLite file lives in a named volume).

### Demo accounts (seeded on first startup)

| Email            | Password | Role       |
|------------------|----------|------------|
| admin@demo.com   | admin123 | admin      |
| tech1@demo.com   | tech123  | technician |
| tech2@demo.com   | tech123  | technician |
| alice@demo.com   | alice123 | requester  |

Registering through the UI always creates a **requester**; only an admin can change a
user's role (Users page).

## Architecture

```
┌─────────────────────┐         ┌──────────────────────┐
│  frontend container │  HTTP   │  backend container   │
│  React + Vite :5173 │ ──────► │  FastAPI :8000       │
│                     │  JSON + │                      │
│  localStorage JWT   │  Bearer │  SQLAlchemy ORM      │
└─────────────────────┘  token  │        │             │
                                │        ▼             │
                                │  SQLite /data/app.db │
                                └──────────────────────┘
                                   (named Docker volume)
```

- The React app is a pure client: it calls the API with `fetch`, sending the JWT in the
  `Authorization: Bearer` header. On 401 it clears the token and returns to login.
- The backend is the single source of truth for permissions. `GET /work-orders` returns a
  different slice per role, so the frontend never filters for security — it only adapts the UI.

## Roles & permissions

| Action            | Requester        | Technician       | Admin |
|-------------------|------------------|------------------|-------|
| Create order      | ✅               | ❌               | ✅    |
| View orders       | own only         | assigned only    | all   |
| Assign technician | ❌               | ❌               | ✅    |
| Update status     | cancel own open  | assigned orders  | all   |
| Comment           | own orders       | assigned orders  | all   |
| Manage users      | ❌               | ❌               | ✅    |

Fetching an order you can't see returns **404, not 403** — a 403 would confirm the order
exists (information leak).

## Status workflow

```
open ──► in_progress ──► completed
  │            │
  └────────────┴──► cancelled
```

Transitions are validated server-side against a simple transition map
(`ALLOWED_TRANSITIONS` in `backend/app/routers/work_orders.py`); invalid moves return 400.
On top of that, role rules apply: requesters may only cancel their own *open* orders,
technicians move their assigned orders forward (no cancelling), admins can do any valid
transition.

## API overview

| Method & path                     | Who          | Purpose                          |
|-----------------------------------|--------------|----------------------------------|
| `POST /auth/register`             | public       | Create account (always requester)|
| `POST /auth/login`                | public       | Get JWT access token             |
| `GET  /auth/me`                   | any user     | Current user info                |
| `GET  /work-orders?status=&priority=` | any user | Role-filtered list               |
| `POST /work-orders`               | requester/admin | Create order                  |
| `GET  /work-orders/{id}`          | visible only | Order detail (404 if not visible)|
| `PATCH /work-orders/{id}/status`  | role-checked | Validated status transition      |
| `PATCH /work-orders/{id}/assign`  | admin        | Assign/unassign a technician     |
| `GET/POST /work-orders/{id}/comments` | visible only | Comment thread               |
| `GET  /users`, `PATCH /users/{id}/role`, `GET /users/technicians` | admin | User management |

## Data model

- **users** — id, email (unique), hashed_password (bcrypt), full_name, role, created_at
- **work_orders** — id, title, description, status, priority, created_by → users,
  assigned_to → users (nullable), created_at, updated_at
- **comments** — id, work_order → work_orders, author → users, body, created_at

## Running the tests

37 pytest tests cover authentication, the full permission matrix, and the status workflow:

```bash
docker compose exec backend pytest
```

Tests run against an in-memory SQLite database (via FastAPI dependency override), so they
never touch the real data.

## Project structure

```
backend/
  app/
    main.py        # app setup, CORS, routers, startup (create tables + seed)
    config.py      # settings from env vars (pydantic-settings)
    database.py    # engine, session, get_db dependency
    models.py      # User, WorkOrder, Comment + enums
    schemas.py     # Pydantic request/response shapes
    auth.py        # bcrypt hashing, JWT create/decode, get_current_user, require_admin
    seed.py        # idempotent demo data
    routers/       # auth.py, work_orders.py, users.py
  tests/           # conftest + test_auth, test_permissions, test_workflow
frontend/
  src/
    lib/api.ts             # typed fetch wrapper (token attach, 401 handling)
    context/AuthContext.tsx# user state, login/register/logout
    components/            # Navbar, StatusBadge, PriorityBadge, shadcn ui/
    pages/                 # Login, Register, OrdersList, NewOrder, OrderDetail, AdminUsers
docker-compose.yml         # one command runs everything
```

## Design decisions (interview talking points)

- **JWT over server sessions** — the API stays stateless; any backend instance can verify
  a token with just the secret. Trade-off: tokens can't be revoked before expiry, which is
  why expiry is short-ish (8h) and why production systems add refresh tokens.
- **Passwords are bcrypt-hashed** — never stored in plaintext; bcrypt is deliberately slow
  to resist brute-force attacks.
- **Authorization lives on the server** — the frontend hides buttons users can't use, but
  that's UX, not security. Every endpoint re-checks the caller's role and visibility.
- **404 instead of 403 for hidden resources** — don't reveal that a resource exists.
- **Status transitions as a data structure** — a dict of allowed moves instead of if/else
  chains; adding a state means editing data, not logic.
- **SQLite behind SQLAlchemy** — zero-setup for a demo; because access goes through the
  ORM, swapping to Postgres is a one-line `DATABASE_URL` change.
- **Docker Compose for parity** — the whole stack runs identically on any machine with one
  command; bind mounts give hot-reload during development.
- **Dependency injection for tests** — FastAPI's `app.dependency_overrides` swaps the real
  database for an in-memory one, keeping tests fast and isolated.
