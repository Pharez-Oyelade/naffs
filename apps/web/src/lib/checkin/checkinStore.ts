import type {
  CheckInRosterPayload,
  CheckInSyncResultItem,
  RoleAssignment,
} from '@naffs/shared';

const DB_NAME = 'naffs_checkin_db';
const DB_VERSION = 1;

export interface CachedOfficerProfile {
  id: string;
  name: string;
  email: string;
  roles: RoleAssignment[];
  cachedAt: string;
}

export interface LocalUsedTicketRecord {
  /** Composite key `${eventId}::${ticketNumber}` */
  key: string;
  eventId: string;
  ticketNumber: string;
  scannedAt: string;
  deviceId: string;
  scannedByEmail: string;
  source: 'server' | 'local';
}

export interface QueuedCheckInScan {
  clientScanId: string;
  eventId: string;
  session: 'arrival';
  qrToken?: string;
  ticketNumber: string;
  scannedAt: string;
  deviceId: string;
  method: 'qr_online' | 'qr_offline' | 'manual';
  attendeeName?: string;
  fellowshipName?: string;
  status: 'pending' | 'synced' | 'conflict' | 'rejected';
  outcome?: CheckInSyncResultItem['outcome'];
  reason?: string;
  syncedAt?: string;
}

function makeUsedKey(eventId: string, ticketNumber: string): string {
  return `${eventId}::${ticketNumber.trim().toUpperCase()}`;
}

function openCheckInDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is unavailable in this environment'));
      return;
    }

    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('meta')) {
        db.createObjectStore('meta', { keyPath: 'key' });
      }
      if (!db.objectStoreNames.contains('rosters')) {
        db.createObjectStore('rosters', { keyPath: 'eventId' });
      }
      if (!db.objectStoreNames.contains('localUsed')) {
        const usedStore = db.createObjectStore('localUsed', { keyPath: 'key' });
        usedStore.createIndex('byEvent', 'eventId', { unique: false });
      }
      if (!db.objectStoreNames.contains('scanQueue')) {
        const qStore = db.createObjectStore('scanQueue', { keyPath: 'clientScanId' });
        qStore.createIndex('byEvent', 'eventId', { unique: false });
        qStore.createIndex('byStatus', 'status', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('Failed to open check-in IndexedDB'));
  });
}

function runTx<T>(
  storeNames: string | string[],
  mode: IDBTransactionMode,
  fn: (tx: IDBTransaction) => Promise<T> | T,
): Promise<T> {
  return openCheckInDb().then(
    (db) =>
      new Promise<T>((resolve, reject) => {
        const tx = db.transaction(storeNames, mode);
        let resultValue: T;
        let resolvedFn = false;

        tx.oncomplete = () => {
          db.close();
          if (resolvedFn) resolve(resultValue);
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error ?? new Error('IndexedDB transaction failed'));
        };
        tx.onabort = () => {
          db.close();
          reject(tx.error ?? new Error('IndexedDB transaction aborted'));
        };

        Promise.resolve(fn(tx))
          .then((val) => {
            resultValue = val;
            resolvedFn = true;
          })
          .catch((err) => {
            try {
              tx.abort();
            } catch {
              // Ignore if already aborted
            }
            reject(err);
          });
      }),
  );
}

function idbReq<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB request failed'));
  });
}

export async function getOrCreateDeviceId(): Promise<string> {
  return runTx('meta', 'readwrite', async (tx) => {
    const store = tx.objectStore('meta');
    const existing = (await idbReq(store.get('deviceId'))) as { key: string; value: string } | undefined;
    if (existing?.value) return existing.value;

    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `gate-${crypto.randomUUID().slice(0, 8)}`
        : `gate-${Math.random().toString(36).slice(2, 10)}`;
    await idbReq(store.put({ key: 'deviceId', value: generated }));
    return generated;
  });
}

export async function saveCachedOfficer(officer: CachedOfficerProfile): Promise<void> {
  await runTx('meta', 'readwrite', async (tx) => {
    await idbReq(tx.objectStore('meta').put({ key: 'officer', value: officer }));
  });
}

export async function getCachedOfficer(): Promise<CachedOfficerProfile | null> {
  return runTx('meta', 'readonly', async (tx) => {
    const row = (await idbReq(tx.objectStore('meta').get('officer'))) as
      | { key: string; value: CachedOfficerProfile }
      | undefined;
    return row?.value ?? null;
  });
}

export async function saveActiveEventId(eventId: string): Promise<void> {
  await runTx('meta', 'readwrite', async (tx) => {
    await idbReq(tx.objectStore('meta').put({ key: 'activeEventId', value: eventId }));
  });
}

export async function getActiveEventId(): Promise<string | null> {
  return runTx('meta', 'readonly', async (tx) => {
    const row = (await idbReq(tx.objectStore('meta').get('activeEventId'))) as
      | { key: string; value: string }
      | undefined;
    return row?.value ?? null;
  });
}

/**
 * Persists a freshly downloaded event roster + merges server check-ins into localUsed
 * while preserving any unsynced local scans already recorded on this device.
 */
