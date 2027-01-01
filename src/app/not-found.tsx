import Link from 'next/link';
import { Wordmark } from '@/components/layout/mark';

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center gap-6 px-5">
      <Wordmark />
      <h1 className="title text-[32px]">There&apos;s no page here</h1>
      <Link href="/dashboard" className="btn">Go to today</Link>
    </div>
  );
}
