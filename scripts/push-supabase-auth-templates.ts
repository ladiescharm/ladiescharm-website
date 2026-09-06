#!/usr/bin/env node
/**
 * Push the branded auth email templates (src/lib/email/templates/auth.ts)
 * to your live Supabase project via the Management API. Single source of
 * truth stays in auth.ts — this script just ships it to Supabase.
 *
 * Setup:
 *   npm install -D tsx   (one-time, lets Node run this .ts file directly)
 *
 * Usage:
 *   npx tsx scripts/push-supabase-auth-templates.ts --dry-run   // preview only
 *   npx tsx scripts/push-supabase-auth-templates.ts             // actually push
 *
 * Requires in .env.local (or exported in your shell):
 *   SUPABASE_ACCESS_TOKEN   Personal access token from
 *                           https://supabase.com/dashboard/account/tokens
 *   SUPABASE_PROJECT_REF    Optional — auto-derived from NEXT_PUBLIC_SUPABASE_URL
 *                           / SUPABASE_URL in .env.local if not set.
 */

import { readFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import {
  confirmationTemplate,
  inviteTemplate,
  magicLinkTemplate,
  emailChangeTemplate,
  recoveryTemplate,
  reauthenticationTemplate,
  securityNotificationTemplates,
  type AuthEmailTemplate,
} from "../src/lib/email/templates/auth";

const __dirname = dirname(fileURLToPath(import.meta.url));

// Minimal .env.local loader (avoids adding "dotenv" as a dependency just
// for this one script). Doesn't override anything already in process.env,
// so `FOO=bar npx tsx scripts/...` still takes precedence.
function loadEnvLocal(): void {
  const envPath = resolve(__dirname, "../.env.local");
  let contents: string;
  try {
    contents = readFileSync(envPath, "utf8");
  } catch {
    return;
  }
  for (const line of contents.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    const isQuoted =
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"));
    if (isQuoted) value = value.slice(1, -1);
    if (!(key in process.env)) process.env[key] = value;
  }
}

loadEnvLocal();

// Maps our internal template keys to Supabase's Management API field names
// (see PATCH /v1/projects/{ref}/config/auth in the Supabase docs).
// `enabledField` flips the project-level security-notification toggle on.
const TEMPLATE_FIELD_MAP: Record<string, { subjectField: string; contentField: string; label: string; enabledField?: string }> = {
  confirmation: {
    subjectField: "mailer_subjects_confirmation",
    contentField: "mailer_templates_confirmation_content",
    label: "Confirm signup",
  },
  invite: {
    subjectField: "mailer_subjects_invite",
    contentField: "mailer_templates_invite_content",
    label: "Invite user",
  },
  magic_link: {
    subjectField: "mailer_subjects_magic_link",
    contentField: "mailer_templates_magic_link_content",
    label: "Magic Link",
  },
  email_change: {
    subjectField: "mailer_subjects_email_change",
    contentField: "mailer_templates_email_change_content",
    label: "Change Email Address",
  },
  recovery: {
    subjectField: "mailer_subjects_recovery",
    contentField: "mailer_templates_recovery_content",
    label: "Reset Password",
  },
  reauthentication: {
    subjectField: "mailer_subjects_reauthentication",
    contentField: "mailer_templates_reauthentication_content",
    label: "Reauthentication",
  },
  password_changed: {
    subjectField: "mailer_subjects_password_changed_notification",
    contentField: "mailer_templates_password_changed_notification_content",
    enabledField: "mailer_notifications_password_changed_enabled",
    label: "Password Changed Notification",
  },
  email_changed: {
    subjectField: "mailer_subjects_email_changed_notification",
    contentField: "mailer_templates_email_changed_notification_content",
    enabledField: "mailer_notifications_email_changed_enabled",
    label: "Email Changed Notification",
  },
  phone_changed: {
    subjectField: "mailer_subjects_phone_changed_notification",
    contentField: "mailer_templates_phone_changed_notification_content",
    enabledField: "mailer_notifications_phone_changed_enabled",
    label: "Phone Changed Notification",
  },
  mfa_factor_enrolled: {
    subjectField: "mailer_subjects_mfa_factor_enrolled_notification",
    contentField: "mailer_templates_mfa_factor_enrolled_notification_content",
    enabledField: "mailer_notifications_mfa_enrolled_enabled",
    label: "MFA Method Added Notification",
  },
  mfa_factor_unenrolled: {
    subjectField: "mailer_subjects_mfa_factor_unenrolled_notification",
    contentField: "mailer_templates_mfa_factor_unenrolled_notification_content",
    enabledField: "mailer_notifications_mfa_unenrolled_enabled",
    label: "MFA Method Removed Notification",
  },
  identity_linked: {
    subjectField: "mailer_subjects_identity_linked_notification",
    contentField: "mailer_templates_identity_linked_notification_content",
    enabledField: "mailer_notifications_identity_linked_enabled",
    label: "Sign-in Method Linked Notification",
  },
  identity_unlinked: {
    subjectField: "mailer_subjects_identity_unlinked_notification",
    contentField: "mailer_templates_identity_unlinked_notification_content",
    enabledField: "mailer_notifications_identity_unlinked_enabled",
    label: "Sign-in Method Removed Notification",
  },
};

const templates: Record<string, AuthEmailTemplate> = {
  confirmation: confirmationTemplate,
  invite: inviteTemplate,
  magic_link: magicLinkTemplate,
  email_change: emailChangeTemplate,
  recovery: recoveryTemplate,
  reauthentication: reauthenticationTemplate,
  ...securityNotificationTemplates(),
};

function getProjectRef(): string {
  const explicit = process.env.SUPABASE_PROJECT_REF;
  if (explicit) return explicit;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) {
    throw new Error(
      "Could not determine project ref. Set SUPABASE_PROJECT_REF, or make sure " +
        "NEXT_PUBLIC_SUPABASE_URL is set in .env.local."
    );
  }
  const match = url.match(/https?:\/\/([a-z0-9]+)\.supabase\.co/i);
  if (!match) {
    throw new Error(`Could not parse a project ref out of Supabase URL: ${url}`);
  }
  return match[1];
}

