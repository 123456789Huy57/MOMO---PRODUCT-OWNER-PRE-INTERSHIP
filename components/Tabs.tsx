'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';

type Tab = 'overview' | 'calendar';
let last: Tab | null = null; // the tab shown before this one, so the bar slides from there

export default function Tabs({ active }: { active: Tab }) {
  const [at, setAt] = useState<Tab>(last ?? active);
  useEffect(() => { last = active; const id = requestAnimationFrame(() => setAt(active)); return () => cancelAnimationFrame(id); }, [active]);
  const cls = (on: boolean) => `flex-1 pb-[12.5px] pt-2.5 text-center text-header-s ${on ? 'font-bold text-pinkdeep' : 'font-medium text-hint'}`;
  return (
    <nav aria-label="Mục" className="relative mx-3 flex">
      <Link href="/" className={cls(active === 'overview')} aria-current={active === 'overview' ? 'page' : undefined}>Tổng quan</Link>
      <Link href="/calendar" className={cls(active === 'calendar')} aria-current={active === 'calendar' ? 'page' : undefined}>Lịch</Link>
      <span aria-hidden="true" className="slide absolute bottom-0 left-0 h-[2.5px] w-1/2 bg-primary" style={{ transform: `translateX(${at === 'overview' ? 0 : 100}%)` }} />
    </nav>
  );
}

