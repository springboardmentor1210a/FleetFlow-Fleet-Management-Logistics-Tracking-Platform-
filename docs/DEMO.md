# FleetFlow demonstration guide

## Automated local demonstration

With the Compose stack running, execute the following from the repository root in PowerShell.

~~~powershell
Get-Content -Raw backend/scripts/demo_workflow.py | docker compose exec -T api python -
~~~

The script exercises application functions against PostgreSQL using synthetic records and rolls back the transaction. It prints each completed stage. It does not exercise browser sign-in or HTTP requests.

## Preparation

Start the stack and verify both health endpoints. Sign in with a Fleet Manager account. Prepare a sample vehicle and active driver with a valid license, plus a shipment between Whitefield and Yelahanka. Use test records and avoid entering personal information.

## Walkthrough

1. Open the dashboard and explain the fleet and operational summaries.
2. Open Fleet Management and Drivers. Search for the sample records.
3. Open Trips & Shipments, select the sample shipment and review its status history. Change the status to Picked up, then In transit.
4. Open Route Planning, select Whitefield and Yelahanka, and compare the shortest and traffic-weighted routes. Explain that estimates use sample traffic data.
5. Continue to Trip Scheduling and assign the sample shipment, vehicle and driver with arrival after departure.
6. Open Maintenance and schedule a service for a different available vehicle. Show the service status workflow.
7. Open Analytics & Reports, show the operational summaries and export a CSV. Run an alert check if the worker is available.
8. Finish with Notification Activity and describe the background jobs.

## Completion record

Record the environment URL, date, presenter, workflow results and any issues observed. Browser GPS is optional and requires permission. A map may require internet access.
