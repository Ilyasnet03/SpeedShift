import { useEffect, useState, type ReactNode } from 'react';
import { useReducedMotion } from 'framer-motion';

/*
 * Père Noël animé : il marche trois pas jusqu'au véhicule, monte, roule en faisant une figure
 * (roue arrière, drift ou saut), redescend, puis passe au véhicule suivant.
 * Tout est calculé à partir du temps (fonctions pures) : squelette articulé (cinématique inverse
 * pour les jambes et les bras), transformations des véhicules et particules (fumée, poussière, embruns).
 */

/* ------------------------------------------------------------------ Géométrie 2D */

type P = [number, number];
type M = [number, number, number, number, number, number];

const mul = (m: M, n: M): M => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]
];
const T = (x: number, y: number): M => [1, 0, 0, 1, x, y];
const R = (deg: number): M => { const r = (deg * Math.PI) / 180; const c = Math.cos(r); const s = Math.sin(r); return [c, s, -s, c, 0, 0]; };
const S = (sx: number, sy = 1): M => [sx, 0, 0, sy, 0, 0];
const around = (m: M, p: P): M => mul(T(p[0], p[1]), mul(m, T(-p[0], -p[1])));
const ap = (m: M, p: P): P => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
const ms = (m: M) => `matrix(${m.map((v) => Math.round(v * 1000) / 1000).join(' ')})`;
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const lerpP = (a: P, b: P, k: number): P => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];
const lerpM = (a: M, b: M, k: number): M => a.map((v, i) => lerp(v, b[i], k)) as M;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const seg = (t: number, a: number, b: number) => clamp((t - a) / (b - a));
const easeInOut = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
const easeOut = (x: number) => 1 - Math.pow(1 - x, 3);
const easeIn = (x: number) => x * x * x;
/** Cloche de 0 à 1 puis 0, centrée en c, demi-largeur w. */
const bump = (x: number, c: number, w: number) => { const d = Math.abs(x - c) / w; return d >= 1 ? 0 : 0.5 + 0.5 * Math.cos(d * Math.PI); };
const hash = (n: number) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };

/** Cinématique inverse à deux segments : position de l'articulation (genou, coude) et de l'extrémité. */
function ik(a: P, b: P, l1: number, l2: number, bend: number): [P, P] {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const d = Math.max(1e-3, Math.hypot(dx, dy));
  const reach = Math.min(d, l1 + l2 - 0.02);
  const ux = dx / d;
  const uy = dy / d;
  const x = (l1 * l1 - l2 * l2 + reach * reach) / (2 * reach);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const joint: P = [a[0] + ux * x - bend * uy * h, a[1] + uy * x + bend * ux * h];
  return [joint, [a[0] + ux * reach, a[1] + uy * reach]];
}

/* ------------------------------------------------------------------ Scène */

const VW = 170;
const G = 55; // niveau du sol
const PARK = 66; // position du véhicule garé (repère : roue arrière au sol)
const PAN = 150; // déplacement de caméra pendant la marche
const RIDE_DISTANCE = 260;
const CYCLE = 7.5;
const WALK_END = 1.6;
const MOUNT_END = 2.2;
const RIDE_END = 6.0;
const DISMOUNT_END = 6.6;

type Trick = 'wheelie' | 'drift' | 'waves';
type DrawArgs = { wheel: number };
type Vehicle = {
  id: string;
  label: string;
  trick: Trick;
  /** Le pilote est assis dans l'habitacle (voiture, buggy) : la carrosserie passe devant lui. */
  inside: boolean;
  seat: P;
  hand: P;
  foot: P;
  lean: number;
  pivot: P;
  rearContact: P;
  frontContact: P;
  nose: number;
  wheelR: number;
  maxAngle?: number;
  dust?: string;
  dismount: 'back' | 'front';
  back: (args: DrawArgs) => ReactNode;
  front?: (args: DrawArgs) => ReactNode;
};

function Wheel({ x, y, r, deg, rim = '#c9ced6', tire = '#141518', dim = false, spokes = 5 }: { x: number; y: number; r: number; deg: number; rim?: string; tire?: string; dim?: boolean; spokes?: number }) {
  return (
    <g opacity={dim ? 0.55 : 1}>
      <circle cx={x} cy={y} r={r} fill={tire} />
      <g transform={`rotate(${deg % 360} ${x} ${y})`}>
        <circle cx={x} cy={y} r={r - 0.7} fill="none" stroke="#3a3d44" strokeWidth="0.9" strokeDasharray="1.1 1.1" />
        <circle cx={x} cy={y} r={r * 0.6} fill={rim} />
        {Array.from({ length: spokes }, (_, i) => (
          <rect key={i} x={x - 0.32} y={y - r * 0.58} width="0.64" height={r * 0.5} fill={tire} opacity="0.75" transform={`rotate(${(360 / spokes) * i} ${x} ${y})`} />
        ))}
      </g>
      <circle cx={x} cy={y} r={r * 0.17} fill="#2b2e34" />
    </g>
  );
}

const BLUE = '#1f4fd1';

