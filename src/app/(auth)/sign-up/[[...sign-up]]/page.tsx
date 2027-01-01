import { SignUp } from '@clerk/nextjs';
import { AccountsOff } from '@/components/layout/accounts-off';
import { ACCOUNTS_ENABLED } from '@/lib/auth/enabled';

export default function SignUpPage() {
  if (!ACCOUNTS_ENABLED) return <AccountsOff />;
  return <SignUp fallbackRedirectUrl="/onboarding" signInFallbackRedirectUrl="/sign-in" />;
}
