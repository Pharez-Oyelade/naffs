'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { Eye, EyeOff } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { LoginInputSchema, type LoginInput } from '@naffs/shared';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiClientError, apiFetch } from '@/lib/api';

export default function AdminLoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [showPassword, setShowPassword] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(LoginInputSchema),
    mode: 'onBlur',
    reValidateMode: 'onChange',
  });

  async function onSubmit(values: LoginInput) {
    setServerError(null);
    try {
      await apiFetch('/auth/login', {
        method: 'POST',
        body: JSON.stringify(values),
      });
      await queryClient.invalidateQueries({ queryKey: ['auth', 'me'] });
      router.replace('/admin');
    } catch (err) {
      if (err instanceof ApiClientError) {
        setServerError(err.message);
      } else {
        setServerError('Unable to sign in right now. Please try again.');
      }
    }
  }

  return (
    <Card className="rounded-2xl border-[var(--border-subtle)] bg-white p-6 shadow-md sm:p-8">
      <div className="flex flex-col items-center text-center">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-[var(--brand-navy)] p-2.5 shadow-sm ring-2 ring-[var(--brand-amber-bright)]/35">
          <Image
            src="/naffs-logo.png"
            alt=""
            width={162}
            height={193}
            priority
            className="h-9 w-auto object-contain"
          />
        </span>
        <h1 tabIndex={-1} className="mt-4 font-serif text-2xl font-bold text-[var(--brand-navy)]">
          Sign in to NaFFS Admin
        </h1>
        {/* <CardDescription className="mt-1">
          Invite-only operations portal for national, state, and campus administrators.
        </CardDescription> */}
      </div>

      {serverError ? (
        <div
          role="alert"
          className="mt-5 rounded-xl border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-900"
        >
          {serverError}
        </div>
      ) : null}

      <form onSubmit={handleSubmit(onSubmit)} noValidate className="mt-6 space-y-4">
        <div>
          <Label htmlFor="login-email">Email address</Label>
          <Input
            id="login-email"
            type="email"
            autoComplete="username"
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            enterKeyHint="next"
            aria-invalid={Boolean(errors.email)}
            aria-describedby={errors.email ? 'login-email-error' : undefined}
            className="mt-1.5"
            {...register('email')}
          />
          {errors.email ? (
            <p id="login-email-error" className="mt-1.5 text-xs font-medium text-red-800">
              {errors.email.message}
            </p>
          ) : null}
        </div>

        <div>
          <div className="flex items-center justify-between">
            <Label htmlFor="login-password">Password</Label>
            <button
              type="button"
              aria-pressed={showPassword}
              aria-describedby="password-toggle-warning"
              onClick={() => setShowPassword((prev) => !prev)}
              className="inline-flex min-h-8 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-[var(--brand-navy)] hover:bg-[var(--surface-muted)]"
            >
              {showPassword ? (
                <>
                  <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                  Hide
                </>
              ) : (
                <>
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  Show
                </>
              )}
            </button>
          </div>
          <span id="password-toggle-warning" className="visually-hidden">
            Warning: activating show password displays your password on screen.
          </span>
          <Input
            id="login-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            enterKeyHint="done"
            aria-invalid={Boolean(errors.password)}
            aria-describedby={errors.password ? 'login-password-error' : undefined}
            className="mt-1.5"
            {...register('password')}
          />
          {errors.password ? (
            <p id="login-password-error" className="mt-1.5 text-xs font-medium text-red-800">
              {errors.password.message}
            </p>
          ) : null}
        </div>

        <Button type="submit" disabled={isSubmitting} className="mt-2 w-full rounded-xl">
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>

      <div className="mt-6 border-t border-[var(--border-subtle)] pt-4 text-center text-xs">
        <Link
          href="/admin/reset-password"
          className="font-semibold text-[var(--brand-navy)] underline hover:text-[var(--brand-amber)]"
        >
          Forgot your password?
        </Link>
      </div>
      <CardTitle className="sr-only">Admin Authentication Form</CardTitle>
    </Card>
  );
}
