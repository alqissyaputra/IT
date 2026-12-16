import React from 'react';
import { ArrowUpRight } from 'lucide-react';

interface StatCardProps {
  title: string;
  count: number;
  total?: number;
  percentage?: number;
  icon: React.ReactNode;
  colorClass: string;
  bgLightClass: string;
  borderClass: string;
  subtext?: string;
  onClick?: () => void;
}

export function StatCard({
  title,
  count,
  total,
  percentage,
  icon,
  colorClass,
  bgLightClass,
  borderClass,
  subtext,
  onClick,
}: StatCardProps) {
  const calculatedPercent = percentage ?? (total && total > 0 ? Math.round((count / total) * 100) : 0);
  const clampedRatio = Math.max(0, Math.min(calculatedPercent, 100)) / 100;

  const baseClass = `w-full text-left p-5 rounded-2xl bg-white border ${borderClass} shadow-sm group relative overflow-hidden transition-[transform,translate,box-shadow,border-color,background-color] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none motion-reduce:transform-none ${
    onClick
      ? 'cursor-pointer hover:-translate-y-1 hover:shadow-lg hover:bg-slate-50/40 active:translate-y-0 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/70 focus-visible:ring-offset-2'
      : 'hover:-translate-y-0.5 hover:shadow-md'
  }`;

  const content = (
    <>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-br from-white/0 via-white/0 to-slate-100/50 opacity-0 group-hover:opacity-100 transition-opacity duration-200 motion-reduce:transition-none"
      />

      <div className="relative flex items-start justify-between mb-3 gap-2">
        <div className="flex items-start gap-1.5 min-w-0">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500 leading-snug">
            {title}
          </span>
          {onClick && (
            <ArrowUpRight
              aria-hidden="true"
              className="w-3.5 h-3.5 mt-0.5 text-slate-400 shrink-0 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-[opacity,transform,translate] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none"
            />
          )}
        </div>
        <div
          className={`p-2.5 rounded-xl ${bgLightClass} ${colorClass} shrink-0 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-110 group-hover:-rotate-3 motion-reduce:transition-none motion-reduce:transform-none`}
        >
          {icon}
        </div>
      </div>

      <div className="relative flex items-baseline justify-between gap-2 tabular-nums">
        <div className="transition-[transform,translate] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-0.5 motion-reduce:transition-none motion-reduce:transform-none">
          <span className="text-3xl font-black text-slate-900 tracking-tight">{count}</span>
          {total !== undefined && (
            <span className="text-xs text-slate-400 font-medium ml-1">/ {total} Siswa</span>
          )}
        </div>
        {calculatedPercent > 0 && (
          <span
            className={`text-xs font-bold px-2 py-0.5 rounded-full ${bgLightClass} ${colorClass} transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-105 motion-reduce:transition-none motion-reduce:transform-none`}
          >
            {calculatedPercent}%
          </span>
        )}
      </div>

      {subtext && (
        <p className="relative text-[11px] text-slate-400 mt-2 font-medium transition-colors duration-200 group-hover:text-slate-600 motion-reduce:transition-none">
          {subtext}
        </p>
      )}

      {/* Subtle indicator bar using compositor-only scaleX */}
      <div className="relative w-full bg-slate-100 h-1.5 rounded-full mt-3 overflow-hidden">
        <div
          className={`w-full h-full rounded-full origin-left transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] motion-reduce:transition-none ${colorClass.replace('text-', 'bg-')}`}
          style={{ transform: `scaleX(${clampedRatio})` }}
        />
      </div>
    </>
  );

  if (onClick) {
    return (
      <button type="button" onClick={onClick} className={baseClass}>
        {content}
      </button>
    );
  }

  return <div className={baseClass}>{content}</div>;
}

