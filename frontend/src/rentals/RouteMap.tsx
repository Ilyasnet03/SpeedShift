import { useMemo } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { EASE } from './shared';

/** Grandes villes de location, placées de façon abstraite (nord en haut, côte à gauche). */
export const ROUTE_STOPS = [
  { city: 'Tanger', x: 62, y: 9, side: 'right' },
  { city: 'Rabat', x: 50, y: 31, side: 'left' },
  { city: 'Fès', x: 80, y: 27, side: 'right' },
  { city: 'Casablanca', x: 40, y: 43, side: 'left' },
  { city: 'Marrakech', x: 47, y: 67, side: 'right' },
  { city: 'Agadir', x: 24, y: 88, side: 'right' }
] as const;

type Point = { x: number; y: number };

/** Courbe lissée (Catmull-Rom → Bézier) qui passe par tous les points. */
function smoothPath(points: Point[]) {
  if (points.length < 2) return '';
  let d = `M ${points[0].x} ${points[0].y}`;
  for (let i = 0; i < points.length - 1; i += 1) {
    const p0 = points[i - 1] ?? points[i];
    const p1 = points[i];
    const p2 = points[i + 1];
    const p3 = points[i + 2] ?? p2;
    const c1 = { x: p1.x + (p2.x - p0.x) / 6, y: p1.y + (p2.y - p0.y) / 6 };
    const c2 = { x: p2.x - (p3.x - p1.x) / 6, y: p2.y - (p3.y - p1.y) / 6 };
    d += ` C ${c1.x.toFixed(2)} ${c1.y.toFixed(2)}, ${c2.x.toFixed(2)} ${c2.y.toFixed(2)}, ${p2.x} ${p2.y}`;
  }
  return d;
}

const stop = (city: string) => { const item = ROUTE_STOPS.find((entry) => entry.city === city)!; return { x: item.x * 0.8, y: item.y }; };
const MAIN = smoothPath(['Tanger', 'Rabat', 'Casablanca', 'Marrakech', 'Agadir'].map(stop));
const BRANCH = smoothPath([stop('Rabat'), { x: 66 * 0.8, y: 25 }, stop('Fès')]);

/** Lignes de niveau abstraites, déterministes pour une même graine (relief, sans carte réelle). */
export function Contours({ seed = 1, rings = 7, className }: { seed?: number; rings?: number; className?: string }) {
  const paths = useMemo(() => {
    const result: string[] = [];
    const cx = 50 + Math.sin(seed * 1.7) * 14;
    const cy = 50 + Math.cos(seed * 2.3) * 12;
    for (let ring = 1; ring <= rings; ring += 1) {
      const base = ring * 9;
      const points: string[] = [];
      for (let step = 0; step <= 64; step += 1) {
        const angle = (step / 64) * Math.PI * 2;
        const wobble = Math.sin(angle * 3 + seed + ring * 0.35) * 0.12 + Math.sin(angle * 5 - seed * 0.7) * 0.06;
        const radius = base * (1 + wobble);
        points.push(`${(cx + Math.cos(angle) * radius * 1.25).toFixed(2)} ${(cy + Math.sin(angle) * radius).toFixed(2)}`);
      }
      result.push(`M ${points.join(' L ')} Z`);
    }
    return result;
  }, [seed, rings]);
  return (
    <svg className={className} viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      {paths.map((d, index) => <path key={index} d={d} vectorEffect="non-scaling-stroke" />)}
    </svg>
  );
}

type Props = { selected: string; counts: Record<string, number>; onSelect: (city: string) => void };

/** Itinéraire abstrait entre les grandes villes : chaque étape filtre la recherche sur sa ville. */
export function RouteMap({ selected, counts, onSelect }: Props) {
  const reduce = useReducedMotion();
  const order = ['Tanger', 'Rabat', 'Fès', 'Casablanca', 'Marrakech', 'Agadir'];
  const draw = (delay: number) => (reduce ? {} : {
    initial: { pathLength: 0 },
    animate: { pathLength: 1 },
    transition: { duration: 1.5, delay, ease: EASE }
  });

  return (
    <div className="rx-map">
      <Contours className="rx-map__contours" seed={3} rings={8} />
      <svg className="rx-map__route" viewBox="0 0 80 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path d={MAIN} className="rx-map__track" />
        <path d={BRANCH} className="rx-map__track" />
        <motion.path d={MAIN} className="rx-map__line" {...draw(0.2)} />
        <motion.path d={BRANCH} className="rx-map__line" {...draw(0.75)} />
      </svg>
      <div className="rx-map__stops" role="group" aria-label="Choisir une ville">
        {ROUTE_STOPS.map((item) => {
          const active = selected.toLocaleLowerCase('fr') === item.city.toLocaleLowerCase('fr');
          const count = counts[item.city];
          return (
            <motion.button
              key={item.city}
              type="button"
              aria-pressed={active}
              onClick={() => onSelect(active ? '' : item.city)}
              className={`rx-stop is-${item.side}${active ? ' is-active' : ''}`}
              style={{ left: `${item.x}%`, top: `${item.y}%` }}
              // Seule l'opacité est animée ici : le transform CSS positionne l'étape sur l'itinéraire.
              initial={reduce ? false : { opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.35, delay: reduce ? 0 : 0.3 + order.indexOf(item.city) * 0.2, ease: EASE }}
            >
              <motion.span className="rx-stop__dot" aria-hidden="true"
                initial={reduce ? false : { scale: 0 }} animate={{ scale: 1 }}
                transition={{ type: 'spring', stiffness: 420, damping: 18, delay: reduce ? 0 : 0.3 + order.indexOf(item.city) * 0.2 }} />
              <span className="rx-stop__label">
                <span className="rx-stop__city">{item.city}</span>
                {count !== undefined && <span className="rx-stop__count">{count ? `${count} véhicule${count > 1 ? 's' : ''}` : 'Bientôt'}</span>}
              </span>
            </motion.button>
          );
        })}
      </div>
    </div>
  );
}

/** Version mobile : les mêmes étapes, alignées sur une ligne qu'on fait défiler. */
export function RouteStops({ selected, counts, onSelect }: Props) {
  return (
    <div className="rx-stops" role="group" aria-label="Choisir une ville">
      {ROUTE_STOPS.map((item) => {
        const active = selected.toLocaleLowerCase('fr') === item.city.toLocaleLowerCase('fr');
        const count = counts[item.city];
        return (
          <button key={item.city} type="button" aria-pressed={active} onClick={() => onSelect(active ? '' : item.city)} className={`rx-stops__item${active ? ' is-active' : ''}`}>
            <span className="rx-stop__dot" aria-hidden="true" />
            <span className="rx-stop__city">{item.city}</span>
            {count !== undefined && <span className="rx-stop__count">{count || '—'}</span>}
          </button>
        );
      })}
    </div>
  );
}
