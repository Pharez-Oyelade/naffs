'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import type { CtaLink, SiteSettingsInput } from '@naffs/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ApiClientError, apiFetch } from '@/lib/api';

interface SiteSettingsFormProps {
  initial: SiteSettingsInput;
  canWrite: boolean;
  onFeedback: (fb: { tone: 'success' | 'error'; text: string }) => void;
  onRevalidate: (tags: string[], paths: string[]) => Promise<void>;
}

function LinkListEditor({
  legend,
  helperText,
  links,
  maxLinks,
  disabled,
  onChange,
}: {
  legend: string;
  helperText: string;
  links: CtaLink[];
  maxLinks: number;
  disabled: boolean;
  onChange: (next: CtaLink[]) => void;
}) {
  const baseId = useId();

  function updateLink(index: number, patch: Partial<CtaLink>) {
    onChange(links.map((item, idx) => (idx === index ? { ...item, ...patch } : item)));
  }

  function moveLink(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= links.length) return;
    const copy = [...links];
    const [moved] = copy.splice(index, 1);
    if (!moved) return;
    copy.splice(target, 0, moved);
    onChange(copy);
  }

  return (
    <fieldset className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)]/70 p-4">
      <legend className="px-1 text-sm font-bold text-[var(--brand-navy)]">
        {legend} ({links.length}/{maxLinks})
      </legend>
      <p className="text-xs text-[var(--text-secondary)]">{helperText}</p>

      {links.length === 0 ? (
        <p className="rounded-lg border border-dashed border-[var(--border-subtle)] bg-white p-4 text-center text-xs text-[var(--text-secondary)]">
          No links configured yet.
        </p>
      ) : (
        <ol className="space-y-2.5">
          {links.map((link, idx) => (
            <li
              key={`${baseId}-link-${idx}`}
              className="grid gap-2.5 rounded-lg border border-[var(--border-subtle)] bg-white p-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
            >
              <div>
                <Label htmlFor={`${baseId}-lbl-${idx}`}>
                  Label <span aria-hidden="true">*</span>
                </Label>
                <Input
                  id={`${baseId}-lbl-${idx}`}
                  required
                  maxLength={60}
                  disabled={disabled}
                  value={link.label}
                  onChange={(e) => updateLink(idx, { label: e.target.value })}
                  placeholder="e.g., Leadership"
                  className="mt-1 min-h-11 text-sm user-invalid:border-red-700"
                />
              </div>

              <div>
                <Label htmlFor={`${baseId}-href-${idx}`}>
                  Path or URL <span aria-hidden="true">*</span>
                </Label>
                <Input
                  id={`${baseId}-href-${idx}`}
                  required
                  maxLength={500}
                  disabled={disabled}
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  value={link.href}
                  onChange={(e) => updateLink(idx, { href: e.target.value })}
                  placeholder="/leadership"
                  className="mt-1 min-h-11 text-sm user-invalid:border-red-700"
                />
              </div>

              {!disabled ? (
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={idx === 0}
                    className="min-h-11 px-2"
                    aria-label={`Move ${legend} item ${idx + 1} up`}
                    onClick={() => moveLink(idx, -1)}
                  >
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    disabled={idx === links.length - 1}
                    className="min-h-11 px-2"
                    aria-label={`Move ${legend} item ${idx + 1} down`}
                    onClick={() => moveLink(idx, 1)}
                  >
                    <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    className="min-h-11 px-2 text-red-800 hover:bg-red-50"
                    aria-label={`Remove ${legend} item ${idx + 1}`}
                    onClick={() => onChange(links.filter((_, i) => i !== idx))}
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                </div>
              ) : null}
            </li>
          ))}
        </ol>
      )}

      {!disabled && links.length < maxLinks ? (
        <Button
          type="button"
          variant="secondary"
          className="min-h-10 px-3 text-xs"
          onClick={() => onChange([...links, { label: '', href: '/' }])}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add Link
        </Button>
      ) : null}
    </fieldset>
  );
}

