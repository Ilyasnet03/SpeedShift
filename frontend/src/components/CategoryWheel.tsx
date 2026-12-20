import { type KeyboardEvent, type PointerEvent, type WheelEvent, useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { useQueries } from '@tanstack/react-query';
import { ChevronDown, X } from 'lucide-react';
import logoSpeedshift from '../assets/logo-speedshift.jpeg';
import { getListings } from '../services/api';
import { categoryFor, MARKET_CATEGORIES, type MarketCategory } from '../lib/categories';

const COUNT = MARKET_CATEGORIES.length;
const STEP = 360 / COUNT;
/** Rayons en % de la roue (viewBox 0–100) : anneau des secteurs et cercle des vignettes. */
const RING_INNER = 30;
const RING_OUTER = 49;
const BUBBLE_RADIUS = 39;

const imageOf = (item: MarketCategory) => item.image ?? logoSpeedshift;

/** Angle (degrés, 0 = en haut, sens horaire) du centre du secteur `index`. */
const angleOf = (index: number) => index * STEP;

function polar(radius: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: 50 + radius * Math.cos(rad), y: 50 + radius * Math.sin(rad) };
}

function sectorPath(index: number) {
  const gap = 1.6;
  const start = angleOf(index) - STEP / 2 + gap / 2;
  const end = angleOf(index) + STEP / 2 - gap / 2;
  const a = polar(RING_OUTER, start);
  const b = polar(RING_OUTER, end);
  const c = polar(RING_INNER, end);
  const d = polar(RING_INNER, start);
  const large = end - start > 180 ? 1 : 0;
  return `M${a.x} ${a.y} A${RING_OUTER} ${RING_OUTER} 0 ${large} 1 ${b.x} ${b.y} L${c.x} ${c.y} A${RING_INNER} ${RING_INNER} 0 ${large} 0 ${d.x} ${d.y}Z`;
}

/**
 * Sélecteur de catégorie en roue : un bouton ouvre un anneau de véhicules.
 * Le véhicule visé passe au premier plan au centre ; on le change en pointant
 * (souris ou doigt) autour de l'anneau, à la molette ou aux flèches du clavier,
 * puis on confirme d'un clic sur le véhicule visé, au centre, ou avec Entrée.
 */
export function CategoryWheel({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const current = categoryFor(value);

  const close = () => {
    setOpen(false);
    window.setTimeout(() => triggerRef.current?.focus(), 0);
  };

  return (
    <>
      <button ref={triggerRef} type="button" onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open} className="category-wheel-trigger">
        <span className="category-wheel-trigger__photo">
          <img src={imageOf(current)} alt="" style={{ objectPosition: current.focus }} />
        </span>
        <span className="category-wheel-trigger__text">
          <span className="category-wheel-trigger__eyebrow">Catégorie</span>
          <span className="category-wheel-trigger__label">{current.label}</span>
        </span>
        <ChevronDown size={18} aria-hidden="true" className="category-wheel-trigger__chevron" />
      </button>
      {open && createPortal(
        <WheelOverlay value={value} onClose={close} onChoose={(next) => { onChange(next); close(); }} />,
        document.body
      )}
    </>
  );
}