export async function saveEventRoster(payload: CheckInRosterPayload): Promise<void> {
  await runTx(['rosters', 'localUsed'], 'readwrite', async (tx) => {
    const rostersStore = tx.objectStore('rosters');
    const usedStore = tx.objectStore('localUsed');

    await idbReq(rostersStore.put({ eventId: payload.event.id, payload }));

    for (const ci of payload.checkIns) {
      const key = makeUsedKey(payload.event.id, ci.ticketNumber);
      const record: LocalUsedTicketRecord = {
        key,
        eventId: payload.event.id,
        ticketNumber: ci.ticketNumber.toUpperCase(),
        scannedAt: ci.scannedAt,
        deviceId: ci.deviceId,
        scannedByEmail: ci.scannedByEmail,
        source: 'server',
      };
      await idbReq(usedStore.put(record));
    }

    for (const t of payload.tickets) {
      if (t.status === 'used') {
        const key = makeUsedKey(payload.event.id, t.ticketNumber);
        const existing = (await idbReq(usedStore.get(key))) as LocalUsedTicketRecord | undefined;
        if (!existing) {
          await idbReq(
            usedStore.put({
              key,
              eventId: payload.event.id,
              ticketNumber: t.ticketNumber.toUpperCase(),
              scannedAt: t.usedAt ?? payload.syncedAt,
              deviceId: 'synced',
              scannedByEmail: 'server',
              source: 'server',
            } satisfies LocalUsedTicketRecord),
          );
        }
      }
    }
  });
}

export async function getEventRoster(eventId: string): Promise<CheckInRosterPayload | null> {
  return runTx('rosters', 'readonly', async (tx) => {
    const row = (await idbReq(tx.objectStore('rosters').get(eventId))) as
      | { eventId: string; payload: CheckInRosterPayload }
      | undefined;
    return row?.payload ?? null;
  });
}

export async function listCachedRosters(): Promise<CheckInRosterPayload[]> {
  return runTx('rosters', 'readonly', async (tx) => {
    const rows = (await idbReq(tx.objectStore('rosters').getAll())) as Array<{
      eventId: string;
      payload: CheckInRosterPayload;
    }>;
    return rows.map((r) => r.payload);
  });
}

export async function getLocalUsedTicket(
  eventId: string,
  ticketNumber: string,
): Promise<LocalUsedTicketRecord | null> {
  return runTx('localUsed', 'readonly', async (tx) => {
    const row = (await idbReq(
      tx.objectStore('localUsed').get(makeUsedKey(eventId, ticketNumber)),
    )) as LocalUsedTicketRecord | undefined;
    return row ?? null;
  });
}

export async function listLocalUsedForEvent(eventId: string): Promise<LocalUsedTicketRecord[]> {
  return runTx('localUsed', 'readonly', async (tx) => {
    const idx = tx.objectStore('localUsed').index('byEvent');
    return (await idbReq(idx.getAll(eventId))) as LocalUsedTicketRecord[];
  });
}

export async function recordLocalCheckIn(
  scan: QueuedCheckInScan,
  scannedByEmail: string,
): Promise<void> {
  await runTx(['localUsed', 'scanQueue'], 'readwrite', async (tx) => {
    const usedRecord: LocalUsedTicketRecord = {
      key: makeUsedKey(scan.eventId, scan.ticketNumber),
      eventId: scan.eventId,
      ticketNumber: scan.ticketNumber.toUpperCase(),
      scannedAt: scan.scannedAt,
      deviceId: scan.deviceId,
      scannedByEmail,
      source: 'local',
    };
    await idbReq(tx.objectStore('localUsed').put(usedRecord));
    await idbReq(tx.objectStore('scanQueue').put(scan));
  });
}

export async function listQueuedScans(eventId?: string): Promise<QueuedCheckInScan[]> {
  return runTx('scanQueue', 'readonly', async (tx) => {
    const store = tx.objectStore('scanQueue');
    const rows = eventId
      ? ((await idbReq(store.index('byEvent').getAll(eventId))) as QueuedCheckInScan[])
      : ((await idbReq(store.getAll())) as QueuedCheckInScan[]);
    return rows.sort((a, b) => new Date(b.scannedAt).getTime() - new Date(a.scannedAt).getTime());
  });
}

export async function listPendingScans(): Promise<QueuedCheckInScan[]> {
  return runTx('scanQueue', 'readonly', async (tx) => {
    const rows = (await idbReq(
      tx.objectStore('scanQueue').index('byStatus').getAll('pending'),
    )) as QueuedCheckInScan[];
    return rows.sort((a, b) => new Date(a.scannedAt).getTime() - new Date(b.scannedAt).getTime());
  });
}

export async function applySyncResultsToQueue(
  results: CheckInSyncResultItem[],
): Promise<void> {
  const nowIso = new Date().toISOString();
  await runTx('scanQueue', 'readwrite', async (tx) => {
    const store = tx.objectStore('scanQueue');
    for (const item of results) {
      const existing = (await idbReq(store.get(item.clientScanId))) as
        | QueuedCheckInScan
        | undefined;
      if (!existing) continue;

      const nextStatus: QueuedCheckInScan['status'] =
        item.outcome === 'synced' || item.outcome === 'already_synced'
          ? 'synced'
          : item.outcome === 'conflict_resolved' || item.outcome === 'duplicate_conflict'
            ? 'conflict'
            : 'rejected';

      await idbReq(
        store.put({
          ...existing,
          ticketNumber: item.ticketNumber ?? existing.ticketNumber,
          attendeeName: item.attendeeName ?? existing.attendeeName,
          fellowshipName: item.fellowshipName ?? existing.fellowshipName,
          status: nextStatus,
          outcome: item.outcome,
          reason: item.reason,
          syncedAt: nowIso,
        } satisfies QueuedCheckInScan),
      );
    }
  });
}

export async function clearAllCheckInData(): Promise<void> {
  await runTx(['meta', 'rosters', 'localUsed', 'scanQueue'], 'readwrite', async (tx) => {
    await Promise.all([
      idbReq(tx.objectStore('meta').clear()),
      idbReq(tx.objectStore('rosters').clear()),
      idbReq(tx.objectStore('localUsed').clear()),
      idbReq(tx.objectStore('scanQueue').clear()),
    ]);
  });
}
