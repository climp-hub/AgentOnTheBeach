import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import legacyMarkup from './markup.html?raw';

/*
 * Incremental-migration host.
 *
 * 1. Mounts the not-yet-migrated markup once (React never re-renders it, so the legacy runtime can
 *    mutate it freely).
 * 2. Renders React-owned UI into placeholder elements inside that markup via portals.
 * 3. Loads the legacy runtime as classic scripts, in order, after the DOM it expects exists.
 *
 * Migrating another region = replace its markup with an empty mount element, add a component to
 * `slots`, and route the legacy writers for it through window.uiStore.
 */

const LEGACY_SCRIPTS = ['/legacy/scene-optimizer.js', '/legacy/research-lab.js', '/legacy/campus-walkways.js', '/legacy/collab-pavilion.js', '/legacy/beach-radio.js', '/legacy/settings-registry.js', '/legacy/app.js', '/agent-terminal.js'];

let legacyBoot: Promise<void> | null = null;

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const el = document.createElement('script');
    el.src = src;
    el.async = false;
    el.onload = () => resolve();
    el.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.body.appendChild(el);
  });
}

/** Runs once per page, even under StrictMode double-invocation or remounts. */
function bootLegacyRuntime(): Promise<void> {
  if (!legacyBoot) {
    legacyBoot = LEGACY_SCRIPTS.reduce((p, src) => p.then(() => loadScript(src)), Promise.resolve());
  }
  return legacyBoot;
}

export interface Slot { target: string; node: ReactNode }

export function LegacyStage({ slots, onError }: { slots: Slot[]; onError?: (err: Error) => void }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [targets, setTargets] = useState<Record<string, HTMLElement> | null>(null);

  useLayoutEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    if (!host.hasChildNodes()) host.innerHTML = legacyMarkup;
    const found: Record<string, HTMLElement> = {};
    for (const slot of slots) {
      const el = host.querySelector<HTMLElement>(slot.target);
      if (!el) throw new Error(`LegacyStage: mount target ${slot.target} missing from legacy markup`);
      el.replaceChildren();
      found[slot.target] = el;
    }
    setTargets(found);
    // Slots are static for the lifetime of the page.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useLayoutEffect(() => {
    // Portals have committed by the time this runs with targets set, so the legacy runtime sees
    // the React-rendered elements it still looks up by id (e.g. drawer frames, status pills).
    if (targets) bootLegacyRuntime().catch(err => onError?.(err));
  }, [targets, onError]);

  return (
    <>
      <div ref={hostRef} id="legacy-stage" style={{ display: 'contents' }} />
      {targets && slots.map(slot => createPortal(slot.node, targets[slot.target], slot.target))}
    </>
  );
}
