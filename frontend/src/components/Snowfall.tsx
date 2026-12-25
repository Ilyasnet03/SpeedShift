import { useEffect, useRef } from 'react';

type Flake = { x: number; y: number; r: number; speed: number; drift: number; phase: number; alpha: number };

/** Distance de défilement (px) au bout de laquelle la neige a complètement disparu. */
const FADE_DISTANCE = 220;

/**
 * Neige légère en surimpression, décorative : elle s'efface dès qu'on fait défiler la page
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

    let width = 0;
    let height = 0;
    let flakes: Flake[] = [];
    let frame = 0;
    let running = false;
    let last = performance.now();

    const makeFlake = (anywhere: boolean): Flake => ({
      x: Math.random() * width,
      y: anywhere ? Math.random() * height : -10,
      r: 1 + Math.random() * 2.2,
      speed: 18 + Math.random() * 32,
      drift: 8 + Math.random() * 18,
      phase: Math.random() * Math.PI * 2,
      alpha: 0.45 + Math.random() * 0.5
    });

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      const count = width < 640 ? 36 : 80;
      flakes = Array.from({ length: count }, (_, index) => flakes[index] ?? makeFlake(true));
    };

    const visibility = () => Math.max(0, 1 - window.scrollY / FADE_DISTANCE);

    const draw = (now: number) => {
      const seconds = Math.min((now - last) / 1000, 0.05);
      last = now;
      const fade = visibility();
      canvas.style.opacity = String(fade);
      if (fade <= 0 || document.hidden) { running = false; return; }
      const light = document.documentElement.dataset.theme === 'light';
      context.clearRect(0, 0, width, height);
      context.fillStyle = light ? '#94a3b8' : '#ffffff';
      for (const flake of flakes) {
        flake.y += flake.speed * seconds;
        flake.phase += seconds * 0.9;
        const x = flake.x + Math.sin(flake.phase) * flake.drift;
        if (flake.y > height + 10) Object.assign(flake, makeFlake(false));
        context.globalAlpha = flake.alpha * (light ? 0.7 : 1);
        context.beginPath();
        context.arc(x, flake.y, flake.r, 0, Math.PI * 2);
        context.fill();
      }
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