const VEHICLES: Vehicle[] = [
  {
    id: 'r1', label: 'Yamaha R1', trick: 'wheelie', inside: false, seat: [8.6, -16.4], hand: [29.4, -20.4], foot: [14.2, -10.2], lean: 24,
    pivot: [0, 0], rearContact: [0, 0], frontContact: [33, 0], nose: 36, wheelR: 6.4, maxAngle: 27, dismount: 'back',
    back: ({ wheel }) => (
      <>
        <Wheel x={0} y={-6.4} r={6.4} deg={wheel} rim="#2a5bea" />
        <path d="M0 -6.4 L13 -9.6 L14 -8 L1 -5 Z" fill="#2b2f36" />
        <line x1="33" y1="-6.4" x2="28.4" y2="-19" stroke="#c9ced6" strokeWidth="1.6" strokeLinecap="round" />
        <Wheel x={33} y={-6.4} r={6.4} deg={wheel} rim="#2a5bea" />
        <circle cx="33" cy="-6.4" r="3.1" fill="none" stroke="#9aa3ad" strokeWidth="0.7" />
        <path d="M13 -9 L24 -9 L25 -14 L14 -15 Z" fill="#30343b" />
        <path d="M12 -7.2 L22 -6.6 L21 -5.2 L12 -5.9 Z" fill="#9aa3ad" />
        <path d="M-3 -15.5 L3 -16.4 L12 -15 L12 -13 L3 -12.6 L-3.4 -14.2 Z" fill={BLUE} />
        <path d="M-3.4 -15.2 L-1.8 -15.6 L-1.8 -14.6 Z" fill="#ff3b3b" />
        <path d="M3 -16.4 Q8 -17.6 13.6 -16.8 L13.4 -15.3 L3.4 -15.1 Z" fill="#16181c" />
        <path d="M13 -17 Q18 -21.4 24.6 -19.8 L25.4 -15.6 L14 -14.6 Z" fill={BLUE} />
        <path d="M15 -18.4 Q19 -20.6 23 -19.6" stroke="#ffffff" strokeOpacity="0.4" strokeWidth="0.6" fill="none" />
        <path d="M23.6 -20.2 Q30 -22.6 34.6 -17.4 L33 -14.8 L28.6 -10.6 L18.4 -9.4 L16.6 -13.6 Z" fill={BLUE} />
        <path d="M19.6 -11 L28 -12 L31.4 -15 L27 -13.8 L20 -12.6 Z" fill="#f2f4f7" />
        <path d="M18.4 -9.4 L28.6 -10.6 L27 -8.6 L19 -8 Z" fill="#16181c" />
        <path d="M27 -20.6 L31.8 -24.4 L33.6 -20 Q31 -21 27 -20.6 Z" fill="#a9bfd6" opacity="0.75" />
        <path d="M33.2 -17.8 L35 -17 L33.4 -16 Z" fill="#e8f4ff" />
        <line x1="27.4" y1="-19.6" x2="29.8" y2="-20.4" stroke="#2b2f36" strokeWidth="1.2" strokeLinecap="round" />
      </>
    )
  },
  {
    id: 'g', label: 'Mercedes Classe G', trick: 'drift', inside: true, seat: [25.4, -13.4], hand: [31.6, -19.6], foot: [36, -9], lean: 6,
    pivot: [18.5, 0], rearContact: [0, 0], frontContact: [37, 0], nose: 46.6, wheelR: 6.6, dismount: 'back',
    back: () => <rect x="-6" y="-26" width="38" height="9" fill="#1a1d22" />,
    front: ({ wheel }) => (
      <>
        <path fillRule="evenodd" fill="#b7bcc4" d="M-7.6 -17.4 L-7.4 -29.4 L33.6 -29.4 L35.8 -17.4 Z M-5.8 -18.6 L-5.8 -27.8 L8.6 -27.8 L8.6 -18.6 Z M10.4 -18.6 L10.4 -27.8 L20.6 -27.8 L20.6 -18.6 Z M22.4 -18.6 L22.4 -27.8 L32 -27.8 L33.8 -18.6 Z" />
        <path d="M-5.8 -18.6 L-5.8 -27.8 L8.6 -27.8 L8.6 -18.6 Z M10.4 -18.6 L10.4 -27.8 L20.6 -27.8 L20.6 -18.6 Z M22.4 -18.6 L22.4 -27.8 L32 -27.8 L33.8 -18.6 Z" fill="#1c2a3a" opacity="0.42" />
        <path d="M23.4 -27.4 L27 -27.4 L24.4 -19.4 Z" fill="#ffffff" opacity="0.18" />
        <path d="M-8.6 -6 L46 -6 L46.6 -9 L46.2 -17.4 L-8.6 -17.4 Z" fill="#aeb3bb" />
        <path d="M33.8 -17.4 L46.2 -17.6 L46.4 -19 L34.4 -19.6 Z" fill="#a4a9b1" />
        <line x1="-7.4" y1="-29.4" x2="33.6" y2="-29.4" stroke="#dde1e6" strokeWidth="1" />
        <line x1="-8.6" y1="-17.4" x2="46.2" y2="-17.4" stroke="#8d939c" strokeWidth="0.5" />
        <path d="M9.5 -6 V-29 M21.5 -6 V-29" stroke="#000000" strokeOpacity="0.22" strokeWidth="0.5" />
        <rect x="15" y="-15.6" width="2.4" height="0.8" rx="0.4" fill="#4b5058" />
        <rect x="27" y="-15.6" width="2.4" height="0.8" rx="0.4" fill="#4b5058" />
        <circle cx="-10.6" cy="-16" r="5.4" fill="#1d1f23" />
        <circle cx="-10.6" cy="-16" r="3.6" fill="#b7bcc4" />
        <path d="M33 -21 L35.6 -22.2 L35.8 -20.4 Z" fill="#2a2d33" />
        <rect x="44.6" y="-9.2" width="2.8" height="3.4" rx="0.6" fill="#2a2d33" />
        <rect x="-9.8" y="-9" width="2.4" height="3" rx="0.6" fill="#2a2d33" />
        <circle cx="45.4" cy="-14.6" r="1.6" fill="#eef6ff" stroke="#2a2d33" strokeWidth="0.5" />
        <rect x="41" y="-18.8" width="2.2" height="1" rx="0.4" fill="#ff9f1a" />
        <rect x="4" y="-5.4" width="26" height="1.2" rx="0.5" fill="#2a2d33" />
        <Wheel x={0} y={-6.6} r={6.6} deg={wheel} />
        <Wheel x={37} y={-6.6} r={6.6} deg={wheel} />
        <path d="M-7.8 -6.8 A8.2 8.2 0 0 1 7.8 -6.8 M29.2 -6.8 A8.2 8.2 0 0 1 44.8 -6.8" stroke="#2a2d33" strokeWidth="1.8" fill="none" />
      </>
    )
  },
  {
    id: 'fx', label: 'jet-ski Yamaha FX', trick: 'waves', inside: false, seat: [17, -15.2], hand: [37.8, -21], foot: [23, -10.6], lean: 12,
    pivot: [24, 0], rearContact: [0, 0], frontContact: [50, 0], nose: 53, wheelR: 1, dismount: 'front',
    back: () => (
      <>
        <path d="M-1 -1 L44 -1 Q50.6 -2 53.4 -7.4 L49 -6 L1 -4.4 Z" fill="#1d2a3a" />
        <path d="M1 -4.4 L49 -6 L53.4 -7.4 Q52 -10.4 46 -11.4 L30 -12.6 L4 -11 Z" fill="#f2f4f7" />
        <path d="M3 -7.6 L47 -8.6 L50.6 -8 L46 -7.2 L4 -6.4 Z" fill={BLUE} />
        <path d="M4 -11 L30 -12.6 L46 -11.4 L46.6 -12.6 L31 -14 L5 -12.4 Z" fill="#2b3440" />
        <path d="M5 -12.4 Q9 -15.6 18 -15.6 L30 -15 L31.2 -13.8 L6 -12.2 Z" fill="#16181c" />
        <path d="M9 -14.6 Q14 -15.6 22 -15.2" stroke={BLUE} strokeWidth="0.6" fill="none" />
        <path d="M30 -14 L46.6 -12.6 Q47 -15.4 41.6 -17.2 L35 -17.6 Z" fill={BLUE} />
        <path d="M36 -16.8 L44.6 -14.4 L45.8 -13 L38 -14.6 Z" fill="#f2f4f7" />
        <line x1="34.6" y1="-17.6" x2="37.4" y2="-21" stroke="#2b3440" strokeWidth="1.6" strokeLinecap="round" />
        <line x1="36.4" y1="-21.2" x2="39" y2="-21" stroke="#16181c" strokeWidth="1.2" strokeLinecap="round" />
        <path d="M39.4 -19.6 L41.2 -20.6 L41 -19.2 Z" fill="#2b3440" />
        <path d="M-1.6 -4 L2 -4.4 L2 -6 L-1.2 -5.6 Z" fill="#2b3440" />
        <rect x="-2.4" y="-3.4" width="2" height="1.6" fill="#9aa3ad" />
      </>
    )
  },
  {
    id: 'raptor', label: 'quad Yamaha Raptor 700', trick: 'wheelie', inside: false, seat: [10, -18.2], hand: [26.8, -22.8], foot: [14.4, -10.6], lean: 16,
    pivot: [0, 0], rearContact: [0, 0], frontContact: [31, 0], nose: 39.4, wheelR: 6.8, maxAngle: 21, dust: '#b79a73', dismount: 'back',
    back: ({ wheel }) => (
      <>
        <Wheel x={1.6} y={-6.8} r={6.8} deg={wheel} dim tire="#101113" rim="#2b2f36" />
        <Wheel x={32.4} y={-6.4} r={6.2} deg={wheel} dim tire="#101113" rim="#2b2f36" />
        <line x1="2" y1="-9" x2="30" y2="-9.6" stroke="#1b1d21" strokeWidth="2" />
        <line x1="0" y1="-6.8" x2="12" y2="-10" stroke="#2b2f36" strokeWidth="1.6" />
        <line x1="31" y1="-6.2" x2="22" y2="-11" stroke="#2b2f36" strokeWidth="1.3" />
        <line x1="29" y1="-7" x2="25" y2="-15" stroke="#e0b100" strokeWidth="0.9" />
        <line x1="6" y1="-8" x2="12" y2="-15" stroke="#e0b100" strokeWidth="0.9" />
        <path d="M11 -9 L21 -9 L22 -14 L12 -14.6 Z" fill="#2b2f36" />
        <path d="M7 -14.2 L-6 -15.4 L-6 -13.8 L7 -12.8 Z" fill="#b9c0c9" />
        <rect x="-7.4" y="-15.6" width="1.6" height="2.2" fill="#6b7280" />
        <Wheel x={0} y={-6.8} r={6.8} deg={wheel} rim="#2b2f36" />
        <Wheel x={31} y={-6.2} r={6.2} deg={wheel} rim="#2b2f36" />
        <path d="M-7.6 -11.2 Q-5.6 -17.6 3.4 -17.8 L11.6 -16.2 L10.4 -13.8 L2.6 -14 Q-2.6 -13.6 -5.4 -10.6 Z" fill="#f2c230" />
        <path d="M-4 -14.8 L3 -16.6 L6 -15.6 L-2 -13.6 Z" fill="#16181c" />
        <path d="M3.4 -17.8 L16 -18.6 L16.6 -16.6 L4.4 -16.2 Z" fill="#16181c" />
        <path d="M15.4 -18.6 Q20.4 -21.4 26.6 -18.6 L27.4 -15.6 L16 -15.2 Z" fill="#f2c230" />
        <path d="M23.6 -14 Q27.6 -19.6 35.6 -16.8 Q38.6 -15 38.4 -12.2 L35.4 -12.6 Q32 -15.4 27.6 -13.2 Z" fill="#f2c230" />
        <path d="M38.4 -12.2 L39.4 -10" stroke="#1b1d21" strokeWidth="1.2" />
        <path d="M33.6 -16.6 L36.6 -16 L35.6 -15.2 Z" fill="#eef6ff" />
        <line x1="24.6" y1="-18.8" x2="26.2" y2="-23" stroke="#1b1d21" strokeWidth="1.5" strokeLinecap="round" />
        <line x1="25" y1="-23" x2="27.8" y2="-22.8" stroke="#1b1d21" strokeWidth="1.3" strokeLinecap="round" />
        <rect x="11" y="-10.6" width="6" height="1" fill="#1b1d21" />
      </>
    )
  },
  {
    id: 'buggy', label: 'buggy', trick: 'drift', inside: true, seat: [17.6, -15], hand: [29, -21.2], foot: [29.6, -13], lean: 4,
    pivot: [19, 0], rearContact: [0, 0], frontContact: [38, 0], nose: 46.6, wheelR: 7.4, dust: '#b79a73', dismount: 'back',
    back: ({ wheel }) => (
      <>
        <Wheel x={1.6} y={-7.4} r={7.4} deg={wheel} dim tire="#101113" rim="#2b2f36" />
        <Wheel x={39.6} y={-7.4} r={7.4} deg={wheel} dim tire="#101113" rim="#2b2f36" />
        <rect x="8" y="-24" width="4" height="9" rx="1" fill="#16181c" />
      </>
    ),
    front: ({ wheel }) => (
      <>
        <line x1="0" y1="-7.4" x2="12" y2="-12" stroke="#2b2f36" strokeWidth="1.5" />
        <line x1="38" y1="-7.4" x2="30" y2="-13" stroke="#2b2f36" strokeWidth="1.4" />
        <line x1="4" y1="-8" x2="7" y2="-17" stroke="#e0b100" strokeWidth="1" />
        <line x1="35" y1="-8" x2="33" y2="-17" stroke="#e0b100" strokeWidth="1" />
        <path d="M-6 -11 L44 -11 L46.6 -15.6 L40 -17 L-4.6 -16.4 Z" fill="#c3222b" />
        <path d="M2 -12.4 L32 -12.4" stroke="#1b1d21" strokeWidth="1.2" />
        <path d="M-7.4 -12 L-6 -18.6 L6 -19.4 L6 -16 L-4.4 -15.6 Z" fill="#2b2f36" />
        <path d="M33 -17.2 L46.6 -15.6 Q45 -19.4 40 -20.2 L34.6 -20.4 Z" fill="#c3222b" />
        <path d="M37 -19.2 L42 -18.4" stroke="#1b1d21" strokeWidth="0.6" />
        <path d="M12 -16.6 L28 -16.6 L30.4 -20.2 L14 -20.6 Z" fill="#2b2f36" opacity="0.92" />
        <circle cx="29.6" cy="-21" r="1.6" fill="none" stroke="#1b1d21" strokeWidth="0.7" />
        <path d="M-1.4 -17 L4 -31.6 L26.6 -31.6 L34.6 -20.4 M10.6 -31.6 L10.6 -16.6 M4 -31.6 L-5 -21" stroke="#1b1d21" strokeWidth="1.6" fill="none" strokeLinejoin="round" />
        <rect x="3.4" y="-32.8" width="24" height="1.6" fill="#1b1d21" />
        <rect x="21" y="-34" width="6" height="1.2" rx="0.4" fill="#eef6ff" />
        <path d="M44 -17.4 L46 -16.6 L44.4 -16 Z" fill="#eef6ff" />
        <Wheel x={0} y={-7.4} r={7.4} deg={wheel} rim="#2b2f36" />
        <Wheel x={38} y={-7.4} r={7.4} deg={wheel} rim="#2b2f36" />
      </>
    )
  }
];

