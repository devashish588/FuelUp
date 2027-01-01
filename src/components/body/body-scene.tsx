'use client';
import { useEffect, useRef } from 'react';
import {
  ACESFilmicToneMapping, DirectionalLight, Group, HemisphereLight, Mesh, MeshStandardMaterial, PerspectiveCamera,
  PlaneGeometry, Raycaster, Scene, ShaderMaterial, Vector2, WebGLRenderer,
} from 'three';
import { prefersReducedMotion } from '@/components/motion/reduced';
import type { MuscleRegionId } from '@/lib/exercise/muscles';
import { loadBody, PARTS, type Body } from './load-body';

export interface BodySceneProps {
  /** 0 to 1 per muscle. */
  load: Partial<Record<MuscleRegionId, number>>;
  selected?: MuscleRegionId | null;
  onSelect?: (id: MuscleRegionId | null) => void;
  onReady?: () => void;
  onFail?: () => void;
  /** Turn slowly until touched. */
  idle?: boolean;
  label: string;
}

const HEIGHT = 1.72;

export default function BodyScene(props: BodySceneProps) {
  const host = useRef<HTMLDivElement>(null);
  const latest = useRef(props);
  const update = useRef<(() => void) | null>(null);
  useEffect(() => { latest.current = props; update.current?.(); });

  useEffect(() => {
    const el = host.current!;
    let renderer: WebGLRenderer;
    try {
      renderer = new WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' });
    } catch {
      latest.current.onFail?.();
      return;
    }
    const still = prefersReducedMotion();
    renderer.toneMapping = ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:pan-y;cursor:grab';
    el.append(renderer.domElement);

    const scene = new Scene();
    const camera = new PerspectiveCamera(20, 1, 0.1, 20);
    const key = new DirectionalLight('#fff6e6', 3.1); key.position.set(-2.2, 3.2, 3);
    const rim = new DirectionalLight('#7fe0dc', 3.4); rim.position.set(2.8, 1.6, -3);
    const fill = new DirectionalLight('#bfe6e0', 0.7); fill.position.set(3, 0.4, 2);
    scene.add(key, rim, fill, new HemisphereLight('#e8fbf5', '#0a2a2e', 1.0));
    const turntable = new Group();
    scene.add(turntable);

    // A soft contact shadow, so the figure stands on something.
    const shadow = new Mesh(new PlaneGeometry(1.5, 1.5), new ShaderMaterial({
      transparent: true, depthWrite: false,
      vertexShader: 'varying vec2 p; void main(){ p = uv - .5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: 'varying vec2 p; void main(){ gl_FragColor = vec4(0., .03, .035, .6 * smoothstep(.3, .02, length(p * vec2(.8, 1.)))); }',
    }));
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.y = 0.001;
    scene.add(shadow);

    const loads = new Float32Array(PARTS.length);
    const glow = new Float32Array(PARTS.length);
    const uniforms = { uLoad: { value: loads }, uGlow: { value: glow }, uSweep: { value: still ? 2 : -0.15 }, uDim: { value: 0 } };
    const material = new MeshStandardMaterial({ roughness: 0.58 });
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute vec4 part; varying float vSplit; varying float vShade; varying float vHigh; flat varying int vPart;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPart = int(part.x + .5); vSplit = part.y / 255.; vShade = part.z / 254.; vHigh = position.y;');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>
          uniform float uLoad[${PARTS.length}]; uniform float uGlow[${PARTS.length}]; uniform float uSweep; uniform float uDim;
          varying float vSplit; varying float vShade; varying float vHigh; flat varying int vPart; float gHot;`)
        .replace('#include <color_fragment>', `
          int id = vPart;
          if (vSplit > .5) { if (id == ${PARTS.indexOf('obliques')}) id = ${PARTS.indexOf('abs')}; else if (id == ${PARTS.indexOf('lats')}) id = ${PARTS.indexOf('lower_back')}; }
          vec3 rest = id == ${PARTS.indexOf('skin')} ? vec3(.60, .70, .67) : id == ${PARTS.indexOf('tendon')} ? vec3(.66, .74, .69) : vec3(.24, .38, .38);
          float lit = uLoad[id] * smoothstep(uSweep, uSweep - .12, vHigh);
          vec3 warm = mix(vec3(.62, .47, .14), vec3(1., .63, .03), smoothstep(.1, .5, lit));
          warm = mix(warm, vec3(.96, .20, .04), smoothstep(.6, 1., lit));
          vec3 tone = mix(rest, warm, smoothstep(0., .18, lit));
          tone = mix(tone, rest * .55, uDim * (1. - uGlow[id]));
          tone = mix(tone, vec3(1., .82, .16), uGlow[id] * .55);
          float shade = pow(vShade, 1.25);
          diffuseColor.rgb = tone * mix(vec3(.10, .13, .13), vec3(1.), shade);
          gHot = lit * .16 + uGlow[id] * .2;`)
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          float line = exp(-pow((vHigh - uSweep) * 34., 2.));
          totalEmissiveRadiance += tone * gHot * shade + vec3(1., .78, .1) * line * 1.3;`);
    };

    let body: Body | null = null, mesh: Mesh | null = null, raf = 0, visible = true, dead = false;
    let angle = still ? -0.35 : -1.5, spin = 0, goal: number | null = -0.35;
    let look = HEIGHT / 2, lookGoal = look, zoom = 1, zoomGoal = 1, sweepStart = 0, touched = false, before = 0;

    const frame = (time: number) => {
      raf = 0;
      const step = Math.min(2.5, before ? (time - before) / 16.67 : 1);
      before = time;
      const ease = 1 - Math.pow(still ? 0 : 0.9, step);
      const { load, selected, idle } = latest.current;
      let moving = 0;
      for (let i = 0; i < PARTS.length; i++) {
        const id = PARTS[i] as MuscleRegionId;
        const a = Math.min(1, load[id] ?? 0) - loads[i], b = (selected === id ? 1 : 0) - glow[i];
        loads[i] += a * ease; glow[i] += b * ease;
        moving = Math.max(moving, Math.abs(a), Math.abs(b));
      }
      const dim = (selected ? 0.75 : 0) - uniforms.uDim.value;
      uniforms.uDim.value += dim * ease;
      if (goal !== null) {
        const gap = goal - angle;
        angle += gap * (1 - Math.pow(still ? 0 : 0.91, step));
        moving = Math.max(moving, Math.abs(gap));
        if (Math.abs(gap) < 0.002) goal = null;
      } else {
        angle += spin * step;
        spin *= Math.pow(0.955, step);
        if (idle && !touched && !still) { angle += 0.0042 * step; moving = 1; }
        moving = Math.max(moving, Math.abs(spin) * 20);
      }
      look += (lookGoal - look) * ease; zoom += (zoomGoal - zoom) * ease;
      moving = Math.max(moving, Math.abs(dim), Math.abs(lookGoal - look), Math.abs(zoomGoal - zoom));
      if (sweepStart && uniforms.uSweep.value < 2) {
        const t = Math.min(1, (time - sweepStart) / 1500);
        uniforms.uSweep.value = -0.15 + 2.2 * (t * t * (3 - 2 * t));
        moving = 1;
      }
      turntable.rotation.y = angle;
      const distance = (HEIGHT * 1.13) / (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.min(1, camera.aspect * 2.1);
      camera.position.set(0, look + 0.05 * zoom, distance / zoom);
      camera.lookAt(0, look, 0);
      renderer.render(scene, camera);
      if (moving > 0.0015) wake(); else before = 0;
    };
    const wake = () => { if (!raf && visible && !dead) raf = requestAnimationFrame(frame); };

    let shownSelection: MuscleRegionId | null | undefined;
    update.current = () => {
      const { selected } = latest.current;
      if (body && selected !== shownSelection) {
        shownSelection = selected;
        const centre = selected ? body.centres.get(selected) : null;
        if (centre) {
          touched = true;
          // Turn the short way round.
          const turns = Math.round((angle - centre.angle) / (Math.PI * 2));
          goal = centre.angle + turns * Math.PI * 2;
          spin = 0; lookGoal = Math.min(1.35, Math.max(0.42, centre.y)); zoomGoal = 1.65;
        } else { lookGoal = HEIGHT / 2; zoomGoal = 1; }
      }
      wake();
    };

    const size = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = el;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      wake();
    });
    size.observe(el);
    const seen = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; wake(); });
    seen.observe(el);

    // Drag to turn, flick to spin, tap to choose a muscle.
    const canvas = renderer.domElement;
    let drag: { id: number; x: number; y: number; lastX: number; moved: boolean; at: number } | null = null;
    const down = (e: PointerEvent) => { touched = true; drag = { id: e.pointerId, x: e.clientX, y: e.clientY, lastX: e.clientX, moved: false, at: e.timeStamp }; spin = 0; goal = null; };
    const move = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      if (!drag.moved && Math.abs(e.clientX - drag.x) < 6) return;
      if (!drag.moved) { drag.moved = true; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = 'grabbing'; drag.lastX = e.clientX; }
      const dx = ((e.clientX - drag.lastX) / el.clientWidth) * 4.2;
      const frames = Math.max(0.5, (e.timeStamp - drag.at) / 16.67);
      angle += dx; spin = spin * 0.5 + (dx / frames) * 0.5;
      drag.lastX = e.clientX; drag.at = e.timeStamp;
      wake();
    };
    const up = (e: PointerEvent) => {
      if (!drag) return;
      canvas.style.cursor = 'grab';
      if (drag.moved) { if (e.timeStamp - drag.at > 80) spin = 0; }
      else if (e.type === 'pointerup' && Math.abs(e.clientY - drag.y) < 8 && body && mesh && latest.current.onSelect) {
        const box = canvas.getBoundingClientRect();
        const ray = new Raycaster();
        ray.setFromCamera(new Vector2(((e.clientX - box.left) / box.width) * 2 - 1, 1 - ((e.clientY - box.top) / box.height) * 2), camera);
        const hit = ray.intersectObject(mesh, false)[0];
        const id = hit?.face ? body.partAt(hit.face.a) : null;
        latest.current.onSelect(id === latest.current.selected ? null : id);
      }
      drag = null;
      wake();
    };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);

    loadBody().then((loaded) => {
      if (dead) return;
      body = loaded;
      mesh = new Mesh(loaded.geometry, material);
      turntable.add(mesh);
      sweepStart = still ? 0 : performance.now() + 150;
      for (const [i, id] of PARTS.entries()) loads[i] = Math.min(1, latest.current.load[id as MuscleRegionId] ?? 0);
      if (latest.current.idle) {
        // Open on the side that did the work.
        let front = 0, back = 0;
        for (const [id, amount] of Object.entries(latest.current.load)) {
          const centre = loaded.centres.get(id);
          if (centre && Math.abs(centre.angle) > Math.PI / 2) back += amount ?? 0; else front += amount ?? 0;
        }
        if (back > front) { goal = Math.PI - 0.35; angle = still ? goal : goal - 1.2; }
      }
      update.current?.();
      latest.current.onReady?.();
    }, () => { if (!dead) latest.current.onFail?.(); });

    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      size.disconnect(); seen.disconnect();
      update.current = null;
      material.dispose(); shadow.geometry.dispose(); (shadow.material as ShaderMaterial).dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);

  return <div ref={host} role="img" aria-label={props.label} className="h-full w-full" />;
}
