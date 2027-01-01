'use client';
import dynamic from 'next/dynamic';
import { useState } from 'react';
import { MuscleMapBack, MuscleMapFront } from '@/components/exercise/muscle-map';
import { cn } from '@/lib/utils';
import type { BodySceneProps } from './body-scene';

// three.js and the model load only where a body is shown.
const BodyScene = dynamic(() => import('./body-scene'), { ssr: false });

/** The 3D body, or the flat muscle map where 3D can't run. */
export function BodyView({ className, ...props }: Omit<BodySceneProps, 'onReady' | 'onFail'> & { className?: string }) {
  const [state, setState] = useState<'loading' | 'ready' | 'flat'>('loading');
  const select = (id: NonNullable<BodySceneProps['selected']>) => props.onSelect?.(id === props.selected ? null : id);
  return (
    <div className={cn('relative overflow-hidden bg-[radial-gradient(120%_80%_at_50%_30%,var(--brand),var(--brand-deep)_70%)] text-on-brand', className)}>
      {state === 'flat' ? (
        <div className="flex h-full items-center justify-center gap-6 p-6 [&>*]:h-full [&>*]:max-w-[45%]">
          <MuscleMapFront selected={props.selected ?? null} onSelect={select} />
          <MuscleMapBack selected={props.selected ?? null} onSelect={select} />
        </div>
      ) : (
        <BodyScene {...props} onReady={() => setState('ready')} onFail={() => setState('flat')} />
      )}
      {state === 'loading' && <p role="status" className="absolute inset-0 grid place-items-center text-[0.9375rem] text-on-brand-2">Loading your body map</p>}
    </div>
  );
}
