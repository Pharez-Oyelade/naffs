import mongoose from 'mongoose';
import {
  NIGERIAN_STATES,
  hasPermission,
  type FellowshipInput,
  type InstitutionInput,
  type Permission,
  type RoleAssignment,
  type UpdateFellowshipInput,
  type UpdateInstitutionInput,
} from '@naffs/shared';
import { AppError } from '../../middleware/errorHandler.js';
import { recordAudit } from '../audit/audit.service.js';
import type { AuditActorCtx } from '../users/user.service.js';
import { FellowshipModel, InstitutionModel, StateModel } from './orgs.model.js';

export function slugifyText(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function assertScopedOrgAccess(
  roles: readonly RoleAssignment[],
  permission: Permission,
  target: { stateId?: string; institutionId?: string },
): void {
  const allowedNational = hasPermission(roles, permission, 'national');
  const allowedState = target.stateId
    ? hasPermission(roles, permission, `state:${target.stateId}`)
    : false;
  const allowedInstitution = target.institutionId
    ? hasPermission(roles, permission, `institution:${target.institutionId}`)
    : false;

  if (!allowedNational && !allowedState && !allowedInstitution) {
    throw new AppError(403, 'FORBIDDEN', `Missing scoped permission "${permission}"`);
  }
}

export async function listStates() {
  return StateModel.find().sort({ name: 1 }).lean();
}

export interface StateCoverageItem {
  id: string | null;
  name: string;
  slug: string;
  code: string;
  zone: string | null;
  fellowshipCount: number;
  verifiedCount: number;
}

export interface OrgsCoveragePayload {
  states: StateCoverageItem[];
  totals: {
    totalStates: number;
    coveredStates: number;
    activeFellowships: number;
    verifiedFellowships: number;
  };
}

export function buildOrgsCoverageSummary(
  states: ReadonlyArray<{
    _id?: unknown;
    name: string;
    slug: string;
    code: string;
    zone?: string | null;
  }>,
  countRows: ReadonlyArray<{
    _id: unknown;
    activeCount: number;
    verifiedCount: number;
  }>,
): OrgsCoveragePayload {
  const countsByStateId = new Map<string, { activeCount: number; verifiedCount: number }>();
  for (const row of countRows) {
    if (row._id !== null && row._id !== undefined) {
      countsByStateId.set(String(row._id), {
        activeCount: row.activeCount,
        verifiedCount: row.verifiedCount,
      });
    }
  }

  let coveredStates = 0;
  let activeFellowships = 0;
  let verifiedFellowships = 0;

  const items: StateCoverageItem[] = states.map((state) => {
    const id = state._id !== undefined && state._id !== null ? String(state._id) : null;
    const stats = id ? countsByStateId.get(id) : undefined;
    const fellowshipCount = stats?.activeCount ?? 0;
    const verifiedCount = stats?.verifiedCount ?? 0;

    if (fellowshipCount > 0) coveredStates += 1;
    activeFellowships += fellowshipCount;
    verifiedFellowships += verifiedCount;

    return {
      id,
      name: state.name,
      slug: state.slug,
      code: state.code,
      zone: state.zone ?? null,
      fellowshipCount,
      verifiedCount,
    };
  });

  return {
    states: items,
    totals: {
      totalStates: items.length,
      coveredStates,
      activeFellowships,
      verifiedFellowships,
    },
  };
}

export async function getPublicOrgsCoverage(): Promise<OrgsCoveragePayload> {
  const [dbStates, countRows] = await Promise.all([
    StateModel.find().sort({ name: 1 }).lean(),
    FellowshipModel.aggregate<{
      _id: mongoose.Types.ObjectId;
      activeCount: number;
      verifiedCount: number;
    }>([
      { $match: { status: 'active' } },
      {
        $group: {
          _id: '$stateId',
          activeCount: { $sum: 1 },
          verifiedCount: {
            $sum: { $cond: [{ $eq: ['$verified', true] }, 1, 0] },
          },
        },
      },
    ]),
  ]);

  const sourceStates = dbStates.length > 0 ? dbStates : NIGERIAN_STATES;
  return buildOrgsCoverageSummary(sourceStates, countRows);
}

export async function seedNigerianStates(audit?: AuditActorCtx) {
  const ops = NIGERIAN_STATES.map((state) => ({
    updateOne: {
      filter: { slug: state.slug },
      update: {
        $set: {
          name: state.name,
          slug: state.slug,
          code: state.code,
          zone: state.zone,
        },
      },
      upsert: true,
    },
  }));

  const result = await StateModel.bulkWrite(ops);

  if (audit) {
    await recordAudit({
      actorId: audit.actorId,
      actorEmail: audit.actorEmail,
      action: 'state.seeded',
      entity: 'state',
      entityId: 'all-37',
      diff: { upserted: result.upsertedCount, modified: result.modifiedCount },
      requestId: audit.requestId,
      ip: audit.ip,
    });
  }

  return {
    total: NIGERIAN_STATES.length,
    upserted: result.upsertedCount,
    modified: result.modifiedCount,
  };
}

export interface PublicInstitutionOption {
  id: string;
  name: string;
  slug: string;
  stateSlug: string;
  stateName: string;
  stateCode: string;
  type: string;
  verified: boolean;
}

export function buildPublicInstitutionsIndex(
  rows: ReadonlyArray<{
    _id: unknown;
    name: string;
    slug: string;
    type: string;
    verified?: boolean;
    stateId?:
      | {
          name?: string;
          slug?: string;
          code?: string;
        }
      | unknown
      | null;
  }>,
): PublicInstitutionOption[] {
  const result: PublicInstitutionOption[] = [];

  for (const row of rows) {
    const stateObj =
      row.stateId && typeof row.stateId === 'object' && 'slug' in row.stateId
        ? (row.stateId as { name?: string; slug?: string; code?: string })
        : null;
    if (!stateObj?.slug) continue;

    result.push({
      id: String(row._id),
      name: row.name,
      slug: row.slug,
      stateSlug: stateObj.slug,
      stateName: stateObj.name ?? stateObj.slug,
      stateCode: stateObj.code ?? '',
      type: row.type,
      verified: Boolean(row.verified),
    });
  }

  return result;
}

export async function listPublicInstitutionsIndex(stateSlug?: string): Promise<{
  items: PublicInstitutionOption[];
}> {
  const filter: Record<string, unknown> = {};
  if (stateSlug?.trim()) {
    const matchedState = await StateModel.findOne({
      slug: stateSlug.trim().toLowerCase(),
    })
      .select('_id')
      .lean();
    if (!matchedState) {
      return { items: [] };
    }
    filter.stateId = matchedState._id;
  }

  const rows = await InstitutionModel.find(filter)
    .select('name slug stateId type verified')
    .populate('stateId', 'name slug code')
    .sort({ name: 1 })
    .lean();

  return {
    items: buildPublicInstitutionsIndex(rows),
  };
}

export async function listInstitutions(params: {
  stateId?: string;
  q?: string;
  page?: number;
  limit?: number;
}) {
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.min(100, Math.max(1, params.limit ?? 20));
  const filter: Record<string, unknown> = {};

  if (params.stateId) {
    if (!mongoose.isValidObjectId(params.stateId)) {
      throw new AppError(400, 'INVALID_ID', 'Invalid stateId');
    }
    filter.stateId = new mongoose.Types.ObjectId(params.stateId);
  }
  if (params.q?.trim()) {
    filter.name = { $regex: params.q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), $options: 'i' };
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    InstitutionModel.find(filter).sort({ name: 1 }).skip(skip).limit(limit).lean(),
    InstitutionModel.countDocuments(filter),
  ]);

  return {
    items,
    pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
  };
}

