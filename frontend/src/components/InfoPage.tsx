import { type ReactNode } from 'react';

export function InfoPage({ eyebrow, title, children }: { eyebrow: string; title: string; children: ReactNode }) {
  return (
    <div className="mx-auto max-w-3xl rounded-[28px] border border-white/10 bg-[#121416] p-6 md:p-10">
      <div className="text-[10px] uppercase tracking-[0.28em] text-ember">{eyebrow}</div>
      <h1 className="mt-2 font-display text-4xl uppercase text-white md:text-5xl">{title}</h1>
      <div className="mt-6 space-y-4 leading-relaxed text-stone">{children}</div>
    </div>
  );
}
