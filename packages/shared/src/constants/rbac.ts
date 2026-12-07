export const PERMISSIONS = [
  'cms:read',
  'cms:write',
  'cms:publish',
  'hero:write',
  'hero:activate',
  'orgs:read',
  'orgs:write',
  'orgs:verify',
  'events:read',
  'events:write',
  'events:publish',
  'registrations:read',
  'registrations:write',
  'registrations:export',
  'payments:read',
  'payments:verify_manual',
  'payments:refund',
  'checkin:scan',
  'checkin:override',
  'media:read',
  'media:write',
  'media:publish',
  'journal:read',
  'journal:write',
  'journal:publish',
  'users:manage',
  'audit:read',
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export const ROLES = [
  'national_admin',
  'event_manager',
  'checkin_officer',
  'content_editor',
] as const;

export type RoleName = (typeof ROLES)[number];

export const ROLE_PERMISSIONS: Record<RoleName, readonly Permission[]> = {
  national_admin: PERMISSIONS,
  event_manager: [
    'orgs:read',
    'events:read',
    'events:write',
    'events:publish',
    'registrations:read',
    'registrations:write',
    'registrations:export',
    'payments:read',
    'payments:verify_manual',
    'checkin:scan',
    'checkin:override',
    'media:read',
    'media:write',
  ],
  checkin_officer: ['events:read', 'registrations:read', 'checkin:scan'],
  content_editor: [
    'cms:read',
    'cms:write',
    'hero:write',
    'orgs:read',
    'media:read',
    'media:write',
    'media:publish',
    'journal:read',
    'journal:write',
  ],
};

export type RbacScope =
  | 'national'
  | `state:${string}`
  | `institution:${string}`;

export interface RoleAssignment {
  role: RoleName;
  scope: RbacScope;
}

/**
 * Checks whether a user's assigned roles grant a required permission for an optional target scope.
 */
export function hasPermission(
  assignments: readonly RoleAssignment[],
  requiredPermission: Permission,
  targetScope?: RbacScope,
): boolean {
  return assignments.some((assignment) => {
    const permissions = ROLE_PERMISSIONS[assignment.role];
    if (!permissions.includes(requiredPermission)) {
      return false;
    }
    if (!targetScope || assignment.scope === 'national') {
      return true;
    }
    return assignment.scope === targetScope;
  });
}
