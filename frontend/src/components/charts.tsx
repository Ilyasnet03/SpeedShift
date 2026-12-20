

export const chartColors = ['#ff5a1f', '#38bdf8', '#34d399', '#fbbf24', '#a78bfa', '#f472b6', '#94a3b8'];

export function DonutChart({ data, centerLabel }: { data: [string, number][]; centerLabel?: string }) {
  const items = data.filter(([, value]) => value > 0);
  const total = items.reduce((sum, [, value]) => sum + value, 0);
  const radius = 40;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;
  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row">
      <div className="relative h-36 w-36 shrink-0">
        <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" role="img" aria-label={items.map(([label, value]) => `${label} : ${value}`).join(', ') || 'Aucune donnée'}>
          <circle cx="50" cy="50" r={radius} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="14" />
          {items.map(([label, value], index) => {
            const length = (value / total) * circumference;
            const segment = <circle key={label} cx="50" cy="50" r={radius} fill="none" stroke={chartColors[index % chartColors.length]} strokeWidth="14" strokeDasharray={`${length} ${circumference - length}`} strokeDashoffset={-offset} />;
            offset += length;
            return segment;
          })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="font-display text-3xl text-white">{total}</span>
          {centerLabel && <span className="text-[10px] uppercase tracking-[0.2em] text-stone/70">{centerLabel}</span>}
        </div>
      </div>
      <ul className="w-full space-y-2 text-sm">
        {items.length === 0 && <li className="text-stone">Aucune donnée.</li>}
        {items.map(([label, value], index) => (
          <li key={label} className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2 text-white"><span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: chartColors[index % chartColors.length] }} /><span className="truncate">{label}</span></span>
            <span className="shrink-0 text-stone">{value} · {Math.round((value / total) * 100)} %</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function AreaChart({ labels, values, showTotal = true }: { labels: string[]; values: number[]; showTotal?: boolean }) {
  const width = 600;
  const height = 160;
  const max = Math.max(1, ...values);
  const step = values.length > 1 ? width / (values.length - 1) : width;
  const points = values.map((value, index) => [index * step, height - (value / max) * (height - 16) - 4] as const);
  const line = points.map(([x, y]) => `${x},${y}`).join(' ');
  return (
    <div>
      <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" className="h-44 w-full text-ember" role="img" aria-label="Courbe des visites">
        {[0.25, 0.5, 0.75].map((ratio) => <line key={ratio} x1="0" x2={width} y1={height * ratio} y2={height * ratio} stroke="rgba(255,255,255,0.06)" />)}
        <polygon points={`0,${height} ${line} ${width},${height}`} fill="currentColor" opacity="0.18" />
        <polyline points={line} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        {points.map(([x, y], index) => <circle key={labels[index]} cx={x} cy={y} r="3" fill="currentColor" vectorEffect="non-scaling-stroke"><title>{`${labels[index]} : ${values[index]}`}</title></circle>)}
      </svg>
      <div className="mt-2 flex justify-between gap-2 text-[10px] text-stone/60">
        {labels.filter((_, index) => index === 0 || index === labels.length - 1 || (labels.length > 4 && index === Math.floor((labels.length - 1) / 2)))
          .map((label) => <span key={label}>{label.slice(8, 10)}/{label.slice(5, 7)}</span>)}
      </div>
      <div className="mt-1 text-xs text-stone/70">Pic : {Math.max(0, ...values)}{showTotal ? ` · Total : ${values.reduce((a, b) => a + b, 0)}` : ''}</div>
    </div>
  );
}