/* ------------------------------------------------------------------ Mouvement des véhicules */

type VState = { m: M; wheel: number; s: number; x: number; drift: number };

function rideDistance(u: number) { return RIDE_DISTANCE * easeInOut(u); }

function vehicleState(v: Vehicle, t: number, role: 'current' | 'prev'): VState {
  if (role === 'prev') {
    const x = PARK - PAN * easeInOut(seg(t, 0, WALK_END));
    return { m: T(x, G), wheel: (RIDE_DISTANCE / v.wheelR) * 57.3, s: RIDE_DISTANCE, x, drift: 0 };
  }
  if (t < WALK_END) {
    const x = PARK + PAN * (1 - easeInOut(seg(t, 0, WALK_END)));
    return { m: T(x, G), wheel: 0, s: 0, x, drift: 0 };
  }
  const u = seg(t, MOUNT_END, RIDE_END);
  const s = rideDistance(u);
  const x = PARK + 14 * Math.sin(Math.PI * u);
  const wheel = (s / v.wheelR) * 57.3;
  // Tangage à l'accélération (le nez se lève) et au freinage (il plonge).
  const pitch = -2.2 * bump(u, 0.12, 0.12) + 2 * bump(u, 0.92, 0.08);
  const base = T(x, G);
  if (v.trick === 'wheelie') {
    const max = v.maxAngle ?? 22;
    const rise = easeOut(seg(u, 0.28, 0.4));
    const fall = easeIn(seg(u, 0.62, 0.72));
    const hold = u > 0.4 && u < 0.62 ? Math.sin(u * 60) * 1.4 : 0;
    const env = rise * (1 - fall);
    const land = u > 0.72 ? 2.2 * Math.exp(-(u - 0.72) * 40) * Math.sin((u - 0.72) * 90) : 0;
    const angle = -(max * env + hold * env) + pitch + land;
    return { m: mul(base, around(R(angle), v.pivot)), wheel, s, x, drift: 0 };
  }
  if (v.trick === 'drift') {
    const k = easeInOut(seg(u, 0.28, 0.78));
    const psi = k * Math.PI * 2;
    const sx = Math.cos(psi);
    const roll = 3.5 * Math.sin(psi);
    const m = mul(base, mul(T(v.pivot[0], 0), mul(S(Math.abs(sx) < 0.08 ? 0.08 * Math.sign(sx || 1) : sx, 1), mul(R(roll + pitch), T(-v.pivot[0], 0)))));
    return { m, wheel, s, x, drift: k > 0 && k < 1 ? 1 : 0 };
  }
  // Jet-ski : houle, puis un saut sur une vague.
  const bob = Math.sin(t * 6.5) * 1.1 * clamp(u * 6) * clamp((1 - u) * 6);
  const j = seg(u, 0.42, 0.62);
  const jump = Math.sin(Math.PI * j) * 10;
  const jumpPitch = j > 0 && j < 1 ? -12 * Math.cos(Math.PI * j) : 0;
  const angle = Math.sin(t * 6.5 + 0.8) * 2.4 * clamp(u * 6) + jumpPitch + pitch;
  return { m: mul(base, mul(T(0, -bob - jump), around(R(angle), v.pivot))), wheel, s, x, drift: 0 };
}