export async function createInstitution(
  input: InstitutionInput,
  audit: AuditActorCtx,
) {
  if (!mongoose.isValidObjectId(input.stateId)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid stateId');
  }
  const state = await StateModel.findById(input.stateId).lean();
  if (!state) {
    throw new AppError(404, 'STATE_NOT_FOUND', 'Referenced state not found');
  }

  const existing = await InstitutionModel.findOne({
    stateId: state._id,
    slug: input.slug,
  }).lean();
  if (existing) {
    throw new AppError(409, 'INSTITUTION_EXISTS', 'Institution slug already exists in this state');
  }

  const created = await InstitutionModel.create({
    name: input.name,
    slug: input.slug,
    stateId: state._id,
    type: input.type,
    verified: input.verified,
  });

  await recordAudit({
    actorId: audit.actorId,
    actorEmail: audit.actorEmail,
    action: 'institution.created',
    entity: 'institution',
    entityId: String(created._id),
    diff: { name: created.name, stateId: String(created.stateId), slug: created.slug },
    requestId: audit.requestId,
    ip: audit.ip,
  });

  return created.toObject();
}

export async function updateInstitution(
  id: string,
  patch: UpdateInstitutionInput,
  roles: readonly RoleAssignment[],
  audit: AuditActorCtx,
) {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid institution id');
  }

  const inst = await InstitutionModel.findById(id);
  if (!inst) {
    throw new AppError(404, 'INSTITUTION_NOT_FOUND', 'Institution not found');
  }

  assertScopedOrgAccess(roles, 'orgs:write', {
    stateId: String(inst.stateId),
    institutionId: String(inst._id),
  });

  if (patch.verified !== undefined && patch.verified !== inst.verified) {
    assertScopedOrgAccess(roles, 'orgs:verify', {
      stateId: String(inst.stateId),
      institutionId: String(inst._id),
    });
  }

  const before = { name: inst.name, slug: inst.slug, type: inst.type, verified: inst.verified };
  if (patch.name !== undefined) inst.name = patch.name;
  if (patch.slug !== undefined) inst.slug = patch.slug;
  if (patch.type !== undefined) inst.type = patch.type;
  if (patch.verified !== undefined) inst.verified = patch.verified;
  await inst.save();

  await recordAudit({
    actorId: audit.actorId,
    actorEmail: audit.actorEmail,
    action: 'institution.updated',
    entity: 'institution',
    entityId: String(inst._id),
    diff: { before, after: { name: inst.name, slug: inst.slug, type: inst.type, verified: inst.verified } },
    requestId: audit.requestId,
    ip: audit.ip,
  });

  return inst.toObject();
}

