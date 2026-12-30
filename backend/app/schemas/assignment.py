from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, Field, model_validator


class AssignmentCreate(BaseModel):

    vehicle_id: int

    driver_id: int

    assignment_date: date

    starting_location: str = Field(min_length=2)

    destination: str = Field(min_length=2)

    planned_departure_at: datetime | None = None

    expected_arrival_at: datetime | None = None

    notes: str | None = None

    @model_validator(mode="after")
    def validate_schedule(self):
        departure = self.planned_departure_at
        arrival = self.expected_arrival_at

        if departure and arrival:
            if arrival <= departure:
                raise ValueError(
                    "Expected arrival must be later than planned departure."
                )

        return self


class AssignmentUpdate(BaseModel):

    vehicle_id: int | None = None

    driver_id: int | None = None

    assignment_date: date | None = None

    starting_location: str | None = None

    destination: str | None = None

    planned_departure_at: datetime | None = None

    expected_arrival_at: datetime | None = None

    notes: str | None = None


class AssignmentResponse(BaseModel):

    id: int

    vehicle_id: int

    driver_id: int

    created_by: int | None = None

    assignment_date: date

    starting_location: str

    destination: str

    planned_departure_at: datetime | None = None

    expected_arrival_at: datetime | None = None

    status: str

    trip_status: str

    notes: str | None = None

    completed_at: datetime | None = None

    vehicle_number: str | None = None

    driver_name: str | None = None

    model_config = ConfigDict(from_attributes=True)