/* ------------------------------------------------------------------ Père Noël articulé */

type Pose = { torso: M; feet: [P, P]; hands: [P, P] };

const standX = (v: Vehicle) => PARK + v.seat[0] - 13;
const landX = (v: Vehicle) => (v.dismount === 'front' ? PARK + v.nose + 5 : standX(v));

function standing(x: number, t: number, wave: boolean): Pose {
  const torso = mul(T(x, G - 8.8), R(3));
  const shoulder = ap(torso, [1.4, -6.6]);
  const farShoulder = ap(torso, [0.6, -6.8]);
  return {
    torso,
    feet: [[x - 0.9, G], [x + 1.1, G]],
    hands: [[farShoulder[0] - 0.4, farShoulder[1] + 6.4], wave ? [shoulder[0] + 2.6, shoulder[1] - 4.4 + Math.sin(t * 14) * 0.9] : [shoulder[0] + 0.8, shoulder[1] + 6.2]]
  };
}

function walking(x: number, phase: number): Pose {
  const hipY = G - 8.3 - 0.5 * Math.abs(Math.sin(phase));
  const torso = mul(T(x, hipY), R(6));
  const legs = [phase, phase + Math.PI];
  const feet = legs.map((p) => [x + 2.9 * Math.sin(p), G - Math.max(0, Math.cos(p)) * 1.6] as P) as [P, P];
  const shoulders: P[] = [ap(torso, [0.6, -6.8]), ap(torso, [1.4, -6.6])];
  const hands = legs.map((p, i) => [shoulders[i][0] - 2.4 * Math.sin(p), shoulders[i][1] + 6.1] as P) as [P, P];
  return { torso, feet, hands };
}

