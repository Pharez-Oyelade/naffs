'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { useForm } from 'react-hook-form';
import { AcceptInviteInputSchema, type AcceptInviteInput } from '@naffs/shared';
import { Button } from '@/components/ui/button';
import { Card, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiClientError, apiFetch } from '@/lib/api';

function AcceptInviteForm() {
  const searchParams = useSearchParams();
  const initialToken = searchParams.get('token') ?? '';
  const [done, setDone] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<AcceptInviteInput>({
    resolver: zodResolver(AcceptInviteInputSchema),
    mode: 'onBlur',
    defaultValues: { token: initialToken, password: '' },
  });

  async function onSubmit(values: AcceptInviteInput) {
    setServerError(null);
    try {
      await apiFetch('/auth/accept-invite', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setDone(true);
    } catch (err) {
      setServerError(err instanceof ApiClientError ? err.message : 'Could not accept invitation.');
    }
  }

  if (done) {
    return (
      <Card>
        <h1 tabIndex={-1} className="text-2xl font-bold text-[var(--brand-navy)]">
          Account Activated
        </h1>
        <CardDescription>Your password has been saved. You can now sign in.</CardDescription>
        <Link
          href="/admin/login"
          className="mt-6 inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-[var(--brand-navy)] px-5 py-2.5 text-sm font-semibold text-white"
        >
          Go to Sign in
        </Link>
      </Card>
    );
  }

  return (
    <Card>
      <h1 tabIndex={-1} className="text-2xl font-bold text-[var(--brand-navy)]">
        Accept Admin Invitation
      </h1>
      <CardDescription>Choose a strong password (at least 10 characters) to activate your account.</CardDescription>

      {serverError ? (
        <div role="alert" className="mt-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {serverError}
        </div>
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-5">
        <div>
          <Label htmlFor="invite-token">Invite token</Label>
          <Input
            id="invite-token"
            type="text"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            aria-invalid={Boolean(errors.token)}
            aria-describedby={errors.token ? 'invite-token-error' : undefined}
            className="mt-1.5"
            {...register('token')}
          />
          {errors.token ? (
            <p id="invite-token-error" className="mt-1.5 text-sm text-red-800">
              {errors.token.message}
            </p>
          ) : null}
        </div>

        <div>
          <Label htmlFor="invite-password">New password</Label>
          <p id="invite-password-help" className="mt-1 text-xs text-[var(--text-secondary)]">
            Minimum 10 characters.
          </p>
          <Input
            id="invite-password"
            type="password"
            autoComplete="new-password"
            aria-invalid={Boolean(errors.password)}
            aria-describedby={
              errors.password ? 'invite-password-help invite-password-error' : 'invite-password-help'
            }
            className="mt-1.5"
            {...register('password')}
          />
          {errors.password ? (
            <p id="invite-password-error" className="mt-1.5 text-sm text-red-800">
              {errors.password.message}
            </p>
          ) : null}
        </div>

        <Button type="submit" disabled={isSubmitting} className="w-full">
          {isSubmitting ? 'Activating…' : 'Activate Account'}
        </Button>
      </form>
    </Card>
  );
}

export default function AcceptInvitePage() {
  return (
    <Suspense fallback={<Card>Loading invitation form…</Card>}>
      <AcceptInviteForm />
    </Suspense>
  );
}
