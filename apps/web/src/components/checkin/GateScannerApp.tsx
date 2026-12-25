'use client';

import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  CloudOff,
  CloudUpload,
  Loader2,
  QrCode,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  Wifi,
  WifiOff,
  XCircle,
} from 'lucide-react';
import Link from 'next/link';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import {
  ATTENDEE_ROLE_LABELS,
  hasPermission,
  QR_TOKEN_PREFIX,
  type AttendeeRole,
  type CheckInRosterPayload,
  type CheckInSyncResultItem,
} from '@naffs/shared';
import type { AuthMeUser } from '@/components/admin/AdminShell';
import { QrCameraScanner } from '@/components/checkin/QrCameraScanner';
import { ApiClientError, apiFetch } from '@/lib/api';
import {
  applySyncResultsToQueue,
  clearAllCheckInData,
  getActiveEventId,
  getCachedOfficer,
  getEventRoster,
  getLocalUsedTicket,
  getOrCreateDeviceId,
  listCachedRosters,
  listLocalUsedForEvent,
  listPendingScans,
  listQueuedScans,
  recordLocalCheckIn,
  saveActiveEventId,
  saveCachedOfficer,
  saveEventRoster,
  type CachedOfficerProfile,
  type LocalUsedTicketRecord,
  type QueuedCheckInScan,
} from '@/lib/checkin/checkinStore';
import { verifyQrTokenOffline } from '@/lib/checkin/verifyQrOffline';

interface CheckInEventOption {
  id: string;
  shortCode: string;
  title: string;
  validDateRange: string;
  venue: string;
  totalTickets: number;
  checkedInCount: number;
}

type ScanBannerOutcome =
  | {
      kind: 'valid';
      title: string;
      subtitle: string;
      ticketNumber: string;
      attendeeName: string;
      attendeeRole?: AttendeeRole;
      fellowshipName?: string;
      stateName?: string;
      categoryName?: string;
      walkInOffline?: boolean;
      syncedImmediately?: boolean;
    }
  | {
      kind: 'duplicate';
      title: string;
      subtitle: string;
      ticketNumber: string;
      attendeeName: string;
      previousScannedAt: string;
      previousDeviceId: string;
    }
  | {
      kind: 'invalid';
      title: string;
      subtitle: string;
      ticketNumber?: string;
    };

function subscribeOnlineStatus(cb: () => void) {
  if (typeof window === 'undefined') return () => {};
  window.addEventListener('online', cb);
  window.addEventListener('offline', cb);
  return () => {
    window.removeEventListener('online', cb);
    window.removeEventListener('offline', cb);
  };
}

function getOnlineSnapshot() {
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}

function playFeedbackCue(kind: 'valid' | 'duplicate' | 'invalid') {
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    if (kind === 'valid') navigator.vibrate(80);
    else if (kind === 'duplicate') navigator.vibrate([110, 60, 110]);
    else navigator.vibrate([220, 80, 220]);
  }

  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    const now = ctx.currentTime;
    gain.gain.setValueAtTime(0.14, now);

    if (kind === 'valid') {
      osc.type = 'sine';
      osc.frequency.setValueAtTime(660, now);
      osc.frequency.setValueAtTime(880, now + 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
      osc.start(now);
      osc.stop(now + 0.23);
    } else if (kind === 'duplicate') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(340, now + 0.11);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      osc.start(now);
      osc.stop(now + 0.27);
    } else {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(210, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.start(now);
      osc.stop(now + 0.35);
    }

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 500);
  } catch {
    // Ignore audio context autoplay restrictions
  }
}

function formatShortTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function GateScannerApp() {
  const isOnline = useSyncExternalStore(subscribeOnlineStatus, getOnlineSnapshot, () => true);

  const [booting, setBooting] = useState(true);
  const [officer, setOfficer] = useState<CachedOfficerProfile | null>(null);
  const [authBlocked, setAuthBlocked] = useState<'login' | 'forbidden' | null>(null);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [deviceId, setDeviceId] = useState<string>('gate-local');

  const [eventOptions, setEventOptions] = useState<CheckInEventOption[]>([]);
  const [activeEventId, setActiveEventId] = useState<string>('');
  const [roster, setRoster] = useState<CheckInRosterPayload | null>(null);
  const [localUsedMap, setLocalUsedMap] = useState<Map<string, LocalUsedTicketRecord>>(new Map());
  const [queueItems, setQueueItems] = useState<QueuedCheckInScan[]>([]);

  const [activeTab, setActiveTab] = useState<'scan' | 'lookup' | 'queue'>('scan');
  const [lookupQuery, setLookupQuery] = useState('');
  const [syncingRoster, setSyncingRoster] = useState(false);
  const [syncingQueue, setSyncingQueue] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [banner, setBanner] = useState<ScanBannerOutcome | null>(null);

  const syncInFlightRef = useRef(false);

  const refreshLocalStateForEvent = useCallback(async (evId: string) => {
    if (!evId) return;
    const [cachedRoster, usedList, scans] = await Promise.all([
      getEventRoster(evId).catch(() => null),
      listLocalUsedForEvent(evId).catch(() => []),
      listQueuedScans(evId).catch(() => []),
    ]);
    setRoster(cachedRoster);
    setLocalUsedMap(new Map(usedList.map((u) => [u.ticketNumber.toUpperCase(), u])));
    setQueueItems(scans);
  }, []);

  const syncRosterFromServer = useCallback(
    async (evId: string, silent = false) => {
      if (!evId || !navigator.onLine) return;
      if (!silent) setSyncingRoster(true);
      try {
        const payload = await apiFetch<CheckInRosterPayload>(
          `/checkin/events/${encodeURIComponent(evId)}/roster`,
        );
        await saveEventRoster(payload);
        await saveActiveEventId(evId);
        await refreshLocalStateForEvent(evId);
        setSessionExpired(false);
        if (!silent) {
          setStatusNotice(
            `Roster synced (${payload.tickets.length} passes cached for offline use).`,
          );
        }
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 401) {
          setSessionExpired(true);
        } else if (!silent) {
          setStatusNotice(
            err instanceof ApiClientError ? err.message : 'Could not sync roster right now.',
          );
        }
      } finally {
        if (!silent) setSyncingRoster(false);
      }
    },
    [refreshLocalStateForEvent],
  );

  const syncPendingBatch = useCallback(
    async (silent = false) => {
      if (syncInFlightRef.current || !navigator.onLine) return;
      const pending = await listPendingScans().catch(() => []);
      if (pending.length === 0) return;

      syncInFlightRef.current = true;
      setSyncingQueue(true);
      try {
        const res = await apiFetch<{
          results: CheckInSyncResultItem[];
          summary: { synced: number; alreadySynced: number; conflicts: number; rejected: number };
        }>('/checkin/sync-batch', {
          method: 'POST',
          body: JSON.stringify({
            scans: pending.slice(0, 200).map((s) => ({
              clientScanId: s.clientScanId,
              eventId: s.eventId,
              session: 'arrival',
              qrToken: s.qrToken,
              ticketNumber: s.ticketNumber,
              scannedAt: s.scannedAt,
              deviceId: s.deviceId,
              method: s.method,
            })),
          }),
        });

        await applySyncResultsToQueue(res.results);
        setSessionExpired(false);
        if (activeEventId) {
          await refreshLocalStateForEvent(activeEventId);
        }
        if (!silent) {
          setStatusNotice(
            `Batch synced: ${res.summary.synced} confirmed, ${res.summary.conflicts} conflict(s), ${res.summary.rejected} rejected.`,
          );
        }
      } catch (err) {
        if (err instanceof ApiClientError && err.status === 401) {
          setSessionExpired(true);
          setStatusNotice(
            'Admin session expired — all offline scans remain safely saved on this device. Sign in to sync.',
          );
        } else if (!silent) {
          setStatusNotice('Network unstable — pending scans remain queued safely on this device.');
        }
      } finally {
        syncInFlightRef.current = false;
        setSyncingQueue(false);
      }
    },
    [activeEventId, refreshLocalStateForEvent],
  );

  // Register Service Worker & bootstrap officer session + cached rosters
  useEffect(() => {
    let cancelled = false;

    if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.register('/checkin-sw.js', { scope: '/' }).catch(() => {});
    }

    async function bootstrap() {
      const id = await getOrCreateDeviceId().catch(() => 'gate-local');
      if (cancelled) return;
      setDeviceId(id);

      let resolvedOfficer: CachedOfficerProfile | null = null;
      let onlineReachable = navigator.onLine;

      if (onlineReachable) {
        try {
          const me = await apiFetch<{ user: AuthMeUser }>('/auth/me');
          if (!hasPermission(me.user.roles, 'checkin:scan')) {
            if (!cancelled) {
              setAuthBlocked('forbidden');
              setBooting(false);
            }
            return;
          }
          resolvedOfficer = {
            ...me.user,
            cachedAt: new Date().toISOString(),
          };
          await saveCachedOfficer(resolvedOfficer).catch(() => {});
        } catch (err) {
          if (err instanceof ApiClientError && err.status === 401) {
            const cached = await getCachedOfficer().catch(() => null);
            const pending = await listPendingScans().catch(() => []);
            if (cached && pending.length > 0) {
              resolvedOfficer = cached;
              setSessionExpired(true);
            } else {
              if (!cancelled) {
                setAuthBlocked('login');
                setBooting(false);
              }
              return;
            }
          } else {
            onlineReachable = false;
          }
        }
      }

      if (!resolvedOfficer) {
        const cached = await getCachedOfficer().catch(() => null);
        if (!cached || !hasPermission(cached.roles, 'checkin:scan')) {
          if (!cancelled) {
            setAuthBlocked('login');
            setBooting(false);
          }
          return;
        }
        resolvedOfficer = cached;
      }

      if (cancelled) return;
      setOfficer(resolvedOfficer);

      // Load events (server online + cached rosters fallback offline)
      const cachedRosters = await listCachedRosters().catch(() => []);
      const savedEvId = await getActiveEventId().catch(() => null);
      let loadedEvents: CheckInEventOption[] = cachedRosters.map((r) => ({
        id: r.event.id,
        shortCode: r.event.shortCode,
        title: r.event.title,
        validDateRange: r.event.validDateRange,
        venue: r.event.venue,
        totalTickets: r.tickets.filter((t) => t.status !== 'revoked').length,
        checkedInCount: r.checkIns.length,
      }));

      if (onlineReachable && !sessionExpired) {
        try {
          const evRes = await apiFetch<{ items: CheckInEventOption[] }>('/checkin/events');
          if (evRes.items.length > 0) {
            loadedEvents = evRes.items;
          }
        } catch {
          // Keep cached events list offline
        }
      }

      if (cancelled) return;
      setEventOptions(loadedEvents);

      const initialEventId =
        (savedEvId && loadedEvents.some((e) => e.id === savedEvId) ? savedEvId : null) ??
        loadedEvents[0]?.id ??
        '';
      setActiveEventId(initialEventId);

      if (initialEventId) {
        await refreshLocalStateForEvent(initialEventId);
        if (onlineReachable) {
          void syncRosterFromServer(initialEventId, true);
        }
      }

      if (!cancelled) setBooting(false);
    }

    void bootstrap();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-sync pending queue whenever browser connectivity returns
  useEffect(() => {
    if (!officer || sessionExpired) return;
    const handleOnline = () => {
      void syncPendingBatch(true);
    };
    window.addEventListener('online', handleOnline);
    const initialTimer = isOnline ? window.setTimeout(handleOnline, 400) : undefined;
    return () => {
      window.removeEventListener('online', handleOnline);
      if (initialTimer !== undefined) window.clearTimeout(initialTimer);
    };
  }, [isOnline, officer, sessionExpired, syncPendingBatch]);

  // Escape key dismisses result banner
  useEffect(() => {
    if (!banner) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setBanner(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [banner]);

  const ticketsByNumber = useMemo(() => {
    const map = new Map<string, CheckInRosterPayload['tickets'][number]>();
    if (!roster) return map;
    for (const t of roster.tickets) {
      map.set(t.ticketNumber.toUpperCase(), t);
    }
    return map;
  }, [roster]);

  const handleEventSelect = async (nextEvId: string) => {
    setActiveEventId(nextEvId);
    await saveActiveEventId(nextEvId).catch(() => {});
    await refreshLocalStateForEvent(nextEvId);
    if (navigator.onLine) {
      await syncRosterFromServer(nextEvId);
    }
  };

  /**
   * Core <100ms offline-first check-in evaluation (QR token or manual Ticket ID).
   */
  const processCheckIn = useCallback(
    async (rawInput: string, methodHint: 'qr' | 'manual') => {
      if (!roster || !officer) {
        setBanner({
          kind: 'invalid',
          title: 'Sync Roster First',
          subtitle: 'Select an event and tap "Sync Roster" before scanning delegates.',
        });
        playFeedbackCue('invalid');
        return;
      }

      const trimmed = rawInput.trim();
      const isSignedQr = trimmed.startsWith(`${QR_TOKEN_PREFIX}.`);
      let ticketNumber = trimmed.toUpperCase();
      let qrToken: string | undefined;

      // 1. Cryptographic Ed25519 verification for QR tokens
      if (isSignedQr) {
        const verification = await verifyQrTokenOffline(trimmed, {
          keyId: roster.crypto.keyId,
          publicKeyB64Url: roster.crypto.publicKeyB64Url,
          expectedEventShortCodeNormalized: roster.event.eventShortCodeNormalized,
        });

        if (!verification.valid) {
          setBanner({
            kind: 'invalid',
            title: 'DO NOT ADMIT — INVALID PASS',
            subtitle: verification.message,
            ticketNumber: verification.payload?.t,
          });
          playFeedbackCue('invalid');
          return;
        }

        ticketNumber = verification.payload.t.toUpperCase();
        qrToken = trimmed;
      }

      // 2. Look up attendee in cached local roster
      const rosterTicket = ticketsByNumber.get(ticketNumber);

      if (rosterTicket?.status === 'revoked') {
        setBanner({
          kind: 'invalid',
          title: 'PASS REVOKED — DO NOT ADMIT',
          subtitle: `${rosterTicket.fullName} (${ticketNumber}) has been revoked by event organizers.`,
          ticketNumber,
        });
        playFeedbackCue('invalid');
        return;
      }

      // If entered manually (not a signed Ed25519 QR), ticket must exist in cached roster
      if (!isSignedQr && !rosterTicket) {
        setBanner({
          kind: 'invalid',
          title: 'TICKET NOT FOUND IN ROSTER',
          subtitle: `"${ticketNumber}" was not found for ${roster.event.shortCode}. Scan their QR code or tap Sync Roster.`,
          ticketNumber,
        });
        playFeedbackCue('invalid');
        return;
      }

      // 3. Single-use duplicate check (IndexedDB localUsed + roster server status)
      const priorUsed =
        localUsedMap.get(ticketNumber) ??
        (await getLocalUsedTicket(roster.event.id, ticketNumber).catch(() => null));

      if (priorUsed || rosterTicket?.status === 'used') {
        setBanner({
          kind: 'duplicate',
          title: 'ALREADY CHECKED IN — CODE USED',
          subtitle: 'This pass was already scanned. Do not issue a second camp tag.',
          ticketNumber,
          attendeeName: rosterTicket?.fullName ?? ticketNumber,
          previousScannedAt: priorUsed?.scannedAt ?? rosterTicket?.usedAt ?? roster.syncedAt,
          previousDeviceId: priorUsed?.deviceId ?? 'server',
        });
        playFeedbackCue('duplicate');
        return;
      }

      // 4. Admit! Record locally in IndexedDB as used + enqueue idempotent batch item
      const clientScanId =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? `scan-${crypto.randomUUID()}`
          : `scan-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const nowIso = new Date().toISOString();
      const method: QueuedCheckInScan['method'] =
        methodHint === 'manual' ? 'manual' : navigator.onLine ? 'qr_online' : 'qr_offline';

      const scanRecord: QueuedCheckInScan = {
        clientScanId,
        eventId: roster.event.id,
        session: 'arrival',
        qrToken,
        ticketNumber,
        scannedAt: nowIso,
        deviceId,
        method,
        attendeeName: rosterTicket?.fullName ?? `Walk-In Pass (${ticketNumber})`,
        fellowshipName: rosterTicket?.fellowshipName,
        status: 'pending',
      };

      await recordLocalCheckIn(scanRecord, officer.email);
      await refreshLocalStateForEvent(roster.event.id);

      const isWalkInOffline = Boolean(isSignedQr && !rosterTicket);

      setBanner({
        kind: 'valid',
        title: isWalkInOffline
          ? 'VALID PASS — OFFLINE WALK-IN'
          : 'VALID — ADMIT & ISSUE TAG',
        subtitle: isWalkInOffline
          ? 'Ed25519 signature verified for this event. Full attendee details will sync when online.'
          : 'Code & QR marked as used. Proceed to hand over camp tag.',
        ticketNumber,
        attendeeName: rosterTicket?.fullName ?? `Verified Pass (${ticketNumber})`,
        attendeeRole: rosterTicket?.attendeeRole,
        fellowshipName: rosterTicket?.fellowshipName,
        stateName: rosterTicket?.stateName,
        categoryName: rosterTicket?.categoryName,
        walkInOffline: isWalkInOffline,
        syncedImmediately: navigator.onLine && !sessionExpired,
      });
      playFeedbackCue('valid');

      // Trigger background sync immediately when online without blocking UI
      if (navigator.onLine && !sessionExpired) {
        void syncPendingBatch(true);
      }
    },
    [
      roster,
      officer,
      ticketsByNumber,
      localUsedMap,
      deviceId,
      refreshLocalStateForEvent,
      sessionExpired,
      syncPendingBatch,
    ],
  );

  // Filtered offline manual lookup results
  const lookupResults = useMemo(() => {
    if (!roster) return [];
    const q = lookupQuery.trim().toLowerCase();
    const list = roster.tickets.filter((t) => {
      if (!q) return true;
      return (
        t.fullName.toLowerCase().includes(q) ||
        t.ticketNumber.toLowerCase().includes(q) ||
        t.fellowshipName.toLowerCase().includes(q) ||
        t.registrationCode.toLowerCase().includes(q) ||
        t.stateName.toLowerCase().includes(q)
      );
    });
    return list.slice(0, 40);
  }, [roster, lookupQuery]);

  const pendingCount = useMemo(
    () => queueItems.filter((q) => q.status === 'pending').length,
    [queueItems],
  );

  const activeTicketTotal = useMemo(
    () => (roster ? roster.tickets.filter((t) => t.status !== 'revoked').length : 0),
    [roster],
  );

  const checkedInLocalCount = localUsedMap.size;

  if (booting) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center">
        <Loader2 className="h-8 w-8 animate-spin text-[var(--brand-amber-light)]" />
        <p className="text-sm font-medium text-stone-200">Initializing offline gate scanner…</p>
      </div>
    );
  }

  if (authBlocked === 'login') {
    return (
      <div className="rounded-2xl border border-white/15 bg-[#2e050a] p-6 text-center">
        <ShieldAlert className="mx-auto h-9 w-9 text-[var(--brand-amber-light)]" />
        <h1 className="mt-3 text-xl font-bold text-white">Officer Sign-In Required</h1>
        <p className="mt-2 text-sm text-stone-300">
          Sign in online once to sync the event roster and cryptographic verification key before
          going offline at the camp gate.
        </p>
        <Link
          href="/admin/login"
          className="mt-5 inline-flex min-h-12 items-center justify-center rounded-xl bg-[var(--brand-amber-bright)] px-6 text-sm font-extrabold text-[var(--brand-navy)] hover:bg-[var(--brand-amber-light)]"
        >
          Sign In to Admin Portal
        </Link>
      </div>
    );
  }

  if (authBlocked === 'forbidden') {
    return (
      <div className="rounded-2xl border border-red-400/30 bg-[#3a080d] p-6 text-center">
        <XCircle className="mx-auto h-9 w-9 text-red-300" />
        <h1 className="mt-3 text-xl font-bold text-white">Check-In Permission Required</h1>
        <p className="mt-2 text-sm text-stone-300">
          Your account does not hold the <code>checkin:scan</code> role permission. Contact a
          National Admin.
        </p>
        <Link
          href="/admin"
          className="mt-5 inline-flex min-h-11 items-center rounded-xl border border-white/25 px-5 text-sm font-semibold text-white"
        >
          Back to Admin
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-10">
      {/* Top Gate Bar */}
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <Link
            href="/admin/events"
            aria-label="Back to Events Manager"
            className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-white/5 text-white hover:bg-white/10"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </Link>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[var(--brand-amber-light)]">
              NaFFS Gate Accreditation
            </p>
            <h1 id="checkin-title" tabIndex={-1} className="text-lg font-extrabold leading-tight">
              Offline Check-In Scanner
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-bold ${
              isOnline
                ? 'bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/40'
                : 'bg-amber-500/25 text-amber-100 ring-1 ring-amber-400/50'
            }`}
          >
            {isOnline ? (
              <>
                <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Online</span>
              </>
            ) : (
              <>
                <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Offline Mode</span>
              </>
            )}
          </span>

          {pendingCount > 0 ? (
            <button
              type="button"
              disabled={!isOnline || syncingQueue}
              onClick={() => void syncPendingBatch(false)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[var(--brand-amber-bright)] px-3 py-1 text-xs font-extrabold text-[var(--brand-navy)] disabled:opacity-60"
            >
              {syncingQueue ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <CloudUpload className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{pendingCount} Pending</span>
            </button>
          ) : null}
        </div>
      </header>

      {sessionExpired ? (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-400/50 bg-amber-950/70 px-4 py-3 text-xs text-amber-100"
        >
          <span>
            Session expired — offline scanning continues safely. Sign in again to upload queued
            scans.
          </span>
          <Link
            href="/admin/login"
            className="rounded-lg bg-[var(--brand-amber-bright)] px-3 py-1.5 font-bold text-[var(--brand-navy)]"
          >
            Sign In
          </Link>
        </div>
      ) : null}

      {/* Event Selector & Pre-Camp Roster Sync Card */}
      <section className="space-y-3 rounded-2xl border border-white/15 bg-[#2e050a] p-4">
        <div className="flex flex-wrap items-end gap-2">
          <div className="min-w-[200px] flex-1">
            <label
              htmlFor="gate-event-select"
              className="block text-[11px] font-bold uppercase tracking-wider text-stone-300"
            >
              Active Event (Single-Use Arrival Pass)
            </label>
            <select
              id="gate-event-select"
              value={activeEventId}
              onChange={(e) => void handleEventSelect(e.target.value)}
              className="mt-1 min-h-11 w-full rounded-xl border border-white/20 bg-[#1a0205] px-3 text-sm font-semibold text-white"
            >
              {eventOptions.length === 0 ? (
                <option value="">No published events found</option>
              ) : (
                eventOptions.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.shortCode} — {ev.title}
                  </option>
                ))
              )}
            </select>
          </div>

          <button
            type="button"
            disabled={!activeEventId || !isOnline || syncingRoster}
            onClick={() => void syncRosterFromServer(activeEventId, false)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[var(--brand-amber-bright)]/50 bg-[var(--brand-navy)] px-3.5 text-xs font-bold text-[var(--brand-amber-light)] hover:bg-[var(--brand-navy-soft)] disabled:opacity-45"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${syncingRoster ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{syncingRoster ? 'Syncing…' : 'Sync Roster'}</span>
          </button>
        </div>

        {roster ? (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-2.5 text-xs text-stone-300">
            <span>
              <strong className="text-white">{checkedInLocalCount}</strong> /{' '}
              <strong className="text-white">{activeTicketTotal}</strong> checked in
            </span>
            <span>
              Cached: <strong className="text-emerald-300">{formatShortTime(roster.syncedAt)}</strong>{' '}
              · Device <code className="text-[var(--brand-amber-light)]">{deviceId}</code>
            </span>
          </div>
        ) : (
          <p className="flex items-center gap-1.5 text-xs text-amber-200">
            <CloudOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>Tap &ldquo;Sync Roster&rdquo; while online to enable offline scanning.</span>
          </p>
        )}

        {statusNotice ? (
          <p role="status" className="text-xs font-medium text-[var(--brand-amber-light)]">
            {statusNotice}
          </p>
        ) : null}
      </section>

      {/* Mode Switcher Tabs */}
      <nav aria-label="Scanner modes" className="grid grid-cols-3 gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('scan')}
          className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-colors ${
            activeTab === 'scan'
              ? 'bg-[var(--brand-amber-bright)] text-[var(--brand-navy)]'
              : 'border border-white/15 bg-white/5 text-stone-200 hover:bg-white/10'
          }`}
        >
          <QrCode className="h-4 w-4" aria-hidden="true" />
          <span>Scan QR</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('lookup')}
          className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-colors ${
            activeTab === 'lookup'
              ? 'bg-[var(--brand-amber-bright)] text-[var(--brand-navy)]'
              : 'border border-white/15 bg-white/5 text-stone-200 hover:bg-white/10'
          }`}
        >
          <Search className="h-4 w-4" aria-hidden="true" />
          <span>Lookup</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('queue')}
          className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl text-xs font-bold transition-colors ${
            activeTab === 'queue'
              ? 'bg-[var(--brand-amber-bright)] text-[var(--brand-navy)]'
              : 'border border-white/15 bg-white/5 text-stone-200 hover:bg-white/10'
          }`}
        >
          <CloudUpload className="h-4 w-4" aria-hidden="true" />
          <span>Queue ({queueItems.length})</span>
        </button>
      </nav>

      {/* TAB 1: CAMERA QR SCANNER */}
      {activeTab === 'scan' ? (
        <QrCameraScanner
          paused={Boolean(banner)}
          onScan={(value, src) => {
            void processCheckIn(value, src === 'camera' ? 'qr' : value.startsWith(`${QR_TOKEN_PREFIX}.`) ? 'qr' : 'manual');
          }}
        />
      ) : null}

      {/* TAB 2: OFFLINE MANUAL LOOKUP */}
      {activeTab === 'lookup' ? (
        <section className="space-y-3 rounded-2xl border border-white/15 bg-[#2e050a] p-4">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={lookupQuery}
              onChange={(e) => setLookupQuery(e.target.value)}
              placeholder="Search name, Ticket ID (STUD-4821), fellowship, state…"
              aria-label="Search cached event roster"
              className="min-h-12 w-full rounded-xl border border-white/20 bg-[#1a0205] py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-stone-400"
            />
          </div>

          {!roster ? (
            <p className="py-6 text-center text-xs text-stone-300">
              Sync an event roster first to search delegates offline.
            </p>
          ) : lookupResults.length === 0 ? (
            <p className="py-6 text-center text-xs text-stone-300">
              No delegates match &ldquo;{lookupQuery}&rdquo;.
            </p>
          ) : (
            <ul className="max-h-[55vh] divide-y divide-white/10 overflow-y-auto">
              {lookupResults.map((t) => {
                const isUsed = localUsedMap.has(t.ticketNumber.toUpperCase()) || t.status === 'used';
                const isRevoked = t.status === 'revoked';
                return (
                  <li
                    key={t.ticketId}
                    className="flex items-center justify-between gap-3 py-3"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-mono text-xs font-extrabold text-[var(--brand-amber-light)]">
                          {t.ticketNumber}
                        </span>
                        <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-stone-200">
                          {ATTENDEE_ROLE_LABELS[t.attendeeRole]}
                        </span>
                        {isUsed ? (
                          <span className="rounded bg-amber-500/25 px-1.5 py-0.5 text-[10px] font-bold uppercase text-amber-200">
                            Used
                          </span>
                        ) : isRevoked ? (
                          <span className="rounded bg-red-500/25 px-1.5 py-0.5 text-[10px] font-bold uppercase text-red-200">
                            Revoked
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-0.5 truncate text-sm font-bold text-white">{t.fullName}</p>
                      <p className="truncate text-xs text-stone-300">
                        {t.fellowshipName} · {t.stateName}
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={isRevoked}
                      onClick={() => void processCheckIn(t.ticketNumber, 'manual')}
                      className={`min-h-10 shrink-0 rounded-xl px-3.5 text-xs font-extrabold ${
                        isUsed
                          ? 'border border-amber-400/40 bg-amber-950/60 text-amber-200'
                          : 'bg-emerald-600 text-white hover:bg-emerald-500 disabled:opacity-40'
                      }`}
                    >
                      {isUsed ? 'Used' : 'Check In'}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      ) : null}

      {/* TAB 3: OFFLINE SYNC QUEUE & DEVICE STATS */}
      {activeTab === 'queue' ? (
        <section className="space-y-4 rounded-2xl border border-white/15 bg-[#2e050a] p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-white">Device Scan Queue</h2>
              <p className="text-xs text-stone-300">
                {pendingCount} pending upload · {queueItems.length} total recorded on this device
              </p>
            </div>
            <button
              type="button"
              disabled={!isOnline || pendingCount === 0 || syncingQueue}
              onClick={() => void syncPendingBatch(false)}
              className="inline-flex min-h-10 items-center gap-1.5 rounded-xl bg-[var(--brand-amber-bright)] px-3.5 text-xs font-extrabold text-[var(--brand-navy)] disabled:opacity-45"
            >
              <CloudUpload className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Sync Now</span>
            </button>
          </div>

          {queueItems.length === 0 ? (
            <p className="py-6 text-center text-xs text-stone-300">
              No check-ins recorded on this device yet.
            </p>
          ) : (
            <ul className="max-h-[45vh] divide-y divide-white/10 overflow-y-auto text-xs">
              {queueItems.map((q) => (
                <li key={q.clientScanId} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate font-bold text-white">
                      <span className="font-mono text-[var(--brand-amber-light)]">
                        {q.ticketNumber}
                      </span>{' '}
                      · {q.attendeeName ?? 'Delegate'}
                    </p>
                    <p className="text-[11px] text-stone-300">
                      {formatShortTime(q.scannedAt)} · {q.method}
                      {q.reason ? ` · ${q.reason}` : ''}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                      q.status === 'synced'
                        ? 'bg-emerald-500/20 text-emerald-200'
                        : q.status === 'pending'
                          ? 'bg-amber-500/25 text-amber-100'
                          : 'bg-red-500/25 text-red-200'
                    }`}
                  >
                    {q.status}
                  </span>
                </li>
              ))}
            </ul>
          )}

          <div className="border-t border-white/10 pt-3">
            <button
              type="button"
              onClick={async () => {
                if (
                  pendingCount > 0 &&
                  !window.confirm(
                    `There are ${pendingCount} unsynced scan(s)! Clearing cache will delete them. Continue?`,
                  )
                ) {
                  return;
                }
                await clearAllCheckInData();
                setRoster(null);
                setLocalUsedMap(new Map());
                setQueueItems([]);
                setStatusNotice('Cleared local IndexedDB check-in cache on this device.');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-300 hover:text-red-200"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Clear Offline Device Cache</span>
            </button>
          </div>
        </section>
      ) : null}

      {/* FULL-SCREEN OUTDOOR HIGH-CONTRAST VERIFICATION OVERLAY */}
      {banner ? (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="scan-result-heading"
          className={`fixed inset-0 z-50 flex flex-col justify-between p-6 text-white ${
            banner.kind === 'valid'
              ? 'bg-[var(--checkin-valid-bg)]'
              : banner.kind === 'duplicate'
                ? 'bg-[var(--checkin-warn-bg)]'
                : 'bg-[var(--checkin-error-bg)]'
          }`}
        >
          <div className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center text-center">
            {banner.kind === 'valid' ? (
              <CheckCircle2 className="h-20 w-20 text-emerald-200" aria-hidden="true" />
            ) : banner.kind === 'duplicate' ? (
              <AlertTriangle className="h-20 w-20 text-amber-200" aria-hidden="true" />
            ) : (
              <XCircle className="h-20 w-20 text-red-200" aria-hidden="true" />
            )}

            <h2
              id="scan-result-heading"
              className="mt-4 text-2xl font-black tracking-tight sm:text-3xl"
            >
              {banner.title}
            </h2>
            <p className="mt-2 max-w-sm text-sm font-medium text-white/90">{banner.subtitle}</p>

            {banner.kind === 'valid' ? (
              <div className="mt-6 w-full space-y-2 rounded-2xl border border-white/25 bg-black/25 p-5 text-left">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-lg font-black text-emerald-200">
                    {banner.ticketNumber}
                  </span>
                  {banner.attendeeRole ? (
                    <span className="rounded-full bg-white/20 px-3 py-0.5 text-xs font-bold uppercase">
                      {ATTENDEE_ROLE_LABELS[banner.attendeeRole]}
                    </span>
                  ) : null}
                </div>
                <p className="text-xl font-extrabold">{banner.attendeeName}</p>
                {banner.fellowshipName || banner.stateName ? (
                  <p className="text-sm text-white/90">
                    {[banner.fellowshipName, banner.stateName].filter(Boolean).join(' · ')}
                  </p>
                ) : null}
                {banner.categoryName ? (
                  <p className="text-xs font-semibold uppercase tracking-wider text-emerald-200">
                    {banner.categoryName}
                  </p>
                ) : null}
                <p className="border-t border-white/15 pt-2 text-[11px] font-semibold text-white/80">
                  {banner.syncedImmediately
                    ? 'Online — syncing to server…'
                    : 'Offline — queued safely on this device'}
                </p>
              </div>
            ) : null}

            {banner.kind === 'duplicate' ? (
              <div className="mt-6 w-full space-y-2 rounded-2xl border border-white/25 bg-black/25 p-5 text-left">
                <p className="font-mono text-lg font-black text-amber-200">
                  {banner.ticketNumber}
                </p>
                <p className="text-xl font-extrabold">{banner.attendeeName}</p>
                <p className="text-xs text-white/90">
                  First checked in at <strong>{formatShortTime(banner.previousScannedAt)}</strong>{' '}
                  via device <code className="font-mono">{banner.previousDeviceId}</code>.
                </p>
              </div>
            ) : null}

            {banner.kind === 'invalid' && banner.ticketNumber ? (
              <p className="mt-4 rounded-xl bg-black/30 px-4 py-2 font-mono text-base font-bold">
                {banner.ticketNumber}
              </p>
            ) : null}
          </div>

          <div className="mx-auto w-full max-w-md pt-4">
            <button
              type="button"
              autoFocus
              onClick={() => setBanner(null)}
              className="min-h-14 w-full rounded-2xl bg-white px-6 text-base font-black text-[#1c0b0e] shadow-xl hover:bg-stone-100"
            >
              Scan Next Delegate
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
