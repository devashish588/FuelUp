'use client';
import { useEffect, useRef } from 'react';
import { prefersReducedMotion } from './reduced';

const COLUMNS = 72;

/**
 * Liquid filling its parent. The surface is a row of coupled springs, so a change
 * in level splashes, sloshes and dies down. The loop stops once it is still.
 */
export function Tank({ level, color, className, submerged }: {
  level: number;
  /** CSS variable holding the liquid's colour. */
  color: string;
  className?: string;
  /** Clipped to the liquid each frame: put a copy of the content here in the colour it has underwater. */
  submerged?: React.RefObject<HTMLElement | null>;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const api = useRef<{ set: (level: number, color: string) => void } | null>(null);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext('2d');
    if (!el || !ctx) return;
    const height = new Float32Array(COLUMNS);
    const speed = new Float32Array(COLUMNS);
    let width = 0, tall = 0, now = 0, velocity = 0, target = 0, fill = 'transparent', raf = 0, visible = true;
    const bubbles: { x: number; y: number; r: number; v: number }[] = [];

    const clip = () => {
      const layer = submerged?.current;
      if (!layer) return;
      const top = tall * (1 - now), edge: string[] = [];
      for (let i = 0; i < COLUMNS; i += 3) edge.push(`${((i / (COLUMNS - 1)) * 100).toFixed(1)}% ${(top + height[i]).toFixed(1)}px`);
      layer.style.clipPath = `polygon(${edge.join(',')},100% ${(top + height[COLUMNS - 1]).toFixed(1)}px,100% 100%,0 100%)`;
    };

    const draw = () => {
      clip();
      ctx.clearRect(0, 0, width, tall);
      if (now < 0.002 && target < 0.002) return;
      const top = tall * (1 - now);
      const step = width / (COLUMNS - 1);
      ctx.beginPath();
      ctx.moveTo(0, top + height[0]);
      for (let i = 1; i < COLUMNS; i++) {
        const x = (i - 0.5) * step;
        ctx.quadraticCurveTo((i - 1) * step, top + height[i - 1], x, top + (height[i - 1] + height[i]) / 2);
      }
      ctx.lineTo(width, top + height[COLUMNS - 1]);
      ctx.lineTo(width, tall);
      ctx.lineTo(0, tall);
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.save();
      ctx.clip();
      ctx.fillStyle = 'rgb(255 255 255 / 0.38)';
      for (const b of bubbles) { ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, 7); ctx.fill(); }
      ctx.restore();
    };

    const tick = () => {
      raf = 0;
      velocity = (velocity + (target - now) * 0.012) * 0.9;
      now += velocity;
      let energy = Math.abs(velocity) * tall + Math.abs(target - now) * tall;
      for (let i = 0; i < COLUMNS; i++) speed[i] = (speed[i] - height[i] * 0.012) * 0.972;
      for (let pass = 0; pass < 3; pass++) {
        for (let i = 0; i < COLUMNS; i++) {
          if (i > 0) speed[i - 1] += (height[i] - height[i - 1]) * 0.09;
          if (i < COLUMNS - 1) speed[i + 1] += (height[i] - height[i + 1]) * 0.09;
        }
      }
      for (let i = 0; i < COLUMNS; i++) { height[i] += speed[i]; energy += Math.abs(speed[i]) + Math.abs(height[i]) * 0.02; }
      for (let i = bubbles.length - 1; i >= 0; i--) {
        bubbles[i].y -= bubbles[i].v;
        if (bubbles[i].y < tall * (1 - now)) bubbles.splice(i, 1);
      }
      draw();
      if (visible && (energy > 0.35 || bubbles.length > 0)) raf = requestAnimationFrame(tick);
    };
    const wake = () => { if (!raf && visible) raf = requestAnimationFrame(tick); };

    const splash = (at: number, force: number) => {
      const c = Math.round(at * (COLUMNS - 1));
      for (let i = -6; i <= 6; i++) if (speed[c + i] !== undefined) speed[c + i] += force * Math.cos((i / 6) * (Math.PI / 2));
      wake();
    };

    const resize = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = el.clientWidth; tall = el.clientHeight;
      el.width = width * ratio; el.height = tall * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      draw();
    };
    const size = new ResizeObserver(resize);
    size.observe(el);
    const seen = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); });
    seen.observe(el);

    api.current = {
      set(next, color) {
        fill = color;
        const change = next - target;
        target = next;
        if (prefersReducedMotion()) { now = next; velocity = 0; draw(); return; }
        if (Math.abs(change) > 0.001) {
          splash(0.3 + Math.random() * 0.4, Math.sign(change) * Math.min(9, 3 + Math.abs(change) * 26));
          if (change > 0) for (let i = 0; i < 12; i++) bubbles.push({ x: Math.random() * width, y: tall - Math.random() * 24, r: 1 + Math.random() * 2.4, v: 0.7 + Math.random() * 1.5 });
        }
        wake();
      },
    };

    // A finger or cursor crossing the surface pushes it.
    const host = el.parentElement;
    const push = (e: PointerEvent) => {
      if (prefersReducedMotion()) return;
      const box = el.getBoundingClientRect();
      const surface = box.top + tall * (1 - now);
      if (Math.abs(e.clientY - surface) < 34) splash((e.clientX - box.left) / width, Math.max(-2.2, Math.min(2.2, e.movementY * 0.35 || 0.8)));
    };
    host?.addEventListener('pointermove', push);
    return () => { cancelAnimationFrame(raf); size.disconnect(); seen.disconnect(); host?.removeEventListener('pointermove', push); api.current = null; };
  }, [submerged]);

  useEffect(() => {
    const styles = getComputedStyle(document.documentElement);
    api.current?.set(Math.max(0, Math.min(1, level)), styles.getPropertyValue(color).trim());
  }, [level, color]);

  return <canvas ref={canvas} aria-hidden className={className ?? 'absolute inset-0 h-full w-full'} />;
}
