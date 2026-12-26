import { revalidatePath, revalidateTag } from 'next/cache';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';

const RevalidateBodySchema = z.object({
  tags: z
    .array(
      z
        .string()
        .regex(/^(cms-settings|cms-hero|public-events|public-orgs|public-media|cms-page-[a-z0-9-]+)$/),
    )
    .min(1)
    .max(10),
  paths: z
    .array(z.string().regex(/^\/[a-z0-9/-]*$/))
    .max(10)
    .optional(),
});

export async function POST(request: NextRequest) {
  const apiOrigin = (process.env.API_INTERNAL_URL ?? 'http://127.0.0.1:4000').replace(/\/$/, '');
  const cookieHeader = request.headers.get('cookie') ?? '';

  // Verify caller holds a valid authenticated admin session via Express API
  const authCheck = await fetch(`${apiOrigin}/api/v1/auth/me`, {
    headers: { cookie: cookieHeader },
    cache: 'no-store',
  }).catch(() => null);

  if (!authCheck || !authCheck.ok) {
    return NextResponse.json({ code: 'UNAUTHORIZED', message: 'Admin session required' }, { status: 401 });
  }

  const rawBody = await request.json().catch(() => null);
  const parsed = RevalidateBodySchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ code: 'VALIDATION_ERROR', message: 'Invalid revalidation payload' }, { status: 400 });
  }

  for (const tag of parsed.data.tags) {
    revalidateTag(tag, 'max');
  }
  for (const p of parsed.data.paths ?? []) {
    revalidatePath(p);
  }

  return NextResponse.json({ revalidated: true, tags: parsed.data.tags });
}
