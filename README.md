# FleetFlow: React + FastAPI (Milestone 1)

This project covers three Milestone 1 tasks:

1. **Set up the React frontend and FastAPI backend**
2. **JWT authentication and role-based access control (RBAC)**
3. **Fleet monitoring dashboard**

There are two public pages, **Login** and **Register**. After signing in, each role is sent to its own page.

```
fleetflow/
  backend/    FastAPI + SQLAlchemy + JWT   (http://localhost:8000)
  frontend/   React + Vite                 (http://localhost:5173)
```

## 1. Requirements

- Python 3.10 or newer
- Node.js 18 or newer (with npm)

## 2. Run the backend

Open a terminal in the `backend` folder.

**Windows (PowerShell or Command Prompt)**

```
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
uvicorn app.main:app --reload
```

**macOS / Linux**

```
python3 -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
uvicorn app.main:app --reload
```

The API runs at http://localhost:8000. Interactive API docs (try every endpoint): http://localhost:8000/docs

On first start the backend creates the database (`fleetflow.db`, SQLite) and the **first admin** from the values in `.env`:

| Email | Password |
| --- | --- |
| `admin@example.com` | `Admin@12345` |

Change these in `.env` before using the app for real.

### Optional: demo data

So the dashboard is not empty, run this once (with the virtual environment active):

```
python seed.py
```

It adds one demo user per role (password `Demo@1234`) and six vehicles:

| Role | Email |
| --- | --- |
| Fleet Manager | `manager@example.com` |
| Dispatcher | `dispatcher@example.com` |
| Driver | `driver1@example.com`, `driver2@example.com` |

## 3. Run the frontend

Open a **second** terminal in the `frontend` folder:

```
npm install
npm run dev
```

Open http://localhost:5173. If your backend is not on port 8000, copy `.env.example` to `.env` and change `VITE_API_URL`.

## 4. How roles and registration work

| Role | Can register on the Register page? | Pages | What it can do |
| --- | --- | --- | --- |
| Administrator | **No.** Created by the seeded admin only (Users page) | Dashboard, Vehicles, Users, Profile | Everything, including adding users and disabling accounts |
| Fleet Manager | Yes | Dashboard, Vehicles, Profile | View the dashboard, add and update vehicles, assign drivers |
| Dispatcher | Yes | Dashboard, Vehicles (view only), Profile | Monitor the fleet |
| Driver | Yes | My trips, Profile | See the vehicle assigned to them |

Rules enforced by the **backend** (the frontend only hides pages for convenience):

- A request to `/auth/register` with role `admin` is rejected with **403**. No admin can be created by registering.
- Only an admin can create another admin, through `POST /users`.
- Passwords are stored as bcrypt hashes. Login returns a signed JWT (1 hour by default).
- Every protected endpoint checks the token **and** the user's current role in the database, so disabling a user or changing a role takes effect immediately.
- Wrong email and wrong password give the same error message.

## 5. API summary

| Method and path | Who |
| --- | --- |
| `POST /auth/register` | Public (fleet_manager, dispatcher, driver only) |
| `POST /auth/login` | Public |
| `GET /auth/me` | Any signed-in user |
| `GET /dashboard/summary` | admin, fleet_manager, dispatcher |
| `GET /vehicles` (filters: `status`, `search`) | admin, fleet_manager, dispatcher |
| `POST /vehicles`, `PATCH /vehicles/{id}` | admin, fleet_manager |
| `DELETE /vehicles/{id}` | admin |
| `GET /vehicles/mine` | driver |
| `GET /users/drivers` | admin, fleet_manager |
| `GET /users`, `POST /users`, `PATCH /users/{id}/active` | admin |

## 6. Run the tests

```
cd backend
pytest
```

The 23 tests cover registration (including the admin block), login, token checks, and role access on every endpoint group.

## 7. Using PostgreSQL instead of SQLite

1. Install the driver: `pip install psycopg2-binary`
2. Create a database, then set this in `backend/.env`:

```
DATABASE_URL=postgresql+psycopg2://user:password@localhost:5432/fleetflow
```

Tables are created automatically on start. Alembic migrations are a later Milestone 1 task and are not included yet.

## 8. Before you deploy

- Set a long random `SECRET_KEY` (see the comment in `.env.example`).
- Change `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
- Set `CORS_ORIGINS` to your real frontend address.
- Serve both over HTTPS.
- Do not commit `.env` to Git.
