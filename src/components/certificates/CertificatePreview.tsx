'use client';

// A certificate exactly as it will print, drawn by the backend (the one place
// a design becomes a page) and shown in a frame scaled to fit its box. The
// answer loads its fonts from this app's own /report-fonts and
// /certificate-fonts, so the frame is same-origin; it carries no script.
//
// Two frames take turns: the next drawing loads behind the one on screen and
// is swapped in when it is ready, so typing in the builder never flashes.

import { useEffect, useMemo, useRef, useState } from 'react';
import { previewCertificate } from '@/services/certificateTemplateService';
import type { CertificatePreviewRequest } from '@/services/types/certificateTemplate';
import { fitScale } from '@/lib/certificateDesign';

const PAGE = { letter: { width: 1056, height: 816 }, a4: { width: 1123, height: 794 } } as const;
type Page = { width: number; height: number };
type Slot = { html: string | null; page: Page };

interface Props {
  request: CertificatePreviewRequest;
  /** Wait this long after the last change before asking again (typing). */
  debounceMs?: number;
  className?: string;
  /** Accessible name of the picture. */
  label?: string;
  /**
   * The frame on screen, each time it changes (the free layout editor moves a
   * piece inside it while dragging, before the backend redraws).
   */
  onFrame?: (frame: HTMLIFrameElement | null) => void;
  /** Drawn over the certificate, the same size (the editor's selection and handles). */
  children?: React.ReactNode;
}

export default function CertificatePreview({ request, debounceMs = 150, className = '', label = 'Certificate preview', onFrame, children }: Props) {
  const key = useMemo(() => JSON.stringify(request), [request]);
  const paper = request.paper ?? request.design?.paper ?? 'letter';
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [slots, setSlots] = useState<[Slot, Slot]>([
    { html: null, page: PAGE[paper] },
    { html: null, page: PAGE[paper] },
  ]);
  const [front, setFront] = useState<0 | 1>(0);
  const frames = useRef<[HTMLIFrameElement | null, HTMLIFrameElement | null]>([null, null]);
  useEffect(() => {
    onFrame?.(slots[front].html ? frames.current[front] : null);
  }, [front, slots, onFrame]);
  const [failed, setFailed] = useState(false);
  const latest = useRef(0);
  const frontRef = useRef<0 | 1>(0);
  const slotsRef = useRef(slots);
  useEffect(() => {
    slotsRef.current = slots;
  }, [slots]);
  // The drawing the latest answer asked for: a frame that finishes loading an
  // older one stays behind.
  const wanted = useRef<string | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const turn = ++latest.current;
    const timer = setTimeout(() => {
      previewCertificate(JSON.parse(key) as CertificatePreviewRequest)
        .then((res) => {
          if (turn !== latest.current) return; // a newer change is already on its way
          const back = frontRef.current === 0 ? 1 : 0;
          setFailed(false);
          wanted.current = res.html;
          // The back frame already holds this drawing (a change undone): it
          // won't load again, so bring it forward now.
          if (slotsRef.current[back].html === res.html) {
            frontRef.current = back;
            setFront(back);
            return;
          }
          if (slotsRef.current[frontRef.current].html === res.html) return;
          setSlots((prev) => {
            const next: [Slot, Slot] = [prev[0], prev[1]];
            next[back] = { html: res.html, page: res.page };
            return next;
          });
        })
        .catch(() => {
          if (turn === latest.current) setFailed(true);
        });
    }, debounceMs);
    return () => clearTimeout(timer);
  }, [key, debounceMs]);

  const bringForward = (index: 0 | 1) => {
    if (!slots[index].html || index === frontRef.current) return;
    if (slots[index].html !== wanted.current) return;
    frontRef.current = index;
    setFront(index);
  };

  const shown = slots[front].html ? slots[front].page : PAGE[paper];
  const drawn = slots.some((s) => s.html);

  return (
    <div
      ref={box}
      {...(children ? {} : { role: 'img', 'aria-label': label })}
      className={`relative w-full overflow-hidden bg-white shadow-[0_1px_2px_rgba(15,23,42,0.08),0_14px_34px_-18px_rgba(15,23,42,0.35)] ${className}`}
      style={{ aspectRatio: `${shown.width} / ${shown.height}` }}
    >
      {slots.map((slot, i) =>
        slot.html ? (
          <iframe
            key={i}
            ref={(node) => {
              frames.current[i as 0 | 1] = node;
            }}
            title={label}
            tabIndex={-1}
            aria-hidden="true"
            sandbox="allow-same-origin"
            srcDoc={slot.html}
            onLoad={() => bringForward(i as 0 | 1)}
            className="pointer-events-none absolute left-0 top-0 origin-top-left border-0"
            style={{
              width: slot.page.width,
              height: slot.page.height,
              transform: `scale(${fitScale(width, slot.page.width)})`,
              opacity: i === front ? 1 : 0,
              zIndex: i === front ? 1 : 0,
            }}
          />
        ) : null,
      )}
      {children}
      {!drawn && !failed && <div className="absolute inset-0 animate-pulse bg-slate-100" />}
      {failed && !drawn && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-50 px-4 text-center text-xs text-slate-500">
          The preview could not be drawn. Check your connection and try again.
        </div>
      )}
    </div>
  );
}