function seated(v: Vehicle, m: M): Pose {
  return {
    torso: mul(m, mul(T(v.seat[0], v.seat[1]), R(v.lean))),
    feet: [ap(m, [v.foot[0] - 0.8, v.foot[1] + 0.2]), ap(m, v.foot)],
    hands: [ap(m, [v.hand[0] - 0.9, v.hand[1] + 0.3]), ap(m, v.hand)]
  };
}

function blend(a: Pose, b: Pose, k: number, arc: number): Pose {
  const lift = Math.sin(Math.PI * k) * arc;
  const torso = lerpM(a.torso, b.torso, k);
  torso[5] -= lift;
  return {
    torso,
    feet: [lerpP(a.feet[0], b.feet[0], k), lerpP(a.feet[1], b.feet[1], k)].map((p) => [p[0], p[1] - lift * 0.7] as P) as [P, P],
    hands: [lerpP(a.hands[0], b.hands[0], k), lerpP(a.hands[1], b.hands[1], k)].map((p) => [p[0], p[1] - lift] as P) as [P, P]
  };
}

function santaPose(cur: Vehicle, prev: Vehicle, t: number, vm: M): { pose: Pose; mounted: boolean } {
  if (t < WALK_END) {
    const k = easeInOut(seg(t, 0, WALK_END));
    const x = lerp(landX(prev), standX(cur), k);
    return { pose: walking(x, seg(t, 0, WALK_END) * Math.PI * 3), mounted: false };
  }
  if (t < MOUNT_END) {
    const k = easeInOut(seg(t, WALK_END, MOUNT_END));
    return { pose: blend(standing(standX(cur), t, false), seated(cur, vm), k, 6), mounted: k > 0.5 };
  }
  if (t < RIDE_END) return { pose: seated(cur, vm), mounted: true };
  if (t < DISMOUNT_END) {
    const k = easeInOut(seg(t, RIDE_END, DISMOUNT_END));
    return { pose: blend(seated(cur, vm), standing(landX(cur), t, false), k, 5), mounted: k < 0.5 };
  }
  return { pose: standing(landX(cur), t, t > DISMOUNT_END + 0.15), mounted: false };
}

