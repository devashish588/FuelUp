'use client';
import { useEffect, useRef } from 'react';
import { prefersReducedMotion } from './reduced';

/** One splash of juice, thrown up and falling back under gravity. For records only. */
export function Burst() {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const el = canvas.current!, ctx = el.getContext('2d');
    if (!ctx || prefersReducedMotion()) return;
    const scale = Math.min(devicePixelRatio || 1, 2), w = el.clientWidth, h = el.clientHeight;
    el.width = w * scale; el.height = h * scale;
    ctx.scale(scale, scale);
    const color = getComputedStyle(document.documentElement).getPropertyValue('--hi').trim();
    const drops = Array.from({ length: 46 }, () => {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.5, power = 4 + Math.random() * 8.5;
      return { x: w / 2 + (Math.random() - 0.5) * 50, y: h * 0.72, vx: Math.cos(angle) * power, vy: Math.sin(angle) * power, r: 2 + Math.random() ** 2 * 8 };
    });
    let raf = 0;
    const seen = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      seen.disconnect();
      const frame = () => {
        ctx.clearRect(0, 0, w, h);
        let alive = false;
        for (const d of drops) {
          d.vy += 0.3; d.vx *= 0.99; d.x += d.vx; d.y += d.vy;
          if (d.y > h + 20) continue;
          alive = true;
          // Drops stretch along their path, and carry a highlight.
          const speed = Math.hypot(d.vx, d.vy), stretch = Math.min(1.9, 1 + speed * 0.07);
          ctx.save();
          ctx.translate(d.x, d.y);
          ctx.rotate(Math.atan2(d.vy, d.vx));
          ctx.fillStyle = color;
          ctx.beginPath(); ctx.ellipse(0, 0, d.r * stretch, d.r / Math.sqrt(stretch), 0, 0, 7); ctx.fill();
          ctx.restore();
          ctx.fillStyle = 'rgb(255 255 255 / 0.7)';
          ctx.beginPath(); ctx.arc(d.x - d.r * 0.3, d.y - d.r * 0.35, d.r * 0.22, 0, 7); ctx.fill();
        }
        if (alive) raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    }, { threshold: 0.4 });
    seen.observe(el);
    return () => { cancelAnimationFrame(raf); seen.disconnect(); };
  }, []);
  return <canvas ref={canvas} aria-hidden className="pointer-events-none absolute inset-x-0 -top-64 z-10 h-80 w-full" />;
}