export function SiteSettingsForm({
  initial,
  canWrite,
  onFeedback,
  onRevalidate,
}: SiteSettingsFormProps) {
  const queryClient = useQueryClient();
  const baseId = useId();

  const [organizationName, setOrganizationName] = useState(initial.organizationName);
  const [shortName, setShortName] = useState(initial.shortName);
  const [tagline, setTagline] = useState(initial.tagline ?? '');
  const [contactEmail, setContactEmail] = useState(initial.contactEmail ?? '');
  const [contactPhone, setContactPhone] = useState(initial.contactPhone ?? '');
  const [navLinks, setNavLinks] = useState<CtaLink[]>(initial.navLinks ?? []);
  const [footerLinks, setFooterLinks] = useState<CtaLink[]>(initial.footerLinks ?? []);
  const [socials, setSocials] = useState({
    instagram: initial.socials?.instagram ?? '',
    youtube: initial.socials?.youtube ?? '',
    facebook: initial.socials?.facebook ?? '',
    x: initial.socials?.x ?? '',
    telegram: initial.socials?.telegram ?? '',
  });

  const saveMutation = useMutation({
    mutationFn: () => {
      const cleanedNav = navLinks
        .map((l) => ({ label: l.label.trim(), href: l.href.trim() }))
        .filter((l) => l.label && l.href);
      const cleanedFooter = footerLinks
        .map((l) => ({ label: l.label.trim(), href: l.href.trim() }))
        .filter((l) => l.label && l.href);

      return apiFetch('/admin/cms/settings', {
        method: 'PUT',
        body: JSON.stringify({
          organizationName: organizationName.trim(),
          shortName: shortName.trim(),
          tagline: tagline.trim() || undefined,
          contactEmail: contactEmail.trim() || undefined,
          contactPhone: contactPhone.trim() || undefined,
          navLinks: cleanedNav,
          footerLinks: cleanedFooter,
          socials: {
            instagram: socials.instagram.trim() || undefined,
            youtube: socials.youtube.trim() || undefined,
            facebook: socials.facebook.trim() || undefined,
            x: socials.x.trim() || undefined,
            telegram: socials.telegram.trim() || undefined,
          },
        }),
      });
    },
    onSuccess: async () => {
      await onRevalidate(['cms-settings'], ['/', '/about', '/leadership']);
      void queryClient.invalidateQueries({ queryKey: ['admin', 'cms', 'settings'] });
      onFeedback({ tone: 'success', text: 'Site settings saved and public cache refreshed.' });
    },
    onError: (err) => {
      onFeedback({
        tone: 'error',
        text: err instanceof ApiClientError ? err.message : 'Could not save site settings.',
      });
    },
  });

  function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!e.currentTarget.checkValidity()) {
      const firstInvalid = e.currentTarget.querySelector<HTMLElement>(':invalid');
      firstInvalid?.focus();
      e.currentTarget.reportValidity();
      return;
    }
    saveMutation.mutate();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6" aria-label="Global site settings form">
      <fieldset className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)]/50 p-4">
        <legend className="px-1 text-sm font-bold text-[var(--brand-navy)]">
          Organization Identity &amp; Contact
        </legend>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor={`${baseId}-org`}>
              Organization Name <span aria-hidden="true">*</span>
            </Label>
            <Input
              id={`${baseId}-org`}
              required
              minLength={2}
              maxLength={140}
              disabled={!canWrite}
              value={organizationName}
              onChange={(e) => setOrganizationName(e.target.value)}
              className="mt-1 user-invalid:border-red-700"
            />
          </div>
          <div>
            <Label htmlFor={`${baseId}-short`}>
              Short Name <span aria-hidden="true">*</span>
            </Label>
            <Input
              id={`${baseId}-short`}
              required
              minLength={2}
              maxLength={30}
              disabled={!canWrite}
              value={shortName}
              onChange={(e) => setShortName(e.target.value)}
              className="mt-1 user-invalid:border-red-700"
            />
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor={`${baseId}-tag`}>Tagline</Label>
            <Input
              id={`${baseId}-tag`}
              maxLength={180}
              disabled={!canWrite}
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              className="mt-1"
            />
          </div>
          <div>
            <Label htmlFor={`${baseId}-email`}>Official Contact Email</Label>
            <Input
              id={`${baseId}-email`}
              type="email"
              autoComplete="email"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              disabled={!canWrite}
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              placeholder="info@naffs.org"
              className="mt-1 user-invalid:border-red-700"
            />
          </div>
          <div>
            <Label htmlFor={`${baseId}-phone`}>Official Contact Phone</Label>
            <Input
              id={`${baseId}-phone`}
              type="tel"
              autoComplete="tel"
              maxLength={30}
              disabled={!canWrite}
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="+234 800 000 0000"
              className="mt-1"
            />
          </div>
        </div>
      </fieldset>

      <LinkListEditor
        legend="Header Navigation Links"
        helperText="Links shown in the main top navigation bar across the public website."
        links={navLinks}
        maxLinks={10}
        disabled={!canWrite}
        onChange={setNavLinks}
      />

      <LinkListEditor
        legend="Footer Links"
        helperText="Quick links displayed in the site footer."
        links={footerLinks}
        maxLinks={20}
        disabled={!canWrite}
        onChange={setFooterLinks}
      />

      <fieldset className="space-y-4 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-ivory)]/50 p-4">
        <legend className="px-1 text-sm font-bold text-[var(--brand-navy)]">
          Social Media Profiles (optional)
        </legend>
        <p className="text-xs text-[var(--text-secondary)]">
          Enter full URLs starting with <code>https://</code>, or leave blank to hide a platform.
        </p>

        <div className="grid gap-4 sm:grid-cols-2">
          {(
            [
              { key: 'instagram', label: 'Instagram URL', placeholder: 'https://instagram.com/…' },
              { key: 'youtube', label: 'YouTube URL', placeholder: 'https://youtube.com/@…' },
              { key: 'facebook', label: 'Facebook URL', placeholder: 'https://facebook.com/…' },
              { key: 'x', label: 'X (Twitter) URL', placeholder: 'https://x.com/…' },
              { key: 'telegram', label: 'Telegram URL', placeholder: 'https://t.me/…' },
            ] as const
          ).map((item) => (
            <div key={item.key}>
              <Label htmlFor={`${baseId}-soc-${item.key}`}>{item.label}</Label>
              <Input
                id={`${baseId}-soc-${item.key}`}
                type="url"
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                disabled={!canWrite}
                value={socials[item.key]}
                onChange={(e) =>
                  setSocials((prev) => ({ ...prev, [item.key]: e.target.value }))
                }
                placeholder={item.placeholder}
                className="mt-1 min-h-11 text-sm user-invalid:border-red-700"
              />
            </div>
          ))}
        </div>
      </fieldset>

      {canWrite ? (
        <div className="flex justify-end border-t border-[var(--border-subtle)] pt-4">
          <Button type="submit" disabled={saveMutation.isPending}>
            {saveMutation.isPending ? 'Saving Settings…' : 'Save Site Settings'}
          </Button>
        </div>
      ) : null}
    </form>
  );
}
