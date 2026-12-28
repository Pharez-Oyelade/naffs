import { Router, type IRouter } from 'express';
import { hasPermission } from '@naffs/shared';
import { requireAuth } from '../../middleware/auth.js';
import { AuditLogModel } from '../audit/audit.model.js';
import { EventModel, RegistrationModel } from '../events/events.model.js';
import { GalleryAlbumModel, GalleryPhotoModel, SermonModel } from '../media/media.model.js';
import {
  ConnectionRequestModel,
  FellowshipModel,
  FellowshipSubmissionModel,
} from '../orgs/orgs.model.js';

export function createAdminOverviewRouter(): IRouter {
  const router = Router();
  router.use(requireAuth);

  router.get('/', async (req, res) => {
    const roles = req.authUser!.roles;

    const canReadOrgs = hasPermission(roles, 'orgs:read');
    const canReadEvents =
      hasPermission(roles, 'events:read') || hasPermission(roles, 'registrations:read');
    const canVerifyPayments = hasPermission(roles, 'payments:verify_manual');
    const canReadMedia = hasPermission(roles, 'media:read');
    const canReadAudit = hasPermission(roles, 'audit:read');

    const [orgsSummary, eventsSummary, mediaSummary, recentActivity] = await Promise.all([
      canReadOrgs
        ? Promise.all([
            FellowshipModel.countDocuments({ status: 'active' }),
            FellowshipModel.countDocuments({ status: 'active', verified: true }),
            FellowshipModel.distinct('stateId', { status: 'active' }),
            FellowshipSubmissionModel.countDocuments({ status: 'pending' }),
            ConnectionRequestModel.countDocuments({ status: 'new' }),
          ]).then(
            ([
              activeFellowships,
              verifiedFellowships,
              coveredStateIds,
              pendingSubmissions,
              newConnectionRequests,
            ]) => ({
              activeFellowships,
              verifiedFellowships,
              coveredStates: coveredStateIds.length,
              pendingSubmissions,
              newConnectionRequests,
            }),
          )
        : Promise.resolve(null),

      canReadEvents
        ? Promise.all([
            EventModel.countDocuments({ status: { $ne: 'archived' } }),
            EventModel.countDocuments({ status: 'published', registrationOpen: true }),
            RegistrationModel.countDocuments({ status: 'confirmed' }),
            canVerifyPayments
              ? RegistrationModel.countDocuments({ status: 'awaiting_verification' })
              : Promise.resolve(0),
          ]).then(([totalEvents, openEvents, confirmedRegistrations, pendingManualTransfers]) => ({
            totalEvents,
            openEvents,
            confirmedRegistrations,
            pendingManualTransfers,
          }))
        : Promise.resolve(null),

      canReadMedia
        ? Promise.all([
            SermonModel.countDocuments({ status: 'published' }),
            SermonModel.countDocuments({ status: 'draft' }),
            GalleryAlbumModel.countDocuments({ status: 'published' }),
            GalleryPhotoModel.countDocuments(),
            SermonModel.aggregate<{ totalPlays: number; totalDownloads: number }>([
              {
                $group: {
                  _id: null,
                  totalPlays: { $sum: '$playCount' },
                  totalDownloads: { $sum: '$downloadCount' },
                },
              },
            ]),
          ]).then(([publishedSermons, draftSermons, publishedAlbums, totalPhotos, agg]) => ({
            publishedSermons,
            draftSermons,
            publishedAlbums,
            totalPhotos,
            totalPlays: agg[0]?.totalPlays ?? 0,
            totalDownloads: agg[0]?.totalDownloads ?? 0,
          }))
        : Promise.resolve(null),

      canReadAudit
        ? AuditLogModel.find({})
            .sort({ at: -1 })
            .limit(8)
            .lean()
            .then((rows) =>
              rows.map((r) => ({
                id: String(r._id),
                actorEmail: r.actorEmail ?? 'system',
                action: r.action,
                entity: r.entity,
                entityId: r.entityId,
                at: r.at instanceof Date ? r.at.toISOString() : String(r.at),
              })),
            )
        : Promise.resolve([]),
    ]);

    const pendingTotal =
      (orgsSummary?.pendingSubmissions ?? 0) +
      (orgsSummary?.newConnectionRequests ?? 0) +
      (eventsSummary?.pendingManualTransfers ?? 0);

    res.status(200).json({
      orgs: orgsSummary,
      events: eventsSummary,
      media: mediaSummary,
      pendingTotal,
      recentActivity,
      generatedAt: new Date().toISOString(),
    });
  });

  return router;
}
