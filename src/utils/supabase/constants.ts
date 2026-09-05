// Shared between forgot-password/page.tsx (sets this as the `next` param on
// the reset-password redirectTo) and auth/callback/route.ts (compares `next`
// against it to tell a password-recovery link apart from a signup
// confirmation — both arrive at the callback with provider === 'email').
// Single source of truth so the two never drift apart.
export const UPDATE_PASSWORD_PATH = "/update-password";
