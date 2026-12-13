import mongoose from 'mongoose';
import {
  NIGERIAN_STATES,
  hasPermission,
  type ConnectionRequestInput,
  type FellowshipInput,
  type FellowshipSubmissionInput,
  type InstitutionInput,
  type Permission,
  type RoleAssignment,
  type UpdateFellowshipInput,
  type UpdateInstitutionInput,
} from '@naffs/shared';
import { AppError } from '../../middleware/errorHandler.js';
import { recordAudit } from '../audit/audit.service.js';
import type { AuditActorCtx } from '../users/user.service.js';
import {
  ConnectionRequestModel,
  FellowshipModel,
  FellowshipSubmissionModel,
  InstitutionModel,
  StateModel,
} from './orgs.model.js';

export function slugifyText(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * Builds a case-insensitive word-initial regex for short alphabetic abbreviations
 * (e.g. "UI" -> matches "University of Ibadan", "OAU" -> matches "Obafemi Awolowo University").
 */
export function buildInstitutionInitialismRegex(rawQuery: string): RegExp | null {
  const letters = rawQuery.trim().replace(/[^a-zA-Z]/g, '');
  if (letters.length < 2 || letters.length > 8) return null;
  const sep = '[\\s,/-]+';
  const connector = `(?:${sep}(?:of|the|and|for|in|at|on))*`;
  const pattern = letters
    .split('')
    .map((ch) => `\\b${ch}[a-z0-9'-]*`)
    .join(`${connector}${sep}`);
  return new RegExp(pattern, 'i');
}

function buildInstitutionSearchOr(rawQuery: string): Array<Record<string, unknown>> {
  const trimmed = rawQuery.trim();
  const escaped = trimmed.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const clauses: Array<Record<string, unknown>> = [
    { name: { $regex: escaped, $options: 'i' } },
    { slug: { $regex: escaped, $options: 'i' } },
    { abbreviation: { $regex: `^${escaped}`, $options: 'i' } },
  ];
  const initialism = buildInstitutionInitialismRegex(trimmed);
  if (initialism) {
    clauses.push({ name: initialism });
  }
  return clauses;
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
  abbreviation?: string | null;
  stateSlug: string;
  stateName: string;
  stateCode: string;
  type: string;
  verified: boolean;
  activeFellowshipCount?: number;
  primaryFellowshipId?: string | null;
}

export function buildPublicInstitutionsIndex(
  rows: ReadonlyArray<{
    _id: unknown;
    name: string;
    slug: string;
    abbreviation?: string | null;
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
  fellowshipCounts?: ReadonlyMap<string, { count: number; firstId: string }>,
): PublicInstitutionOption[] {
  const result: PublicInstitutionOption[] = [];

  for (const row of rows) {
    const stateObj =
      row.stateId && typeof row.stateId === 'object' && 'slug' in row.stateId
        ? (row.stateId as { name?: string; slug?: string; code?: string })
        : null;
    if (!stateObj?.slug) continue;

    const id = String(row._id);
    const stats = fellowshipCounts?.get(id);

    result.push({
      id,
      name: row.name,
      slug: row.slug,
      ...(row.abbreviation ? { abbreviation: row.abbreviation } : {}),
      stateSlug: stateObj.slug,
      stateName: stateObj.name ?? stateObj.slug,
      stateCode: stateObj.code ?? '',
      type: row.type,
      verified: Boolean(row.verified),
      ...(stats
        ? {
            activeFellowshipCount: stats.count,
            primaryFellowshipId: stats.count === 1 ? stats.firstId : null,
          }
        : {}),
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

  const [rows, fellowshipAgg] = await Promise.all([
    InstitutionModel.find(filter)
      .select('name slug abbreviation stateId type verified')
      .populate('stateId', 'name slug code')
      .sort({ name: 1 })
      .lean(),
    FellowshipModel.aggregate<{
      _id: mongoose.Types.ObjectId;
      count: number;
      firstId: mongoose.Types.ObjectId;
    }>([
      { $match: { status: 'active' } },
      { $sort: { verified: -1, createdAt: 1 } },
      {
        $group: {
          _id: '$institutionId',
          count: { $sum: 1 },
          firstId: { $first: '$_id' },
        },
      },
    ]),
  ]);

  const countMap = new Map<string, { count: number; firstId: string }>();
  for (const row of fellowshipAgg) {
    if (row._id && row.firstId) {
      countMap.set(String(row._id), { count: row.count, firstId: String(row.firstId) });
    }
  }

  return {
    items: buildPublicInstitutionsIndex(rows, countMap),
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
    filter.$or = buildInstitutionSearchOr(params.q);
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
    abbreviation: input.abbreviation ?? null,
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
  if (patch.abbreviation !== undefined) inst.abbreviation = patch.abbreviation;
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
      $or: buildInstitutionSearchOr(params.q),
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
    .populate('institutionId', 'name slug abbreviation type verified')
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
    fellowship.set('meetingInfo', {
      ...(fellowship.meetingInfo ?? {}),
      ...patch.meetingInfo,
    });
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

export async function getPublicFellowshipById(id: string) {
  if (!mongoose.isValidObjectId(id)) {
    return null;
  }

  const doc = await FellowshipModel.findOne({ _id: id, status: 'active' })
    .select('-adminContacts')
    .populate('stateId', 'name slug code zone')
    .populate('institutionId', 'name slug abbreviation type verified')
    .lean();

  if (!doc) {
    return null;
  }

  return toPublicFellowshipDto(doc as unknown as Record<string, unknown>);
}

export async function createConnectionRequest(input: ConnectionRequestInput) {
  if (!mongoose.isValidObjectId(input.fellowshipId)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid fellowshipId');
  }

  const fellowship = await FellowshipModel.findOne({
    _id: input.fellowshipId,
    status: 'active',
  })
    .select('_id stateId')
    .lean();

  if (!fellowship) {
    throw new AppError(404, 'FELLOWSHIP_NOT_FOUND', 'Target fellowship was not found or is inactive');
  }

  const created = await ConnectionRequestModel.create({
    fellowshipId: fellowship._id,
    stateId: fellowship.stateId,
    studentName: input.studentName,
    contact: input.contact,
    message: input.message?.trim() || null,
    status: 'new',
    expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
  });

  return {
    id: String(created._id),
    status: created.status,
    expiresAt: created.expiresAt.toISOString(),
  };
}

export async function listAdminConnectionRequests(params: { status?: string; limit?: number }) {
  const filter: Record<string, unknown> = {};
  if (params.status && ['new', 'contacted', 'resolved'].includes(params.status)) {
    filter.status = params.status;
  }
  const limit = Math.min(100, Math.max(1, params.limit ?? 50));

  const items = await ConnectionRequestModel.find(filter)
    .populate({
      path: 'fellowshipId',
      select: 'campusName slug institutionId',
      populate: { path: 'institutionId', select: 'name slug' },
    })
    .populate('stateId', 'name slug code')
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  return { items };
}

export async function updateConnectionRequestStatus(
  id: string,
  status: 'new' | 'contacted' | 'resolved',
  audit: AuditActorCtx,
) {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid connection request id');
  }

  const updated = await ConnectionRequestModel.findByIdAndUpdate(
    id,
    { $set: { status } },
    { new: true },
  ).lean();

  if (!updated) {
    throw new AppError(404, 'REQUEST_NOT_FOUND', 'Connection request not found');
  }

  await recordAudit({
    actorId: audit.actorId,
    actorEmail: audit.actorEmail,
    action: 'connection_request.updated',
    entity: 'connection_request',
    entityId: id,
    diff: { status },
    requestId: audit.requestId,
    ip: audit.ip,
  });

  return updated;
}

export async function createFellowshipSubmission(input: FellowshipSubmissionInput) {
  let stateDoc = null;
  if (mongoose.isValidObjectId(input.stateId)) {
    stateDoc = await StateModel.findById(input.stateId).lean();
  }
  if (!stateDoc) {
    stateDoc = await StateModel.findOne({ slug: input.stateId.trim().toLowerCase() }).lean();
  }
  if (!stateDoc) {
    // Auto-seed states if directory states haven't been initialized yet
    await seedNigerianStates();
    stateDoc = await StateModel.findOne({ slug: input.stateId.trim().toLowerCase() }).lean();
  }
  if (!stateDoc) {
    throw new AppError(404, 'STATE_NOT_FOUND', 'Selected state could not be found');
  }

  const created = await FellowshipSubmissionModel.create({
    stateId: stateDoc._id,
    institutionName: input.institutionName,
    institutionType: input.institutionType,
    campusName: input.campusName?.trim() || null,
    meetingSummary: input.meetingSummary?.trim() || null,
    contactName: input.contactName,
    contactChannel: input.contactChannel,
    status: 'pending',
  });

  return {
    id: String(created._id),
    status: created.status,
  };
}

export async function listAdminFellowshipSubmissions(params: { status?: string; limit?: number }) {
  const filter: Record<string, unknown> = {};
  if (params.status && ['pending', 'approved', 'rejected'].includes(params.status)) {
    filter.status = params.status;
  }
  const limit = Math.min(100, Math.max(1, params.limit ?? 50));

  const items = await FellowshipSubmissionModel.find(filter)
    .populate('stateId', 'name slug code')
    .sort({ createdAt: -1 })
    .limit(limit)
    .lean();

  return { items };
}

export async function approveFellowshipSubmission(
  id: string,
  options: { verify?: boolean; reviewNote?: string },
  audit: AuditActorCtx,
) {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid submission id');
  }

  const submission = await FellowshipSubmissionModel.findById(id);
  if (!submission) {
    throw new AppError(404, 'SUBMISSION_NOT_FOUND', 'Campus submission not found');
  }
  if (submission.status === 'approved' && submission.createdFellowshipId) {
    throw new AppError(409, 'ALREADY_APPROVED', 'This campus submission has already been approved');
  }

  const instSlug = slugifyText(submission.institutionName) || 'campus-institution';
  let institution = await InstitutionModel.findOne({
    stateId: submission.stateId,
    slug: instSlug,
  });

  if (!institution) {
    institution = await InstitutionModel.create({
      name: submission.institutionName,
      slug: instSlug,
      stateId: submission.stateId,
      type: submission.institutionType,
      verified: Boolean(options.verify),
    });
  }

  const baseCampusSlug = slugifyText(submission.campusName || 'main-campus') || 'main-campus';
  let campusSlug = baseCampusSlug;
  let suffix = 2;
  while (await FellowshipModel.exists({ institutionId: institution._id, slug: campusSlug })) {
    campusSlug = `${baseCampusSlug}-${suffix++}`;
  }

  const isUrl = /^https?:\/\//i.test(submission.contactChannel);
  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(submission.contactChannel);

  const fellowship = await FellowshipModel.create({
    institutionId: institution._id,
    stateId: submission.stateId,
    slug: campusSlug,
    campusName: submission.campusName ?? null,
    about: submission.meetingSummary ? `Submitted details: ${submission.meetingSummary}` : null,
    meetingInfo: {
      notes: submission.meetingSummary ?? null,
    },
    publicChannels: {
      whatsappUrl: isUrl ? submission.contactChannel : null,
      email: isEmail ? submission.contactChannel.toLowerCase() : null,
      phone: !isUrl && !isEmail ? submission.contactChannel : null,
    },
    adminContacts: [
      {
        name: submission.contactName,
        role: 'Campus Submitter',
        phone: !isUrl && !isEmail ? submission.contactChannel : null,
        email: isEmail ? submission.contactChannel.toLowerCase() : null,
      },
    ],
    verified: Boolean(options.verify),
    status: 'active',
  });

  submission.status = 'approved';
  submission.reviewNote = options.reviewNote?.trim() || null;
  submission.reviewedBy = audit.actorEmail;
  submission.reviewedAt = new Date();
  submission.createdFellowshipId = fellowship._id;
  await submission.save();

  await recordAudit({
    actorId: audit.actorId,
    actorEmail: audit.actorEmail,
    action: 'fellowship_submission.approved',
    entity: 'fellowship_submission',
    entityId: String(submission._id),
    diff: {
      institutionId: String(institution._id),
      fellowshipId: String(fellowship._id),
      verified: Boolean(options.verify),
    },
    requestId: audit.requestId,
    ip: audit.ip,
  });

  return {
    submission: submission.toObject(),
    fellowship: fellowship.toObject(),
    institution: institution.toObject(),
  };
}

export async function rejectFellowshipSubmission(
  id: string,
  reviewNote: string | undefined,
  audit: AuditActorCtx,
) {
  if (!mongoose.isValidObjectId(id)) {
    throw new AppError(400, 'INVALID_ID', 'Invalid submission id');
  }

  const submission = await FellowshipSubmissionModel.findById(id);
  if (!submission) {
    throw new AppError(404, 'SUBMISSION_NOT_FOUND', 'Campus submission not found');
  }

  submission.status = 'rejected';
  submission.reviewNote = reviewNote?.trim() || 'Could not be verified at this time';
  submission.reviewedBy = audit.actorEmail;
  submission.reviewedAt = new Date();
  await submission.save();

  await recordAudit({
    actorId: audit.actorId,
    actorEmail: audit.actorEmail,
    action: 'fellowship_submission.rejected',
    entity: 'fellowship_submission',
    entityId: String(submission._id),
    diff: { reviewNote: submission.reviewNote },
    requestId: audit.requestId,
    ip: audit.ip,
  });

  return { submission: submission.toObject() };
}
