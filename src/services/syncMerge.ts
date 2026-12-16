import type {
  AdminPresenceAlert,
  NotificationLog,
  UserSessionInfo,
} from '../types';
import type { DbSheetTabKey } from './googleSheetsDatabase';
import type { DatabaseBackupPayload } from './googleSheetsService';

export type ArrayCollectionFieldKey =
  | 'students'
  | 'teachers'
  | 'schoolClasses'
  | 'categories'
  | 'attendanceRecords'
  | 'examSubjects'
  | 'examQuestions'
  | 'exams'
  | 'examAttempts'
  | 'remedialRecords'
  | 'semesterRanks'
  | 'announcements'
  | 'organizations'
  | 'users'
  | 'uploads';

export type MapCollectionFieldKey =
  | 'studentAccounts'
  | 'teacherAccounts'
  | 'studentPersonalAnnouncements';

export type DeltaFieldKey = ArrayCollectionFieldKey | MapCollectionFieldKey;

export type ConfigFieldKey =
  | 'letterhead'
  | 'remedialConfig'
  | 'studentPortalConfig'
  | 'teacherPortalConfig'
  | 'menuOrderConfig';

export interface LocalSyncDeltaState {
  updatedIds: Partial<Record<DeltaFieldKey, Set<string>>>;
  deletedIds: Partial<Record<DeltaFieldKey, Set<string>>>;
  dirtyConfigFields: Set<ConfigFieldKey>;
}

const ARRAY_TAB_FIELD_MAP: Array<{
  tabKey: DbSheetTabKey;
  field: ArrayCollectionFieldKey;
  mediaField?: string;
  mergeSessions?: boolean;
}> = [
  { tabKey: 'STUDENTS', field: 'students', mediaField: 'photoUrl' },
  { tabKey: 'TEACHERS', field: 'teachers', mediaField: 'photoUrl' },
  { tabKey: 'CLASSES', field: 'schoolClasses' },
  { tabKey: 'CATEGORIES', field: 'categories' },
  { tabKey: 'ATTENDANCE', field: 'attendanceRecords' },
  { tabKey: 'EXAM_SUBJECTS', field: 'examSubjects' },
  { tabKey: 'EXAM_QUESTIONS', field: 'examQuestions', mediaField: 'imageUrl' },
  { tabKey: 'EXAMS', field: 'exams' },
  { tabKey: 'EXAM_ATTEMPTS', field: 'examAttempts', mediaField: 'lastWebcamSnapshotDataUrl' },
  { tabKey: 'REMEDIAL', field: 'remedialRecords' },
  { tabKey: 'SEMESTER_RANKS', field: 'semesterRanks' },
  { tabKey: 'ANNOUNCEMENTS', field: 'announcements' },
  { tabKey: 'ORGANIZATIONS', field: 'organizations' },
  { tabKey: 'ADMIN_USERS', field: 'users', mediaField: 'avatar', mergeSessions: true },
  { tabKey: 'UPLOADS', field: 'uploads' },
];

const MAP_TAB_FIELD_MAP: Array<{
  tabKey: DbSheetTabKey;
  field: MapCollectionFieldKey;
  mergeSessions?: boolean;
}> = [
  { tabKey: 'PORTAL_ACCOUNTS', field: 'studentAccounts', mergeSessions: true },
  { tabKey: 'PORTAL_ACCOUNTS', field: 'teacherAccounts', mergeSessions: true },
  { tabKey: 'PERSONAL_ANNOUNCEMENTS', field: 'studentPersonalAnnouncements' },
];

const CONFIG_FIELDS: ConfigFieldKey[] = [
  'letterhead',
  'remedialConfig',
  'studentPortalConfig',
  'teacherPortalConfig',
  'menuOrderConfig',
];

export function createEmptyLocalDelta(): LocalSyncDeltaState {
  return {
    updatedIds: {},
    deletedIds: {},
    dirtyConfigFields: new Set<ConfigFieldKey>(),
  };
}

