import { useEffect, useMemo, useRef, useState } from 'react';

type P = [number, number];
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Snowflake } from 'lucide-react';
import logoSpeedshift from '../assets/logo-speedshift.jpeg';
import { celebratedYear, isNewYearWindow, setSnowEnabled, useSnowEnabled } from '../lib/festive';

/* ------------------------------------------------------------------ Guirlande lumineuse */

const BULB_COLORS = ['#ff3b30', '#ffb020', '#19c46b', '#2f8cff', '#ffe2a0'];
const HOOK_GAP = 96;
const BULB_GAP = 24;
const SAG = 8;

/** Graine pseudo-aléatoire stable, pour que la guirlande et la neige restent identiques d'un rendu à l'autre. */
function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function useViewportWidth() {
  const [width, setWidth] = useState(() => window.innerWidth);
  useEffect(() => {
    const onResize = () => setWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);
  return width;
}

/**
 * Guirlande d'ampoules en verre (type C9) sur un fil torsadé qui pend entre des crochets.
 * Chaque ampoule a son reflet, son halo et un scintillement irrégulier.
 */
export function ChristmasLights() {
  const width = useViewportWidth();
  const { wire, bulbs, hooks } = useMemo(() => {
    const random = seeded(1225);
    const spans = Math.ceil(width / HOOK_GAP) + 1;
    let path = '';
    const hookList: number[] = [];
    const list: { x: number; y: number; angle: number; color: number; duration: number; delay: number }[] = [];
    for (let i = 0; i < spans; i += 1) {
      const x0 = i * HOOK_GAP;
      const x1 = x0 + HOOK_GAP;
      hookList.push(x0);
      path += `${i === 0 ? `M${x0} 2` : ''} Q${x0 + HOOK_GAP / 2} ${2 + SAG * 2} ${x1} 2`;
      for (let b = 0; b < HOOK_GAP / BULB_GAP; b += 1) {
        const k = (b + 0.5) / (HOOK_GAP / BULB_GAP);
        const x = x0 + HOOK_GAP * k;
        const y = 2 + 2 * k * (1 - k) * SAG * 2;
        const slope = (1 - 2 * k) * SAG * 4 / HOOK_GAP;
        list.push({ x, y, angle: -slope * 40 + (random() - 0.5) * 16, color: list.length % BULB_COLORS.length, duration: 2.6 + random() * 3.4, delay: -random() * 6 });
      }
    }
    return { wire: path, bulbs: list, hooks: hookList };
  }, [width]);

  return (
    <div className="xmas-lights" aria-hidden="true">
      <svg width={width} height="30" viewBox={`0 0 ${width} 30`}>
        <defs>
          {BULB_COLORS.map((color, i) => (
            <g key={color}>
              <radialGradient id={`bulb-glass-${i}`} cx="35%" cy="30%" r="80%">
                <stop offset="0" stopColor="#ffffff" stopOpacity="0.95" />
                <stop offset="0.28" stopColor={color} />
                <stop offset="1" stopColor={color} stopOpacity="0.85" />
              </radialGradient>
              <radialGradient id={`bulb-glow-${i}`}>
                <stop offset="0" stopColor={color} stopOpacity="0.75" />
                <stop offset="0.45" stopColor={color} stopOpacity="0.22" />
                <stop offset="1" stopColor={color} stopOpacity="0" />
              </radialGradient>
            </g>
          ))}
        </defs>
        <path d={wire} fill="none" stroke="#1d3424" strokeWidth="1.5" />
        <path d={wire} fill="none" stroke="#3b6a48" strokeWidth="0.7" strokeDasharray="2.4 1.8" />
        {hooks.map((x) => <circle key={x} cx={x} cy="2" r="1.4" fill="#2a2f2b" />)}
        {bulbs.map((bulb, i) => (
          <g key={i} transform={`translate(${bulb.x} ${bulb.y}) rotate(${bulb.angle})`}>
            <g className="xmas-bulb" style={{ animationDuration: `${bulb.duration}s`, animationDelay: `${bulb.delay}s` }}>
              <circle className="xmas-bulb__glow" cx="0" cy="8" r="9" fill={`url(#bulb-glow-${bulb.color})`} />
              <path d="M-2.5 3.2 C-2.9 7, -1.3 10.2, 0 11.6 C1.3 10.2, 2.9 7, 2.5 3.2 Z" fill={`url(#bulb-glass-${bulb.color})`} />
              <path d="M-2.5 3.2 C-2.9 7, -1.3 10.2, 0 11.6 C1.3 10.2, 2.9 7, 2.5 3.2 Z" fill="none" stroke="#000000" strokeOpacity="0.18" strokeWidth="0.4" />
              <ellipse cx="-1.05" cy="5.6" rx="0.5" ry="1.6" fill="#ffffff" opacity="0.7" />
            </g>
            <rect x="-1.7" y="0" width="3.4" height="3.6" rx="0.6" fill="#1f3a26" />
            <line x1="-1.7" y1="1.6" x2="1.7" y2="1.6" stroke="#0f1f14" strokeWidth="0.5" />
          </g>
        ))}
      </svg>
    </div>
  );
}

/* ------------------------------------------------------------------ Père Noël sur ses véhicules */

export { SantaRider } from './SantaRide';

/* ------------------------------------------------------------------ Neige accumulée */

/**
 * Couche de neige posée sur le haut d'un bloc : bord bosselé et irrégulier, ombre au bas,
 * quelques stalactites et paillettes. La forme dépend de la graine (stable pour une annonce).
 */
export function SnowCap({ seed, variant }: { seed: number; variant: 'card' | 'banner' }) {
  const width = variant === 'banner' ? 1200 : 320;
  const height = variant === 'banner' ? 24 : 20;
  const shape = useMemo(() => {
    const random = seeded(seed * 7919 + (variant === 'banner' ? 3 : 1));
    const base = height * 0.34;
    const waves = Array.from({ length: 4 }, () => ({ freq: 1 + random() * 5, amp: 0.6 + random() * 1.6, phase: random() * Math.PI * 2 }));
    const points: P[] = [];
    for (let x = 0; x <= width; x += 5 + random() * 7) {
      let y = base;
      for (const wave of waves) y += Math.sin((x / width) * Math.PI * 2 * wave.freq + wave.phase) * wave.amp;
      if (random() < 0.12) y += 1.5 + random() * 2.5; // petite coulée
      points.push([x, Math.max(3, Math.min(height * 0.62, y))]);
    }
    points.push([width, points[points.length - 1][1]]);
    let edge = `M${points[0][0]} ${points[0][1]}`;
    for (let i = 1; i < points.length; i += 1) {
      const [x0, y0] = points[i - 1];
      const [x1, y1] = points[i];
      edge += ` Q${x0 + (x1 - x0) * 0.5} ${Math.max(y0, y1) + 1.4} ${x1} ${y1}`;
    }
    const outline = `M0 0 ${edge.replace(/^M/, 'L')} L${width} 0 Z`;
    const icicles: string[] = [];
    for (const [x, y] of points) {
      if (random() < (variant === 'banner' ? 0.05 : 0.08)) {
        const len = 3 + random() * (height * 0.32);
        const w = 1 + random() * 1.2;
        icicles.push(`M${x - w} ${y - 0.5} Q${x} ${y + len * 0.3} ${x + 0.2} ${y + len} Q${x + w * 0.4} ${y + len * 0.3} ${x + w} ${y - 0.5} Z`);
      }
    }
    const sparkles = Array.from({ length: variant === 'banner' ? 14 : 5 }, () => ({ x: random() * width, y: 1.5 + random() * (base - 2), delay: -random() * 4, duration: 2 + random() * 3 }));
    return { outline, edge, icicles, sparkles };
  }, [seed, variant, width, height]);
  const id = `snow-${variant}-${seed}`;
  return (
    <svg className={`snowcap snowcap--${variant}`} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}-fill`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.55" stopColor="#f4f8fd" />
          <stop offset="1" stopColor="#d3e0ee" />
        </linearGradient>
        <linearGradient id={`${id}-ice`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="1" stopColor="#bfdcf5" stopOpacity="0.55" />
        </linearGradient>
      </defs>
      <path d={shape.outline} fill="#16233a" opacity="0.28" transform="translate(0 1.4)" />
      {shape.icicles.map((d, i) => <path key={i} d={d} fill={`url(#${id}-ice)`} />)}
      <path d={shape.outline} fill={`url(#${id}-fill)`} />
      <path d={shape.edge} fill="none" stroke="#a9bed6" strokeOpacity="0.55" strokeWidth="1" transform="translate(0 -1.2)" />
      {shape.sparkles.map((s, i) => <circle key={i} className="snowcap__sparkle" cx={s.x} cy={s.y} r="0.8" style={{ animationDelay: `${s.delay}s`, animationDuration: `${s.duration}s` }} />)}
    </svg>
  );
}

/* ------------------------------------------------------------------ Bannière d'accueil */

/** Branche de houx, décorative. */
export function Holly({ className = '' }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 40 30" aria-hidden="true">
      <path d="M20 16 C 14 6, 4 6, 2 10 C 5 11, 6 14, 4 17 C 8 16, 10 19, 9 22 C 13 19, 18 20, 20 16 Z" fill="#1f8a4c" />
      <path d="M20 16 C 26 6, 36 6, 38 10 C 35 11, 34 14, 36 17 C 32 16, 30 19, 31 22 C 27 19, 22 20, 20 16 Z" fill="#26a35a" />
      <circle cx="17" cy="18" r="3.4" fill="#e11d2e" />
      <circle cx="23" cy="18.5" r="3.4" fill="#e11d2e" />
      <circle cx="20" cy="22.5" r="3.4" fill="#c8102e" />
      <circle cx="16" cy="17" r="1" fill="#ffffff" opacity="0.6" />
      <circle cx="22" cy="17.5" r="1" fill="#ffffff" opacity="0.6" />
    </svg>
  );
}

