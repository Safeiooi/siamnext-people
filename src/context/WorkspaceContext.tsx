import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { playNotification } from '../services/interfacePreferences.ts';
import { createSeedSnapshot } from '../../shared/seedData.ts';
import type {
  Language,
  UserRole,
  WorkspaceMode,
  WorkspaceSnapshot,
} from '../../shared/types.ts';
import {
  createWorkspaceClient,
  detectInitialMode,
  resetDemoInMemory,
} from '../services/workspaceApi.ts';

interface ToastMessage {
  id: string;
  text: string;
  kind: 'info' | 'error';
}

interface WorkspaceContextValue {
  snapshot: WorkspaceSnapshot;
  loading: boolean;
  mode: WorkspaceMode;
  apiAvailable: boolean;
  secured: boolean;
  employeeOnly: boolean;
  setMode: (next: WorkspaceMode) => void;
  lang: Language;
  setLang: (next: Language) => void;
  role: UserRole;
  setRole: (next: UserRole) => void;
  activeEmployeeId: string;
  setActiveEmployeeId: (id: string) => void;
  route: string;
  navigate: (hashPath: string) => void;
  client: ReturnType<typeof createWorkspaceClient>;
  refresh: () => Promise<void>;
  runAction: <T>(fn: () => Promise<T>, successToast?: string) => Promise<T | undefined>;
  notify: (text: string, kind?: 'info' | 'error') => void;
  toasts: ToastMessage[];
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

function normalizeHash(): string {
  const raw = window.location.hash.replace(/^#/, '');
  return raw || '/dashboard';
}

export function WorkspaceProvider({ children, session }: { children: React.ReactNode; session: {identity:string; secured:boolean} }) {
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot>(() => createSeedSnapshot());
  const [loading, setLoading] = useState(true);
  const [loadError,setLoadError] = useState(false);
  const [mode, setModeState] = useState<WorkspaceMode>('persistent');
  const [apiAvailable, setApiAvailable] = useState(true);
  const [lang, setLang] = useState<Language>('th');
  const [role, setRole] = useState<UserRole>(session.identity==='admin'?'admin':'employee');
  const [activeEmployeeId, setActiveEmployeeId] = useState<string>(session.identity==='admin'?'emp-03':session.identity);
  const [route, setRoute] = useState<string>(normalizeHash);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const notify = useCallback((text: string, kind: 'info' | 'error' = 'info') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, text, kind }]);
    playNotification(kind);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3400);
  }, []);

  useEffect(() => {
    const onHashChange = () => setRoute(normalizeHash());
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    let active = true;
    (async () => {
      const detected = await detectInitialMode();
      if (!active) return;
      setApiAvailable(detected.apiAvailable);
      if (session.secured) detected.mode='persistent';
      setModeState(detected.mode);
      const cli = createWorkspaceClient(detected.mode, activeEmployeeId);
      try {
        const snap = await cli.bootstrap();
        if (active) setSnapshot(snap);
      } catch {
        if (active) {
          setLoadError(true);
        }
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const navigate = useCallback((hashPath: string) => {
    const target = hashPath.startsWith('/') ? hashPath : `/${hashPath}`;
    window.location.hash = `#${target}`;
    setRoute(target);
  }, []);

  const client = useMemo(
    () => createWorkspaceClient(mode, activeEmployeeId),
    [mode, activeEmployeeId],
  );

  const refreshVersion = useRef(0);
  const refresh = useCallback(async () => {
    const version = ++refreshVersion.current;
    const snap = await client.bootstrap();
    if (version === refreshVersion.current) setSnapshot(snap);
  }, [client]);
  useEffect(() => {
    if (loading || mode !== 'persistent' || role !== 'admin') return;
    const sync = () => {
      if (document.visibilityState === 'visible') void refresh().catch(() => {});
    };
    const timer = window.setInterval(sync, 60000);
    document.addEventListener('visibilitychange', sync);
    return () => {
      refreshVersion.current++;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', sync);
    };
  }, [refresh, loading, mode, role]);
  const lastActivity = useRef<{mode:WorkspaceMode; id?:string} | null>(null);
  useEffect(() => {
    if (loading) return;
    const latest = snapshot.activity[0];
    if (lastActivity.current?.mode === mode && latest && latest.id !== lastActivity.current.id && !latest.is_read) playNotification();
    lastActivity.current = {mode,id:latest?.id};
  }, [snapshot.activity, mode, loading]);

  const setMode = useCallback(
    async (next: WorkspaceMode) => {
      if (next === 'persistent' && !apiAvailable) {
        notify(
          lang === 'th'
            ? 'ไม่พบ API Backend จึงสลับกลับไปใช้โหมด Demo'
            : 'Backend API unavailable; staying in Demo mode',
          'error',
        );
        return;
      }
      const url = new URL(window.location.href);
      if (next === 'demo') {
        url.searchParams.set('mode', 'demo');
        resetDemoInMemory();
      } else {
        url.searchParams.set('mode', 'persistent');
      }
      window.history.replaceState({}, '', url.toString());
      setModeState(next);
      const nextClient = createWorkspaceClient(next, activeEmployeeId);
      const snap = await nextClient.bootstrap();
      setSnapshot(snap);
      notify(
        next === 'demo'
          ? lang === 'th'
            ? 'สลับเข้าสู่โหมด Demo (รีเฟรชหน้าเว็บจะรีเซ็ตข้อมูล)'
            : 'Switched to Demo mode (resets on refresh)'
          : lang === 'th'
            ? 'สลับเข้าสู่โหมดฐานข้อมูลถาวร (SQLite)'
            : 'Switched to Persistent SQLite mode',
      );
    },
    [activeEmployeeId, apiAvailable, lang, notify],
  );

  const runAction = useCallback(
    async <T,>(fn: () => Promise<T>, successToast?: string): Promise<T | undefined> => {
      try {
        const res = await fn();
        await refresh();
        if (successToast) notify(successToast, 'info');
        return res;
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Operation failed';
        notify(msg, 'error');
        return undefined;
      }
    },
    [notify, refresh],
  );

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      snapshot,
      loading,
      mode,
      apiAvailable,
      secured:session.secured,
      employeeOnly:session.identity!=='admin',
      setMode,
      lang,
      setLang,
      role,
      setRole,
      activeEmployeeId,
      setActiveEmployeeId,
      route,
      navigate,
      client,
      refresh,
      runAction,
      notify,
      toasts,
    }),
    [
      snapshot,
      loading,
      mode,
      apiAvailable,
      setMode,
      lang,
      role,
      activeEmployeeId,
      route,
      navigate,
      client,
      refresh,
      runAction,
      notify,
      toasts,
    ],
  );

  if(loadError) return <main className="entry-screen"><section className="card"><h1>โหลดฐานข้อมูลไม่สำเร็จ</h1><button className="btn" onClick={()=>location.reload()}>ลองอีกครั้ง</button></section></main>;
  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used within WorkspaceProvider');
  return ctx;
}
