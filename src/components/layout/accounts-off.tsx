import Link from 'next/link';

export function AccountsOff() {
  return (
    <div>
      <h1 className="title text-[32px]">Accounts aren&apos;t open yet</h1>
      <p className="mt-3 text-ink-2">You can use all of FuelUp without one. Your log is saved on this device.</p>
      <Link href="/" className="btn mt-6 w-full">Use FuelUp</Link>
    </div>
  );
}
