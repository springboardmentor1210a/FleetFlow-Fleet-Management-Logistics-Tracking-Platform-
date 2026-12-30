from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class ShipmentCreate(BaseModel):

    shipment_name: str = Field(min_length=2)

    description: str | None = None

    pickup_location: str = Field(min_length=2)

    delivery_location: str = Field(min_length=2)

    assignment_id: int | None = None


class ShipmentUpdate(BaseModel):

    shipment_name: str | None = None

    description: str | None = None

    pickup_location: str | None = None

    delivery_location: str | None = None

    assignment_id: int | None = None

    status: str | None = None


class ShipmentResponse(BaseModel):

    id: int

    tracking_number: str

    shipment_name: str

    description: str | None = None

    pickup_location: str

    delivery_location: str

    assignment_id: int | None = None

    status: str

    created_by: int | None = None

    created_at: datetime | None = None

    updated_at: datetime | None = None

    delivered_at: datetime | None = None

    model_config = ConfigDict(from_attributes=True)