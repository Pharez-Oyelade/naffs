'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { Suspense, useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  PasswordResetConfirmSchema,
  PasswordResetRequestSchema,
  type PasswordResetConfirm,
  type PasswordResetRequest,
} from '@naffs/shared';
import { Button } from '@/components/ui/button';
import { Card, CardDescription } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiClientError, apiFetch } from '@/lib/api';

function ResetPasswordContent() {
  const searchParams = useSearchParams();
  const tokenParam = searchParams.get('token');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);

  const requestForm = useForm<PasswordResetRequest>({
    resolver: zodResolver(PasswordResetRequestSchema),
    mode: 'onBlur',
  });

  const confirmForm = useForm<PasswordResetConfirm>({
    resolver: zodResolver(PasswordResetConfirmSchema),
    mode: 'onBlur',
    defaultValues: { token: tokenParam ?? '', password: '' },
  });

  async function onRequestReset(values: PasswordResetRequest) {
    setServerError(null);
    setStatusMessage(null);
    try {
      await apiFetch('/auth/password-reset/request', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setStatusMessage(
        'If an active admin account exists for that email, reset instructions have been sent.',
      );
    } catch (err) {
      setServerError(err instanceof ApiClientError ? err.message : 'Unable to process request.');
    }
  }

  async function onConfirmReset(values: PasswordResetConfirm) {
    setServerError(null);
    setStatusMessage(null);
    try {
      await apiFetch('/auth/password-reset/confirm', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      setStatusMessage('Password updated successfully. You may now sign in with your new password.');
    } catch (err) {
      setServerError(err instanceof ApiClientError ? err.message : 'Reset token invalid or expired.');
    }
  }

  return (
    <Card>
      <h1 tabIndex={-1} className="text-2xl font-bold text-[var(--brand-navy)]">
        {tokenParam ? 'Set New Password' : 'Reset Admin Password'}
      </h1>
      <CardDescription>
        {tokenParam
          ? 'Enter a new password of at least 10 characters.'
          : 'Request a password reset link for your active admin account.'}
      </CardDescription>

      {statusMessage ? (
        <div role="status" className="mt-4 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm text-emerald-900">
          {statusMessage}
        </div>
      ) : null}

      {serverError ? (
        <div role="alert" className="mt-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-900">
          {serverError}
        </div>
      ) : null}

      {!tokenParam ? (
        <form onSubmit={requestForm.handleSubmit(onRequestReset)} noValidate className="mt-6 space-y-5">
          <div>
            <Label htmlFor="reset-email">Admin email</Label>
            <Input
              id="reset-email"
              type="email"
              autoComplete="email"
              aria-invalid={Boolean(requestForm.formState.errors.email)}
              className="mt-1.5"
              {...requestForm.register('email')}
            />
            {requestForm.formState.errors.email ? (
              <p className="mt-1.5 text-sm text-red-800">
                {requestForm.formState.errors.email.message}
              </p>
            ) : null}
          </div>
          <Button type="submit" disabled={requestForm.formState.isSubmitting} className="w-full">
            Send Reset Link
          </Button>
        </form>
      ) : (
        <form onSubmit={confirmForm.handleSubmit(onConfirmReset)} noValidate className="mt-6 space-y-5">
          <input type="hidden" {...confirmForm.register('token')} />
          <div>
            <Label htmlFor="new-password">New password</Label>
            <Input
              id="new-password"
              type="password"
              autoComplete="new-password"
              aria-invalid={Boolean(confirmForm.formState.errors.password)}
              className="mt-1.5"
              {...confirmForm.register('password')}
            />
            {confirmForm.formState.errors.password ? (
              <p className="mt-1.5 text-sm text-red-800">
                {confirmForm.formState.errors.password.message}
              </p>
            ) : null}
          </div>
          <Button type="submit" disabled={confirmForm.formState.isSubmitting} className="w-full">
            Save New Password
          </Button>
        </form>
      )}

      <div className="mt-5 border-t border-[var(--border-subtle)] pt-4 text-center text-sm">
        <Link href="/admin/login" className="font-semibold text-[var(--brand-navy)] underline">
          Back to Sign in
        </Link>
      </div>
    </Card>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<Card>Loading reset form…</Card>}>
      <ResetPasswordContent />
    </Suspense>
  );
}
