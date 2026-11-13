// Study time + completion for one content step (handoff §8) — event-driven, no intervals:
//   open → markContentProgress {time 0} (sets "viewed" + resume point, completes `open` items)
//   card change → the previous card's seconds (+ `read: true` when left with Next — that's what
//   `all_cards` completion counts, same as the web), then the new card with 0
//   app backgrounded → flush once and pause the clock; close/unmount → send the open time
//   "Mark done" → mark_complete with the current reading → `completed` or "Not complete yet"
import { useCallback, useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { selfLearnApi } from '../services/selfLearnApi';

const clampSec = (s: number): number => Math.max(0, Math.min(3600, Math.round(s)));

export interface SLContentProgress {
  /** Call once the content is on screen (with the first card for a deck). */
  open: (cardId?: number) => void;
  /** `read` = the student moved on with Next (not Back or a jump), so the card counts as read. */
  showCard: (cardId: number, read?: boolean) => void;
  /** Seconds spent here this session (for the min_time countdown). */
  sessionSecs: () => number;
  /** Seconds spent on one card this session (the deck's "This card" time). */
  cardSessionSecs: (cardId: number) => number;
  markDone: () => Promise<boolean>;
  /** Send the open item's time (close / back). */
  flush: () => void;
}

export const useSLContentProgress = (blockId: number): SLContentProgress => {
  const cardRef = useRef<number | undefined>(undefined);
  const shownAtRef = useRef<number | null>(null);
  const sessionRef = useRef(0);
  const perCardRef = useRef<Record<number, number>>({});
  const openedRef = useRef(false);
  // Progress sends still in flight — "Mark done" waits for them so a just-read card counts.
  const inflightRef = useRef<Set<Promise<unknown>>>(new Set());

  const take = (): number => {
    if (shownAtRef.current == null) return 0;
    const s = (Date.now() - shownAtRef.current) / 1000;
    shownAtRef.current = Date.now();
    sessionRef.current += s;
    const c = cardRef.current;
    if (c) perCardRef.current[c] = (perCardRef.current[c] ?? 0) + s;
    return clampSec(s);
  };

  const send = useCallback(
    (cardId: number | undefined, secs: number, read = false): Promise<unknown> => {
      const req = selfLearnApi
        .markContentProgress({
          block_id: blockId,
          ...(cardId ? { card_id: cardId } : {}),
          time_spent_sec: secs,
          ...(read && cardId ? { read: true } : {}),
        })
        .catch(() => undefined);
      inflightRef.current.add(req);
      void req.finally(() => inflightRef.current.delete(req));
      return req;
    },
    [blockId],
  );

  const open = useCallback(
    (cardId?: number) => {
      if (openedRef.current) return;
      openedRef.current = true;
      cardRef.current = cardId;
      shownAtRef.current = Date.now();
      send(cardId, 0);
    },
    [send],
  );

  const showCard = useCallback(
    (cardId: number, read = false) => {
      if (cardRef.current === cardId) return;
      const secs = take();
      const prev = cardRef.current;
      cardRef.current = cardId;
      shownAtRef.current = Date.now();
      // In order, like the web: the card being left (read on Next), then the new one.
      void (async () => {
        if (prev && (secs > 0 || read)) await send(prev, secs, read);
        await send(cardId, 0);
      })();
    },
    [send],
  );

  const flush = useCallback(() => {
    if (!openedRef.current || shownAtRef.current == null) return;
    const secs = take();
    if (secs > 0) send(cardRef.current, secs);
  }, [send]);

  const markDone = useCallback(async (): Promise<boolean> => {
    await Promise.allSettled([...inflightRef.current]);
    const secs = take();
    const r = await selfLearnApi.markContentProgress({
      block_id: blockId,
      ...(cardRef.current ? { card_id: cardRef.current } : {}),
      time_spent_sec: secs,
      mark_complete: true,
    });
    return r.completed;
  }, [blockId]);

  // Background: flush once and pause; foreground: resume the clock.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (!openedRef.current) return;
      if (st === 'active') {
        if (shownAtRef.current == null) shownAtRef.current = Date.now();
        return;
      }
      if (shownAtRef.current == null) return;
      const secs = take();
      shownAtRef.current = null;
      if (secs > 0) send(cardRef.current, secs);
    });
    return () => sub.remove();
  }, [send]);

  useEffect(() => () => flush(), [flush]);

  return {
    open,
    showCard,
    sessionSecs: () =>
      sessionRef.current + (shownAtRef.current ? (Date.now() - shownAtRef.current) / 1000 : 0),
    cardSessionSecs: (cardId: number) =>
      (perCardRef.current[cardId] ?? 0) +
      (cardRef.current === cardId && shownAtRef.current
        ? (Date.now() - shownAtRef.current) / 1000
        : 0),
    markDone,
    flush,
  };
};