/** Message de fêtes, houx et bouton pour couper la neige, posés sur la bannière d'accueil. */
export function FestiveBannerDecor({ shiftToggle }: { shiftToggle: boolean }) {
  const snow = useSnowEnabled();
  return (
    <>
      <SnowCap seed={2026} variant="banner" />
      <div className="xmas-greeting">
        <Holly className="xmas-greeting__holly" />
        <span><span className="hidden sm:inline">Joyeuses fêtes de la part de SpeedShift</span><span className="sm:hidden">Joyeuses fêtes !</span></span>
      </div>
      <button type="button" className={`snow-toggle${shiftToggle ? ' is-shifted' : ''}`} aria-pressed={snow} onClick={() => setSnowEnabled(!snow)}
        title={snow ? 'Couper la neige' : 'Faire tomber la neige'}>
        <Snowflake size={14} aria-hidden="true" />
        <span className="hidden sm:inline">{snow ? 'Neige activée' : 'Neige coupée'}</span>
        <span className="sr-only sm:hidden">{snow ? 'Couper la neige' : 'Faire tomber la neige'}</span>
      </button>
    </>
  );
}

/* ------------------------------------------------------------------ Icône de l'onglet */

/** Pendant les fêtes, l'icône de l'onglet du navigateur prend le bonnet de Noël. */
export function useFestiveFavicon(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!link) return;
    const original = link.href;
    let cancelled = false;
    const logo = new Image();
    logo.onload = () => {
      if (cancelled) return;
      const size = 64;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const context = canvas.getContext('2d');
      if (!context) return;
      context.save();
      context.beginPath();
      context.arc(28, 36, 27, 0, Math.PI * 2);
      context.clip();
      context.drawImage(logo, 1, 9, 54, 54);
      context.restore();
      // Bonnet : cône rouge, bord et pompon blancs.
      context.save();
      context.translate(40, 16);
      context.rotate(0.32);
      context.fillStyle = '#e11d2e';
      context.beginPath();
      context.moveTo(-16, 8); context.quadraticCurveTo(-6, -16, 16, -10); context.lineTo(10, 8); context.closePath(); context.fill();
      context.fillStyle = '#f8fafc';
      context.beginPath(); context.arc(17, -10, 4.5, 0, Math.PI * 2); context.fill();
      context.beginPath(); context.roundRect(-18, 5, 32, 9, 4.5); context.fill();
      context.restore();
      try { link.href = canvas.toDataURL('image/png'); } catch { /* image non exploitable */ }
    };
    logo.src = logoSpeedshift;
    return () => { cancelled = true; link.href = original; };
  }, [active]);
}

