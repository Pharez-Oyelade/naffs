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

export const ROLE_LABELS: Record<RoleName, string> = {
  national_admin: 'National Admin',
  event_manager: 'Registration & Events',
  checkin_officer: 'Gate Check-In',
  content_editor: 'Media & Content',
};

export const ROLE_DESCRIPTIONS: Record<RoleName, string> = {
  national_admin: 'Full national platform access across directory, events, media, pages, team, and audit.',
  event_manager: 'Manage events, registrations, bank transfer approvals, and gate check-in scanner.',
  checkin_officer: 'Operate the offline Gate Check-In scanner and verify attendee passes.',
  content_editor: 'Manage Media Hub sermons, photo albums, highlights, homepage hero, and CMS pages.',
};

export function formatRoleLabel(role: RoleName | string): string {
  return (ROLE_LABELS as Record<string, string>)[role] ?? role;
}

export function formatScopeLabel(
  scope: RbacScope | string,
  stateNameById?: ReadonlyMap<string, string>,
): string {
  if (scope === 'national') return 'National';
  if (scope.startsWith('state:')) {
    const id = scope.slice('state:'.length);
    const name = stateNameById?.get(id);
    return name ? `${name} State` : `State (${id.slice(-6)})`;
  }
  if (scope.startsWith('institution:')) {
    const id = scope.slice('institution:'.length);
    return `Chapter (${id.slice(-6)})`;
  }
  return scope;
}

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