const RED = '#d21f2c';

function SantaFar({ pose }: { pose: Pose }) {
  const flip = pose.torso[0] * pose.torso[3] - pose.torso[1] * pose.torso[2] < 0 ? -1 : 1;
  const facing = pose.torso[0] >= 0 ? 1 : -1;
  const hip = ap(pose.torso, [-0.4, -0.2]);
  const shoulder = ap(pose.torso, [0.6, -6.8]);
  const [knee, foot] = ik(hip, pose.feet[0], 4.5, 4.5, -flip);
  const [elbow, hand] = ik(shoulder, pose.hands[0], 3.4, 3.2, flip);
  return (
    <g strokeLinecap="round" strokeLinejoin="round" fill="none">
      <polyline points={`${hip} ${knee} ${foot}`} stroke="#8e0f19" strokeWidth="2.2" />
      <line x1={foot[0]} y1={foot[1]} x2={foot[0] + 1.3 * facing} y2={foot[1]} stroke="#0e0e10" strokeWidth="1.9" />
      <polyline points={`${shoulder} ${elbow} ${hand}`} stroke="#a3121d" strokeWidth="1.8" />
      <circle cx={hand[0]} cy={hand[1]} r="0.95" fill="#121212" />
    </g>
  );
}

function SantaNear({ pose }: { pose: Pose }) {
  const flip = pose.torso[0] * pose.torso[3] - pose.torso[1] * pose.torso[2] < 0 ? -1 : 1;
  const facing = pose.torso[0] >= 0 ? 1 : -1;
  const hip = ap(pose.torso, [0.5, 0]);
  const shoulder = ap(pose.torso, [1.4, -6.6]);
  const [knee, foot] = ik(hip, pose.feet[1], 4.5, 4.5, -flip);
  const [elbow, hand] = ik(shoulder, pose.hands[1], 3.4, 3.2, flip);
  return (
    <>
      <g transform={ms(pose.torso)}>
        <path d="M-3.2 0.8 L3.6 0.8 L3 -7.4 Q0.5 -8.6 -2.4 -7.6 Z" fill={RED} />
        <path d="M-3.2 0.8 L-2.4 -7.6 Q-1 -8.2 0 -8.2 L-0.6 0.8 Z" fill="#000000" opacity="0.12" />
        <rect x="-3.4" y="-0.1" width="7.2" height="1.6" rx="0.8" fill="#f6f7f9" />
        <rect x="-3.1" y="-3.6" width="6.6" height="1.3" fill="#1b1b1b" />
        <rect x="0.9" y="-3.8" width="1.6" height="1.7" rx="0.3" fill="none" stroke="#e7b93e" strokeWidth="0.5" />
        <line x1="2.9" y1="-7.2" x2="3.4" y2="0" stroke="#f6f7f9" strokeWidth="0.8" />
        <circle cx="1" cy="-10.8" r="2.6" fill="#f3c6a1" />
        <path d="M-0.6 -10.6 Q0 -6.6 3.6 -7.8 Q4.5 -9.4 3.6 -10.4 Q1.6 -9.6 -0.6 -10.6 Z" fill="#f6f7f9" />
        <ellipse cx="2.9" cy="-10.1" rx="1.3" ry="0.55" fill="#ffffff" />
        <circle cx="3.6" cy="-10.9" r="0.55" fill="#e39a7a" />
        <circle cx="2.4" cy="-11.7" r="0.33" fill="#1b1b1b" />
        <path d="M-1.9 -12.6 L3.5 -12.6 Q2.4 -16.4 -1.2 -16.6 Q-4.2 -16.6 -5.2 -14.4 Z" fill={RED} />
        <circle cx="-5.4" cy="-14.2" r="1.15" fill="#ffffff" />
        <rect x="-2.4" y="-13.5" width="6.4" height="1.7" rx="0.85" fill="#ffffff" />
      </g>
      <g strokeLinecap="round" strokeLinejoin="round" fill="none">
        <polyline points={`${hip} ${knee} ${foot}`} stroke="#b8141f" strokeWidth="2.3" />
        <line x1={foot[0]} y1={foot[1]} x2={foot[0] + 1.4 * facing} y2={foot[1]} stroke="#141416" strokeWidth="2" />
        <polyline points={`${shoulder} ${elbow} ${hand}`} stroke={RED} strokeWidth="1.9" />
        <circle cx={hand[0]} cy={hand[1]} r="1" fill="#141414" />
      </g>
    </>
  );
}