async function main(): Promise<void> {
  const dryRun = process.argv.includes("--dry-run");
  const accessToken = process.env.SUPABASE_ACCESS_TOKEN;

  if (!accessToken && !dryRun) {
    console.error(
      "Missing SUPABASE_ACCESS_TOKEN.\n" +
        "Create a personal access token at https://supabase.com/dashboard/account/tokens\n" +
        "then add SUPABASE_ACCESS_TOKEN=sbp_xxx to .env.local (it's gitignored, same as\n" +
        "your other secrets), or export it in your shell before running this script."
    );
    process.exit(1);
  }

  const projectRef = getProjectRef();
  const body: Record<string, string | boolean> = {};
  for (const [key, tpl] of Object.entries(templates)) {
    const fields = TEMPLATE_FIELD_MAP[key];
    body[fields.subjectField] = tpl.subject;
    body[fields.contentField] = tpl.html;
    if (fields.enabledField) body[fields.enabledField] = true;
  }

  console.log(`Project ref: ${projectRef}`);
  console.log(
    `Templates to push: ${Object.keys(templates)
      .map((k) => TEMPLATE_FIELD_MAP[k].label)
      .join(", ")}`
  );

  if (dryRun) {
    console.log("\n--dry-run set, not calling the API. Fields that would be sent:");
    console.log(Object.keys(body).join("\n"));
    return;
  }

  const res = await fetch(`https://api.supabase.com/v1/projects/${projectRef}/config/auth`, {
    method: "PATCH",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const text = await res.text();
    console.error(`Supabase API error ${res.status}: ${text}`);
    process.exit(1);
  }

  console.log(`\n✅ Pushed ${Object.keys(templates).length} auth email templates to Supabase project ${projectRef}.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
