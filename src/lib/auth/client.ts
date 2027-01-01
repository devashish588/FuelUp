'use client';
import { useAuth as useClerkAuth, useClerk as useClerkInstance, useUser as useClerkUser } from '@clerk/nextjs';
import { ACCOUNTS_ENABLED } from './enabled';

// Clerk's hooks throw without its provider. ACCOUNTS_ENABLED never changes while
// the app runs, so each component always calls the same hooks.
const SIGNED_OUT = { isLoaded: true, isSignedIn: false, userId: null } as const;
const NO_USER = { isLoaded: true, isSignedIn: false, user: null } as const;
const NO_CLERK = { signOut: async () => {}, openUserProfile: () => {} };

export const useAuth: () => Pick<ReturnType<typeof useClerkAuth>, 'isLoaded' | 'isSignedIn' | 'userId'> = ACCOUNTS_ENABLED ? useClerkAuth : () => SIGNED_OUT;
export const useUser: () => Pick<ReturnType<typeof useClerkUser>, 'isLoaded' | 'isSignedIn' | 'user'> = ACCOUNTS_ENABLED ? useClerkUser : () => NO_USER;
export const useClerk: () => { signOut: (options?: { redirectUrl?: string }) => Promise<void>; openUserProfile: () => void } = ACCOUNTS_ENABLED ? useClerkInstance : () => NO_CLERK;
