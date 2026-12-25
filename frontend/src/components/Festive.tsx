import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Snowflake } from 'lucide-react';
import logoSpeedshift from '../assets/logo-speedshift.jpeg';
import { celebratedYear, isNewYearWindow, setSnowEnabled, useSnowEnabled } from '../lib/festive';

/* ------------------------------------------------------------------ Guirlande lumineuse */

const BULB_GAP = 34;
const BULB_COLORS = ['#ff4d5e', '#ffc94d', '#3ddc84', '#6ec6ff'];

/** Guirlande d'ampoules qui pend sous le header et scintille doucement. */
export function ChristmasLights() {
  const bulbs = Array.from({ length: 60 }, (_, index) => index);
  return (
    <div className="xmas-lights" aria-hidden="true">
      <span className="xmas-lights__wire" />
      {bulbs.map((index) => (
        <span key={index} className="xmas-lights__bulb"
          style={{ left: index * BULB_GAP + BULB_GAP / 2, ['--bulb' as string]: BULB_COLORS[index % BULB_COLORS.length], animationDelay: `${(index * 0.37) % 2.4}s` }} />
      ))}
    </div>
  );
}

/* ------------------------------------------------------------------ Père Noël sur ses véhicules */

/** Père Noël assis : siège en (sx, sy), main sur le guidon en (hx, hy). */
function Santa({ sx, sy, hx, hy, fx, fy }: { sx: number; sy: number; hx: number; hy: number; fx: number; fy: number }) {
  return (
    <g className="santa-ride__santa">
      <path d={`M${sx - 1} ${sy - 1} L${fx} ${fy}`} stroke="#b3121f" strokeWidth="3.4" strokeLinecap="round" />
      <circle cx={fx + 0.6} cy={fy + 0.4} r="2" fill="#1d1d1f" />
      <path d={`M${sx - 6} ${sy} L${sx - 5} ${sy - 12} Q${sx} ${sy - 15.5} ${sx + 5} ${sy - 12} L${sx + 6} ${sy} Z`} fill="#e11d2e" />
      <rect x={sx - 6.2} y={sy - 1.6} width="12.4" height="2.4" rx="1.2" fill="#f8fafc" />
      <rect x={sx - 5.8} y={sy - 6} width="11.6" height="2.2" fill="#1d1d1f" />
      <rect x={sx - 1.3} y={sy - 6.3} width="2.6" height="2.8" rx="0.5" fill="#ffc94d" />
      <path d={`M${sx + 3} ${sy - 10.5} L${hx} ${hy}`} stroke="#e11d2e" strokeWidth="3" strokeLinecap="round" />
      <circle cx={hx} cy={hy} r="1.7" fill="#1f7a3a" />
      <circle cx={sx + 1} cy={sy - 18} r="4.6" fill="#f6c9a4" />
      <path d={`M${sx - 3.6} ${sy - 18} Q${sx - 2} ${sy - 9} ${sx + 2} ${sy - 10} Q${sx + 6} ${sy - 11} ${sx + 5.6} ${sy - 17.4} Q${sx + 1} ${sy - 15} ${sx - 3.6} ${sy - 18} Z`} fill="#f8fafc" />
      <circle cx={sx + 3.2} cy={sy - 19} r="0.7" fill="#1d1d1f" />
      <path d={`M${sx - 4} ${sy - 21.5} Q${sx - 1} ${sy - 30} ${sx + 9} ${sy - 27} L${sx + 5.6} ${sy - 21.5} Z`} fill="#e11d2e" />
      <circle cx={sx + 9.2} cy={sy - 27} r="1.8" fill="#f8fafc" />
      <rect x={sx - 4.8} y={sy - 23} width="11" height="2.8" rx="1.4" fill="#f8fafc" />
    </g>
  );
}

function Wheel({ cx, cy, r }: { cx: number; cy: number; r: number }) {
  return (
    <g className="santa-ride__wheel">
      <circle cx={cx} cy={cy} r={r} fill="#1d1d1f" />
      <circle cx={cx} cy={cy} r={r * 0.55} fill="#9aa1ab" />
      <path d={`M${cx - r * 0.55} ${cy} H${cx + r * 0.55} M${cx} ${cy - r * 0.55} V${cy + r * 0.55}`} stroke="#1d1d1f" strokeWidth="1" />
    </g>
  );
}

