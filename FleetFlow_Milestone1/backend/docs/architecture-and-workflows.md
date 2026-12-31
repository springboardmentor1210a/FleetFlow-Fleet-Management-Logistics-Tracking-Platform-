# FleetFlow — Milestone 1 Architecture & Workflow Notes

This document records the design outputs for Milestone 1, aligned with the supplied FleetFlow specification.

## Project objective

Build a centralized fleet management and logistics tracking platform to monitor vehicles, manage drivers, optimize transportation operations and track shipments in real time. The broader project includes vehicle tracking, route management, fuel monitoring, maintenance scheduling, driver management and delivery tracking.

## Architecture components

1. **User Interface (Web / Mobile App):** Dashboard, Live Tracking, Vehicles, Shipments, Drivers, Routes, Maintenance, Reports, Alerts and Settings.
2. **API Gateway Layer:** Routing, authentication and authorization, request filtering, rate limiting, load balancing and security.
3. **Backend Services:** User, Fleet, Driver, Shipment, Route, Maintenance and Analytics services.
4. **Tracking Engine:** Real-time location processing, geofencing, movement analytics and event detection.
5. **Data & Storage Layer:** Operational relational database, time-series tracking store, cache, file storage and analytics warehouse.
6. **External Integrations:** Maps API, Traffic API, SMS/Email, Payment and Warehouse integrations.

### Implementation boundary

The application implements the web UI, FastAPI REST API, JWT authentication, role checks, fleet and shipment persistence, dashboard insights, driver browser-GPS reporting, and Google Routes API integration. Hardware telematics, geofencing, SMS/email, and external warehouse integrations remain outside the implementation.

## Initial database schema

### users
- id — primary key
- username — unique login name
- full_name
- email — unique
- hashed_password — never store plaintext passwords
- role — Administrator / Fleet Manager / Driver / Dispatcher
- is_active
- created_at

### vehicles
- id — primary key
- vehicle_id — unique fleet identifier
- registration_number — unique registration
- vehicle_type
- capacity
- fuel_type
- status — Active / In Transit / Maintenance / Idle
- assigned_driver_id — nullable foreign key to users.id
- created_at

### shipments
- tracking_number — unique public tracking identifier
- origin / destination names and coordinates, with optional intermediate stops
- package description, optional weight, estimated arrival
- status — Created / Assigned / In Transit / Delayed / Delivered / Cancelled
- assigned_driver_id and assigned_vehicle_id
- latest reported GPS coordinates and timestamp
- optimized route distance, duration, encoded polyline and stop ordering

### shipment_locations and shipment_events
- shipment_locations stores timestamped GPS reports, accuracy, speed, heading and reporting user
- shipment_events stores status transitions, actor, note and timestamp

## Operational workflows

### Authentication
1. User opens FleetFlow login page.
2. User submits username and password.
3. FastAPI validates the password hash.
4. API issues a signed JWT access token.
5. Frontend sends the token as a Bearer token.
6. API resolves the current user and applies role-based authorization.
7. User signs out; frontend removes the stored token.

### Vehicle registration
1. Administrator or Fleet Manager opens Vehicles.
2. User searches the existing vehicle registry if needed.
3. User selects Add Vehicle.
4. User enters Vehicle ID, Registration Number, Type, Capacity, Fuel Type, Status and optional Driver assignment.
5. API validates required fields and uniqueness.
6. API stores the record in PostgreSQL.
7. Vehicle list and dashboard counts refresh from the database.

### Vehicle update
1. Administrator or Fleet Manager selects Edit.
2. The form loads the current vehicle record.
3. User updates permitted fields.
4. API validates and persists the changes.
5. Frontend refreshes the vehicle registry.

### Vehicle deletion
1. Administrator selects Delete.
2. UI asks for confirmation.
3. API verifies Administrator role.
4. API deletes the vehicle record.
5. Frontend refreshes the registry.

### Maintenance scheduling
1. Administrator or Fleet Manager selects a vehicle and enters a service type, scheduled date and optional notes.
2. The API stores a Scheduled maintenance record linked to the vehicle and creator.
3. When work starts, the schedule moves to In Progress and the vehicle is marked Maintenance; a vehicle in transit cannot start service.
4. Completing the service records the completion time and returns a vehicle marked Maintenance to Active.
5. Scheduled work can be cancelled; completed and cancelled records are retained for history.

### Shipment driver assignment
1. Administrator, Fleet Manager or Dispatcher opens Dispatch Assignments.
2. The page lists shipments and allows selecting an active driver and a vehicle that is not in Maintenance.
3. The API validates the assignment and persists it on the shipment.
4. Assigned drivers see only their shipments and can report status and GPS updates.

### Fleet dashboard
1. Authenticated user opens Dashboard.
2. Frontend requests the dashboard summary.
3. FastAPI queries PostgreSQL vehicle and driver records.
4. API returns total vehicles, active vehicles, in-transit vehicles, maintenance vehicles, driver count and calculated fleet utilization.
5. API also returns delivery metrics, including delayed shipments, shipments due within one hour, delivered today, on-time rate and recently reporting locations.
6. UI renders fleet and delivery KPI cards and status summaries, refreshing every 8 seconds.

### Shipment dispatch and tracking
1. Administrator, Fleet Manager or Dispatcher creates a shipment with origin, destination coordinates, ETA and optional stops.
2. Operations assigns an active driver and an available vehicle.
3. The assigned driver opens Live Tracking and grants browser location permission.
4. While sharing is active and the page remains open, the browser sends GPS reports every 15 seconds to the backend for assigned active shipments.
5. The backend checks the user assignment, stores the current position and appends a location-history record.
6. Shipment and tracking views refresh every 8 seconds; delivery insights flag delayed / overdue shipments and near-term ETAs.
7. Drivers record allowed shipment status transitions; the API records each event and delivery timestamp.

### Route optimization and navigation
1. Operations configures a server-side `GOOGLE_MAPS_API_KEY` with Google Routes API enabled.
2. Operations requests route optimization for a shipment.
3. The API requests a traffic-aware driving route and optimized ordering for intermediate stops.
4. FleetFlow stores the returned distance, duration, encoded route polyline and stop order.
5. The operator opens the ordered origin, stops and destination in Google Maps for turn-by-turn navigation.

The on-time rate uses delivered shipments with both an ETA and recorded delivery time. GPS freshness is defined as a report within 15 minutes. Browser GPS depends on user permission and an open page; it does not represent an independent vehicle tracker.

## Role access matrix

| Capability | Administrator | Fleet Manager | Dispatcher | Driver |
|---|---:|---:|---:|---:|
| Login / own profile | Yes | Yes | Yes | Yes |
| View dashboard | Yes | Yes | Yes | Yes |
| View vehicles | Yes | Yes | Yes | Yes |
| Create / assign shipments | Yes | Yes | Yes | No |
| Optimize shipment route | Yes | Yes | Yes | No |
| Update assigned shipment status / GPS | Yes | Yes | Yes | Assigned only |
| Register vehicle | Yes | Yes | No | No |
| Update vehicle | Yes | Yes | No | No |
| Delete vehicle | Yes | No | No | No |

The role matrix is enforced in the API. Frontend controls are also hidden where the role does not have permission.

## UI wireframe inventory

- Login: split-screen branding / authentication card, password visibility, remember-me control, error feedback.
- Admin Dashboard: KPI cards, live tracking visual panel, delivery activity chart, fleet status and utilization snapshot.
- Vehicle Management: search, Add Vehicle, sortable-looking data layout, status chips, edit/delete actions, registration modal.
- Drivers share device GPS from Live Tracking; operations can monitor coordinates and delivery status.