/* ------------------------------------------------------------------ Nouvel An */

/**
 * Le 31 décembre et le 1er janvier, un feu d'artifice salue la première visite, une seule fois par appareil.
 * En développement, ajouter « ?nouvel-an » à l'adresse pour le revoir.
 */
export function NewYearFireworks() {
  const reduce = useReducedMotion();
  const year = celebratedYear();
  const storageKey = `speedshift-new-year-${year}`;
  const forced = import.meta.env.DEV && new URLSearchParams(window.location.search).has('nouvel-an');
  const [open, setOpen] = useState(() => {
    if (forced) return true;
    if (!isNewYearWindow()) return false;
    try { return localStorage.getItem(storageKey) !== 'seen'; } catch { return false; }
  });
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!open) return;
    try { localStorage.setItem(storageKey, 'seen'); } catch { /* stockage indisponible */ }
    const close = window.setTimeout(() => setOpen(false), reduce ? 3200 : 5600);
    return () => window.clearTimeout(close);
  }, [open, reduce, storageKey]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!open || reduce || !canvas || !context) return;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const width = window.innerWidth;
    const height = window.innerHeight;
    canvas.width = width * ratio;
    canvas.height = height * ratio;
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    const colors = ['#ff4d5e', '#ffc94d', '#3ddc84', '#6ec6ff', '#ffffff', '#d9b77e'];
    type Spark = { x: number; y: number; vx: number; vy: number; life: number; color: string };
    let sparks: Spark[] = [];
    let launched = 0;
    let frame = 0;
    let last = performance.now();
    let nextBurst = 0;
    const burst = () => {
      const x = width * (0.15 + Math.random() * 0.7);
      const y = height * (0.15 + Math.random() * 0.35);
      const color = colors[Math.floor(Math.random() * colors.length)];
      const count = width < 640 ? 46 : 70;
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2;
        const speed = 90 + Math.random() * 130;
        sparks.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, life: 1, color });
      }
      launched += 1;
    };
    const draw = (now: number) => {
      const seconds = Math.min((now - last) / 1000, 0.05);
      last = now;
      nextBurst -= seconds;
      if (nextBurst <= 0 && launched < 9) { burst(); nextBurst = 0.35 + Math.random() * 0.4; }
      context.clearRect(0, 0, width, height);
      for (const spark of sparks) {
        spark.vy += 120 * seconds;
        spark.vx *= 0.985;
        spark.x += spark.vx * seconds;
        spark.y += spark.vy * seconds;
        spark.life -= seconds * 0.7;
        context.globalAlpha = Math.max(0, spark.life);
        context.fillStyle = spark.color;
        context.beginPath();
        context.arc(spark.x, spark.y, 2, 0, Math.PI * 2);
        context.fill();
      }
      sparks = sparks.filter((spark) => spark.life > 0);
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [open, reduce]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="new-year" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.5 }} onClick={() => setOpen(false)}>
          <canvas ref={canvasRef} className="new-year__canvas" aria-hidden="true" />
          <motion.div className="new-year__card" role="status" initial={reduce ? false : { scale: 0.8, y: 12 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 18, delay: 0.2 }}>
            <span className="new-year__label">Bonne année</span>
            <span className="new-year__year tabular">{year}</span>
            <span className="new-year__text">Toute l’équipe SpeedShift vous souhaite une belle route.</span>
            <button type="button" className="new-year__close" onClick={() => setOpen(false)}>Fermer</button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
