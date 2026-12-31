

import sys

from tasks.maintenance_tasks import (
    check_maintenance_alerts,
    check_vehicle_inspection_alerts,
)
from tasks.shipment_tasks import check_shipment_alerts


TASKS = {
    "maintenance": check_maintenance_alerts,
    "inspection": check_vehicle_inspection_alerts,
    "shipment": check_shipment_alerts,
}


def main():
    if len(sys.argv) != 2:
        print("Usage: python run_scheduled_task.py [maintenance|inspection|shipment|all]")
        sys.exit(1)

    selected = sys.argv[1].lower()

    if selected == "all":
        selected_tasks = list(TASKS.items())
    elif selected in TASKS:
        selected_tasks = [(selected, TASKS[selected])]
    else:
        print(f"Unknown task: {selected}")
        sys.exit(1)

    for name, task in selected_tasks:
        print(f"\nStarting task: {name}")

        try:
            result = task.run()
            print(f"Task {name} completed successfully.")
            print(result)

        except Exception as exc:
            print(f"Task {name} failed: {exc}")
            raise


if __name__ == "__main__":
    main()
