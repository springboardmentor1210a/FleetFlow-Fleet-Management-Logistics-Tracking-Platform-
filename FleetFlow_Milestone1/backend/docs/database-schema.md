# Initial Database Schema — Milestone 1

```mermaid
erDiagram
    USERS ||--o{ VEHICLES : "assigned driver"
    VEHICLES ||--o{ MAINTENANCE_SCHEDULES : "service history"
    USERS ||--o{ MAINTENANCE_SCHEDULES : "created by"
    USERS {
        int id PK
        string username UK
        string full_name
        string email UK
        string hashed_password
        enum role
        boolean is_active
        datetime created_at
    }
    VEHICLES {
        int id PK
        string vehicle_id UK
        string registration_number UK
        string vehicle_type
        float capacity
        string fuel_type
        enum status
        int assigned_driver_id FK
        datetime created_at
    }
    MAINTENANCE_SCHEDULES {
        int id PK
        int vehicle_id FK
        string service_type
        datetime scheduled_at
        string notes
        enum status
        datetime completed_at
        int created_by_user_id FK
        datetime created_at
        datetime updated_at
    }
```

`vehicles.assigned_driver_id` is nullable because a vehicle can be registered before a driver is assigned. Deleting a driver sets the assignment to null.

Maintenance schedules are linked to a vehicle and the user who created them. Deleting a vehicle removes its maintenance schedules.
