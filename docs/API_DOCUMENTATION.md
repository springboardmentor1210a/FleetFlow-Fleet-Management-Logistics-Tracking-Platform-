# FleetFlow — REST & WebSocket API Documentation

Base URL (Local): `http://127.0.0.1:8000/api/v1`  
Interactive OpenAPI Swagger UI: `http://127.0.0.1:8000/docs`

## 1. Authentication & User Management (`/auth`, `/users`)
- `POST /auth/register` — Register a new user (`Administrator`, `Fleet Manager`, `Dispatcher`, `Driver`).
- `POST /auth/login` — Authenticate with email + password and receive JWT access & refresh tokens.
- `POST /auth/token` — OAuth2 Password Flow (`application/x-www-form-urlencoded`).
- `GET /auth/oauth2/providers` — Inspect OAuth2 provider configuration.
- `POST /auth/oauth2/sso-callback` — OAuth2 SSO token exchange.
- `GET /auth/me` — Fetch authenticated user profile.
- `PUT /auth/profile` — Update profile details & notification preferences.
- `POST /auth/change-password` — Update user password.
- `GET /users` — List platform users (Admin / Fleet Manager).
- `PATCH /users/{user_id}` — Update role or active status (Administrator only).

## 2. Fleet Management (`/fleet`)
- `GET /fleet/vehicles` — List vehicles with status, fuel, driver, search, pagination & utilization KPIs.
- `POST /fleet/vehicles` — Register a new Indian commercial vehicle (India coordinates validated).
- `PATCH /fleet/vehicles/{vehicle_id}` — Update vehicle status, location, odometer, or health score.
- `POST /fleet/vehicles/{vehicle_id}/assign-driver` — Assign/unassign driver and dispatch alert.
- `GET /fleet/trips` & `POST /fleet/trips` — Schedule and monitor trips.
- `GET /fleet/fuel-logs` & `POST /fleet/fuel-logs` — Record fuel refills and efficiency.

## 3. Shipment Tracking (`/shipments`)
- `GET /shipments` — Filter/search shipments across `Created`, `Assigned`, `In Transit`, `Delayed`, `Delivered`, `Cancelled`.
- `POST /shipments` — Book a new India shipment with automatic corridor distance, cost & ETA calculation.
- `POST /shipments/{id}/assign` — Assign vehicle & driver.
- `PATCH /shipments/{id}/status` — Update delivery status, progress %, checkpoint city, and trigger timeline event + alert.

## 4. Route Optimization (`/routes`)
- `GET /routes/india-cities` — Return 22 supported Indian hubs & strict India bounding box.
- `POST /routes/optimize` — Compute `Shortest Route`, `Fastest Route`, `Traffic Avoidance`, and `Fuel-Efficient Route` alternatives.
- `POST /routes/recalculate/{shipment_id}` — Dynamically recalculate an active shipment's route.
- `GET /routes/plans` — List saved route plans.

## 5. Vehicle Maintenance (`/maintenance`)
- `GET /maintenance` — List tickets across `Oil Change`, `Tire Replacement`, `Engine Service`, `Brake Service`, `General Inspection`.
- `POST /maintenance` — Schedule service ticket.
- `PATCH /maintenance/{id}` — Complete ticket & record inspection status.
- `GET /maintenance/health-reports` — Fleet composite health overview.
- `POST /maintenance/scan-reminders` — Run Celery/in-process reminder alert scan.

## 6. Driver Management (`/drivers`)
- `GET /drivers` & `POST /drivers` — Driver directory & registration.
- `POST /drivers/{id}/attendance` — Record `CHECK_IN`, `CHECK_OUT`, `BREAK_START`, `BREAK_END`.
- `GET /drivers/{id}/activity` — Attendance logs, trips, and performance metrics.

## 7. Analytics Dashboards (`/analytics`)
- `GET /analytics/fleet-dashboard` — Active vehicles, utilization, status breakdown, fuel spend, maintenance schedule.
- `GET /analytics/logistics-dashboard` — Active shipments, delivery completion, route strategy performance, ETA monitoring.
- `GET /analytics/admin-dashboard` — Fleet + Logistics + Driver Leaderboard + Infrastructure Health.

## 8. Notifications (`/notifications`)
- `GET /notifications` — List notifications & unread count.
- `POST /notifications/dispatch` — Dispatch Push / Email / SMS alert.
- `PATCH /notifications/{id}/read` & `POST /notifications/mark-all-read`.

## 9. Reports & Export (`/reports`)
- `GET /reports/preview/{report_type}` — Preview tabular summary (`fleet_utilization`, `fuel_consumption`, `driver_performance`, `delivery_performance`, `maintenance`).
- `GET /reports/export/{report_type}/pdf` — Download formatted PDF.
- `GET /reports/export/{report_type}/excel` — Download formatted `.xlsx` workbook.

## 10. Live Tracking & WebSockets (`/tracking`) & AI (`/intelligence`)
- `GET /tracking/live` — Live vehicle coordinates & active shipment corridors (India only).
- `POST /tracking/gps-ingest` — Hardware GPS telemetry ingestion endpoint.
- `POST /tracking/simulate-step` — Step simulated corridor telemetry & broadcast via WebSocket.
- `WS /api/v1/tracking/ws/live` & `WS /api/v1/tracking/ws/alerts` — Real-time streams.
- `GET /intelligence/overview` — Explainable AI predictions (Predictive Maintenance, Delay Risk, Fuel Insights, Operational Recommendations).
