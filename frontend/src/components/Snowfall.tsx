import { useEffect, useRef } from 'react';

/**
 * z : profondeur de 0 (loin) à 1 (tout près). Elle règle la taille, la vitesse, l'opacité
 * et la sensibilité au vent, ce qui donne l'effet de profondeur.
 */
type Flake = { x: number; y: number; z: number; r: number; vy: number; sway: number; phase: number; spin: number; alpha: number; bokeh: boolean };

/** Distance de défilement (px) au bout de laquelle la neige a complètement disparu. */
const FADE_DISTANCE = 220;

/** Flocon pré-dessiné : un disque au bord flou, réutilisé à toutes les tailles. */
function makeSprite(color: string, soft: boolean) {
  const size = 64;
  const sprite = document.createElement('canvas');
  sprite.width = size;
  sprite.height = size;
  const context = sprite.getContext('2d');
  if (!context) return sprite;
  const gradient = context.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, `rgba(${color}, 1)`);
  gradient.addColorStop(soft ? 0.15 : 0.45, `rgba(${color}, ${soft ? 0.55 : 0.95})`);
  gradient.addColorStop(1, `rgba(${color}, 0)`);
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
  return sprite;
}

/**
 * Neige en surimpression, décorative. Trois plans de profondeur, un vent qui varie avec des rafales
 * et quelques gros flocons flous au premier plan. Elle s'efface dès qu'on fait défiler la page
 * et ne calcule plus rien tant qu'elle est invisible. Rien n'est affiché si l'utilisateur
 * a demandé de réduire les animations.
 */
export function Snowfall() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!canvas || !context) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const sprites = {
      dark: { sharp: makeSprite('255, 255, 255', false), soft: makeSprite('255, 255, 255', true) },
      light: { sharp: makeSprite('120, 136, 160', false), soft: makeSprite('120, 136, 160', true) }
    };
    let width = 0;
    let height = 0;
    let flakes: Flake[] = [];
    let frame = 0;
    let running = false;
    let last = performance.now();
    let clock = Math.random() * 100;
    let gust = 0;
    let gustTarget = 0;
    let nextGust = 3 + Math.random() * 5;

    const makeFlake = (anywhere: boolean, bokeh = false): Flake => {
      const z = bokeh ? 1 : Math.pow(Math.random(), 1.6);
      return {
        x: Math.random() * (width + 200) - 100,
        y: anywhere ? Math.random() * height : -20 - Math.random() * 40,
        z,
        r: bokeh ? 6 + Math.random() * 6 : 0.7 + z * 3,
        vy: bokeh ? 70 + Math.random() * 30 : 14 + z * 52 + Math.random() * 10,
        sway: 6 + z * 22 + Math.random() * 8,
        phase: Math.random() * Math.PI * 2,
        spin: 0.6 + Math.random() * 1.4,
        alpha: bokeh ? 0.14 + Math.random() * 0.12 : 0.3 + z * 0.6,
        bokeh
      };
    };

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      const small = width < 640;
      const count = small ? 70 : 150;
      const bokehCount = small ? 3 : 6;
      const kept = flakes.filter((flake) => !flake.bokeh).slice(0, count);
      const normal = [...kept, ...Array.from({ length: count - kept.length }, () => makeFlake(true))];
      const bokeh = Array.from({ length: bokehCount }, () => makeFlake(true, true));
      // Du plus loin au plus proche : les flocons proches passent devant.
      flakes = [...normal, ...bokeh].sort((a, b) => a.z - b.z);
    };

    const visibility = () => Math.max(0, 1 - window.scrollY / FADE_DISTANCE);

    const draw = (now: number) => {
      const seconds = Math.min((now - last) / 1000, 0.05);
      last = now;
      clock += seconds;
      const fade = visibility();
      canvas.style.opacity = String(fade);
      if (fade <= 0 || document.hidden) { running = false; return; }

      // Vent : une brise lente qui ondule, plus une rafale de temps en temps.
      nextGust -= seconds;
      if (nextGust <= 0) {
        gustTarget = gustTarget === 0 ? (Math.random() < 0.5 ? -1 : 1) * (25 + Math.random() * 35) : 0;
        nextGust = gustTarget === 0 ? 4 + Math.random() * 6 : 1.5 + Math.random() * 2;
      }
      gust += (gustTarget - gust) * Math.min(1, seconds * 0.8);
      const breeze = Math.sin(clock * 0.21) * 10 + Math.sin(clock * 0.53 + 1.3) * 5;
      const wind = breeze + gust;

      const palette = document.documentElement.dataset.theme === 'light' ? sprites.light : sprites.dark;
      context.clearRect(0, 0, width, height);
      for (const flake of flakes) {
        flake.phase += seconds * flake.spin;
        flake.y += flake.vy * seconds;
        flake.x += wind * (0.35 + flake.z * 0.9) * seconds;
        const x = flake.x + Math.sin(flake.phase) * flake.sway;
        if (flake.y > height + 30 || x < -150 || x > width + 150) {
          Object.assign(flake, makeFlake(false, flake.bokeh));
          if (x < -150) flake.x = width + 50;
          else if (x > width + 150) flake.x = -50;
        }
        const size = flake.r * 2;
        context.globalAlpha = flake.alpha;
        context.drawImage(flake.bokeh || flake.z < 0.25 ? palette.soft : palette.sharp, x - size, flake.y - size, size * 2, size * 2);
      }
      context.globalAlpha = 1;
      frame = requestAnimationFrame(draw);
    };

    const start = () => {
      if (running || visibility() <= 0 || document.hidden) {
        canvas.style.opacity = String(visibility());
        return;
      }
      running = true;
      last = performance.now();
      frame = requestAnimationFrame(draw);
    };

    resize();
    start();
    window.addEventListener('resize', resize);
    window.addEventListener('scroll', start, { passive: true });
    document.addEventListener('visibilitychange', start);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      window.removeEventListener('scroll', start);
      document.removeEventListener('visibilitychange', start);
    };
  }, []);

  return <canvas ref={canvasRef} className="snowfall" aria-hidden="true" />;
}
