'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useOnline } from '@/lib/online';

export function BackIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
      <path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function CloseIcon({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

export function PlusIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
      <path d="M7 2v10M2 7h10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** Top navigation: 56px bar, round back button, MoMo Trust Display title (momo-kits header spec). */
export function Header({ title, back = '/', right }: { title: string; back?: string | null; right?: React.ReactNode }) {
  const router = useRouter(), online = useOnline();
  return (
    <header className="flex h-14 items-center gap-2 px-3">
      {back !== null && (
        <button type="button" aria-label="Quay lại" disabled={!online} onClick={() => (back ? router.push(back) : router.back())}
          className="flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-ink disabled:opacity-40">
          <BackIcon />
        </button>
      )}
      <h1 className="flex-1 font-display text-header-m text-ink">{title}</h1>
      {right}
    </header>
  );
}

export function PrototypeTag() {
  return <span className="rounded-s bg-white/80 px-2 py-0.5 text-desc font-semibold text-pinkdeep">Prototype học thuật</span>;
}

export function Section({ label, className = '', children }: { label: string; className?: string; children: React.ReactNode }) {
  return (
    <section aria-label={label} className={`rounded-m bg-white p-4 ${className}`}>
      {children}
    </section>
  );
}

/** `net`: the button stores something, so without a network it waits and says so. */
export function PrimaryButton({ children, onClick, href, disabled, type = 'button', className = '', net = false }: {
  children: React.ReactNode; onClick?: () => void; href?: string; disabled?: boolean; type?: 'button' | 'submit'; className?: string; net?: boolean;
}) {
  const waiting = !useOnline() && net;
  const cls = `press flex min-h-12 w-full items-center justify-center rounded-s bg-solid px-4 text-header font-bold text-white disabled:bg-line2 disabled:text-ink2 ${className}`;
  if (href) return <Link href={href} className={cls}>{children}</Link>;
  return <button type={type} onClick={onClick} disabled={disabled || waiting} className={cls}>{waiting ? 'Chờ có mạng' : children}</button>;
}

export function SecondaryButton({ children, onClick, href, className = '' }: { children: React.ReactNode; onClick?: () => void; href?: string; className?: string }) {
  const cls = `press flex min-h-12 w-full items-center justify-center rounded-s border border-primary bg-white px-4 text-header font-bold text-pinkdeep ${className}`;
  if (href) return <Link href={href} className={cls}>{children}</Link>;
  return <button type="button" onClick={onClick} className={cls}>{children}</button>;
}

export function Chip({ on, onClick, children, className = '' }: { on: boolean; onClick: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={`press min-h-10 rounded-full border px-3.5 text-header-s font-semibold ${on ? 'border-primary bg-solid text-white' : 'border-line2 bg-white text-ink'} ${className}`}>
      {children}
    </button>
  );
}

/** Lets a sheet slide out before `done` runs (at once when the user prefers reduced motion). */
export function useClosing(done: () => void) {
  const [closing, setClosing] = useState(false);
  const last = useRef(done);
  last.current = done;
  const close = useCallback(() => {
    if (!navigator.onLine) return; // the screen underneath could not load; the bar at the top says why
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { last.current(); return; }
    setClosing(true);
    setTimeout(() => { last.current(); }, 180);
  }, []);
  return { closing, close };
}

/** Bottom sheet over a 50% black scrim (momo-kits BottomSheet). */
export function Sheet({ label, onClose, closing = false, children }: { label: string; onClose: () => void; closing?: boolean; children: React.ReactNode }) {
  const box = useRef<HTMLElement>(null);
  useEffect(() => { // the screen reader starts at the sheet, not behind it, and goes back to where it was
    const from = document.activeElement as HTMLElement | null;
    box.current?.focus({ preventScroll: true });
    return () => { if (from?.isConnected && from !== document.body) from.focus({ preventScroll: true }); };
  }, []);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { close.current(); return; }
      if (e.key !== 'Tab' || !box.current) return;
      const all = [...box.current.querySelectorAll<HTMLElement>('a[href],button,input,select,textarea,[tabindex="0"]')].filter((x) => !x.matches(':disabled') && x.offsetParent !== null);
      const at = all.indexOf(document.activeElement as HTMLElement), next = at + (e.shiftKey ? -1 : 1);
      if (at >= 0 && next >= 0 && next < all.length) return; // the browser moves it
      e.preventDefault();
      (e.shiftKey ? all.at(-1) : all[0])?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
  return (
    <div className={`fixed inset-0 z-40 mx-auto flex max-w-[430px] flex-col justify-end overflow-hidden ${closing ? 'closing' : ''}`}>
      <button type="button" aria-label="Đóng" tabIndex={-1} onClick={onClose} className="scrim absolute inset-0 bg-black/50" />
      <section ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={label} className="sheet relative outline-none flex max-h-[90dvh] flex-col gap-3.5 overflow-y-auto rounded-t-l bg-white px-4 pb-6 pt-2 scroll-pb-36 [&>*]:shrink-0">
        <span aria-hidden="true" className="mx-auto h-1 w-10 rounded-s bg-line2" />
        {children}
      </section>
    </div>
  );
}

export function Spinner() {
  return <div role="status" aria-label="Đang tải" className="mx-auto my-16 h-8 w-8 animate-spin rounded-full border-2 border-line2 border-t-primary" />;
}

/** Shown instead of the form while nobody knows whether the money was saved, so the amount cannot change in between. */
export function Unsure({ lines, busy, onCheck }: { lines: { name: string; amount: string }[]; busy: boolean; onCheck: () => void }) {
  return (
    <section role="alert" aria-label="Chưa rõ kết quả" className="flex flex-col gap-3 rounded-m bg-tonal p-4">
      <h2 className="text-header font-bold">Chưa biết đã ghi hay chưa</h2>
      <ul className="flex flex-col gap-1 text-body">
        {lines.map((l, i) => <li key={i} className="flex justify-between gap-3"><span>{l.name}</span><span className="num shrink-0 font-semibold">{l.amount}</span></li>)}
      </ul>
      <p className="text-body text-ink2">Máy chủ chưa kịp trả lời. Bấm Kiểm tra lại, khoản này chỉ được ghi một lần.</p>
      <PrimaryButton net onClick={onCheck} disabled={busy}>{busy ? 'Đang kiểm tra...' : 'Kiểm tra lại'}</PrimaryButton>
    </section>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <p role="alert" className="flex items-center justify-between gap-3 rounded-s bg-[#FEE8EA] px-3 py-2 text-body text-[#C41B24]">
      {message}
      {onRetry && <button type="button" onClick={onRetry} className="min-h-6 shrink-0 font-semibold underline underline-offset-4">Thử lại</button>}
    </p>
  );
}

/** Arrow keys inside a group of tabs or radio buttons: the next one gets the focus and is chosen. */
export function arrows<T>(ids: readonly T[], at: T, choose: (id: T) => void) {
  return (e: React.KeyboardEvent<HTMLElement>) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const i = (ids.indexOf(at) + step + ids.length) % ids.length;
    choose(ids[i]);
    e.currentTarget.querySelectorAll<HTMLElement>('[role=tab],[role=radio]')[i]?.focus();
  };
}
