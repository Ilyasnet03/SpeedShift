import { type CSSProperties, type ReactNode, useEffect, useId, useMemo, useRef, useState } from 'react';
import { motion, useMotionValue, useReducedMotion, useSpring, useTransform } from 'framer-motion';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';

/*
 * Graphiques du tableau de bord.
 * Couleurs : palette catégorielle validée (daltonisme) exposée en variables CSS
 * `--series-1` … `--series-8`, avec un pas dédié au thème clair et au thème sombre.
 * Les teintes sont attribuées dans l'ordre, jamais recyclées : au-delà, on regroupe en « Autres ».
 */

export const seriesColor = (index: number) => `var(--series-${(index % 8) + 1})`;
/** Conservé pour compatibilité avec les anciens appels. */
export const chartColors = Array.from({ length: 8 }, (_, index) => seriesColor(index));

const nf = new Intl.NumberFormat('fr-FR');
export const formatNumber = (value: number) => nf.format(Math.round(value));
export const formatPercent = (ratio: number, digits = 0) => `${(ratio * 100).toLocaleString('fr-FR', { maximumFractionDigits: digits })} %`;
const shortDate = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
const longDate = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });

function useElementWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const update = () => setWidth(element.clientWidth);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Courbe monotone (pas de dépassement sous zéro entre deux points). */
function monotonePath(points: [number, number][]) {
  if (points.length === 0) return '';
  if (points.length === 1) return `M${points[0][0]},${points[0][1]}`;
  const n = points.length;
  const dx: number[] = [];
  const slope: number[] = [];
  for (let i = 0; i < n - 1; i += 1) {
    dx.push(points[i + 1][0] - points[i][0]);
    slope.push((points[i + 1][1] - points[i][1]) / (dx[i] || 1));
  }
  const tangent = [slope[0]];
  for (let i = 1; i < n - 1; i += 1) tangent.push(slope[i - 1] * slope[i] <= 0 ? 0 : (slope[i - 1] + slope[i]) / 2);
  tangent.push(slope[n - 2]);
  for (let i = 0; i < n - 1; i += 1) {
    if (slope[i] === 0) { tangent[i] = 0; tangent[i + 1] = 0; continue; }
    const a = tangent[i] / slope[i];
    const b = tangent[i + 1] / slope[i];
    const h = Math.hypot(a, b);
    if (h > 3) { tangent[i] = (3 / h) * a * slope[i]; tangent[i + 1] = (3 / h) * b * slope[i]; }
  }
  let d = `M${points[0][0]},${points[0][1]}`;
  for (let i = 0; i < n - 1; i += 1) {
    const third = dx[i] / 3;
    d += ` C${points[i][0] + third},${points[i][1] + tangent[i] * third} ${points[i + 1][0] - third},${points[i + 1][1] - tangent[i + 1] * third} ${points[i + 1][0]},${points[i + 1][1]}`;
  }
  return d;
}

const niceMax = (value: number) => {
  if (value <= 4) return 4;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const step = [1, 2, 2.5, 5, 10].find((candidate) => candidate * magnitude >= value / 4) ?? 10;
  return Math.ceil(value / (step * magnitude)) * step * magnitude;
};

export type TrendSeries = { label: string; values: number[]; color?: string };

