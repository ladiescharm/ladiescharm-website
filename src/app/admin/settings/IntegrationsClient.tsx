"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { RefreshCw } from "lucide-react";
import { FaInstagram } from "react-icons/fa";
import { DarazIcon } from "@/components/svg/DarazIcon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveInstagramManualCredentials } from "../actions";

export interface IntegrationStatuses {
  daraz: { connected: boolean; account: string | null };
  instagram: { connected: boolean; igUsername: string | null };
}

export function IntegrationRow({
  name,
  description,
  connected,
  detail,
  icon,
  authorizeHref,
}: {
  name: string;
  description: string;
  connected: boolean;
  detail: string | null;
  icon: React.ReactNode;
  authorizeHref: string;
}) {
  return (
    <div className="grid grid-cols-[220px_1fr] gap-6 items-center py-4 border-b border-border last:border-0">
      <div className="flex items-start gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
          {icon}
        </span>
        <div>
          <p className="text-sm font-medium text-foreground">{name}</p>
          <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
        </div>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-xs text-muted-foreground">
          {connected ? (
            <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Connected{detail ? ` · ${detail}` : ""}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/40" />
              Not connected
            </span>
          )}
        </span>
        <Button asChild variant="outline" size="sm" className="gap-2 text-xs font-medium">
          <Link href={authorizeHref}>{connected ? "Re-authorize" : "Authorize"}</Link>
        </Button>
      </div>
    </div>
  );
}

export function IntegrationsClient({ initialStatuses }: { initialStatuses: IntegrationStatuses }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const handled = useRef<string | null>(null);
  const [showManual, setShowManual] = useState(false);
  const [token, setToken] = useState("");
  const [userId, setUserId] = useState("");
  const [username, setUsername] = useState("");
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    const results: { key: string; ok: (v: string) => boolean; okLabel: (v: string) => string; errLabel: string }[] = [
      {
        key: "daraz",
        ok: (v) => v === "connected",
        okLabel: () => "Daraz connected",
        errLabel: "Daraz authorization failed",
      },
      {
        key: "instagram",
        ok: (v) => v === "connected",
        okLabel: (v) => (v === "connected" ? "Instagram connected" : "Instagram authorization failed"),
        errLabel: "Instagram authorization failed",
      },
    ];

    const key = searchParams.get("daraz") ? "daraz" : searchParams.get("instagram") ? "instagram" : null;
    if (!key || handled.current === key) return;
    handled.current = key;

    const spec = results.find((r) => r.key === key)!;
    const value = searchParams.get(key) ?? "";
    if (spec.ok(value)) {
      toast.success(spec.okLabel(value));
    } else if (value === "denied") {
      toast.error("Authorization was cancelled.");
    } else if (value === "error") {
      const reason = searchParams.get("reason");
      toast.error(reason ? `${spec.errLabel}: ${decodeURIComponent(reason)}` : spec.errLabel);
    } else {
      toast.error(`${spec.errLabel} (${value})`);
    }
  }, [searchParams]);

  return (
    <div>
      <IntegrationRow
        name="Instagram"
        description="Post product cards to @ladies_charm__ from the product grid."
        connected={initialStatuses.instagram.connected}
        detail={initialStatuses.instagram.igUsername}
        icon={<FaInstagram className="h-4 w-4" />}
        authorizeHref="/api/instagram/authorize"
      />
      <div className="py-3">
        <button
          onClick={() => setShowManual((s) => !s)}
          className="text-xs font-medium text-primary underline-offset-4 hover:underline inline-flex items-center gap-1"
        >
          {showManual ? "−" : "+"} Paste Graph API Explorer token instead (no OAuth)
        </button>
        {showManual && (
          <div className="mt-3 space-y-3 max-w-md">
            <div className="grid gap-1.5">
              <Label htmlFor="ig-token">Access token</Label>
              <Input id="ig-token" value={token} onChange={(e) => setToken(e.target.value)} placeholder="EAAxxx..." autoComplete="off" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="ig-user-id">Instagram user id (numeric)</Label>
              <Input id="ig-user-id" value={userId} onChange={(e) => setUserId(e.target.value)} placeholder="178414..." autoComplete="off" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="ig-username">Instagram username (optional)</Label>
              <Input id="ig-username" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="ladies_charm__" autoComplete="off" />
            </div>
            <Button
              disabled={pending}
              size="sm"
              onClick={() =>
                startTransition(async () => {
                  const res = await saveInstagramManualCredentials({
                    accessToken: token,
                    igUserId: userId,
                    igUsername: username,
                  });
                  if ("error" in res && res.error) {
                    toast.error(res.error);
                  } else {
                    toast.success("Instagram token saved");
                    setToken("");
                    setUserId("");
                    setUsername("");
                    setShowManual(false);
                    router.refresh();
                  }
                })
              }
            >
              {pending ? "Saving…" : "Save token"}
            </Button>
          </div>
        )}
      </div>
      <IntegrationRow
        name="Daraz"
        description="Sync products, prices and stock with your Daraz seller account."
        connected={initialStatuses.daraz.connected}
        detail={initialStatuses.daraz.account}
        icon={<DarazIcon className="h-4 w-4" />}
        authorizeHref="/api/daraz/authorize"
      />
      <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground pt-3">
        <RefreshCw className="h-3 w-3" />
        Daraz tokens auto-refresh. Instagram tokens expire after ~60 days — re-authorize from here when posting warns you.
      </p>
    </div>
  );
}