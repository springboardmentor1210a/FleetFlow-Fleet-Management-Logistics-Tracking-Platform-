# FleetFlow – Fleet and Logistics Management System

FleetFlow is a web-based fleet and logistics management application developed as part of the Infosys Springboard internship project.

The main purpose of the application is to manage vehicles, shipments, and their movement through a single platform. It provides a frontend for users to interact with the system and a backend API to handle data and operations.

The project is being developed milestone by milestone, with new features added and tested as development progresses.

## Project Overview

FleetFlow currently focuses on two main areas:

- **Milestone 1:** User authentication, role-based access, and vehicle management.
- **Milestone 2:** Shipment management and GPS tracking.

The application follows a frontend and backend architecture, with PostgreSQL used for database storage.

## Technology Stack

### Frontend
- React.js
- Vite
- JavaScript
- CSS

### Backend
- Python
- FastAPI
- SQLAlchemy
- Pydantic
- JWT Authentication

### Database and Tools
- PostgreSQL
- Alembic (database migrations)
- Git and GitHub
- VS Code
- Postman / Swagger UI

## Features Implemented

### Milestone 1 – Authentication and Vehicle Management

**1. User Authentication**
- User registration and login.
- JWT-based authentication.
- Protected API endpoints.
- Token-based access to the application.

**2. Role-Based Access**
- Different access levels for users based on their roles.
- Separate permissions for administrative operations.
- Restricted access to management features.

**3. Vehicle Management**
- Add new vehicles.
- View the list of registered vehicles.
- Update vehicle information.
- Delete vehicle records.
- Update vehicle details through the backend API.

**4. Database Integration**
- PostgreSQL database connection.
- SQLAlchemy models for database operations.
- Alembic migrations to manage database schema changes.

### Milestone 2 – Shipment Management and GPS Tracking

**1. Shipment Management**
- Create shipment records.
- View available shipment details.
- Manage shipment information through backend APIs.
- Update shipment status.

**2. Shipment Tracking**
- GPS location update functionality.
- Retrieve the latest available location information.
- Store tracking information for shipments.
- Maintain shipment tracking history.

**3. Backend API Integration**
- FastAPI endpoints for shipment operations.
- Database integration for shipment and tracking records.
- Request and response validation using Pydantic schemas.

## Application Architecture

FleetFlow uses a frontend-backend architecture.

```text
             User
              |
              v
       React Frontend
              |
              v
        FastAPI Backend
              |
       -----------------
       |               |
       v               v
  PostgreSQL       JWT Security
       |
       v
 SQLAlchemy ORM
       |
       v
 Alembic Migrations
```

The React frontend communicates with the FastAPI backend through REST APIs. The backend handles authentication, business logic, and database operations.

## Project Structure

```text
Fleet-Flow/
│
├── backend/
│   ├── migrations/
│   │   └── versions/
│   ├── venv/
│   ├── main.py
│   ├── models.py
│   ├── schemas.py
│   ├── database.py
│   └── requirements.txt
│
├── frontend/
│   ├── public/
│   ├── src/
│   │   ├── components/
│   │   ├── App.jsx
│   │   └── App.css
│   ├── package.json
│   └── index.html
│
└── README.md
```

*The structure above shows the main project files and folders. Additional files and modules may be present as development continues.*

## Running the Project Locally

### Prerequisites

Make sure the following are installed:

- Python
- Node.js and npm
- PostgreSQL
- Git

### 1. Clone the Repository

```bash
git clone https://github.com/Nagul-Meera/Fleet-Flow.git
cd Fleet-Flow
```

### 2. Start the Backend

Open a terminal and navigate to the backend folder.

```bash
cd backend
```

Create and activate a virtual environment if one does not already exist.

```bash
python -m venv venv
venv\Scripts\activate
```

Install the required packages.

```bash
python -m pip install -r requirements.txt
```

Configure the PostgreSQL database connection and required application settings using your local environment configuration.

Run the database migrations:

```bash
alembic upgrade head
```

Start the FastAPI server:

```bash
python -m uvicorn main:app --reload
```

The backend will be available at:

`http://127.0.0.1:8000`

Swagger API documentation:

`http://127.0.0.1:8000/docs`

### 3. Start the Frontend

Open another terminal.

```bash
cd frontend
```

Install frontend dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Open the local URL displayed in the terminal to access FleetFlow.

## Development Progress

| Milestone | Work | Status |
|---|---|---|
| Milestone 1 | Authentication and Vehicle Management | Completed |
| Milestone 2 | Shipment Management and GPS Tracking | Implemented |
| Milestone 3 | Maintenance, Driver Management and Analytics | In Progress |
| Milestone 4 | Testing, Docker and Deployment | Upcoming |

## Future Enhancements

The following improvements are planned as development continues:

- Improved trip management.
- Driver and vehicle assignment workflows.
- Support for multiple shipments in a trip.
- Delivery stop sequencing.
- Trip timeline and status filters.
- Maintenance scheduling and alerts.
- Fuel monitoring and analytics.
- Background task processing.
- Docker-based deployment.

## Project Purpose

This project is being developed to understand how a fleet management application works in practice, including frontend development, REST API development, authentication, database management, and integration between different application modules.

More features and improvements will be added in the upcoming milestones.