/* ------------------------------------------------------------------ Particules */

type Particle = { x: number; y: number; r: number; o: number; kind: 'smoke' | 'dust' | 'spray' };

function scrollAt(t: number, cycle: number) {
  const walk = PAN * easeInOut(seg(t, 0, WALK_END));
  const ride = rideDistance(seg(t, MOUNT_END, RIDE_END));
  return cycle * (PAN + RIDE_DISTANCE) + walk + ride;
}

function particles(v: Vehicle, t: number, cycle: number): Particle[] {
  const out: Particle[] = [];
  if (t < MOUNT_END || t > RIDE_END + 1.2) return out;
  const scroll = scrollAt(t, cycle);
  const step = 0.03;
  const life = v.trick === 'waves' ? 0.55 : 0.8;
  for (let ts = Math.ceil((t - life) / step) * step; ts <= t; ts += step) {
    if (ts < MOUNT_END || ts > RIDE_END) continue;
    const u = seg(ts, MOUNT_END, RIDE_END);
    const st = vehicleState(v, ts, 'current');
    const age = t - ts;
    const key = Math.round(ts / step);
    const rnd = hash(key + cycle * 977);
    const drift = (scrollAt(t, cycle) - scrollAt(ts, cycle)) * 0.9;
    if (v.trick === 'drift' && st.drift) {
      const sideways = Math.abs(Math.cos(easeInOut(seg(u, 0.28, 0.78)) * Math.PI * 2)) < 0.75;
      const points: P[] = [ap(st.m, v.rearContact)];
      if (sideways) points.push(ap(st.m, v.frontContact));
      for (const point of points) {
        const rise = age * (6 + rnd * 7);
        out.push({ x: point[0] - drift * 0.7 - age * 4 + (rnd - 0.5) * 4, y: G - 1.5 - rise, r: 1.8 + age * (9 + rnd * 4), o: 0.34 * Math.pow(1 - age / life, 1.4), kind: 'smoke' });
      }
    } else if (v.trick === 'wheelie') {
      const launch = u > 0.26 && u < 0.42;
      if (launch || (v.dust && u > 0.1 && u < 0.9 && key % 2 === 0)) {
        const point = ap(st.m, v.rearContact);
        out.push({ x: point[0] - drift * 0.7 - age * 5 - 2 + (rnd - 0.5) * 3, y: G - 1 - age * (4 + rnd * 5), r: 1.4 + age * (7 + rnd * 3), o: (launch ? 0.36 : 0.24) * Math.pow(1 - age / life, 1.4), kind: v.dust ? 'dust' : 'smoke' });
      }
    } else if (v.trick === 'drift' && v.dust && u > 0.08 && u < 0.92 && key % 2 === 0) {
      const point = ap(st.m, v.rearContact);
      out.push({ x: point[0] - drift * 0.7 - age * 4 + (rnd - 0.5) * 3, y: G - 1 - age * (3 + rnd * 4), r: 1.4 + age * (6 + rnd * 3), o: 0.22 * Math.pow(1 - age / life, 1.4), kind: 'dust' });
    } else if (v.trick === 'waves' && u > 0.06 && u < 0.94) {
      // Gerbe d'eau derrière la turbine, plus une éclaboussure à la réception du saut.
      const nozzle = ap(st.m, [-1.6, -2.4]);
      const speed = Math.sin(Math.PI * u);
      const vx = -(14 + rnd * 10) * speed;
      const vy = -(12 + rnd * 10) * speed;
      out.push({ x: nozzle[0] + vx * age - drift * 0.3, y: nozzle[1] + vy * age + 40 * age * age, r: 0.7 + rnd * 0.6, o: 0.85 * (1 - age / life), kind: 'spray' });
      if (u > 0.6 && u < 0.66) {
        for (let i = 0; i < 3; i += 1) {
          const a = Math.PI * (0.15 + 0.7 * hash(key * 3 + i));
          const p = ap(st.m, [24 + (hash(key + i) - 0.5) * 30, 0]);
          out.push({ x: p[0] + Math.cos(a) * 22 * age - drift * 0.3, y: p[1] - Math.sin(a) * 26 * age + 50 * age * age, r: 0.8, o: 0.9 * (1 - age / life), kind: 'spray' });
        }
      }
    }
  }
  return out.filter((p) => p.o > 0.01);
}

/* ------------------------------------------------------------------ Rendu */

