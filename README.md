# FleetFlow – Fleet Management & Logistics Tracking Platform

FleetFlow is a comprehensive fleet management and logistics tracking platform designed to simplify vehicle management, driver management, shipment tracking, trip scheduling, maintenance monitoring, and operational analytics through a centralized web application.

The platform provides role-based access for Administrators, Fleet Managers, Dispatchers, and Drivers, enabling efficient fleet operations, improved visibility, and better decision-making.

## 🚀 Live Deployments

FleetFlow is deployed using two different deployment approaches.

### 1. Vercel + Render Deployment

**Live Application:**  
[Click Here to Open FleetFlow](https://fleet-flow-drab.vercel.app/)

### 2. Docker + Render Deployment

FleetFlow is also containerized using Docker and deployed on Render.

**Live Application:**  
[Click Here to Open Docker FleetFlow](https://fleetflow-docker-frontend.onrender.com)

## ✨ Key Features

### 1. User Authentication & Role-Based Access
- Secure user registration and login.
- JWT-based authentication.
- Password hashing and verification.
- Password reset functionality.
- Role-based access control.
- Four user roles: Administrator, Fleet Manager, Dispatcher, and Driver.

### 2. Vehicle Management
- Add, update, view, and manage fleet vehicles.
- Monitor vehicle availability and status.
- Track vehicle capacity and details.
- View vehicle assignments and maintenance information.

### 3. Driver Management
- Manage driver profiles and information.
- Maintain driving licence details and expiry dates.
- Monitor driver availability.
- Track driver performance and attendance.

### 4. Assignment Management
- Assign vehicles and drivers.
- Monitor assignment progress.
- Track assignment status.
- Manage operational assignments.

### 5. Trip Scheduling
- Schedule and manage fleet trips.
- Organize vehicle and driver allocation.
- Monitor trip progress.

### 6. Route Optimization
- Calculate optimized routes.
- Compare shortest, fastest, traffic-avoidance, and fuel-efficient routes.
- Display routes using interactive maps.

### 7. Real-Time Tracking
- Monitor vehicle and trip locations.
- Display tracking information on interactive maps.
- Provide drivers with access to their assigned trip information.

### 8. Shipment Management
- Create and manage shipments.
- Track shipment progress.
- Monitor shipment status and delivery information.
- View shipment routes.

### 9. Maintenance Management
- Schedule vehicle maintenance.
- Track upcoming and overdue maintenance.
- Manage maintenance activities.
- Record maintenance completion and costs.

### 10. Fuel Monitoring
- Maintain fuel records.
- Monitor fuel consumption.
- Analyse fuel-related operational information.

### 11. Driver Attendance
- Record driver attendance.
- Monitor attendance history.
- Analyse driver attendance information.

### 12. Notifications
- Generate notifications for important fleet activities.
- Monitor maintenance reminders.
- Receive licence-expiry notifications.
- Manage read and unread notifications.

### 13. Reports & Analytics
- Driver performance reports.
- Vehicle-wise performance analysis.
- Fleet utilization analysis.
- Trip and shipment analytics.
- Maintenance cost analysis.
- Fuel monitoring analytics.
- Operational performance reports.
- Data visualization and reporting.

### 14. Background Jobs
- Automated maintenance reminders.
- Overdue maintenance monitoring.
- Driver licence-expiry checks.
- Scheduled background task execution.

## 👥 User Roles

| Role | Responsibilities |
|---|---|
| Administrator | User management, system analytics, reports, and fleet monitoring |
| Fleet Manager | Fleet operations, vehicles, drivers, assignments, maintenance, and analytics |
| Dispatcher | Driver and vehicle assignments, trip scheduling, shipments, and operational coordination |
| Driver | Personal dashboard, assignments, shipments, performance, and real-time tracking |

## 🛠️ Technology Stack

### Frontend
- React.js
- Vite
- JavaScript
- HTML5
- CSS3
- Leaflet Maps

### Backend
- Python
- FastAPI
- SQLAlchemy
- Alembic
- PostgreSQL
- JWT Authentication
- Celery

### Database & Background Processing
- PostgreSQL
- Redis
- Celery Worker
- Celery Beat

### Deployment & DevOps
- Git
- GitHub
- Vercel
- Render
- Docker
- Docker Compose
- Nginx

## 🐳 Docker Deployment

The project supports containerized deployment using Docker and Docker Compose.

The Docker setup includes:

- React frontend container.
- FastAPI backend container.
- PostgreSQL database container.
- Redis container.
- Celery worker.
- Celery Beat scheduler.
- Nginx web server.


| Component | Local URL |
|---|---|
| Frontend | http://localhost:5173 |
| Backend | http://localhost:8000 |
| API Documentation | http://localhost:8000/docs |

## 📂 Project Structure

```text
FleetFlow/
│
├── backend/
│   ├── app/
│   │   ├── core/
│   │   ├── models/
│   │   ├── routers/
│   │   └── tasks/
│   ├── Dockerfile
│   ├── requirements.txt
│   ├── main.py
│   └── start_all.py
│
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   ├── pages/
│   │   └── App.jsx
│   ├── Dockerfile
│   ├── nginx.conf
│   └── package.json
│
├── docker-compose.yml
├── .env.docker
└── README.md
```

## 🔐 Security

- JWT-based authentication.
- Password hashing.
- Role-based authorization.
- Environment-based configuration for sensitive credentials.
- CORS configuration for authorized frontend applications.

## 🌐 Deployment Architecture

FleetFlow supports two independent deployment configurations.

### Original Deployment
- React frontend hosted on Vercel.
- FastAPI backend hosted on Render.

### Docker Deployment
- Containerized React frontend hosted on Render.
- Containerized FastAPI backend hosted on Render.
- Separate PostgreSQL database.
- Redis-based background task processing.

## 👩‍💻 Developer

**Developed by:** Chintaparthi Bindu

**Project:** FleetFlow – Fleet Management & Logistics Tracking Platform

**GitHub Repository:**  
[View FleetFlow on GitHub](https://github.com/binduchintaparthi1918-b/FleetFlow)
