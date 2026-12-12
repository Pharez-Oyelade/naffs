import { Router, type IRouter, type Request } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import {
  CreateIndividualRegistrationInputSchema,
  EventInputSchema,
  ToggleEventRegistrationSchema,
  UpdateEventInputSchema,
  VerifyPaymentInputSchema,
} from '@naffs/shared';
import type { AppEnv } from '../../config/env.js';
import { requireAuth } from '../../middleware/auth.js';
import { requirePermission } from '../../middleware/rbac.js';
import { validateRequest } from '../../middleware/validate.js';
import type { Ed25519Signer } from '../../services/crypto/ed25519.js';
import type { IEmailProvider } from '../../services/email/email.provider.js';
import { buildAuditContext } from '../audit/audit.service.js';
import {
  approveManualTransferPayment,
  createAdminEvent,
  createIndividualRegistration,
  exportEventRegistrationsCsv,
  getPublicActivePopupEvent,
  getPublicEventBySlug,
  getPublicTicketPass,
  getPublicTicketPdfBuffer,
  handlePaystackWebhook,
  listAdminEventRegistrations,
  listAdminEvents,
  listPublicEvents,
  lookupPublicTicket,
  rejectManualTransferPayment,
  toggleEventRegistration,
  updateAdminEvent,
  verifyPaystackPayment,
} from './events.service.js';

interface EventsRouterDeps {
  env: AppEnv;
  signer: Ed25519Signer;
  emailProvider: IEmailProvider;
}

const RejectPaymentBodySchema = z.object({
  reason: z.string().trim().max(300).optional(),
});

const TicketLookupBodySchema = z.object({
  email: z.string().trim().email(),
  code: z
    .string()
    .trim()
    .max(60)
    .optional()
    .transform((val) => (val && val.length > 0 ? val : undefined))
    .refine((val) => val === undefined || val.length >= 3, {
      message: 'Registration code or Ticket ID must be at least 3 characters when provided.',
    }),
});

export function createPublicEventsRouter(deps: EventsRouterDeps): IRouter {
  const router = Router();

  const registerLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 25,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      code: 'RATE_LIMITED',
      message: 'Too many registration attempts. Please wait a few minutes and try again.',
    },
  });

  router.get('/events', async (_req, res) => {
    const items = await listPublicEvents();
    res.status(200).json({ items });
  });

  router.get('/events/active-popup', async (_req, res) => {
    const event = await getPublicActivePopupEvent();
    res.status(200).json({ event });
  });

  router.get('/events/:slug', async (req, res) => {
    const event = await getPublicEventBySlug(String(req.params.slug));
    if (!event) {
      res.status(404).json({ code: 'EVENT_NOT_FOUND', message: 'Event not found' });
      return;
    }
    res.status(200).json({ event });
  });

  router.post(
    '/events/:slug/register',
    registerLimiter,
    validateRequest({ body: CreateIndividualRegistrationInputSchema }),
    async (req, res) => {
      const body = req.validated?.body as ReturnType<
        typeof CreateIndividualRegistrationInputSchema.parse
      >;
      const result = await createIndividualRegistration(String(req.params.slug), body, deps);
      res.status(201).json(result);
    },
  );

  router.post(
    '/events/payments/verify',
    validateRequest({ body: VerifyPaymentInputSchema }),
    async (req, res) => {
      const body = req.validated?.body as ReturnType<typeof VerifyPaymentInputSchema.parse>;
      const result = await verifyPaystackPayment(body.reference, body.simulatedOutcome, deps);
      res.status(200).json(result);
    },
  );

  router.post(
    '/tickets/lookup',
    validateRequest({ body: TicketLookupBodySchema }),
    async (req, res) => {
      const body = req.validated?.body as ReturnType<typeof TicketLookupBodySchema.parse>;
      const result = await lookupPublicTicket(body);
      res.status(200).json(result);
    },
  );

  router.get('/tickets/:ticketNumber', async (req, res) => {
    const result = await getPublicTicketPass(String(req.params.ticketNumber), {
      email: typeof req.query.email === 'string' ? req.query.email : undefined,
      code: typeof req.query.code === 'string' ? req.query.code : undefined,
    });
    res.status(200).json(result);
  });

  router.get('/tickets/:ticketNumber/pdf', async (req, res) => {
    const { filename, buffer } = await getPublicTicketPdfBuffer(String(req.params.ticketNumber), {
      email: typeof req.query.email === 'string' ? req.query.email : undefined,
      code: typeof req.query.code === 'string' ? req.query.code : undefined,
    });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(buffer);
  });

  return router;
}

