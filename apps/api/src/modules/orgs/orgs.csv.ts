import { parse } from 'csv-parse/sync';
import { InstitutionTypes } from '@naffs/shared';
import { recordAudit } from '../audit/audit.service.js';
import type { AuditActorCtx } from '../users/user.service.js';
import { FellowshipModel, InstitutionModel, StateModel } from './orgs.model.js';
import { seedNigerianStates, slugifyText } from './orgs.service.js';

export interface CsvImportSummary {
  processedRows: number;
  createdInstitutions: number;
  createdFellowships: number;
  updatedFellowships: number;
  errors: Array<{ row: number; reason: string }>;
}

type CsvRow = Record<string, string | undefined>;

export async function importOrgsFromCsv(
  csvText: string,
  audit?: AuditActorCtx,
): Promise<CsvImportSummary> {
  await seedNigerianStates();

  const records = parse(csvText, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
    bom: true,
  }) as CsvRow[];

  const states = await StateModel.find().lean();
  const stateBySlug = new Map(states.map((s) => [s.slug, s]));
  const stateByName = new Map(states.map((s) => [s.name.toLowerCase(), s]));

  const summary: CsvImportSummary = {
    processedRows: records.length,
    createdInstitutions: 0,
    createdFellowships: 0,
    updatedFellowships: 0,
    errors: [],
  };

  for (let idx = 0; idx < records.length; idx++) {
    const row = records[idx]!;
    const rowNum = idx + 2; // 1-based header + 1

    const stateKey = (row.stateSlug || row.state || '').trim();
    const institutionName = (row.institutionName || row.institution || '').trim();
    if (!stateKey || !institutionName) {
      summary.errors.push({ row: rowNum, reason: 'Missing state or institutionName' });
      continue;
    }

    const state =
      stateBySlug.get(slugifyText(stateKey)) ?? stateByName.get(stateKey.toLowerCase());
    if (!state) {
      summary.errors.push({ row: rowNum, reason: `Unknown state "${stateKey}"` });
      continue;
    }

    const rawType = (row.institutionType || 'university').trim().toLowerCase();
    const institutionType = (InstitutionTypes as readonly string[]).includes(rawType)
      ? (rawType as (typeof InstitutionTypes)[number])
      : 'other';

    const institutionSlug = slugifyText(row.institutionSlug || institutionName);
    if (!institutionSlug) {
      summary.errors.push({ row: rowNum, reason: 'Could not derive valid institutionSlug' });
      continue;
    }

    const verifiedFlag = ['true', '1', 'yes'].includes((row.verified || '').trim().toLowerCase());

    let institution = await InstitutionModel.findOne({
      stateId: state._id,
      slug: institutionSlug,
    });
    if (!institution) {
      institution = await InstitutionModel.create({
        name: institutionName,
        slug: institutionSlug,
        stateId: state._id,
        type: institutionType,
        verified: verifiedFlag,
      });
      summary.createdInstitutions += 1;
    }

    const campusName = (row.campusName || '').trim() || null;
    const fellowshipSlug =
      slugifyText(row.fellowshipSlug || campusName || 'main-campus') || 'main-campus';

    const existingFellowship = await FellowshipModel.findOne({
      institutionId: institution._id,
      slug: fellowshipSlug,
    });

    const fellowshipData = {
      institutionId: institution._id,
      stateId: state._id,
      slug: fellowshipSlug,
      campusName,
      meetingInfo: {
        days: (row.days || '').trim() || null,
        time: (row.time || '').trim() || null,
        venue: (row.venue || '').trim() || null,
      },
      publicChannels: {
        whatsappUrl: (row.whatsappUrl || '').trim() || null,
        phone: (row.phone || '').trim() || null,
        email: (row.email || '').trim().toLowerCase() || null,
      },
      verified: verifiedFlag,
      status: 'active' as const,
    };

    if (!existingFellowship) {
      await FellowshipModel.create(fellowshipData);
      summary.createdFellowships += 1;
    } else {
      await FellowshipModel.updateOne({ _id: existingFellowship._id }, { $set: fellowshipData });
      summary.updatedFellowships += 1;
    }
  }

  if (audit) {
    await recordAudit({
      actorId: audit.actorId,
      actorEmail: audit.actorEmail,
      action: 'orgs.csv_imported',
      entity: 'fellowship',
      entityId: 'bulk-csv',
      diff: summary,
      requestId: audit.requestId,
      ip: audit.ip,
    });
  }

  return summary;
}
