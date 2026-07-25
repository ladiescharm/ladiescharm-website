/**
 * Ladies Charm — Supabase Auth email templates.
 *
 * These are NOT sent through Resend/sendEmail() — Supabase's own mailer
 * renders and delivers them directly (auth is routed via the Supabase
 * Dashboard, not custom SMTP). This file exists so the branded HTML lives
 * in source control next to the other templates and stays in sync with
 * components.ts if the brand kit ever changes.
 *
 * `{{ .ConfirmationURL }}`, `{{ .Token }}`, `{{ .NewEmail }}` etc. are
 * Supabase's own Go-template variables — keep them as literal strings,
 * Supabase substitutes them at send time. Don't try to interpolate them
 * with JS template literals.
 *
 * To apply: copy each `.html` output into Supabase Dashboard → Auth →
 * Email Templates → [Template] → "Message body", and each `.subject`
 * into the matching "Subject heading" field.
 */

import {
  eyebrow, heading, paragraph, smallMuted, button, secondaryLink,
  divider, alertBox, codeBox, renderEmail,
} from "../components";

export interface AuthEmailTemplate {
  subject: string;
  html: string;
}

// ── 1. Confirm signup ────────────────────────────────────────────────────
export const confirmationTemplate: AuthEmailTemplate = {
  subject: "Confirm your email address",
  html: renderEmail(
    "Confirm your email to finish setting up your Ladies Charm account.",
    "Confirm your email",
    eyebrow("Welcome") +
      heading("Confirm your email") +
      paragraph(
        "Thanks for creating an account with Ladies Charm. Confirm your email address to finish setting up your account and start shopping."
      ) +
      button("Confirm email address", "{{ .ConfirmationURL }}", true) +
      smallMuted("If the button above doesn't work, copy and paste this link into your browser:") +
      secondaryLink("{{ .ConfirmationURL }}", "{{ .ConfirmationURL }}") +
      divider() +
      smallMuted("If you didn't create an account with us, you can safely ignore this email.")
  ),
};

// ── 2. Invite user ───────────────────────────────────────────────────────
export const inviteTemplate: AuthEmailTemplate = {
  subject: "You've been invited to Ladies Charm",
  html: renderEmail(
    "You've been invited to create a Ladies Charm account.",
    "You're invited",
    eyebrow("You're invited") +
      heading("You've been invited to Ladies Charm") +
      paragraph(
        "You've been invited to create an account with Ladies Charm. Accept the invitation below to set up your account."
      ) +
      button("Accept the invitation", "{{ .ConfirmationURL }}", true) +
      smallMuted("If the button above doesn't work, copy and paste this link into your browser:") +
      secondaryLink("{{ .ConfirmationURL }}", "{{ .ConfirmationURL }}") +
      divider() +
      smallMuted("If you weren't expecting this invitation, you can safely ignore this email.")
  ),
};

// ── 3. Magic link / OTP sign-in ─────────────────────────────────────────
export const magicLinkTemplate: AuthEmailTemplate = {
  subject: "Your sign-in link",
  html: renderEmail(
    "Your one-time sign-in link for Ladies Charm.",
    "Your sign-in link",
    eyebrow("Sign in") +
      heading("Your sign-in link") +
      paragraph(
        "Use the button below to sign in to your Ladies Charm account. This link expires shortly and can only be used once."
      ) +
      button("Sign in", "{{ .ConfirmationURL }}", true) +
      smallMuted("Or, if you were asked for a code instead, enter this one:") +
      codeBox("{{ .Token }}") +
      divider() +
      smallMuted("If you didn't request this, you can safely ignore this email.")
  ),
};

// ── 4. Change email address ─────────────────────────────────────────────
export const emailChangeTemplate: AuthEmailTemplate = {
  subject: "Confirm your new email address",
  html: renderEmail(
    "Confirm your new email address for your Ladies Charm account.",
    "Confirm your new email",
    eyebrow("Account update") +
      heading("Confirm your new email address") +
      paragraph(
        "Follow the link below to confirm <strong>{{ .NewEmail }}</strong> as the new email address for your Ladies Charm account."
      ) +
      button("Confirm new email address", "{{ .ConfirmationURL }}", true) +
      smallMuted("If the button above doesn't work, copy and paste this link into your browser:") +
      secondaryLink("{{ .ConfirmationURL }}", "{{ .ConfirmationURL }}") +
      divider() +
      alertBox(
        "If you didn't request this change, please contact our support team immediately — someone else may have access to your account."
      )
  ),
};

// ── 5. Reset password ────────────────────────────────────────────────────
export const recoveryTemplate: AuthEmailTemplate = {
  subject: "Reset your password",
  html: renderEmail(
    "Reset the password for your Ladies Charm account.",
    "Reset your password",
    eyebrow("Password reset") +
      heading("Reset your password") +
      paragraph(
        "We received a request to reset the password for your Ladies Charm account. Follow the link below to choose a new one."
      ) +
      button("Reset password", "{{ .ConfirmationURL }}", true) +
      smallMuted("If the button above doesn't work, copy and paste this link into your browser:") +
      secondaryLink("{{ .ConfirmationURL }}", "{{ .ConfirmationURL }}") +
      divider() +
      smallMuted("If you didn't request this, you can safely ignore this email — your password won't be changed.")
  ),
};

// ── 6. Reauthentication (OTP only, no confirmation URL) ─────────────────
export const reauthenticationTemplate: AuthEmailTemplate = {
  subject: "{{ .Token }} is your verification code",
  html: renderEmail(
    "Your Ladies Charm verification code.",
    "Your verification code",
    eyebrow("Verify it's you") +
      heading("Your verification code") +
      paragraph("Enter this code to confirm your identity before continuing. It expires shortly.") +
      codeBox("{{ .Token }}") +
      divider() +
      smallMuted("If you didn't request this, you can safely ignore this email.")
  ),
};
