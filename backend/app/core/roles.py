from enum import Enum


class UserRole(str, Enum):
    DRIVER = "Driver"
    FLEET_MANAGER = "Fleet Manager"
    ADMINISTRATOR = "Administrator"
    DISPATCHER = "Dispatcher"


ALL_ROLES = [
    UserRole.DRIVER,
    UserRole.FLEET_MANAGER,
    UserRole.ADMINISTRATOR,
    UserRole.DISPATCHER
]