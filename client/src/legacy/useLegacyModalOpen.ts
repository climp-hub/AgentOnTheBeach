import { useEffect, useState } from 'react';

/*
 * Migrated modals keep their legacy `.modal` frame element: the runtime's WindowManager (Escape key,
 * backdrop clicks, modal stack, "close all") and the open/close functions all work by toggling the
 * frame's inline `display`. React renders the content into the frame and follows its visibility here,
 * so both worlds agree on whether the modal is open without any duplicated state.
 */
export function useLegacyModalOpen(frameId: string): boolean {
  const [open, setOpen] = useState(() => isOpen(document.getElementById(frameId)));

  useEffect(() => {
    const frame = document.getElementById(frameId);
    if (!frame) return;
    const sync = () => setOpen(isOpen(frame));
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(frame, { attributes: true, attributeFilter: ['style', 'class'] });
    return () => observer.disconnect();
  }, [frameId]);

  return open;
}

function isOpen(frame: HTMLElement | null): boolean {
  return Boolean(frame) && frame!.style.display !== '' && frame!.style.display !== 'none';
}
