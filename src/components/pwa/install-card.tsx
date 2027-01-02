'use client';
import { useEffect, useState } from 'react';
import { Share } from 'lucide-react';
import { detectLivePlatform, hasDeferredPrompt, promptInstall, type InstallPlatform } from '@/lib/pwa/install';
import { useIsInstalledPWA } from '@/lib/pwa/use-is-installed-pwa';

/** How to put FuelUp on the home screen, for whichever phone this is. */
export function InstallCard() {
  const installed = useIsInstalledPWA();
  const [platform, setPlatform] = useState<InstallPlatform>('other');
  useEffect(() => {
    const update = () => setPlatform(detectLivePlatform(hasDeferredPrompt()));
    update();
    window.addEventListener('fuelup:install-available', update);
    window.addEventListener('appinstalled', update);
    return () => { window.removeEventListener('fuelup:install-available', update); window.removeEventListener('appinstalled', update); };
  }, []);
  if (installed || platform === 'installed') return null;
  return (
    <div className="flex items-center gap-4">
      <p className="flex-1 text-ink-2">{platform === 'ios' ? <>Put FuelUp on your home screen: tap <Share size={16} className="inline" aria-label="Share" /> in Safari, then Add to Home Screen.</> : platform === 'chromium' ? 'Put FuelUp on your home screen. It opens full screen and works offline.' : 'Your browser’s menu can add FuelUp to your home screen.'}</p>
      {platform === 'chromium' && <button type="button" className="btn-quiet shrink-0" onClick={() => void promptInstall().then(() => setPlatform(detectLivePlatform(hasDeferredPrompt())))}>Install</button>}
    </div>
  );
}
