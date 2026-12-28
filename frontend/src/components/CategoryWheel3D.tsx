import {
  type KeyboardEvent,
  type PointerEvent,
  type WheelEvent,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState
} from 'react';
import { createPortal } from 'react-dom';
import {
  animate,
  motion,
  type MotionValue,
  useMotionValue,
  useMotionValueEvent,
  useReducedMotion,
  useTransform
} from 'framer-motion';
import { useQueries } from '@tanstack/react-query';
import { ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import logoSpeedshift from '../assets/logo-speedshift.jpeg';
import { getListings } from '../services/api';
import { categoryFor, MARKET_CATEGORIES, type MarketCategory } from '../lib/categories';
import './CategoryWheel3D.css';

const COUNT = MARKET_CATEGORIES.length;
const STEP = 360 / COUNT;
/** Ressort des rotations : rapide, sans rebond visible. */
const SPRING = { type: 'spring', stiffness: 260, damping: 32, mass: 0.9 } as const;

const imageOf = (item: MarketCategory) => item.image ?? logoSpeedshift;
const wrapIndex = (index: number) => ((index % COUNT) + COUNT) % COUNT;
/** Angle ramené dans [-180, 180]. */
const wrapAngle = (angle: number) => ((((angle + 180) % 360) + 360) % 360) - 180;

/**
 * VERSION 3D GARDÉE POUR UNE PROCHAINE MISE À JOUR : non utilisée pour l'instant.
 * Pour l'activer, remplacer CategoryWheel par CategoryWheel3D dans pages/CatalogPage.tsx.
 *
 * Sélecteur de catégorie en roue 3D : un bouton ouvre un plateau tournant où
 * chaque catégorie est une carte. On fait tourner la roue en glissant (avec
 * élan), à la molette, aux flèches du clavier ou avec les boutons ‹ ›, puis on
 * valide en touchant la carte de face, avec Entrée ou le bouton « Voir ».
 */
export function CategoryWheel3D({ value, onChange }: { value: string; onChange: (value: string) => void }) {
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
  const startIndex = Math.max(0, MARKET_CATEGORIES.findIndex((item) => item.value === value));
  /** Rotation de la roue en degrés, non bornée (la carte i est de face quand rotation = i × STEP). */
  const rotation = useMotionValue(startIndex * STEP);
  /** Demi-largeur de l'orbite en pixels, mesurée sur la scène. */
  const radius = useMotionValue(260);
  const [focused, setFocused] = useState(startIndex);
  const stageRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const optionId = (index: number) => `${titleId}-option-${index}`;
  const item = MARKET_CATEGORIES[focused];
  const drag = useRef<{ x: number; rotation: number; moved: boolean; samples: { t: number; x: number }[] } | null>(null);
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

  // La carte de face suit la rotation ; React ne se remet à jour qu'au changement de carte.
  useMotionValueEvent(rotation, 'change', (latest) => {
    const index = wrapIndex(Math.round(latest / STEP));
    setFocused((previous) => (previous === index ? previous : index));
  });

  // Petite vibration à chaque carte qui passe de face au doigt (Android ; ignoré ailleurs).
  useEffect(() => {
    if (lastPointerType.current === 'touch' && 'vibrate' in navigator) navigator.vibrate(6);
  }, [focused]);

  useEffect(() => {
    stageRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previousOverflow; };
  }, []);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const measure = () => radius.set(Math.min(stage.clientWidth * 0.34, 330));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [radius]);

  const spinTo = (target: number) => {
    if (reducedMotion) rotation.set(target);
    else animate(rotation, target, SPRING);
  };
  const move = (delta: number) => spinTo((Math.round(rotation.get() / STEP) + delta) * STEP);
  const goTo = (index: number) => {
    const currentRotation = rotation.get();
    spinTo(currentRotation + wrapAngle(index * STEP - currentRotation));
  };

  /** Pixels de glissé pour passer d'une carte à la suivante. */
  const pixelsPerStep = () => Math.max(90, 2 * radius.get() * Math.sin((STEP * Math.PI) / 360));

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    lastPointerType.current = event.pointerType;
    rotation.stop();
    drag.current = { x: event.clientX, rotation: rotation.get(), moved: false, samples: [{ t: event.timeStamp, x: event.clientX }] };
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state) return;
    const dx = event.clientX - state.x;
    if (!state.moved && Math.abs(dx) > 6) {
      state.moved = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (!state.moved) return;
    rotation.set(state.rotation - (dx / pixelsPerStep()) * STEP);
    state.samples.push({ t: event.timeStamp, x: event.clientX });
    if (state.samples.length > 6) state.samples.shift();
  };

  const endDrag = (event: PointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    drag.current = null;
    if (!state) return;
    if (!state.moved) {
      // Simple appui : la carte touchée vient de face, ou est choisie si elle l'était déjà.
      const card = (event.target as HTMLElement).closest<HTMLElement>('[data-index]');
      if (!card) return;
      const index = Number(card.dataset.index);
      if (index === focused) onChoose(MARKET_CATEGORIES[index].value);
      else goTo(index);
      return;
    }
    // Élan : on prolonge le geste selon sa vitesse, puis on s'arrête sur la carte la plus proche.
    const first = state.samples[0];
    const last = state.samples[state.samples.length - 1];
    const elapsed = Math.max(16, last.t - first.t);
    const velocity = (last.x - first.x) / elapsed; // px/ms
    const projected = rotation.get() - ((velocity * 220) / pixelsPerStep()) * STEP;
    spinTo(Math.round(projected / STEP) * STEP);
  };

  // Molette ou pavé tactile : un cran par geste, même si le pavé envoie beaucoup de petits événements.
  const onWheel = (event: WheelEvent<HTMLDivElement>) => {
    const state = wheelDelta.current;
    const now = performance.now();
    if (now - state.last > 250) state.sum = 0;
    state.sum += Math.abs(event.deltaX) > Math.abs(event.deltaY) ? event.deltaX : event.deltaY;
    if (Math.abs(state.sum) >= 40 && now - state.last > 140) {
      move(state.sum > 0 ? 1 : -1);
      state.sum = 0;
      state.last = now;
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const rtl = document.documentElement.dir === 'rtl';
    const keys: Record<string, () => void> = {
      ArrowRight: () => move(rtl ? -1 : 1),
      ArrowDown: () => move(1),
      ArrowLeft: () => move(rtl ? 1 : -1),
      ArrowUp: () => move(-1),
      Home: () => goTo(0),
      End: () => goTo(COUNT - 1),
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

  return (
    <div className="category-wheel3d" role="dialog" aria-modal="true" aria-labelledby={titleId} onClick={onClose}>
      <div className="category-wheel3d__glow" aria-hidden="true" />
      <button type="button" onClick={onClose} className="category-wheel3d__close" aria-label="Fermer le choix de catégorie"><X size={20} /></button>
      <h2 id={titleId} className="category-wheel3d__title">Choisir une catégorie</h2>

      <div
        ref={stageRef}
        role="listbox"
        tabIndex={0}
        aria-label="Catégories"
        aria-activedescendant={optionId(focused)}
        className="category-wheel3d__stage"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={onKeyDown}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={() => { drag.current = null; spinTo(Math.round(rotation.get() / STEP) * STEP); }}
        onWheel={onWheel}
      >
        <Turntable rotation={rotation} />
        <div className="category-wheel3d__orbit3d">
          {MARKET_CATEGORIES.map((category, index) => (
            <WheelCard
              key={category.value}
              id={optionId(index)}
              index={index}
              category={category}
              count={countOf(index)}
              rotation={rotation}
              radius={radius}
              focused={index === focused}
              current={category.value === value}
            />
          ))}
        </div>
      </div>

      <div className="category-wheel3d__panel" onClick={(event) => event.stopPropagation()}>
        <button type="button" className="category-wheel3d__arrow" onClick={() => move(-1)} aria-label="Catégorie précédente"><ChevronLeft size={22} /></button>
        <div className="category-wheel3d__readout" aria-live="polite">
          <motion.span key={item.value} className="category-wheel3d__readout-label" initial={reducedMotion ? false : { opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.22 }}>
            {item.label}
          </motion.span>
          <span className="category-wheel3d__readout-meta">
            <span>{item.model}</span>
            <span className="category-wheel3d__readout-count">{focusedCount === undefined ? '…' : `${focusedCount} annonce${focusedCount > 1 ? 's' : ''}`}</span>
          </span>
          <span className="category-wheel3d__dots" aria-hidden="true">
            {MARKET_CATEGORIES.map((category, index) => <span key={category.value} className={index === focused ? 'is-on' : undefined} />)}
          </span>
        </div>
        <button type="button" className="category-wheel3d__arrow" onClick={() => move(1)} aria-label="Catégorie suivante"><ChevronRight size={22} /></button>
      </div>

      <div className="category-wheel3d__actions" onClick={(event) => event.stopPropagation()}>
        <button type="button" onClick={onClose} className="category-wheel3d__action">Annuler</button>
        <button type="button" onClick={() => onChoose(item.value)} className="category-wheel3d__action category-wheel3d__action--primary">
          {item.value ? `Voir les ${item.label.toLowerCase()}` : 'Voir tout le Market'}
          {focusedCount !== undefined && <span className="category-wheel3d__action-count">{focusedCount}</span>}
        </button>
      </div>
      <p className="category-wheel3d__hint" onClick={(event) => event.stopPropagation()}>
        <span className="category-wheel3d__hint--desktop">Glissez, utilisez la molette ou les flèches pour tourner la roue. Cliquez sur la carte de face pour valider.</span>
        <span className="category-wheel3d__hint--touch">Glissez pour tourner la roue, touchez la carte de face pour valider.</span>
      </p>
      {item.credit && (
        <p className="category-wheel3d__credit" onClick={(event) => event.stopPropagation()}>
          Photo : <a href={item.credit.source} target="_blank" rel="noreferrer">{item.credit.author}</a>,{' '}
          <a href={item.credit.licenseUrl} target="_blank" rel="noreferrer">{item.credit.license}</a>, via Wikimedia Commons
        </p>
      )}
    </div>
  );
}

/** Plateau gradué vu en perspective sous les cartes ; il tourne avec la roue. */
function Turntable({ rotation }: { rotation: MotionValue<number> }) {
  const transform = useTransform(rotation, (r) => `translate(-50%, -50%) rotateX(74deg) rotateZ(${r}deg)`);
  return (
    <motion.div className="category-wheel3d__turntable" style={{ transform }} aria-hidden="true">
      <span className="category-wheel3d__turntable-ring" />
      <span className="category-wheel3d__turntable-ticks" />
      <span className="category-wheel3d__turntable-core" />
    </motion.div>
  );
}

function WheelCard({ id, index, category, count, rotation, radius, focused, current }: {
  id: string;
  index: number;
  category: MarketCategory;
  count: number | undefined;
  rotation: MotionValue<number>;
  radius: MotionValue<number>;
  focused: boolean;
  current: boolean;
}) {
  /** Écart angulaire à la position de face, dans [-180, 180]. */
  const offset = useTransform(rotation, (r) => wrapAngle(index * STEP - r));
  const transform = useTransform([offset, radius], ([angle, orbit]: number[]) => {
    const rad = (angle * Math.PI) / 180;
    // Les cartes s’écartent de plus en plus en reculant : celles de l’arrière dépassent derrière leurs voisines.
    const x = 2 * Math.sin(rad / 2) * orbit;
    const z = -(Math.abs(angle) / 180) * orbit * 2.2;
    const tilt = -Math.max(-58, Math.min(58, angle * 0.9));
    return `translate(-50%, -50%) translate3d(${x.toFixed(1)}px, 0, ${z.toFixed(1)}px) rotateY(${tilt.toFixed(1)}deg)`;
  });
  const zIndex = useTransform(offset, (angle) => Math.round(200 - Math.abs(angle)));
  const shade = useTransform(offset, (angle) => Math.min(0.82, (Math.abs(angle) / 180) * 1.1));
  const opacity = useTransform(offset, (angle) => (Math.abs(angle) > 160 ? 0.45 : 1));

  return (
    <motion.div
      id={id}
      data-index={index}
      role="option"
      aria-selected={current}
      aria-label={`${category.label}${count !== undefined ? `, ${count} annonce${count > 1 ? 's' : ''}` : ''}`}
      className={`category-wheel3d__card${focused ? ' is-focused' : ''}${current ? ' is-current' : ''}`}
      style={{ transform, zIndex, opacity }}
    >
      <img src={imageOf(category)} alt="" draggable={false} style={{ objectPosition: category.focus }} />
      <span className="category-wheel3d__card-gloss" />
      <span className="category-wheel3d__card-text">
        <span className="category-wheel3d__card-label">{category.label}</span>
        {count !== undefined && <span className="category-wheel3d__card-count">{count}</span>}
      </span>
      {current && <span className="category-wheel3d__card-badge">Actuelle</span>}
      <motion.span className="category-wheel3d__card-shade" style={{ opacity: shade }} />
    </motion.div>
  );
}