export function createPaystackWebhookRouter(deps: EventsRouterDeps): IRouter {
  const router = Router();

  router.post('/paystack', async (req: Request, res) => {
    const rawBody = (req as Request & { rawBody?: Buffer }).rawBody;
    const signature = req.header('x-paystack-signature');
    const result = await handlePaystackWebhook(
      rawBody,
      signature,
      (req.body ?? {}) as Record<string, unknown>,
      deps,
    );
    res.status(200).json(result);
  });

  return router;
}

export function createAdminEventsRouter(deps: EventsRouterDeps): IRouter {
  const router = Router();
  router.use(requireAuth);

  router.get('/', requirePermission('events:read'), async (_req, res) => {
    const items = await listAdminEvents();
    res.status(200).json({ items });
  });

  router.post(
    '/',
    requirePermission('events:write'),
    validateRequest({ body: EventInputSchema }),
    async (req, res) => {
      const body = req.validated?.body as ReturnType<typeof EventInputSchema.parse>;
      const event = await createAdminEvent(body, deps.signer.keyId, buildAuditContext(req));
      res.status(201).json({ event });
    },
  );

  router.patch(
    '/:id',
    requirePermission('events:write'),
    validateRequest({ body: UpdateEventInputSchema }),
    async (req, res) => {
      const body = req.validated?.body as ReturnType<typeof UpdateEventInputSchema.parse>;
      const event = await updateAdminEvent(String(req.params.id), body, buildAuditContext(req));
      res.status(200).json({ event });
    },
  );

  router.patch(
    '/:id/registration',
    requirePermission('events:publish'),
    validateRequest({ body: ToggleEventRegistrationSchema }),
    async (req, res) => {
      const body = req.validated?.body as ReturnType<typeof ToggleEventRegistrationSchema.parse>;
      const event = await toggleEventRegistration(
        String(req.params.id),
        body,
        buildAuditContext(req),
      );
      res.status(200).json({ event });
    },
  );

  router.get('/:id/registrations', requirePermission('registrations:read'), async (req, res) => {
    const result = await listAdminEventRegistrations(String(req.params.id), {
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      role: typeof req.query.role === 'string' ? req.query.role : undefined,
      q: typeof req.query.q === 'string' ? req.query.q : undefined,
    });
    res.status(200).json(result);
  });

  router.get(
    '/:id/registrations/export.csv',
    requirePermission('registrations:export'),
    async (req, res) => {
      const csv = await exportEventRegistrationsCsv(
        String(req.params.id),
        buildAuditContext(req),
      );
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="event-${String(req.params.id)}-registrations.csv"`,
      );
      res.status(200).send(csv);
    },
  );

  router.post(
    '/payments/:paymentId/approve',
    requirePermission('payments:verify_manual'),
    async (req, res) => {
      const result = await approveManualTransferPayment(
        String(req.params.paymentId),
        buildAuditContext(req),
        deps,
      );
      res.status(200).json(result);
    },
  );

  router.post(
    '/payments/:paymentId/reject',
    requirePermission('payments:verify_manual'),
    validateRequest({ body: RejectPaymentBodySchema }),
    async (req, res) => {
      const body = req.validated?.body as ReturnType<typeof RejectPaymentBodySchema.parse>;
      const result = await rejectManualTransferPayment(
        String(req.params.paymentId),
        body.reason,
        buildAuditContext(req),
      );
      res.status(200).json(result);
    },
  );

  router.post(
    '/payments/:reference/reverify',
    requirePermission('payments:verify_manual'),
    async (req, res) => {
      const result = await verifyPaystackPayment(String(req.params.reference), undefined, deps);
      res.status(200).json(result);
    },
  );

  return router;
}
