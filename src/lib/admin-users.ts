import type { SupabaseClient } from "@supabase/supabase-js";

export type AuthUserInfo = {
  email: string | null;
  isAnonymous: boolean;
};

export type AuthUserByEmail = {
  id: string;
  email: string | null;
  fullName: string;
};

/**
 * Resolves a single auth user by email. The Admin Auth API has no
 * email lookup, so this pages the user list instead of reading only the
 * first page — a bare `listUsers()` silently misses everyone past the
 * default perPage of 50.
 */
export async function getAuthUserByEmail(
  admin: SupabaseClient,
  email: string
): Promise<AuthUserByEmail | null> {
  const target = email.trim().toLowerCase();
  if (!target) return null;

  const perPage = 1000;
  for (let page = 1; page <= 100; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error || !data?.users?.length) break;

    const user = data.users.find((u) => u.email?.toLowerCase() === target);
    if (user) {
      return {
        id: user.id,
        email: user.email ?? null,
        fullName: user.user_metadata?.full_name || "",
      };
    }

    if (data.users.length < perPage) break;
  }

  return null;
}

/**
 * Resolves auth users for a set of ids in a single pass over the Admin Auth
 * API, instead of one `getUserById` round trip per id. Pages the user list
 * until every requested id is found or the list is exhausted.
 */
export async function getAuthUsersByIds(
  admin: SupabaseClient,
  ids: string[]
): Promise<Map<string, AuthUserInfo>> {
  const wanted = new Set(ids.filter(Boolean));
  const users = new Map<string, AuthUserInfo>();
  if (wanted.size === 0) return users;

  const perPage = 1000;
  for (let page = 1; page <= 100; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage });
    if (error || !data?.users?.length) break;

    for (const user of data.users) {
      if (!wanted.has(user.id)) continue;
      users.set(user.id, {
        email: user.email ?? null,
        // `is_anonymous` is present on Supabase anonymous sign-in users; cast
        // defensively in case the installed types don't expose it.
        isAnonymous: Boolean((user as { is_anonymous?: boolean }).is_anonymous),
      });
    }

    if (users.size >= wanted.size || data.users.length < perPage) break;
  }

  return users;
}