const VEHICLES: { id: string; label: string; draw: () => JSX.Element }[] = [
  {
    id: 'moto', label: 'à moto', draw: () => (
      <>
        <Wheel cx={14} cy={35} r={6.5} />
        <Wheel cx={54} cy={35} r={6.5} />
        <path d="M14 35 L26 26 L44 26 L54 35" stroke="#7b8494" strokeWidth="2.6" fill="none" strokeLinejoin="round" />
        <path d="M22 24 Q30 18 42 21 L46 27 L24 28 Z" fill="#e8442f" />
        <path d="M46 27 L50 15" stroke="#7b8494" strokeWidth="2.2" strokeLinecap="round" />
        <Santa sx={31} sy={21} hx={49} hy={16} fx={38} fy={31} />
      </>
    )
  },
  {
    id: 'voiture', label: 'en voiture', draw: () => (
      <>
        <Santa sx={30} sy={27} hx={42} hy={21} fx={36} fy={30} />
        <path d="M4 33 Q4 25 12 24 L20 23 L28 27 L48 27 Q54 20 60 24 Q67 26 67 33 Z" fill="#e8442f" />
        <path d="M44 27 L49 19" stroke="#cfe8ff" strokeWidth="2" strokeLinecap="round" />
        <rect x="3" y="31" width="65" height="4" rx="2" fill="#b3121f" />
        <Wheel cx={17} cy={36} r={5.6} />
        <Wheel cx={55} cy={36} r={5.6} />
      </>
    )
  },
  {
    id: 'jetski', label: 'en jet-ski', draw: () => (
      <>
        <path className="santa-ride__wave" d="M0 39 Q6 35 12 39 T24 39 T36 39 T48 39 T60 39 T72 39 V44 H0 Z" fill="#3b9ae8" opacity="0.85" />
        <path d="M6 33 L60 33 Q66 33 68 28 L52 26 L20 26 Q10 26 6 33 Z" fill="#f2f4f7" />
        <path d="M8 33 L60 33 Q63 36 56 37 L14 37 Q9 36 8 33 Z" fill="#1d8fd8" />
        <path d="M48 26 L52 16" stroke="#7b8494" strokeWidth="2.2" strokeLinecap="round" />
        <Santa sx={32} sy={24} hx={51} hy={17} fx={42} fy={31} />
        <circle className="santa-ride__spray" cx="4" cy="34" r="1.4" fill="#cfe8ff" />
        <circle className="santa-ride__spray" cx="1" cy="31" r="1" fill="#cfe8ff" />
      </>
    )
  },
  {
    id: 'quad', label: 'en quad', draw: () => (
      <>
        <Wheel cx={15} cy={34} r={7.5} />
        <Wheel cx={53} cy={34} r={7.5} />
        <path d="M8 28 Q10 22 20 22 L48 22 Q60 22 62 28 L58 30 L12 30 Z" fill="#2f9e5b" />
        <rect x="22" y="19" width="20" height="4" rx="2" fill="#1d1d1f" />
        <path d="M48 22 L52 13" stroke="#7b8494" strokeWidth="2.2" strokeLinecap="round" />
        <Santa sx={31} sy={19} hx={51} hy={14} fx={40} fy={28} />
      </>
    )
  },
  {
    id: 'traineau', label: 'en traîneau', draw: () => (
      <>
        <path d="M4 38 L58 38 Q66 38 66 31" stroke="#c9a227" strokeWidth="2.4" fill="none" strokeLinecap="round" />
        <path d="M14 38 L16 34 M46 38 L44 34" stroke="#c9a227" strokeWidth="2" />
        <path d="M6 34 Q4 22 12 20 L18 26 L50 26 Q60 24 60 34 Z" fill="#b3121f" />
        <path d="M6 34 Q4 22 12 20" stroke="#ffc94d" strokeWidth="1.6" fill="none" />
        <rect x="36" y="18" width="10" height="9" rx="1.5" fill="#3ddc84" />
        <path d="M41 18 V27 M36 22.5 H46" stroke="#ffc94d" strokeWidth="1.4" />
        <Santa sx={25} sy={25} hx={34} hy={19} fx={31} fy={30} />
      </>
    )
  }
];

const RIDE_SECONDS = 4;

/** Petit Père Noël qui change de véhicule toutes les 4 secondes, à droite du logo. */
export function SantaRider() {
  const reduce = useReducedMotion();
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (reduce) return;
    const timer = window.setInterval(() => { if (!document.hidden) setIndex((value) => (value + 1) % VEHICLES.length); }, RIDE_SECONDS * 1000);
    return () => window.clearInterval(timer);
  }, [reduce]);
  const vehicle = VEHICLES[index];
  return (
    <div className="santa-ride" role="img" aria-label={`Le Père Noël ${vehicle.label}`}>
      <AnimatePresence mode="wait" initial={false}>
        <motion.svg key={vehicle.id} viewBox="0 0 72 44" className="santa-ride__svg"
          initial={reduce ? false : { x: -26, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={reduce ? undefined : { x: 30, opacity: 0 }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}>
          <g className="santa-ride__body">{vehicle.draw()}</g>
        </motion.svg>
      </AnimatePresence>
    </div>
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
      <span className="snowcap snowcap--banner" aria-hidden="true" />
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
