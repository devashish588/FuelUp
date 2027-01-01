'use client';
import { useEffect, useRef } from 'react';
import { COLUMNS, createLiquid, MAX_BUBBLES, type Bubble } from './liquid-gl';
import { prefersReducedMotion } from './reduced';

function parseColor(css: string): [number, number, number] {
  const n = parseInt(css.replace('#', ''), 16);
  return Number.isFinite(n) ? [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255] : [1, 0.36, 0.26];
}

/** Light keeps moving through the liquid this long after it settles, then it rests. */
const AFTERGLOW_MS = 6000;

/**
 * Liquid filling its parent. The surface is a row of coupled springs, so a change in
 * level, a finger or a scroll makes it splash, slosh and die down. Drawn as lit juice
 * with WebGL, or as flat colour without it. The loop stops once it is still.
 */
export function Tank({ level, color, className, submerged }: {
  level: number;
  /** CSS variable holding the liquid's colour. */
  color: string;
  className?: string;
  /** Clipped to the liquid each frame: put a copy of the content here in the colour it has underwater. */
  submerged?: React.RefObject<HTMLElement | null>;
}) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<{ set: (level: number, color: string) => void } | null>(null);

  useEffect(() => {
    const box = host.current!;
    // Made here, not in JSX: a canvas whose context was lost can't be used again.
    const el = document.createElement('canvas');
    el.style.cssText = 'display:block;width:100%;height:100%';
    box.append(el);
    const liquid = createLiquid(el);
    const flat = liquid ? null : el.getContext('2d');
    const height = new Float32Array(COLUMNS), speed = new Float32Array(COLUMNS);
    const bubbles: Bubble[] = [];
    let width = 0, tall = 0, scale = 1, now = 0, velocity = 0, target = 0, fill = '#ff5c42', rgb = parseColor(fill);
    let raf = 0, visible = true, stirred = 0, clock = 0, before = 0, slow = 0, sharp = true;

    const draw = () => {
      const top = tall * (1 - now);
      const layer = submerged?.current;
      if (layer) {
        const edge: string[] = [];
        for (let i = 0; i < COLUMNS; i += 3) edge.push(`${((i / (COLUMNS - 1)) * 100).toFixed(1)}% ${(top + height[i]).toFixed(1)}px`);
        layer.style.clipPath = `polygon(${edge.join(',')},100% ${(top + height[COLUMNS - 1]).toFixed(1)}px,100% 100%,0 100%)`;
      }
      if (!width || !tall) return;
      const empty = now < 0.002 && target < 0.002;
      if (liquid) liquid.paint({ width, tall, top: empty ? tall + 60 : top, height, time: clock / 1000, color: rgb, bubbles }, scale);
      else if (flat) {
        flat.clearRect(0, 0, width, tall);
        if (empty) return;
        flat.fillStyle = fill;
        flat.beginPath();
        flat.moveTo(0, tall);
        for (let i = 0; i < COLUMNS; i++) flat.lineTo((i / (COLUMNS - 1)) * width, top + height[i]);
        flat.lineTo(width, tall);
        flat.fill();
      }
    };

    const tick = (time: number) => {
      raf = 0;
      const gap = before ? time - before : 16;
      clock += Math.min(50, gap);
      // A phone that can't keep up gets a softer picture, not a slower one.
      slow = gap > 26 ? slow + 1 : Math.max(0, slow - 1);
      if (sharp && slow > 24) { sharp = false; fit(); }
      before = time;
      velocity = (velocity + (target - now) * 0.012) * 0.9;
      now += velocity;
      let energy = (Math.abs(velocity) + Math.abs(target - now)) * tall;
      for (let i = 0; i < COLUMNS; i++) speed[i] = (speed[i] - height[i] * 0.011) * 0.975;
      for (let pass = 0; pass < 3; pass++) {
        for (let i = 0; i < COLUMNS; i++) {
          if (i > 0) speed[i - 1] += (height[i] - height[i - 1]) * 0.09;
          if (i < COLUMNS - 1) speed[i + 1] += (height[i] - height[i + 1]) * 0.09;
        }
      }
      for (let i = 0; i < COLUMNS; i++) { height[i] += speed[i]; energy += Math.abs(speed[i]) + Math.abs(height[i]) * 0.02; }
      for (let i = bubbles.length - 1; i >= 0; i--) {
        const b = bubbles[i];
        b.y -= b.v;
        b.x += Math.sin(clock / 260 + b.sway) * 0.35;
        b.v += 0.006; // bubbles speed up as they rise
        const at = Math.round((b.x / width) * (COLUMNS - 1));
        if (b.y < tall * (1 - now) + (height[at] ?? 0) + b.r) {
          if (speed[at] !== undefined) speed[at] -= b.r * 0.16; // and pop into a ripple
          bubbles.splice(i, 1);
        }
      }
      if (energy > 0.35 || bubbles.length > 0) stirred = time;
      draw();
      if (visible && time - stirred < (liquid ? AFTERGLOW_MS : 60)) raf = requestAnimationFrame(tick);
      else before = 0;
    };
    const wake = () => {
      if (raf || !visible || prefersReducedMotion()) return;
      stirred = performance.now();
      raf = requestAnimationFrame(tick);
    };

    const splash = (at: number, force: number, reach = 6) => {
      const c = Math.round(at * (COLUMNS - 1));
      for (let i = -reach; i <= reach; i++) if (speed[c + i] !== undefined) speed[c + i] += force * Math.cos((i / reach) * (Math.PI / 2));
      wake();
    };
    const fizz = (count: number) => {
      for (let i = 0; i < count && bubbles.length < MAX_BUBBLES; i++) {
        bubbles.push({ x: width * (0.06 + Math.random() * 0.88), y: tall + Math.random() * 30, r: 1.6 + Math.random() ** 3 * 7, v: 0.6 + Math.random() * 1.1, sway: Math.random() * 6 });
      }
    };

    const fit = () => {
      scale = sharp ? Math.min(window.devicePixelRatio || 1, 2) : 0.75;
      width = box.clientWidth; tall = box.clientHeight;
      el.width = Math.round(width * scale); el.height = Math.round(tall * scale);
      flat?.setTransform(scale, 0, 0, scale, 0, 0);
      draw();
    };
    const size = new ResizeObserver(fit);
    size.observe(box);
    const seen = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); });
    seen.observe(box);

    api.current = {
      set(next, css) {
        fill = css; rgb = parseColor(css);
        const change = next - target;
        target = next;
        if (prefersReducedMotion()) { now = next; velocity = 0; draw(); return; }
        if (Math.abs(change) > 0.02) {
          splash(0.3 + Math.random() * 0.4, Math.sign(change) * Math.min(10, 3 + Math.abs(change) * 26));
          if (change > 0) fizz(Math.min(MAX_BUBBLES, 6 + Math.round(change * 40)));
        }
        wake();
      },
    };

    // A finger or cursor crossing the surface pushes it; scrolling tips the glass.
    const parent = box.parentElement;
    const push = (e: PointerEvent) => {
      if (prefersReducedMotion()) return;
      const edge = el.getBoundingClientRect();
      if (Math.abs(e.clientY - (edge.top + tall * (1 - now))) < 38) splash((e.clientX - edge.left) / width, Math.max(-2.6, Math.min(2.6, e.movementY * 0.4 || 0.9)));
    };
    let scrolled = window.scrollY, side = 1;
    const tip = () => {
      const by = window.scrollY - scrolled;
      scrolled = window.scrollY;
      if (!visible || prefersReducedMotion() || Math.abs(by) < 2) return;
      if (Math.abs(by) > 30) side = -side;
      const force = Math.max(-1, Math.min(1, by / 60)) * 0.7;
      for (let i = 0; i < COLUMNS; i++) speed[i] += force * side * (i / (COLUMNS - 1) - 0.5) * 2;
      wake();
    };
    parent?.addEventListener('pointermove', push);
    window.addEventListener('scroll', tip, { passive: true });
    return () => {
      cancelAnimationFrame(raf);
      size.disconnect(); seen.disconnect();
      parent?.removeEventListener('pointermove', push);
      window.removeEventListener('scroll', tip);
      liquid?.dispose();
      el.remove();
      api.current = null;
    };
  }, [submerged]);

  useEffect(() => {
    api.current?.set(Math.max(0, Math.min(1, level)), getComputedStyle(document.documentElement).getPropertyValue(color).trim());
  }, [level, color]);

  return <div ref={host} aria-hidden className={className ?? 'absolute inset-0'} />;
}
