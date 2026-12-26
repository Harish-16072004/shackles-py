"""Centralized role-to-permission mapping (mirrors shackles-next/src/lib/permissions.ts)."""

from shackles.models.enums import Permission, Role

ROLE_PERMISSIONS: dict[Role, tuple[Permission, ...]] = {
    Role.ADMIN: (
        Permission.SCAN_ATTENDANCE,
        Permission.SCAN_KIT,
        Permission.ONSPOT_INDIVIDUAL_REG,
        Permission.ONSPOT_TEAM_REG,
        Permission.MANAGE_TEAMS,
        Permission.MANAGE_SCORES,
        Permission.MANAGE_SUBMISSIONS,
    ),
    Role.COORDINATOR: (
        Permission.SCAN_ATTENDANCE,
        Permission.SCAN_KIT,
        Permission.ONSPOT_INDIVIDUAL_REG,
        Permission.ONSPOT_TEAM_REG,
        Permission.MANAGE_TEAMS,
        Permission.MANAGE_SCORES,
        Permission.MANAGE_SUBMISSIONS,
    ),
    Role.VOLUNTEER: (
        Permission.SCAN_ATTENDANCE,
        Permission.SCAN_KIT,
        Permission.ONSPOT_INDIVIDUAL_REG,
        Permission.ONSPOT_TEAM_REG,
    ),
    Role.PARTICIPANT: (),
    Role.APPLICANT: (),
}


def has_permission(role: str | Role, permission: Permission) -> bool:
    """Return True if the given role grants the requested permission."""
    try:
        role_enum = role if isinstance(role, Role) else Role(role)
    except ValueError:
        return False
    return permission in ROLE_PERMISSIONS.get(role_enum, ())


def get_permissions_by_role(role: str | Role) -> list[str]:
    """Return all permission string names granted to a role."""
    try:
        role_enum = role if isinstance(role, Role) else Role(role)
    except ValueError:
        return []
    return [p.value for p in ROLE_PERMISSIONS.get(role_enum, ())]