function getOrCreateSet(
  map: Partial<Record<DeltaFieldKey, Set<string>>>,
  field: DeltaFieldKey
): Set<string> {
  let s = map[field];
  if (!s) {
    s = new Set<string>();
    map[field] = s;
  }
  return s;
}

function stableSerializeForDiff(val: unknown, mediaField?: string): string {
  if (!val || typeof val !== 'object') return JSON.stringify(val);
  if (!mediaField) return JSON.stringify(val);
  const clone = { ...(val as Record<string, unknown>) };
  const mediaVal = clone[mediaField];
  if (typeof mediaVal === 'string' && mediaVal.startsWith('data:image')) {
    clone[mediaField] = `[img:${mediaVal.length}]`;
  }
  return JSON.stringify(clone);
}

/**
 * Diff two sequential DatabaseBackupPayload['data'] snapshots to capture every locally added,
 * updated, or explicitly deleted item ID/key without having to instrument every handler.
 */
export function recordDeltaBetweenBundles(
  delta: LocalSyncDeltaState,
  prev: DatabaseBackupPayload['data'],
  next: DatabaseBackupPayload['data'],
  skipTabKeys?: Set<DbSheetTabKey>
): void {
  for (const spec of ARRAY_TAB_FIELD_MAP) {
    if (skipTabKeys?.has(spec.tabKey)) continue;
    const prevArr = (prev[spec.field] as Array<{ id: string }> | undefined) || [];
    const nextArr = (next[spec.field] as Array<{ id: string }> | undefined) || [];
    if (prevArr === nextArr) continue;

    const prevMap = new Map<string, { id: string }>();
    for (const item of prevArr) {
      if (item?.id) prevMap.set(item.id, item);
    }
    const nextMap = new Map<string, { id: string }>();
    for (const item of nextArr) {
      if (item?.id) nextMap.set(item.id, item);
    }

    const updatedSet = getOrCreateSet(delta.updatedIds, spec.field);
    const deletedSet = getOrCreateSet(delta.deletedIds, spec.field);

    for (const [id, nextItem] of nextMap.entries()) {
      const prevItem = prevMap.get(id);
      if (!prevItem) {
        updatedSet.add(id);
        deletedSet.delete(id);
      } else if (
        stableSerializeForDiff(prevItem, spec.mediaField) !==
        stableSerializeForDiff(nextItem, spec.mediaField)
      ) {
        updatedSet.add(id);
        deletedSet.delete(id);
      }
    }

    for (const id of prevMap.keys()) {
      if (!nextMap.has(id)) {
        deletedSet.add(id);
        updatedSet.delete(id);
      }
    }
  }

  for (const spec of MAP_TAB_FIELD_MAP) {
    if (skipTabKeys?.has(spec.tabKey)) continue;
    const prevObj = (prev[spec.field] as Record<string, unknown> | undefined) || {};
    const nextObj = (next[spec.field] as Record<string, unknown> | undefined) || {};
    if (prevObj === nextObj) continue;

    const updatedSet = getOrCreateSet(delta.updatedIds, spec.field);
    const deletedSet = getOrCreateSet(delta.deletedIds, spec.field);

    for (const [key, nextVal] of Object.entries(nextObj)) {
      if (!(key in prevObj) || JSON.stringify(prevObj[key]) !== JSON.stringify(nextVal)) {
        updatedSet.add(key);
        deletedSet.delete(key);
      }
    }

    for (const key of Object.keys(prevObj)) {
      if (!(key in nextObj)) {
        deletedSet.add(key);
        updatedSet.delete(key);
      }
    }
  }

  if (!skipTabKeys?.has('CONFIG')) {
    for (const cfgField of CONFIG_FIELDS) {
      const prevVal = prev[cfgField];
      const nextVal = next[cfgField];
      if (prevVal !== nextVal && JSON.stringify(prevVal) !== JSON.stringify(nextVal)) {
        delta.dirtyConfigFields.add(cfgField);
      }
    }
  }
}

