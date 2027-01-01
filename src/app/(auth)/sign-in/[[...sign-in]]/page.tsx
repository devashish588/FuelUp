import { SignIn } from '@clerk/nextjs';
import { AccountsOff } from '@/components/layout/accounts-off';
import { ACCOUNTS_ENABLED } from '@/lib/auth/enabled';

export default function SignInPage() {
  if (!ACCOUNTS_ENABLED) return <AccountsOff />;
  return <SignIn fallbackRedirectUrl="/dashboard" signUpFallbackRedirectUrl="/onboarding" />;
}
