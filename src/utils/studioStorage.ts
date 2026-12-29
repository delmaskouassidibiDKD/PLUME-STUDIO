import type { StudioProject } from '../types/studio';

const PROJECTS_KEY = 'plume-studio-projects-v1';
const IDB_PROJECTS_KEY = 'projects-snapshot-v1';
const IDB_NAME = 'plume-studio-media-v1';
const IDB_STORE = 'blobs';

export const BUILTIN_BTS_PROJECT_ID = 'bts-rapport';

export const BUILTIN_BTS_PROJECT: StudioProject = {
  id: BUILTIN_BTS_PROJECT_ID,
  title: 'Rapport de stage BTS — UNICI',
  subtitle: 'Remise en état des coffrets sur poteaux — Usine 1 (Soutenance 40 p. & Complet 80 p.)',
  category: 'rapport',
  mode: 'pdf-builtin',
  pageCount: 40,
  createdAt: '2026-12-28T09:00:00.000Z',
  updatedAt: '2026-12-29T14:50:00.000Z',
  pinned: true,
};

function openMediaDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveBinaryBlob(key: string, data: Uint8Array | string): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(data, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Non-fatal fallback if IndexedDB is unavailable in sandboxed browser
  }
}

export async function loadBinaryBlob<T = Uint8Array>(key: string): Promise<T | null> {
  try {
    const db = await openMediaDb();
    const result = await new Promise<T | null>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve((req.result as T | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return result;
  } catch {
    return null;
  }
}

export async function deleteBinaryBlob(key: string): Promise<void> {
  try {
    const db = await openMediaDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    db.close();
  } catch {
    // Ignore cleanup errors
  }
}

function mergeWithBuiltin(parsed: StudioProject[]): StudioProject[] {
  const savedBuiltin = parsed.find((p) => p && p.id === BUILTIN_BTS_PROJECT_ID);
  const mergedBuiltin: StudioProject = savedBuiltin
    ? {
        ...BUILTIN_BTS_PROJECT,
        customVersions: savedBuiltin.customVersions,
        activeCustomVersionId: savedBuiltin.activeCustomVersionId,
        assets: savedBuiltin.assets,
        updatedAt: savedBuiltin.updatedAt || BUILTIN_BTS_PROJECT.updatedAt,
      }
    : BUILTIN_BTS_PROJECT;

  const others = parsed.filter(
    (p) => p && typeof p.id === 'string' && p.id !== BUILTIN_BTS_PROJECT_ID
  );
  return [mergedBuiltin, ...others];
}

export function loadProjects(): StudioProject[] {
  try {
    const raw = localStorage.getItem(PROJECTS_KEY);
    if (!raw) return [BUILTIN_BTS_PROJECT];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [BUILTIN_BTS_PROJECT];
    return mergeWithBuiltin(parsed as StudioProject[]);
  } catch {
    return [BUILTIN_BTS_PROJECT];
  }
}

/** Load full project snapshot from IndexedDB (survives localStorage 5MB quota limits). */
export async function loadProjectsFromIdb(): Promise<StudioProject[] | null> {
  try {
    const raw = await loadBinaryBlob<string>(IDB_PROJECTS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    return mergeWithBuiltin(parsed as StudioProject[]);
  } catch {
    return null;
  }
}

export function saveProjects(projects: StudioProject[]): void {
  const json = JSON.stringify(projects);

  // Always save full snapshot to IndexedDB so heavy imported docs & versions never drop
  saveBinaryBlob(IDB_PROJECTS_KEY, json).catch(() => {});

  try {
    localStorage.setItem(PROJECTS_KEY, json);
  } catch {
    // Fallback for localStorage quota: strip heavy base64 assets while preserving every project & imported doc
    try {
      const lite = projects.map((p) => ({
        ...p,
        assets: p.assets?.slice(0, 2),
      }));
      localStorage.setItem(PROJECTS_KEY, JSON.stringify(lite));
    } catch {
      try {
        const minimal = projects.map((p) => ({
          ...p,
          assets: [],
          thumbnailDataUrl: undefined,
        }));
        localStorage.setItem(PROJECTS_KEY, JSON.stringify(minimal));
      } catch {
        // IndexedDB still retains the full project list
      }
    }
  }
}

export function estimateCreativePageCount(project: StudioProject): number {
  const doc = project.document;
  if (!doc) return project.pageCount || 1;
  if (doc.category === 'certificat') return 1;
  if (doc.category === 'cv') return Math.max(1, Math.min(2, doc.sections.length > 4 ? 2 : 1));
  return (doc.showCover ? 1 : 0) + Math.max(1, doc.sections.length);
}