export function clearDeltaForTabKeys(
  delta: LocalSyncDeltaState,
  tabKeys: DbSheetTabKey[]
): void {
  const keySet = new Set<DbSheetTabKey>(tabKeys);
  for (const spec of ARRAY_TAB_FIELD_MAP) {
    if (keySet.has(spec.tabKey)) {
      delete delta.updatedIds[spec.field];
      delete delta.deletedIds[spec.field];
    }
  }
  for (const spec of MAP_TAB_FIELD_MAP) {
    if (keySet.has(spec.tabKey)) {
      delete delta.updatedIds[spec.field];
      delete delta.deletedIds[spec.field];
    }
  }
  if (keySet.has('CONFIG')) {
    delta.dirtyConfigFields.clear();
  }
}

export function getTabKeysFromDataPatch(
  patch: Partial<DatabaseBackupPayload['data']>
): DbSheetTabKey[] {
  const keys = new Set<DbSheetTabKey>();
  for (const spec of ARRAY_TAB_FIELD_MAP) {
    if (Array.isArray(patch[spec.field])) {
      keys.add(spec.tabKey);
    }
  }
  for (const spec of MAP_TAB_FIELD_MAP) {
    if (patch[spec.field] && typeof patch[spec.field] === 'object') {
      keys.add(spec.tabKey);
    }
  }
  if (CONFIG_FIELDS.some((cf) => patch[cf] !== undefined)) {
    keys.add('CONFIG');
  }
  return Array.from(keys);
}

function mergeSessionRecords(
  remoteSessions?: Record<string, UserSessionInfo>,
  localSessions?: Record<string, UserSessionInfo>
): Record<string, UserSessionInfo> | undefined {
  if (!remoteSessions && !localSessions) return undefined;
  const merged: Record<string, UserSessionInfo> = { ...(remoteSessions || {}) };
  for (const [sessId, localSess] of Object.entries(localSessions || {})) {
    const remoteSess = merged[sessId];
    if (!remoteSess || (localSess.lastSeenAt || '') >= (remoteSess.lastSeenAt || '')) {
      merged[sessId] = localSess;
    }
  }
  return merged;
}

function mergeRecordMediaAndSessions<T extends Record<string, unknown>>(
  remoteItem: T,
  localItem: T | undefined,
  options: {
    mediaField?: string;
    mergeSessions?: boolean;
    preserveLocalHeavyMedia?: boolean;
    preferLocalBase?: boolean;
  }
): T {
  const base = (options.preferLocalBase && localItem ? { ...localItem } : { ...remoteItem }) as Record<
    string,
    unknown
  >;

  if (options.preserveLocalHeavyMedia && options.mediaField && localItem) {
    const remoteMedia = remoteItem[options.mediaField];
    const localMedia = localItem[options.mediaField];
    if (
      (!remoteMedia || typeof remoteMedia !== 'string' || !remoteMedia.trim()) &&
      typeof localMedia === 'string' &&
      localMedia.startsWith('data:image')
    ) {
      base[options.mediaField] = localMedia;
    }
  }

  if (options.mergeSessions && localItem) {
    const mergedSessions = mergeSessionRecords(
      remoteItem.activeSessions as Record<string, UserSessionInfo> | undefined,
      localItem.activeSessions as Record<string, UserSessionInfo> | undefined
    );
    if (mergedSessions) {
      base.activeSessions = mergedSessions;
      const activeList = Object.values(mergedSessions).filter((s) => s?.isActive);
      const latestSession = activeList.sort((a, b) =>
        (b.lastSeenAt || '').localeCompare(a.lastSeenAt || '')
      )[0];
      base.isOnline = activeList.length > 0;
      if (latestSession) {
        base.isSplitScreen = activeList.some((s) => s.isSplitScreen);
        base.lastSeenAt = latestSession.lastSeenAt;
        if (latestSession.currentTab) base.currentTab = latestSession.currentTab;
        if (latestSession.currentTabLabel) base.currentTabLabel = latestSession.currentTabLabel;
      }
    }
  }

  return base as T;
}