export function toPublicFellowshipDto(doc: Record<string, unknown>) {
  const { adminContacts: _stripped, ...rest } = doc;
  return rest;
}

export async function listFellowships(params: {
  publicOnly: boolean;
  stateId?: string;
  stateSlug?: string;
  institutionId?: string;
  verified?: boolean;
  status?: string;
  q?: string;
  page?: number;
  limit?: number;
}) {
  const page = Math.max(1, params.page ?? 1);
  const limit = Math.min(100, Math.max(1, params.limit ?? 20));
  const filter: Record<string, unknown> = {};

  if (params.publicOnly) {
    filter.status = 'active';
  } else if (params.status) {
    filter.status = params.status;
  }

  if (params.stateId) {
    if (!mongoose.isValidObjectId(params.stateId)) {
      throw new AppError(400, 'INVALID_ID', 'Invalid stateId');
    }
    filter.stateId = new mongoose.Types.ObjectId(params.stateId);
  } else if (params.stateSlug?.trim()) {
    const matchedState = await StateModel.findOne({
      slug: params.stateSlug.trim().toLowerCase(),
    })
      .select('_id')
      .lean();
    if (!matchedState) {
      return {
        items: [],
        pagination: { page, limit, total: 0, pages: 1 },
      };
    }
    filter.stateId = matchedState._id;
  }
  if (params.institutionId) {
    if (!mongoose.isValidObjectId(params.institutionId)) {
      throw new AppError(400, 'INVALID_ID', 'Invalid institutionId');
    }
    filter.institutionId = new mongoose.Types.ObjectId(params.institutionId);
  }
  if (params.verified !== undefined) {
    filter.verified = params.verified;
  }
  if (params.q?.trim()) {
    const escaped = params.q.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const matchedInstitutions = await InstitutionModel.find({
      $or: [
        { name: { $regex: escaped, $options: 'i' } },
        { slug: { $regex: escaped, $options: 'i' } },
      ],
    })
      .select('_id')
      .lean();
    const instIds = matchedInstitutions.map((i) => i._id);
    filter.$or = [
      { campusName: { $regex: escaped, $options: 'i' } },
      { about: { $regex: escaped, $options: 'i' } },
      ...(instIds.length > 0 ? [{ institutionId: { $in: instIds } }] : []),
    ];
  }

  const skip = (page - 1) * limit;
  const query = FellowshipModel.find(filter)
    .populate('stateId', 'name slug code')
    .populate('institutionId', 'name slug type verified')
    .sort({ verified: -1, createdAt: -1 })
    .skip(skip)
    .limit(limit);

  if (params.publicOnly) {
    query.select('-adminContacts');
  }

  const [rawItems, total] = await Promise.all([
    query.lean(),
    FellowshipModel.countDocuments(filter),
  ]);

  const items = params.publicOnly
    ? rawItems.map((item) => toPublicFellowshipDto(item as unknown as Record<string, unknown>))
    : rawItems;

  return {
    items,
    pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
  };
}