/** Courbe(s) dans le temps, un seul axe, réticule + infobulle au survol. */
export function TrendChart({ dates, series, height = 220, format = formatNumber, ariaLabel }: {
  dates: string[];
  series: TrendSeries[];
  height?: number;
  format?: (value: number) => string;
  ariaLabel: string;
}) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const gradientId = useId().replace(/:/g, '');
  const [hover, setHover] = useState<number | null>(null);
  const pad = { top: 12, right: 12, bottom: 26, left: 40 };
  const plotW = Math.max(0, width - pad.left - pad.right);
  const plotH = height - pad.top - pad.bottom;
  const max = niceMax(Math.max(1, ...series.flatMap((item) => item.values)));
  const x = (index: number) => pad.left + (dates.length > 1 ? (index / (dates.length - 1)) * plotW : plotW / 2);
  const y = (value: number) => pad.top + plotH - (value / max) * plotH;
  const ticks = [0, 0.5, 1].map((ratio) => ratio * max);
  const tickIndexes = dates.length <= 1 ? [0] : [...new Set([0, Math.round((dates.length - 1) / 2), dates.length - 1])];

  const onMove = (clientX: number, target: SVGSVGElement) => {
    if (dates.length === 0) return;
    const rect = target.getBoundingClientRect();
    const ratio = (clientX - rect.left - pad.left) / Math.max(1, plotW);
    setHover(Math.min(dates.length - 1, Math.max(0, Math.round(ratio * (dates.length - 1)))));
  };

  return (
    <div className="space-y-3">
      {series.length > 1 && (
        <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-stone">
          {series.map((item, index) => (
            <li key={item.label} className="inline-flex items-center gap-1.5"><span className="h-0.5 w-4 rounded-full" style={{ background: item.color ?? seriesColor(index) }} />{item.label}</li>
          ))}
        </ul>
      )}
      <div ref={ref} className="relative w-full" style={{ height }}>
        {width > 0 && (
          <svg width={width} height={height} role="img" aria-label={ariaLabel} className="block touch-pan-y select-none"
            onPointerMove={(event) => onMove(event.clientX, event.currentTarget)}
            onPointerDown={(event) => onMove(event.clientX, event.currentTarget)}
            onPointerLeave={() => setHover(null)}>
            <defs>
              <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0%" stopColor={series[0]?.color ?? seriesColor(0)} stopOpacity="0.28" />
                <stop offset="100%" stopColor={series[0]?.color ?? seriesColor(0)} stopOpacity="0" />
              </linearGradient>
            </defs>
            {ticks.map((tick) => (
              <g key={tick}>
                <line x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} className="chart-grid" strokeDasharray={tick === 0 ? undefined : '3 4'} />
                <text x={pad.left - 8} y={y(tick)} dy="0.32em" textAnchor="end" className="chart-axis">{format(tick)}</text>
              </g>
            ))}
            {tickIndexes.map((index) => (
              <text key={index} x={x(index)} y={height - 6} textAnchor={index === 0 && dates.length > 1 ? 'start' : index === dates.length - 1 && dates.length > 1 ? 'end' : 'middle'} className="chart-axis">{shortDate(dates[index])}</text>
            ))}
            {series.map((item, seriesIndex) => {
              const points = item.values.map((value, index) => [x(index), y(value)] as [number, number]);
              const line = monotonePath(points);
              const color = item.color ?? seriesColor(seriesIndex);
              return (
                <g key={item.label} className="chart-reveal">
                  {seriesIndex === 0 && points.length > 1 && (
                    <path d={`${line} L${points[points.length - 1][0]},${y(0)} L${points[0][0]},${y(0)} Z`} fill={`url(#${gradientId})`} />
                  )}
                  <path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
                  {points.length === 1 && <circle cx={points[0][0]} cy={points[0][1]} r={4} fill={color} />}
                </g>
              );
            })}
            {hover !== null && (
              <g pointerEvents="none">
                <line x1={x(hover)} x2={x(hover)} y1={pad.top} y2={pad.top + plotH} className="chart-crosshair" />
                {series.map((item, index) => (
                  <circle key={item.label} cx={x(hover)} cy={y(item.values[hover] ?? 0)} r={4.5} fill={item.color ?? seriesColor(index)} className="chart-marker" />
                ))}
              </g>
            )}
          </svg>
        )}
        {hover !== null && width > 0 && (
          <div className="chart-tooltip" style={{ left: Math.min(Math.max(x(hover), 90), width - 90), top: 0 }}>
            <div className="chart-tooltip__title">{longDate(dates[hover])}</div>
            {series.map((item, index) => (
              <div key={item.label} className="chart-tooltip__row">
                <span className="inline-flex items-center gap-1.5"><span className="h-2 w-2 rounded-full" style={{ background: item.color ?? seriesColor(index) }} />{item.label}</span>
                <strong className="tabular">{format(item.values[hover] ?? 0)}</strong>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

/** Colonnes simples (ex. visites par heure). */
export function ColumnChart({ items, height = 160, format = formatNumber, ariaLabel, highlightMax = true }: {
  items: { key: string; label: string; value: number; tooltip?: string }[];
  height?: number;
  format?: (value: number) => string;
  ariaLabel: string;
  highlightMax?: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...items.map((item) => item.value));
  const peak = items.findIndex((item) => item.value === max);
  const labelEvery = Math.ceil(items.length / 8);
  return (
    <div role="img" aria-label={ariaLabel} className="relative">
      <div className="flex items-end gap-[2px]" style={{ height }}>
        {items.map((item, index) => (
          <div key={item.key} className="relative flex h-full flex-1 items-end" onPointerEnter={() => setHover(index)} onPointerLeave={() => setHover(null)} onPointerDown={() => setHover(index)}>
            <motion.div
              className="w-full rounded-t-[4px]"
              style={{ background: highlightMax && index === peak && item.value > 0 ? 'var(--accent)' : 'var(--series-1)', opacity: hover === null || hover === index ? 1 : 0.45 }}
              initial={{ height: 0 }}
              animate={{ height: `${Math.max(item.value > 0 ? 3 : 1, (item.value / max) * 100)}%` }}
              transition={{ duration: 0.6, delay: index * 0.015, ease: [0.22, 1, 0.36, 1] }}
            />
            {hover === index && (
              <div className="chart-tooltip" style={{ left: '50%', bottom: '100%', top: 'auto' }}>
                <div className="chart-tooltip__title">{item.tooltip ?? item.label}</div>
                <div className="chart-tooltip__row"><strong className="tabular">{format(item.value)}</strong></div>
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="mt-2 flex gap-[2px]">
        {items.map((item, index) => <span key={item.key} className="chart-axis flex-1 text-center">{index % labelEvery === 0 ? item.label : ''}</span>)}
      </div>
    </div>
  );
}

/** Anneau de répartition. Au-delà de 6 parts, le reste est regroupé en « Autres ». */
export function DonutChart({ data, centerLabel, format = formatNumber }: { data: [string, number][]; centerLabel?: string; format?: (value: number) => string }) {
  const [hover, setHover] = useState<number | null>(null);
  const items = useMemo(() => {
    const positive = data.filter(([, value]) => value > 0);
    if (positive.length <= 6) return positive;
    const rest = positive.slice(5).reduce((sum, [, value]) => sum + value, 0);
    return [...positive.slice(0, 5), ['Autres', rest] as [string, number]];
  }, [data]);
  const total = items.reduce((sum, [, value]) => sum + value, 0);
  const radius = 42;
  const circumference = 2 * Math.PI * radius;
  const gap = items.length > 1 ? 1.6 : 0;
  let offset = 0;
  const shown = hover !== null ? items[hover] : null;
  return (
    <div className="donut-layout flex flex-col items-center gap-5">
      <div className="relative h-36 w-36 shrink-0">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" role="img" aria-label={items.map(([label, value]) => `${label} : ${format(value)}`).join(', ') || 'Aucune donnée'}>
          <circle cx="50" cy="50" r={radius} fill="none" className="chart-track" strokeWidth="10" />
          {items.map(([label, value], index) => {
            const length = Math.max(0, (value / total) * circumference - gap);
            const segment = (
              <motion.circle key={label} cx="50" cy="50" r={radius} fill="none" stroke={seriesColor(index)} strokeWidth={hover === index ? 13 : 10} strokeLinecap="butt"
                strokeDasharray={`${length} ${circumference - length}`} strokeDashoffset={-offset}
                initial={{ opacity: 0 }} animate={{ opacity: hover === null || hover === index ? 1 : 0.35 }} transition={{ duration: 0.4, delay: index * 0.06 }}
                onPointerEnter={() => setHover(index)} onPointerLeave={() => setHover(null)} style={{ cursor: 'default', transition: 'stroke-width 200ms ease' }} />
            );
            offset += (value / total) * circumference;
            return segment;
          })}
        </svg>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
          <span className="tabular text-2xl font-semibold text-white">{format(shown ? shown[1] : total)}</span>
          <span className="line-clamp-1 text-[10px] uppercase tracking-[0.16em] text-stone/70">{shown ? shown[0] : centerLabel}</span>
        </div>
      </div>
      <ul className="w-full space-y-1.5 text-sm">
        {items.length === 0 && <li className="text-stone">Aucune donnée.</li>}
        {items.map(([label, value], index) => (
          <li key={label} onPointerEnter={() => setHover(index)} onPointerLeave={() => setHover(null)} className={`flex items-center justify-between gap-3 rounded-lg px-2 py-1 transition-colors ${hover === index ? 'bg-white/5' : ''}`}>
            <span className="flex min-w-0 items-center gap-2 text-white"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: seriesColor(index) }} /><span className="truncate">{label}</span></span>
            <span className="tabular shrink-0 text-stone">{format(value)} · {Math.round((value / total) * 100)} %</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Classement horizontal : libellé, barre proportionnelle, valeur et part. */
export function RankList({ items, total, format = formatNumber, empty = 'Aucune donnée.', limit = 6, expandable = false }: {
  items: { label: ReactNode; value: number; key?: string; hint?: string }[];
  total?: number;
  format?: (value: number) => string;
  empty?: string;
  limit?: number;
  /** Ajoute « Afficher plus / moins » pour parcourir toute la liste par paliers de `limit`. */
  expandable?: boolean;
}) {
  const [visible, setVisible] = useState(limit);
  const count = expandable ? Math.min(Math.max(visible, limit), items.length) : limit;
  const shown = items.slice(0, count);
  const max = Math.max(1, ...shown.map((item) => item.value));
  const sum = total ?? items.reduce((acc, item) => acc + item.value, 0);
  if (shown.length === 0) return <p className="text-sm text-stone">{empty}</p>;
  return (
    <ul className="space-y-3">
      {shown.map((item, index) => (
        <li key={item.key ?? String(index)} className="space-y-1.5">
          <div className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-white" title={item.hint}>{item.label}</span>
            <span className="tabular shrink-0 text-stone">{format(item.value)}{sum > 0 && <span className="ml-1.5 text-xs text-stone/60">{Math.round((item.value / sum) * 100)} %</span>}</span>
          </div>
          <div className="chart-track-bar h-1.5 overflow-hidden rounded-full">
            <motion.div className="h-full rounded-full" style={{ background: index === 0 ? 'var(--accent)' : 'var(--series-1)' }} initial={{ width: 0 }} animate={{ width: `${(item.value / max) * 100}%` }} transition={{ duration: 0.7, delay: index * 0.05, ease: [0.22, 1, 0.36, 1] }} />
          </div>
        </li>
      ))}
      {expandable && items.length > limit && (
        <li className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
          <span className="text-stone/70">{formatNumber(shown.length)} sur {formatNumber(items.length)}</span>
          <span className="flex gap-2">
            {count > limit && <button type="button" className="press rounded-full px-2.5 py-1 font-medium text-ember hover:bg-ember/10" onClick={() => setVisible(limit)}>Afficher moins</button>}
            {count < items.length && <button type="button" className="press rounded-full px-2.5 py-1 font-medium text-ember hover:bg-ember/10" onClick={() => setVisible(count + limit)}>Afficher plus ({formatNumber(Math.min(limit, items.length - count))})</button>}
          </span>
        </li>
      )}
    </ul>
  );
}

export function Sparkline({ values, color = 'var(--accent)', height = 36 }: { values: number[]; color?: string; height?: number }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const max = Math.max(1, ...values);
  const points = values.map((value, index) => [values.length > 1 ? (index / (values.length - 1)) * width : width / 2, height - 3 - (value / max) * (height - 6)] as [number, number]);
  return (
    <div ref={ref} className="w-full" style={{ height }} aria-hidden="true">
      {width > 0 && values.length > 1 && (
        <svg width={width} height={height} className="block overflow-visible">
          <path d={monotonePath(points)} fill="none" stroke={color} strokeWidth={1.75} strokeLinecap="round" opacity={0.9} />
        </svg>
      )}
    </div>
  );
}

/** Variation en %, avec flèche + texte (jamais la couleur seule). */
export function Delta({ current, previous, label = 'vs période préc.' }: { current: number; previous: number | null; label?: string }) {
  if (previous === null) return null;
  if (previous === 0 && current === 0) return <span className="delta delta--flat"><Minus size={12} aria-hidden="true" />stable <span className="delta__hint">{label}</span></span>;
  if (previous === 0) return <span className="delta delta--up"><ArrowUpRight size={12} aria-hidden="true" />nouveau <span className="delta__hint">{label}</span></span>;
  const change = (current - previous) / previous;
  const flat = Math.abs(change) < 0.005;
  const Icon = flat ? Minus : change > 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <span className={`delta ${flat ? 'delta--flat' : change > 0 ? 'delta--up' : 'delta--down'}`}>
      <Icon size={12} aria-hidden="true" />{flat ? 'stable' : `${change > 0 ? '+' : '−'}${Math.abs(change * 100).toLocaleString('fr-FR', { maximumFractionDigits: Math.abs(change) < 0.1 ? 1 : 0 })} %`}
      <span className="delta__hint">{label}</span>
    </span>
  );
}

export function KpiCard({ label, value, hint, delta, spark, icon, tone }: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  delta?: ReactNode;
  spark?: number[];
  icon?: ReactNode;
  /** « alert » : chiffre qui demande une action (ex. signalements ouverts). */
  tone?: 'alert';
}) {
  // Inclinaison 3D qui suit la souris ; rien au toucher ni si l'utilisateur réduit les animations.
  const reduce = useReducedMotion();
  const px = useMotionValue(0.5);
  const py = useMotionValue(0.5);
  const spring = { stiffness: 260, damping: 22, mass: 0.6 };
  const rotateX = useSpring(useTransform(py, [0, 1], [6, -6]), spring);
  const rotateY = useSpring(useTransform(px, [0, 1], [-6, 6]), spring);
  const glareX = useTransform(px, (v) => `${v * 100}%`);
  const glareY = useTransform(py, (v) => `${v * 100}%`);
  return (
    <motion.div className="h-full" initial={{ opacity: 0, y: 14, rotateX: -14 }} animate={{ opacity: 1, y: 0, rotateX: 0 }} transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }} style={{ transformPerspective: 900, transformOrigin: 'center top' }}>
    <motion.article
      className={`kpi-card h-full${tone === 'alert' ? ' kpi-card--alert' : ''}`}
      style={reduce ? undefined : ({ rotateX, rotateY, transformPerspective: 900, '--glare-x': glareX, '--glare-y': glareY } as unknown as CSSProperties)}
      onPointerMove={(event) => {
        if (reduce || event.pointerType !== 'mouse') return;
        const box = event.currentTarget.getBoundingClientRect();
        px.set((event.clientX - box.left) / box.width);
        py.set((event.clientY - box.top) / box.height);
      }}
      onPointerLeave={() => { px.set(0.5); py.set(0.5); }}
    >
      <span className="kpi-card__glare" aria-hidden="true" />
      <div className="kpi-card__body">
        <div className="flex items-center justify-between gap-2">
          <h3 className="kpi-card__label">{label}</h3>
          {icon && <span className="kpi-card__icon" aria-hidden="true">{icon}</span>}
        </div>
        <p className="kpi-card__value tabular">{value}</p>
        {delta && <div className="mt-1">{delta}</div>}
        {hint && <p className="mt-1 text-xs text-stone/70">{hint}</p>}
        {spark && spark.length > 1 && <div className="mt-3"><Sparkline values={spark} /></div>}
      </div>
    </motion.article>
    </motion.div>
  );
}

/** Entonnoir : chaque étape en barre, avec le taux de passage depuis l'étape précédente. */
export function FunnelChart({ steps }: { steps: { label: string; value: number | null }[] }) {
  const first = steps[0]?.value ?? 0;
  return (
    <ol className="space-y-3">
      {steps.map((step, index) => {
        const previous = index > 0 ? steps[index - 1].value : null;
        const rate = step.value != null && previous ? step.value / previous : null;
        return (
          <li key={step.label} className="space-y-1.5">
            <div className="flex items-baseline justify-between gap-3 text-sm">
              <span className="text-white"><span className="mr-2 text-stone/60">{index + 1}.</span>{step.label}</span>
              <span className="tabular text-stone">{step.value == null ? 'Indisponible' : formatNumber(step.value)}{rate != null && <span className="ml-2 text-xs text-stone/60">{formatPercent(rate, 1)} de l'étape préc.</span>}</span>
            </div>
            <div className="chart-track-bar h-3 overflow-hidden rounded-md">
              <motion.div className="h-full rounded-md" style={{ background: seriesColor(0), opacity: 1 - index * 0.18 }} initial={{ width: 0 }} animate={{ width: `${first > 0 && step.value != null ? Math.max(1.5, (step.value / first) * 100) : 0}%` }} transition={{ duration: 0.7, delay: index * 0.1, ease: [0.22, 1, 0.36, 1] }} />
            </div>
          </li>
        );
      })}
    </ol>
  );
}

/** Vue tableau repliable des données d'un graphique (accessibilité, vérification). */
export function DataDetails({ summary = 'Voir les données', headers, rows }: { summary?: string; headers: string[]; rows: (string | number)[][] }) {
  return (
    <details className="chart-details">
      <summary>{summary}</summary>
      <div className="mt-2 max-h-64 overflow-auto">
        <table className="w-full text-left text-sm">
          <thead className="text-xs uppercase text-stone/70"><tr>{headers.map((header) => <th key={header} className="py-2 pr-3 font-medium">{header}</th>)}</tr></thead>
          <tbody>{rows.map((row, index) => <tr key={index} className="border-t border-white/5">{row.map((cell, cellIndex) => <td key={cellIndex} className="tabular py-1.5 pr-3 text-stone">{cell}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </details>
  );
}

/** Ancienne API conservée : redirige vers TrendChart. */
export function AreaChart({ labels, values }: { labels: string[]; values: number[]; showTotal?: boolean }) {
  return <TrendChart dates={labels} series={[{ label: 'Visiteurs uniques', values, color: 'var(--accent)' }]} ariaLabel="Courbe des visites" />;
}