export interface MergeBackupDataOptions {
  local: DatabaseBackupPayload['data'];
  remote: Partial<DatabaseBackupPayload['data']>;
  tabKeys: DbSheetTabKey[];
  dirtyTabKeys?: Set<DbSheetTabKey>;
  delta?: LocalSyncDeltaState;
  preserveLocalHeavyMedia?: boolean;
}

/**
 * Non-destructive multi-user merge between local state and remote snapshot (Google Sheets or server SSE).
 * - Clean local tabs accept remote updates (preserving local heavy base64 images & multi-device sessions).
 * - Dirty local tabs merge by ID: remote additions/updates from other devices are preserved,
 *   local additions/edits win by ID, and explicit local deletions remain deleted.
 */
export function mergeBackupDataWithRemote({
  local,
  remote,
  tabKeys,
  dirtyTabKeys,
  delta,
  preserveLocalHeavyMedia = true,
}: MergeBackupDataOptions): DatabaseBackupPayload['data'] {
  const result: DatabaseBackupPayload['data'] = { ...local };
  const targetTabs = new Set<DbSheetTabKey>(tabKeys);

  for (const spec of ARRAY_TAB_FIELD_MAP) {
    if (!targetTabs.has(spec.tabKey)) continue;
    const remoteArr = remote[spec.field] as Array<Record<string, unknown> & { id: string }> | undefined;
    if (!Array.isArray(remoteArr)) continue;

    const localArr = (local[spec.field] as Array<Record<string, unknown> & { id: string }> | undefined) || [];
    const localById = new Map<string, Record<string, unknown> & { id: string }>();
    for (const item of localArr) {
      if (item?.id) localById.set(item.id, item);
    }

    const updatedSet = delta?.updatedIds[spec.field];
    const deletedSet = delta?.deletedIds[spec.field];
    const isTabDirty = Boolean(dirtyTabKeys?.has(spec.tabKey));
    const hasTrackedEdits =
      Boolean(updatedSet && updatedSet.size > 0) || Boolean(deletedSet && deletedSet.size > 0);

    if (!isTabDirty && !hasTrackedEdits) {
      const mergedClean = remoteArr.map((rItem) =>
        mergeRecordMediaAndSessions(rItem, localById.get(rItem.id), {
          mediaField: spec.mediaField,
          mergeSessions: spec.mergeSessions,
          preserveLocalHeavyMedia,
          preferLocalBase: false,
        })
      );
      (result as unknown as Record<string, unknown>)[spec.field] = mergedClean;
      continue;
    }

    const effectiveUpdated = new Set<string>(updatedSet || []);
    const effectiveDeleted = new Set<string>(deletedSet || []);

    // Fallback: if tab was marked dirty externally without recorded delta IDs,
    // treat local-only or differing records as locally updated so nothing local is lost.
    if (isTabDirty && !hasTrackedEdits) {
      const remoteIds = new Set(remoteArr.map((r) => r.id));
      for (const lItem of localArr) {
        if (!remoteIds.has(lItem.id)) {
          effectiveUpdated.add(lItem.id);
        } else {
          const rMatch = remoteArr.find((r) => r.id === lItem.id);
          if (
            rMatch &&
            stableSerializeForDiff(lItem, spec.mediaField) !==
              stableSerializeForDiff(rMatch, spec.mediaField)
          ) {
            effectiveUpdated.add(lItem.id);
          }
        }
      }
    }

    const mergedById = new Map<string, Record<string, unknown> & { id: string }>();
    const orderedIds: string[] = [];

    // 1. Place locally-added items that don't exist in remote yet first (preserves prepend UX)
    const remoteIdSet = new Set(remoteArr.map((r) => r.id));
    for (const lItem of localArr) {
      if (!lItem?.id) continue;
      if (!remoteIdSet.has(lItem.id) && effectiveUpdated.has(lItem.id)) {
        mergedById.set(lItem.id, lItem);
        orderedIds.push(lItem.id);
      }
    }

    // 2. Apply remote items (skipping explicit local deletions, honoring local edits)
    for (const rItem of remoteArr) {
      if (!rItem?.id) continue;
      if (effectiveDeleted.has(rItem.id)) continue;

      const localItem = localById.get(rItem.id);
      if (effectiveUpdated.has(rItem.id) && localItem) {
        mergedById.set(
          rItem.id,
          mergeRecordMediaAndSessions(rItem, localItem, {
            mediaField: spec.mediaField,
            mergeSessions: spec.mergeSessions,
            preserveLocalHeavyMedia,
            preferLocalBase: true,
          })
        );
      } else {
        mergedById.set(
          rItem.id,
          mergeRecordMediaAndSessions(rItem, localItem, {
            mediaField: spec.mediaField,
            mergeSessions: spec.mergeSessions,
            preserveLocalHeavyMedia,
            preferLocalBase: false,
          })
        );
      }
      if (!mergedById.has(rItem.id) || !orderedIds.includes(rItem.id)) {
        orderedIds.push(rItem.id);
      }
    }

    (result as unknown as Record<string, unknown>)[spec.field] = orderedIds
      .map((id) => mergedById.get(id))
      .filter((x): x is Record<string, unknown> & { id: string } => Boolean(x));
  }

  for (const spec of MAP_TAB_FIELD_MAP) {
    if (!targetTabs.has(spec.tabKey)) continue;
    const remoteMap = remote[spec.field] as Record<string, Record<string, unknown>> | undefined;
    if (!remoteMap || typeof remoteMap !== 'object' || Array.isArray(remoteMap)) continue;

    const localMap =
      (local[spec.field] as Record<string, Record<string, unknown>> | undefined) || {};
    const updatedSet = delta?.updatedIds[spec.field];
    const deletedSet = delta?.deletedIds[spec.field];
    const isTabDirty = Boolean(dirtyTabKeys?.has(spec.tabKey));
    const hasTrackedEdits =
      Boolean(updatedSet && updatedSet.size > 0) || Boolean(deletedSet && deletedSet.size > 0);

    if (!isTabDirty && !hasTrackedEdits) {
      const nextMap: Record<string, Record<string, unknown>> = {};
      for (const [k, rVal] of Object.entries(remoteMap)) {
        nextMap[k] = mergeRecordMediaAndSessions(rVal, localMap[k], {
          mergeSessions: spec.mergeSessions,
          preserveLocalHeavyMedia,
          preferLocalBase: false,
        });
      }
      (result as unknown as Record<string, unknown>)[spec.field] = nextMap;
      continue;
    }

    const effectiveUpdated = new Set<string>(updatedSet || []);
    const effectiveDeleted = new Set<string>(deletedSet || []);

    if (isTabDirty && !hasTrackedEdits) {
      for (const [k, lVal] of Object.entries(localMap)) {
        if (!(k in remoteMap) || JSON.stringify(lVal) !== JSON.stringify(remoteMap[k])) {
          effectiveUpdated.add(k);
        }
      }
    }

    const nextMap: Record<string, Record<string, unknown>> = {};
    for (const [k, rVal] of Object.entries(remoteMap)) {
      if (effectiveDeleted.has(k)) continue;
      if (effectiveUpdated.has(k) && localMap[k]) {
        nextMap[k] = mergeRecordMediaAndSessions(rVal, localMap[k], {
          mergeSessions: spec.mergeSessions,
          preserveLocalHeavyMedia,
          preferLocalBase: true,
        });
      } else {
        nextMap[k] = mergeRecordMediaAndSessions(rVal, localMap[k], {
          mergeSessions: spec.mergeSessions,
          preserveLocalHeavyMedia,
          preferLocalBase: false,
        });
      }
    }
    for (const k of effectiveUpdated) {
      if (!(k in nextMap) && localMap[k] && !effectiveDeleted.has(k)) {
        nextMap[k] = localMap[k];
      }
    }
    (result as unknown as Record<string, unknown>)[spec.field] = nextMap;
  }

  if (targetTabs.has('CONFIG')) {
    const dirtyCfg = delta?.dirtyConfigFields;
    const isCfgDirty = Boolean(dirtyTabKeys?.has('CONFIG')) || Boolean(dirtyCfg && dirtyCfg.size > 0);

    if (remote.letterhead && remote.letterhead.schoolName) {
      const keepLocalLetterhead = Boolean(
        dirtyCfg?.has('letterhead') || (isCfgDirty && (!dirtyCfg || dirtyCfg.size === 0))
      );
      if (!keepLocalLetterhead) {
        const nextLetterhead = { ...remote.letterhead };
        if (
          preserveLocalHeavyMedia &&
          (!nextLetterhead.customLogoUrl || !nextLetterhead.customLogoUrl.trim()) &&
          local.letterhead?.customLogoUrl?.startsWith('data:image')
        ) {
          nextLetterhead.customLogoUrl = local.letterhead.customLogoUrl;
        }
        result.letterhead = nextLetterhead;
      }
    }
    if (remote.remedialConfig) {
      const keepLocal = Boolean(
        dirtyCfg?.has('remedialConfig') || (isCfgDirty && (!dirtyCfg || dirtyCfg.size === 0))
      );
      if (!keepLocal) result.remedialConfig = remote.remedialConfig;
    }
    if (remote.studentPortalConfig) {
      const keepLocal = Boolean(
        dirtyCfg?.has('studentPortalConfig') || (isCfgDirty && (!dirtyCfg || dirtyCfg.size === 0))
      );
      if (!keepLocal) result.studentPortalConfig = remote.studentPortalConfig;
    }
    if (remote.teacherPortalConfig) {
      const keepLocal = Boolean(
        dirtyCfg?.has('teacherPortalConfig') || (isCfgDirty && (!dirtyCfg || dirtyCfg.size === 0))
      );
      if (!keepLocal) result.teacherPortalConfig = remote.teacherPortalConfig;
    }
    if (remote.menuOrderConfig && Array.isArray(remote.menuOrderConfig.menuOrder)) {
      const keepLocal = Boolean(
        dirtyCfg?.has('menuOrderConfig') || (isCfgDirty && (!dirtyCfg || dirtyCfg.size === 0))
      );
      if (!keepLocal) result.menuOrderConfig = remote.menuOrderConfig;
    }
  }

  return result;
}

export function mergePresenceAlerts(
  local: AdminPresenceAlert[],
  remote: AdminPresenceAlert[],
  limit = 80
): AdminPresenceAlert[] {
  const byId = new Map<string, AdminPresenceAlert>();
  for (const a of remote) {
    if (a?.id) byId.set(a.id, a);
  }
  for (const a of local) {
    if (!a?.id) continue;
    const prev = byId.get(a.id);
    if (!prev) {
      byId.set(a.id, a);
    } else {
      byId.set(a.id, {
        ...prev,
        ...a,
        isRead: Boolean(prev.isRead || a.isRead),
      });
    }
  }
  return Array.from(byId.values())
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
    .slice(0, limit);
}

export function mergeNotificationLogs(
  local: NotificationLog[],
  remote: NotificationLog[],
  limit = 200
): NotificationLog[] {
  const byId = new Map<string, NotificationLog>();
  for (const n of remote) {
    if (n?.id) byId.set(n.id, n);
  }
  for (const n of local) {
    if (n?.id) byId.set(n.id, n);
  }
  return Array.from(byId.values())
    .sort((a, b) => (b.sentAt || b.date || '').localeCompare(a.sentAt || a.date || ''))
    .slice(0, limit);
}