function WheelOverlay({ value, onClose, onChoose }: { value: string; onClose: () => void; onChoose: (value: string) => void }) {
  const reducedMotion = useReducedMotion();
  const [focused, setFocused] = useState(() => Math.max(0, MARKET_CATEGORIES.findIndex((item) => item.value === value)));
  const wheelRef = useRef<HTMLDivElement>(null);
  const listboxRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const optionId = (index: number) => `${titleId}-option-${index}`;
  const item = MARKET_CATEGORIES[focused];
  /** Secteur visé au moment de l'appui : au doigt, le 1er appui montre le véhicule, le 2e le choisit. */
  const press = useRef<{ type: string; focusedBefore: number; onCenter: boolean; startX: number } | null>(null);
  const lastPointerType = useRef('mouse');
  const wheelDelta = useRef({ sum: 0, last: 0 });

  // Nombre d'annonces par catégorie (1 annonce demandée : seul le total sert), mis en cache 5 min.
  const counts = useQueries({
    queries: MARKET_CATEGORIES.map((category) => ({
      queryKey: ['category-count', category.value],
      queryFn: () => getListings({ category: category.value || undefined, sort: 'newest' }, 0, 1),
      staleTime: 5 * 60_000,
      select: (page: { totalElements: number }) => page.totalElements
    }))
  });

  // Petite vibration à chaque changement de véhicule au doigt (Android ; ignoré ailleurs).
  useEffect(() => {
    if (lastPointerType.current === 'touch' && 'vibrate' in navigator) navigator.vibrate(8);
  }, [focused]);

  useEffect(() => {
    listboxRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previousOverflow; };
  }, []);

  const move = (delta: number) => setFocused((index) => (index + delta + COUNT) % COUNT);

  /** Secteur visé par le pointeur, ou null s'il est au centre ou hors de la roue. */
  const indexAt = (clientX: number, clientY: number) => {
    const rect = wheelRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const dx = clientX - (rect.left + rect.width / 2);
    const dy = clientY - (rect.top + rect.height / 2);
    const distance = Math.hypot(dx, dy) / (rect.width / 2);
    if (distance < (RING_INNER / 50) * 0.85 || distance > 1.08) return null;
    const angle = ((Math.atan2(dy, dx) * 180) / Math.PI + 90 + 360) % 360;
    return Math.round(angle / STEP) % COUNT;
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (event.pointerType === 'mouse' || event.buttons > 0) {
      const index = indexAt(event.clientX, event.clientY);
      if (index !== null) setFocused(index);
    }
  };

  const isOnCenter = (clientX: number, clientY: number) => {
    const rect = wheelRef.current?.getBoundingClientRect();
    if (!rect) return false;
    const distance = Math.hypot(clientX - (rect.left + rect.width / 2), clientY - (rect.top + rect.height / 2));
    return distance <= rect.width * 0.26;
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    lastPointerType.current = event.pointerType;
    const onCenter = isOnCenter(event.clientX, event.clientY);
    press.current = { type: event.pointerType, focusedBefore: focused, onCenter, startX: event.clientX };
    const index = indexAt(event.clientX, event.clientY);
    if (index !== null || onCenter) {
      // La roue garde le pointeur : on peut glisser autour de l'anneau, ou balayer le centre.
      event.currentTarget.setPointerCapture(event.pointerId);
      if (index !== null) setFocused(index);
    }
  };

  // Molette ou pavé tactile : un cran par geste, même si le pavé envoie beaucoup de petits événements.
  const onWheel = (event: WheelEvent<HTMLDivElement>) => {
    const state = wheelDelta.current;
    const now = performance.now();
    if (now - state.last > 250) state.sum = 0;
    state.sum += event.deltaY;
    if (Math.abs(state.sum) >= 40 && now - state.last > 120) {
      move(state.sum > 0 ? 1 : -1);
      state.sum = 0;
      state.last = now;
    }
  };

  // Relâchement sur l'anneau : à la souris, on choisit ; au doigt, le 1er appui (ou un glissé)
  // amène le véhicule au premier plan et un nouvel appui sur le même véhicule le choisit.
  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const start = press.current;
    press.current = null;
    if (start?.onCenter) {
      // Centre : balayage gauche/droite = véhicule précédent/suivant, simple appui = valider.
      const dx = event.clientX - start.startX;
      if (Math.abs(dx) > 40) move(dx < 0 ? 1 : -1);
      else if (isOnCenter(event.clientX, event.clientY)) onChoose(item.value);
      return;
    }
    const index = indexAt(event.clientX, event.clientY);
    if (!start || index === null) return;
    if (start.type === 'mouse' || start.focusedBefore === index) onChoose(MARKET_CATEGORIES[index].value);
    else setFocused(index);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const keys: Record<string, () => void> = {
      ArrowRight: () => move(1),
      ArrowDown: () => move(1),
      ArrowLeft: () => move(-1),
      ArrowUp: () => move(-1),
      Home: () => setFocused(0),
      End: () => setFocused(COUNT - 1),
      Enter: () => onChoose(item.value),
      ' ': () => onChoose(item.value),
      Escape: onClose
    };
    if (keys[event.key]) {
      event.preventDefault();
      keys[event.key]();
    }
  };

  const countOf = (index: number) => counts[index]?.data;
  const focusedCount = countOf(focused);
  const focusedAngle = angleOf(focused);

  return (
    <div className="category-wheel" role="dialog" aria-modal="true" aria-labelledby={titleId} onClick={onClose}>
      <div className="category-wheel__scanlines" aria-hidden="true" />
      <button type="button" onClick={onClose} className="category-wheel__close" aria-label="Fermer le choix de catégorie"><X size={20} /></button>
      <h2 id={titleId} className="category-wheel__title">Choisir une catégorie</h2>

      <div
        ref={wheelRef}
        className="category-wheel__wheel"
        onClick={(event) => event.stopPropagation()}
        onPointerMove={onPointerMove}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { press.current = null; }}
        onWheel={onWheel}
      >
        <svg viewBox="0 0 100 100" className="category-wheel__svg" aria-hidden="true">
          <defs>
            <radialGradient id={`${titleId}-active`} cx="50%" cy="50%" r="50%">
              <stop offset="55%" stopColor="#e5091b" stopOpacity="0.15" />
              <stop offset="100%" stopColor="#ff3b3b" stopOpacity="0.65" />
            </radialGradient>
          </defs>
          <circle cx="50" cy="50" r="49.6" className="category-wheel__orbit" />
          <circle cx="50" cy="50" r="27.5" className="category-wheel__orbit category-wheel__orbit--inner" />
          {MARKET_CATEGORIES.map((category, index) => (
            <path key={category.value} d={sectorPath(index)} className={`category-wheel__sector${index === focused ? ' is-focused' : ''}`} fill={index === focused ? `url(#${titleId}-active)` : undefined} />
          ))}
          {Array.from({ length: 72 }, (_, tick) => {
            const outer = polar(49.6, tick * 5);
            const inner = polar(tick % 6 === 0 ? 47.4 : 48.6, tick * 5);
            return <line key={tick} x1={outer.x} y1={outer.y} x2={inner.x} y2={inner.y} className="category-wheel__tick" />;
          })}
          {/* Aiguille : pointe vers le secteur visé */}
          <g style={{ transform: `rotate(${focusedAngle}deg)`, transformOrigin: '50px 50px', transition: reducedMotion ? 'none' : 'transform 220ms cubic-bezier(.2,.8,.2,1)' }}>
            <path d="M50 21.2 L48.4 24.4 L51.6 24.4 Z" className="category-wheel__needle" />
          </g>
        </svg>

        <div
          ref={listboxRef}
          role="listbox"
          tabIndex={0}
          aria-label="Catégories"
          aria-activedescendant={optionId(focused)}
          onKeyDown={onKeyDown}
          className="category-wheel__listbox"
        >
          {MARKET_CATEGORIES.map((category, index) => {
            const position = polar(BUBBLE_RADIUS, angleOf(index));
            const count = countOf(index);
            return (
              <div
                key={category.value}
                id={optionId(index)}
                role="option"
                aria-selected={category.value === value}
                aria-label={`${category.label}${count !== undefined ? `, ${count} annonce${count > 1 ? 's' : ''}` : ''}`}
                className={`category-wheel__bubble${index === focused ? ' is-focused' : ''}${category.value === value ? ' is-current' : ''}`}
                style={{ left: `${position.x}%`, top: `${position.y}%` }}
              >
                <img src={imageOf(category)} alt="" draggable={false} style={{ objectPosition: category.focus }} />
                <span className="category-wheel__bubble-label">{category.label}</span>
              </div>
            );
          })}
        </div>

        {/* Premier plan : le véhicule visé */}
        <button type="button" className="category-wheel__center" onClick={(event) => { if (event.detail === 0) onChoose(item.value); }} aria-label={`Choisir ${item.label}`} tabIndex={-1}>
          <AnimatePresence mode="popLayout" initial={false}>
            <motion.img
              key={item.value}
              src={imageOf(item)}
              alt=""
              draggable={false}
              style={{ objectPosition: item.focus }}
              initial={reducedMotion ? false : { opacity: 0, scale: 1.25, filter: 'blur(6px)' }}
              animate={{ opacity: 1, scale: 1, filter: 'blur(0px)' }}
              exit={reducedMotion ? undefined : { opacity: 0, scale: 0.85 }}
              transition={{ duration: 0.28, ease: [0.2, 0.8, 0.2, 1] }}
            />
          </AnimatePresence>
          <span className="category-wheel__center-shade" />
          <span className="category-wheel__center-text">
            <span className="category-wheel__center-label">{item.label}</span>
            <span className="category-wheel__center-model">{item.model}</span>
            <span className="category-wheel__center-count" aria-live="polite">
              {focusedCount === undefined ? '…' : `${focusedCount} annonce${focusedCount > 1 ? 's' : ''}`}
            </span>
          </span>
        </button>
      </div>

      <p className="category-wheel__hint" onClick={(event) => event.stopPropagation()}>
        <span className="category-wheel__hint--desktop">Pointez autour de la roue · molette ou flèches pour défiler · cliquez pour valider</span>
        <span className="category-wheel__hint--touch">Glissez le doigt autour de la roue ou balayez le véhicule</span>
      </p>
      <div className="category-wheel__actions" onClick={(event) => event.stopPropagation()}>
        <button type="button" onClick={onClose} className="category-wheel__action">Annuler</button>
        <button type="button" onClick={() => onChoose(item.value)} className="category-wheel__action category-wheel__action--primary">
          {item.value ? `Voir les ${item.label.toLowerCase()}` : 'Voir tout le Market'}
          {focusedCount !== undefined && <span className="category-wheel__action-count">{focusedCount}</span>}
        </button>
      </div>
      {item.credit && (
        <p className="category-wheel__credit" onClick={(event) => event.stopPropagation()}>
          Photo : <a href={item.credit.source} target="_blank" rel="noreferrer">{item.credit.author}</a>,{' '}
          <a href={item.credit.licenseUrl} target="_blank" rel="noreferrer">{item.credit.license}</a>, via Wikimedia Commons
        </p>
      )}
    </div>
  );
}