export async function createFellowship(input: FellowshipInput, audit: AuditActorCtx) {
  if (!mongoose.isValidObjectId(input.institutionId) || !mongoose.isValidObjectId(input.stateId)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid institutionId or stateId');
  }

  const institution = await InstitutionModel.findById(input.institutionId).lean();
  if (!institution) {
    throw new AppError(404, 'INSTITUTION_NOT_FOUND', 'Referenced institution not found');
  }
  if (String(institution.stateId) !== input.stateId) {
    throw new AppError(400, 'STATE_MISMATCH', 'Institution does not belong to the specified state');
  }

  const existing = await FellowshipModel.findOne({
    institutionId: institution._id,
    slug: input.slug,
  }).lean();
  if (existing) {
    throw new AppError(
      409,
      'FELLOWSHIP_CAMPUS_EXISTS',
      'A fellowship with this campus slug already exists for this institution',
    );
  }

  const created = await FellowshipModel.create({
    institutionId: institution._id,
    stateId: institution.stateId,
    slug: input.slug,
    campusName: input.campusName ?? null,
    about: input.about ?? null,
    meetingInfo: input.meetingInfo,
    publicChannels: input.publicChannels,
    adminContacts: input.adminContacts,
    verified: input.verified,
    status: input.status,
  });

  await recordAudit({
    actorId: audit.actorId,
    actorEmail: audit.actorEmail,
    action: 'fellowship.created',
    entity: 'fellowship',
    entityId: String(created._id),
    diff: {
      institutionId: String(created.institutionId),
      stateId: String(created.stateId),
      slug: created.slug,
      campusName: created.campusName,
    },
    requestId: audit.requestId,
    ip: audit.ip,
  });

  return created.toObject();
}

export async function updateFellowship(
  id: string,
  patch: UpdateFellowshipInput,
  roles: readonly RoleAssignment[],
  audit: AuditActorCtx,
) {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid fellowship id');
  }

  const fellowship = await FellowshipModel.findById(id);
  if (!fellowship) {
    throw new AppError(404, 'FELLOWSHIP_NOT_FOUND', 'Fellowship not found');
  }

  assertScopedOrgAccess(roles, 'orgs:write', {
    stateId: String(fellowship.stateId),
    institutionId: String(fellowship.institutionId),
  });

  if (patch.verified !== undefined && patch.verified !== fellowship.verified) {
    assertScopedOrgAccess(roles, 'orgs:verify', {
      stateId: String(fellowship.stateId),
      institutionId: String(fellowship.institutionId),
    });
  }

  const before = {
    campusName: fellowship.campusName,
    verified: fellowship.verified,
    status: fellowship.status,
  };

  if (patch.slug !== undefined) fellowship.slug = patch.slug;
  if (patch.campusName !== undefined) fellowship.campusName = patch.campusName;
  if (patch.about !== undefined) fellowship.about = patch.about;
  if (patch.meetingInfo !== undefined) {
    fellowship.meetingInfo = { ...fellowship.meetingInfo, ...patch.meetingInfo };
  }
  if (patch.publicChannels !== undefined) {
    fellowship.publicChannels = { ...fellowship.publicChannels, ...patch.publicChannels };
  }
  if (patch.adminContacts !== undefined) {
    fellowship.adminContacts = patch.adminContacts as typeof fellowship.adminContacts;
  }
  if (patch.verified !== undefined) fellowship.verified = patch.verified;
  if (patch.status !== undefined) fellowship.status = patch.status;

  await fellowship.save();

  await recordAudit({
    actorId: audit.actorId,
    actorEmail: audit.actorEmail,
    action: 'fellowship.updated',
    entity: 'fellowship',
    entityId: String(fellowship._id),
    diff: {
      before,
      after: {
        campusName: fellowship.campusName,
        verified: fellowship.verified,
        status: fellowship.status,
      },
    },
    requestId: audit.requestId,
    ip: audit.ip,
  });

  return fellowship.toObject();
}
