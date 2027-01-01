'use client';
import { useEffect, useRef, useState } from 'react';
import { useCalorieStore } from '@/stores/calorie-store';
import { cameraErrorMessage } from '@/components/nutrition/camera-capture';
import { lookupBarcode, parseBarcode } from '@/lib/nutrition/open-food-facts';
import { buzz } from '@/components/motion/reduced';
import type { FoodItem } from '@/lib/types';

const FORMATS = ['ean_13', 'ean_8', 'upc_a'] as const;
type Detector = { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> };

/** The phone's own scanner where it exists; otherwise one served from this site. */
async function createDetector(): Promise<Detector> {
  const native = (window as unknown as { BarcodeDetector?: { new (o: object): Detector; getSupportedFormats: () => Promise<string[]> } }).BarcodeDetector;
  if (native && (await native.getSupportedFormats().catch((): string[] => [])).includes('ean_13')) return new native({ formats: FORMATS });
  const { BarcodeDetector, prepareZXingModule } = await import('barcode-detector/ponyfill');
  prepareZXingModule({ overrides: { locateFile: (path: string, prefix: string) => (path.endsWith('.wasm') ? '/vendor/zxing_reader.wasm' : prefix + path) } });
  return new BarcodeDetector({ formats: [...FORMATS] }) as unknown as Detector;
}

type State = { at: 'scanning' } | { at: 'looking'; code: string } | { at: 'problem'; message: string };

export function BarcodeScanner({ onFood, onLabel, onCreate }: { onFood: (food: FoodItem) => void; /** Left out where photos aren't available. */ onLabel?: () => void; onCreate: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const addFoodItem = useCalorieStore((s) => s.addFoodItem);
  const [state, setState] = useState<State>({ at: 'scanning' });
  const [camera, setCamera] = useState<string | null>(null);
  const [typed, setTyped] = useState('');

  const find = async (code: string) => {
    const known = useCalorieStore.getState().foodItems.find((f) => f.barcode === code);
    if (known) return onFood(known);
    setState({ at: 'looking', code });
    const result = await lookupBarcode(code);
    if (result.status === 'found') return onFood(addFoodItem(result.food));
    setState({
      at: 'problem',
      message: result.status === 'offline' ? "Couldn't check this barcode. You may be offline."
        : result.status === 'incomplete' ? `${result.name} is listed, but without its calories.`
          : "This product isn't in the database yet.",
    });
  };
  const found = useRef(find);
  useEffect(() => { found.current = find; });

  const scanning = state.at === 'scanning';
  useEffect(() => {
    if (!scanning) return;
    let stream: MediaStream | null = null, timer: ReturnType<typeof setTimeout>, over = false;
    const stop = () => { over = true; clearTimeout(timer); stream?.getTracks().forEach((t) => t.stop()); };
    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('', 'NotSupportedError');
        const [detector, media] = await Promise.all([createDetector(), navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } })]);
        stream = media;
        if (over) return stop();
        const el = video.current!;
        el.srcObject = media;
        await el.play();
        setCamera(null);
        const look = async () => {
          const hits = await detector.detect(el).catch(() => []);
          if (over) return;
          const code = hits.map((h) => parseBarcode(h.rawValue)).find(Boolean);
          if (code) { buzz(40); stop(); void found.current(code); return; }
          timer = setTimeout(look, 120);
        };
        void look();
      } catch (error) {
        if (!over) setCamera(cameraErrorMessage((error as { name?: string })?.name).message ?? 'Camera access is off. Allow it in your browser settings, or type the number below.');
      }
    })();
    const hide = () => { if (document.hidden) stop(); };
    document.addEventListener('visibilitychange', hide);
    return () => { stop(); document.removeEventListener('visibilitychange', hide); };
  }, [scanning]);

  if (state.at === 'problem') {
    return (
      <div className="grid gap-3" role="alert">
        <p className="heading text-[1.25rem]">{state.message}</p>
        <p className="text-ink-2">Photograph the nutrition label instead, or type it in once and it&apos;s saved for next time.</p>
        {onLabel && <button type="button" className="btn mt-2" onClick={onLabel}>Photograph the label</button>}
        <button type="button" className="btn-quiet" onClick={onCreate}>Type it in</button>
        <button type="button" className="btn-quiet" onClick={() => setState({ at: 'scanning' })}>Scan again</button>
      </div>
    );
  }
  const code = parseBarcode(typed);
  return (
    <div className="grid gap-5">
      <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-face text-on-brand">
        <video ref={video} muted playsInline className="h-full w-full object-cover" />
        {camera ? <p role="alert" className="absolute inset-0 grid place-items-center p-8 text-center">{camera}</p> : (
          <div aria-hidden className="absolute inset-x-[12%] inset-y-[28%]">
            <span className="absolute inset-0 rounded-lg shadow-[0_0_0_999px_rgb(3_16_19/0.5)]" />
            <span className="scan-line absolute inset-x-0 h-[3px] rounded-full bg-hi" />
          </div>
        )}
        {state.at === 'looking' && <p role="status" className="absolute inset-0 grid place-items-center bg-face/90 font-semibold">Looking up {state.code}</p>}
      </div>
      <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (code) void find(code); }}>
        <input value={typed} onChange={(e) => setTyped(e.target.value)} inputMode="numeric" placeholder="Or type the barcode number" aria-label="Barcode number" className="field" />
        <button type="submit" disabled={!code || !scanning} className="btn-quiet">Find</button>
      </form>
      {typed.replace(/\D/g, '').length >= 12 && !code && <p className="text-[0.9375rem] text-flare">That number has a typo. Check it against the pack.</p>}
    </div>
  );
}
