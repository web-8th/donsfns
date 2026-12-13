'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { FieldValues, UseFormReturn } from 'react-hook-form';

const API = '/api/invoicing/drafts';
const SAVE_DELAY_MS = 800;

interface DraftData<T, E> {
  values: T;
  extra?: E;
}

interface Status {
  key: string | null;
  // When the restored draft was saved; null when nothing was restored
  restoredAt: string | null;
  savedAt: string | null;
  // Signed URLs for sketches in the restored draft
  previews: Record<string, string>;
}

const EMPTY: Status = { key: null, restoredAt: null, savedAt: null, previews: {} };

interface Options<T extends FieldValues, E> {
  // Which form this is, e.g. 'quote:new' or 'client:<id>'. null turns drafts off
  // (e.g. while a dialog is closed).
  draftKey: string | null;
  form: UseFormReturn<T>;
  // State kept outside react-hook-form (e.g. a quote's cost sheet). Memoize it.
  extra?: E;
  setExtra?: (extra: E) => void;
}

/**
 * Autosaves a form's unsubmitted state to the database (form_drafts) and restores
 * it when the form opens again. Call clear() after a successful save.
 */
export function useFormDraft<T extends FieldValues, E = undefined>({
  draftKey,
  form,
  extra,
  setExtra,
}: Options<T, E>) {
  // Tagged with the form's key so a new key starts clean without resetting state
  const [status, setStatus] = useState<Status>(EMPTY);
  const live = status.key === draftKey ? status : EMPTY;
  // Bumped on restore/discard: key uncontrolled inputs on it so they show new values
  const [version, setVersion] = useState(0);

  const extraRef = useRef(extra);
  const setExtraRef = useRef(setExtra);
  const keyRef = useRef(draftKey);
  const baseline = useRef<string | null>(null);
  const ready = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  // What the next save will send: a JSON draft, 'delete', or null for nothing
  const pending = useRef<string | null>(null);
  // Requests run one after another so a late save never lands after a delete
  const chain = useRef<Promise<unknown>>(Promise.resolve());

  useEffect(() => {
    extraRef.current = extra;
    setExtraRef.current = setExtra;
  });

  const snapshot = useCallback(
    (): string => JSON.stringify({ values: form.getValues(), extra: extraRef.current }),
    [form]
  );

  const send = useCallback((key: string, body: string, keepalive = false) => {
    const url = `${API}?key=${encodeURIComponent(key)}`;
    const run = async (): Promise<void> => {
      if (body === 'delete') {
        await fetch(url, { method: 'DELETE', keepalive });
        return;
      }
      const res = await fetch(API, {
        method: 'PUT',
        keepalive,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, data: JSON.parse(body) }),
      });
      const { updated_at } = await res.json();
      if (updated_at) {
        setStatus((s) =>
          s.key === key
            ? { ...s, savedAt: updated_at }
            : { ...EMPTY, key, savedAt: updated_at }
        );
      }
    };
    if (keepalive) {
      return run().catch(() => {});
    }
    chain.current = chain.current.then(run).catch(() => {});
    return chain.current;
  }, []);

  const flush = useCallback(
    (keepalive = false) => {
      clearTimeout(timer.current);
      const key = keyRef.current;
      if (!key || pending.current === null) return;
      const body = pending.current;
      pending.current = null;
      send(key, body, keepalive);
    },
    [send]
  );

  const schedule = useCallback(() => {
    if (!ready.current || !keyRef.current) return;
    const snap = snapshot();
    // Back to how the form opened: nothing worth keeping
    pending.current = snap === baseline.current ? 'delete' : snap;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => flush(), SAVE_DELAY_MS);
  }, [snapshot, flush]);

  const apply = useCallback(
    (data: DraftData<T, E>) => {
      form.reset(data.values);
      if (data.extra !== undefined) setExtraRef.current?.(data.extra);
      setVersion((v) => v + 1);
    },
    [form]
  );

  // Load the saved draft whenever the form opens
  useEffect(() => {
    keyRef.current = draftKey;
    ready.current = false;
    if (!draftKey) return;

    baseline.current = snapshot();
    let cancelled = false;
    fetch(`${API}?key=${encodeURIComponent(draftKey)}`)
      .then((r) => r.json())
      .then((res) => {
        if (cancelled) return;
        // Don't clobber anything typed while the draft was loading
        if (res.draft && snapshot() === baseline.current) {
          apply(res.draft.data);
          setStatus({
            key: draftKey,
            restoredAt: res.draft.updated_at,
            savedAt: null,
            previews: res.previews ?? {},
          });
        }
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) ready.current = true;
      });

    const onHide = () => {
      if (document.visibilityState === 'hidden') flush(true);
    };
    const onPageHide = () => flush(true);
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onPageHide);

    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onPageHide);
      // Leaving the form (navigating away, closing the dialog): save what's pending
      flush(true);
      ready.current = false;
    };
  }, [draftKey, snapshot, apply, flush]);

  // Save on every change to the form
  useEffect(() => {
    if (!draftKey) return;
    const sub = form.watch(() => schedule());
    return () => sub.unsubscribe();
  }, [draftKey, form, schedule]);

  // ...and to the state kept outside it
  useEffect(() => {
    schedule();
  }, [extra, schedule]);

  /**
   * Drop the draft: call after the form was saved for real. Await it before
   * refreshing or navigating, or the next page can still list the draft.
   */
  const clear = useCallback(async () => {
    ready.current = false;
    clearTimeout(timer.current);
    pending.current = null;
    setStatus((s) => ({ ...s, restoredAt: null, savedAt: null }));
    const key = keyRef.current;
    // Queued behind any save still in flight, so that save can't land after it
    if (key) await send(key, 'delete');
  }, [send]);

  /** Throw the restored draft away and go back to how the form first opened. */
  const discard = useCallback(() => {
    const key = keyRef.current;
    if (!key || !baseline.current) return;
    clearTimeout(timer.current);
    pending.current = null;
    ready.current = false;
    send(key, 'delete');
    apply(JSON.parse(baseline.current));
    setStatus((s) => ({ ...s, restoredAt: null, savedAt: null }));
    ready.current = true;
  }, [send, apply]);

  return {
    restoredAt: live.restoredAt,
    savedAt: live.savedAt,
    previews: live.previews,
    version,
    clear,
    discard,
  };
}