function Ground({ scroll, water }: { scroll: number; water: { from: number; to: number; scroll: number } | null }) {
  const offset = -(scroll % 14);
  return (
    <g>
      <line x1="0" y1={G + 0.4} x2={VW} y2={G + 0.4} className="santa-ride__ground" strokeWidth="0.8" />
      {Array.from({ length: 14 }, (_, i) => (
        <line key={i} x1={offset + i * 14} y1={G + 2.4} x2={offset + i * 14 + 3.4} y2={G + 2.4} className="santa-ride__ground" strokeWidth="0.6" strokeLinecap="round" opacity="0.7" />
      ))}
      {water && water.to > 0 && water.from < VW && (
        <g>
          <rect x={Math.max(-2, water.from)} y={G - 1.6} width={Math.min(VW + 2, water.to) - Math.max(-2, water.from)} height={6} fill="#2f86d6" opacity="0.85" />
          <path d={(() => {
            const from = Math.max(-2, water.from);
            const to = Math.min(VW + 2, water.to);
            const phase = water.scroll % 12;
            let d = `M${from} ${G - 1.6}`;
            for (let x = from - phase; x < to; x += 6) {
              const xa = Math.max(from, x);
              const xb = Math.min(to, x + 6);
              d += ` Q${(xa + xb) / 2} ${G - 3.2 + ((Math.round((x + phase) / 6) % 2) ? 0.9 : 0)} ${xb} ${G - 1.6}`;
            }
            return d;
          })()} fill="none" stroke="#bfe3ff" strokeWidth="0.7" opacity="0.9" />
        </g>
      )}
    </g>
  );
}

function VehicleView({ v, state, santa, mounted }: { v: Vehicle; state: VState; santa: Pose | null; mounted: boolean }) {
  const back = <g transform={ms(state.m)}>{v.back({ wheel: state.wheel })}</g>;
  const front = v.front ? <g transform={ms(state.m)}>{v.front({ wheel: state.wheel })}</g> : null;
  if (!santa) return <>{back}{front}</>;
  if (mounted && v.inside) return <>{back}<SantaFar pose={santa} /><SantaNear pose={santa} />{front}</>;
  if (mounted) return <><SantaFar pose={santa} />{back}{front}<SantaNear pose={santa} /></>;
  return <>{back}{front}<SantaFar pose={santa} /><SantaNear pose={santa} /></>;
}

function useClock(active: boolean) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    if (!active) return;
    let frame = 0;
    let last = performance.now();
    let elapsed = 0;
    const loop = (time: number) => {
      const delta = Math.min(0.05, (time - last) / 1000);
      last = time;
      if (!document.hidden) { elapsed += delta; setNow(elapsed); }
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [active]);
  return now;
}

/** Petit Père Noël qui enchaîne R1, Classe G, jet-ski FX, Raptor 700 et buggy (7,5 s chacun). */
export function SantaRider() {
  const reduce = useReducedMotion();
  const now = useClock(!reduce);
  // Démarre sur le véhicule déjà garé, Père Noël à côté, au début de la montée.
  // En développement, window.__santaTime fige l'animation à un instant précis (vérification image par image).
  const debugTime = import.meta.env.DEV ? (window as unknown as { __santaTime?: number }).__santaTime : undefined;
  const time = debugTime ?? (reduce ? MOUNT_END + 0.5 : now + WALK_END - 0.2 + CYCLE);
  const cycle = Math.floor(time / CYCLE);
  const t = time - cycle * CYCLE;
  const cur = VEHICLES[cycle % VEHICLES.length];
  const prev = VEHICLES[(cycle - 1 + VEHICLES.length) % VEHICLES.length];
  const curState = vehicleState(cur, t, 'current');
  const prevState = t < WALK_END ? vehicleState(prev, t, 'prev') : null;
  const { pose, mounted } = santaPose(cur, prev, t, curState.m);
  const scroll = scrollAt(t, cycle);
  const water = (v: Vehicle, st: VState) => (v.trick === 'waves' ? { from: st.x - 12 - st.s, to: st.x + v.nose + 2 + (RIDE_DISTANCE - st.s), scroll: st.s } : null);
  const waterBand = water(cur, curState) ?? (prevState ? water(prev, prevState) : null);
  const bits = reduce ? [] : particles(cur, t, cycle);

  return (
    <div className="santa-ride" role="img" aria-label={`Le Père Noël en ${cur.label}`}>
      <svg viewBox={`0 0 ${VW} 60`} className="santa-ride__svg" aria-hidden="true">
        <Ground scroll={scroll} water={waterBand} />
        <ellipse cx={ap(curState.m, [cur.nose / 2, 0])[0]} cy={G + 0.6} rx={cur.nose / 2 + 2} ry="1.3" className="santa-ride__shadow" />
        {bits.filter((p) => p.kind !== 'spray').map((p, i) => <circle key={`s${i}`} cx={p.x} cy={p.y} r={p.r} opacity={p.o} className={`santa-ride__${p.kind}`} />)}
        {prevState && <VehicleView v={prev} state={prevState} santa={null} mounted={false} />}
        <VehicleView v={cur} state={curState} santa={pose} mounted={mounted} />
        {bits.filter((p) => p.kind === 'spray').map((p, i) => <circle key={`w${i}`} cx={p.x} cy={p.y} r={p.r} opacity={p.o} fill="#d6eeff" />)}
      </svg>
    </div>
  );
}
