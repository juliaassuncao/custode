import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { readExcerpt } from './selection';

interface Excerpt {
  text: string;
  anchor: DOMRect;
  left: number;
  top: number;
  width: number;
  height: number;
}

export function useExcerptSelection(articleRef: RefObject<HTMLElement>, actionsRef: RefObject<HTMLElement>, paused = false) {
  const [excerpt, setExcerpt] = useState<Excerpt | null>(null);
  const interacting = useRef(false);

  useLayoutEffect(() => {
    const article = articleRef.current;
    if (!article || paused) return;
    const viewport = window.visualViewport;
    let frame = 0;
    let dismissed = false;
    function update() {
      const left = viewport?.offsetLeft ?? 0;
      const top = viewport?.offsetTop ?? 0;
      const width = viewport?.width ?? document.documentElement.clientWidth;
      const height = viewport?.height ?? window.innerHeight;
      const native = window.getSelection();
      const selected = readExcerpt(article!, native);
      if (dismissed || !selected) {
        const inActions = interacting.current || actionsRef.current?.contains(document.activeElement);
        const actionSelection = !native?.rangeCount || native.isCollapsed || actionsRef.current?.contains(native.anchorNode);
        if (!inActions || !actionSelection || dismissed) setExcerpt(null);
        else setExcerpt(previous => previous && { ...previous, left, top, width, height });
        return;
      }
      const anchor = Array.from(selected.range.getClientRects()).find(rect =>
        rect.width > 0 && rect.height > 0 && rect.bottom > top && rect.top < top + height
        && rect.right > left && rect.left < left + width);
      setExcerpt(anchor ? { text: selected.text, anchor, left, top, width, height } : null);
    }
    function schedule() {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(update);
    }
    function selectionChanged() {
      dismissed = false;
      schedule();
    }
    function interaction(event: Event) {
      interacting.current = event.target instanceof Node && !!actionsRef.current?.contains(event.target);
      schedule();
    }
    function leave(event: FocusEvent) {
      interacting.current = event.relatedTarget instanceof Node && !!actionsRef.current?.contains(event.relatedTarget);
      schedule();
    }
    function key(event: KeyboardEvent) {
      if (event.key === 'Tab' && !event.shiftKey && !event.defaultPrevented
        && (document.activeElement === document.body || document.activeElement === article)
        && actionsRef.current && readExcerpt(article!, window.getSelection())) {
        const action = actionsRef.current.querySelector<HTMLElement>('a[href], button:not(:disabled)');
        if (action) {
          event.preventDefault();
          interacting.current = true;
          action.focus({ preventScroll: true });
        }
        return;
      }
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      dismissed = true;
      interacting.current = false;
      setExcerpt(null);
    }
    document.addEventListener('selectionchange', selectionChanged);
    document.addEventListener('pointerdown', interaction, true);
    document.addEventListener('focusin', interaction);
    document.addEventListener('focusout', leave);
    window.addEventListener('keydown', key);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    viewport?.addEventListener('scroll', schedule);
    viewport?.addEventListener('resize', schedule);
    const observer = new ResizeObserver(schedule);
    observer.observe(article);
    schedule();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      document.removeEventListener('selectionchange', selectionChanged);
      document.removeEventListener('pointerdown', interaction, true);
      document.removeEventListener('focusin', interaction);
      document.removeEventListener('focusout', leave);
      window.removeEventListener('keydown', key);
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      viewport?.removeEventListener('scroll', schedule);
      viewport?.removeEventListener('resize', schedule);
    };
  }, [articleRef, actionsRef, paused]);
  return excerpt;
}
