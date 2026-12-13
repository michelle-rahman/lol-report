"use client";

import { useState, type ReactNode } from "react";

type MetricStatCardProps = {
  label: string;
  explanation: string;
  note?: string;
  className?: string;
  children: ReactNode;
};

export function MetricStatCard({
  label,
  explanation,
  note,
  className = "app-card rounded-xl p-4",
  children,
}: MetricStatCardProps) {
  const [isExplanationOpen, setIsExplanationOpen] = useState(false);

  return (
    <article className={className}>
      <div className="flex items-start justify-between gap-2">
        <p className="app-kicker text-xs font-semibold uppercase tracking-wide">{label}</p>
        <button
          type="button"
          aria-label={`How ${label} is calculated`}
          aria-expanded={isExplanationOpen}
          onClick={() => setIsExplanationOpen((open) => !open)}
          className="app-button flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold transition"
        >
          ?
        </button>
      </div>
      {isExplanationOpen ? (
        <p className="app-muted mt-2 rounded-lg border border-[var(--button-border)] px-2.5 py-2 text-xs leading-5">
          {explanation}
        </p>
      ) : null}
      {children}
      {note ? (
        <p className="mt-3 rounded-lg border border-rose-300/25 bg-rose-400/10 px-2.5 py-2 text-xs leading-5 text-rose-200">
          {note}
        </p>
      ) : null}
    </article>
  );
}
