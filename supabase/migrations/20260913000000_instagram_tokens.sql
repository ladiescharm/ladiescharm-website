-- Instagram (Meta) long-lived access token + linked business account.
-- Single-row table, mirroring daraz_tokens. Written only via the service/role
-- admin client during the /api/instagram/callback OAuth flow.
CREATE TABLE IF NOT EXISTS "public"."instagram_tokens" (
  "id"                 integer                  NOT NULL DEFAULT 1,
  "access_token"       text                     NOT NULL,
  "ig_user_id"         text,
  "ig_username"        text,
  "access_expires_at"  timestamp with time zone,
  "updated_at"         timestamp with time zone NOT NULL DEFAULT now(),
  CONSTRAINT "instagram_tokens_id_check" CHECK ((id = 1)),
  CONSTRAINT "instagram_tokens_pkey" PRIMARY KEY (id)
);

GRANT DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."instagram_tokens" TO "anon", "authenticated", "postgres", "service_role";