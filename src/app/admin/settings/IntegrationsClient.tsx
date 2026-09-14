"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { saveInstagramManualCredentials, saveDarazManualCredentials, getEnvConfigStatuses, checkServiceStatus } from "../actions";
import type { IntegrationStatuses, ServiceStatus, ServiceKey } from "@/lib/integrations-check";

const SERVICE_KEYS: ServiceKey[] = ["instagram", "daraz", "supabase", "postex", "email", "payments", "whatsapp", "gemini", "imagekit"];
const ENV_KEYS: (keyof IntegrationStatuses["config"])[] = [
  "admin_emails",
  "admin_numbers",
  "order_emails",
  "feedback_emails",
  "site_url",
  "whatsapp_number",
  "postex_pickup",
  "resend_audience",
  "whatsapp_webhook",
];
const SERVICE_COUNT = SERVICE_KEYS.length;

const DESCRIPTIONS: Record<string, string> = {
  instagram: "Post product cards to Instagram from the product grid.",
  daraz: "Sync products, prices and stock with your Daraz seller account.",
  supabase: "Database, auth and file storage.",
  postex: "Courier API for bookings, tracking and COD.",
  email: "Transactional email (Resend) and newsletter audiences.",
  payments: "Card payments and webhooks (RapidGateway).",
  whatsapp: "Daraz draft-quotes to the admin via the WhatsApp gateway.",
  gemini: "AI-assisted product and category form filling.",
  imagekit: "Image loading and optimization proxy.",
  admin_emails: "ADMIN_EMAILS",
  admin_numbers: "ADMIN_NUMBERS",
  order_emails: "ORDER_EMAILS",
  feedback_emails: "FEEDBACK_EMAILS",
  site_url: "NEXT_PUBLIC_APP_URL / SITE_URL",
  whatsapp_number: "NEXT_PUBLIC_WHATSAPP_NUMBER",
  postex_pickup: "POSTEX_PICKUP_ADDRESS_CODE",
  resend_audience: "RESEND_AUDIENCE_ID",
  whatsapp_webhook: "WHATSAPP_WEBHOOK_SECRET",
};

const LABELS: Record<string, string> = {
  instagram: "Instagram",
  daraz: "Daraz",
  supabase: "Supabase",
  postex: "PostEx",
  email: "Email (Resend)",
  payments: "RapidGateway",
  whatsapp: "WhatsApp bridge",
  gemini: "Gemini AI",
  imagekit: "ImageKit",
  admin_emails: "Admin email access",
  admin_numbers: "Admin WhatsApp numbers",
  order_emails: "Order notification emails",
  feedback_emails: "Feedback emails",
  site_url: "Public site URL",
  whatsapp_number: "Store WhatsApp number",
  postex_pickup: "PostEx pickup address",
  resend_audience: "Newsletter audience",
  whatsapp_webhook: "WhatsApp webhook secret",
};

function StatusText({ status, pending }: { status?: ServiceStatus; pending?: boolean }) {
  if (pending) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-foreground font-medium">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
        Checking…
      </span>
    );
  }
  if (!status) {
    return (
      <span className="inline-flex items-center gap-1.5 text-xs text-muted-foreground font-medium">
        <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/50" />
        Not checked
      </span>
    );
  }
  return (
    <span className="text-xs text-muted-foreground">
      {status.connected ? (
        <span className="inline-flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400 font-medium">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          Connected{status.detail ? ` · ${status.detail}` : ""}
        </span>
      ) : (
        <span className="inline-flex items-center gap-1.5 text-rose-600 dark:text-rose-400 font-medium">
          <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
          Not connected{status.detail ? ` · ${status.detail}` : ""}
        </span>
      )}
    </span>
  );
}

function IntegrationRow({
  name,
  description,
  status,
  pending,
  rechecking,
  onRecheck,
  authorizeHref,
  extraControls,
}: {
  name: string;
  description: string;
  status?: ServiceStatus;
  pending?: boolean;
  rechecking?: boolean;
  onRecheck?: () => void;
  authorizeHref?: string;
  extraControls?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-2.5 border-b border-border last:border-0">
      <div className="min-w-0">
        <p className="text-sm font-medium text-foreground">{name}</p>
        <p className="text-xs text-muted-foreground truncate">{description}</p>
      </div>
      <div className="flex items-center gap-3 shrink-0">
        <StatusText status={status} pending={pending} />
        {onRecheck && (
          <button
            onClick={onRecheck}
            disabled={pending || rechecking}
            title="Re-check"
            className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-muted disabled:opacity-40"
          >
            <RefreshCw className={`h-3 w-3 ${pending || rechecking ? "animate-spin" : ""}`} />
          </button>
        )}
        {authorizeHref && (
          <Button asChild variant="outline" size="sm" className="text-xs font-medium">
            <Link href={authorizeHref}>{status?.connected ? "Re-authorize" : "Authorize"}</Link>
          </Button>
        )}
        {extraControls}
      </div>
    </div>
  );
}

function ManualTokenButton({ onClick }: { onClick: () => void }) {
  return (
    <button onClick={onClick} className="text-xs font-medium text-primary underline-offset-4 hover:underline shrink-0">
      Paste token
    </button>
  );
}

export function IntegrationsClient() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const handled = useRef<string | null>(null);
  const [statuses, setStatuses] = useState<Partial<IntegrationStatuses>>({});
  const [pendingKeys, setPendingKeys] = useState<string[]>([]);
  const [singleChecking, setSingleChecking] = useState<string | null>(null);
  const [isChecking, startCheck] = useTransition();
  const [manualTarget, setManualTarget] = useState<"instagram" | "daraz" | null>(null);
  const [igToken, setIgToken] = useState("");
  const [igUserId, setIgUserId] = useState("");
  const [igUsername, setIgUsername] = useState("");
  const [igPending, startIgTransition] = useTransition();
  const [dazToken, setDazToken] = useState("");
  const [dazRefresh, setDazRefresh] = useState("");
  const [dazAccount, setDazAccount] = useState("");
  const [dazPending, startDazTransition] = useTransition();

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

  const runCheck = () =>
    startCheck(async () => {
      setStatuses({});
      setPendingKeys([...SERVICE_KEYS]);
      try {
        const config = await getEnvConfigStatuses();
        setStatuses((prev) => ({ ...prev, config }));
      } catch {
        // env checks can't realistically fail; ignore if they do
      }
      await Promise.all(
        SERVICE_KEYS.map(async (key) => {
          try {
            const result = await checkServiceStatus(key);
            setStatuses((prev) => ({ ...prev, [key]: result }));
          } finally {
            setPendingKeys((prev) => prev.filter((k) => k !== key));
          }
        })
      );
    });

  const recheckRow = (key: string) => {
    if (singleChecking) return;
    setSingleChecking(key);
    if ((SERVICE_KEYS as string[]).includes(key)) {
      (checkServiceStatus(key as ServiceKey) as Promise<ServiceStatus>)
        .then((result) => setStatuses((prev) => ({ ...prev, [key]: result })))
        .finally(() => setSingleChecking(null));
    } else {
      getEnvConfigStatuses()
        .then((cfg) =>
          setStatuses((prev) => ({
            ...prev,
            config: { ...prev.config, [key]: cfg[key as keyof IntegrationStatuses["config"]] } as IntegrationStatuses["config"],
          }))
        )
        .finally(() => setSingleChecking(null));
    }
  };

  const connectedCount = SERVICE_KEYS.filter((k) => statuses[k]?.connected).length;
  const statusFor = (key: string): ServiceStatus | undefined => {
    if (!(key in statuses) && key in (statuses.config ?? {})) {
      return statuses.config![key as keyof IntegrationStatuses["config"]];
    }
    return statuses[key as keyof IntegrationStatuses] as ServiceStatus | undefined;
  };
  const hasResults = SERVICE_KEYS.some((k) => statuses[k]);

  const saveInstagram = () =>
    startIgTransition(async () => {
      const res = await saveInstagramManualCredentials({
        accessToken: igToken,
        igUserId: igUserId,
        igUsername: igUsername,
      });
      if ("error" in res && res.error) {
        toast.error(res.error);
      } else {
        toast.success("Instagram token saved");
        setManualTarget(null);
        setIgToken("");
        setIgUserId("");
        setIgUsername("");
        router.refresh();
      }
    });

  const saveDaraz = () =>
    startDazTransition(async () => {
      const res = await saveDarazManualCredentials({
        accessToken: dazToken,
        refreshToken: dazRefresh,
        accountId: dazAccount,
      });
      if ("error" in res && res.error) {
        toast.error(res.error);
      } else {
        toast.success("Daraz token saved");
        setManualTarget(null);
        setDazToken("");
        setDazRefresh("");
        setDazAccount("");
        router.refresh();
      }
    });

  return (
    <div>
      <div className="flex items-center justify-between py-2.5 border-b border-border">
        <p className="text-xs text-muted-foreground">
          {hasResults || pendingKeys.length > 0 ? (
            <span className="inline-flex items-center gap-1.5 text-foreground font-medium">
              <span
                className={`h-1.5 w-1.5 rounded-full ${connectedCount === SERVICE_COUNT ? "bg-emerald-500" : connectedCount > 0 ? "bg-amber-500" : "bg-rose-500"}`}
              />
              {connectedCount} of {SERVICE_COUNT} connected
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-muted-foreground">
              <span className="h-1.5 w-1.5 rounded-full bg-muted-foreground/50" />
              Not checked
            </span>
          )}
        </p>
        <Button variant="outline" size="sm" className="gap-2 text-xs font-medium" disabled={isChecking} onClick={runCheck}>
          <RefreshCw className={`h-3 w-3 ${isChecking ? "animate-spin" : ""}`} />
          {isChecking ? "Checking…" : hasResults ? "Re-check" : "Check status"}
        </Button>
      </div>

      {SERVICE_KEYS.map((key) => (
        <IntegrationRow
          key={key}
          name={LABELS[key]}
          description={DESCRIPTIONS[key]}
          status={statusFor(key)}
          pending={pendingKeys.includes(key)}
          rechecking={singleChecking === key}
          onRecheck={() => recheckRow(key)}
          authorizeHref={key === "instagram" ? "/api/instagram/authorize" : key === "daraz" ? "/api/daraz/authorize" : undefined}
          extraControls={
            (key === "instagram" || key === "daraz") && <ManualTokenButton onClick={() => setManualTarget(key)} />
          }
        />
      ))}

      {ENV_KEYS.map((key) => (
        <IntegrationRow
          key={key}
          name={LABELS[key]}
          description={DESCRIPTIONS[key]}
          status={statusFor(key)}
          pending={pendingKeys.includes(key)}
          rechecking={singleChecking === key}
          onRecheck={() => recheckRow(key)}
        />
      ))}

      <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground pt-2.5">
        <RefreshCw className="h-3 w-3" />
        Daraz tokens auto-refresh; Instagram tokens expire after ~60 days.
      </p>

      <Dialog open={manualTarget !== null} onOpenChange={(open) => !open && setManualTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{manualTarget === "instagram" ? "Paste Instagram token" : "Paste Daraz token"}</DialogTitle>
            <DialogDescription>
              {manualTarget === "instagram"
                ? "Copy an access token from the Graph API Explorer and enter the linked Instagram business account id. Bypasses the OAuth flow."
                : "Paste an access token from the Daraz Open Platform API console. A refresh token lets the app renew it once it expires."}
            </DialogDescription>
          </DialogHeader>

          {manualTarget === "instagram" ? (
            <div className="space-y-3">
              <div className="grid gap-1.5">
                <Label htmlFor="ig-token">Access token</Label>
                <Input id="ig-token" value={igToken} onChange={(e) => setIgToken(e.target.value)} placeholder="EAAxxx..." autoComplete="off" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="ig-user-id">Instagram user id (numeric)</Label>
                <Input id="ig-user-id" value={igUserId} onChange={(e) => setIgUserId(e.target.value)} placeholder="178414..." autoComplete="off" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="ig-username">Instagram username (optional)</Label>
                <Input id="ig-username" value={igUsername} onChange={(e) => setIgUsername(e.target.value)} placeholder="ladies_charm__" autoComplete="off" />
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid gap-1.5">
                <Label htmlFor="daz-token">Access token</Label>
                <Input id="daz-token" value={dazToken} onChange={(e) => setDazToken(e.target.value)} placeholder="Paste from Daraz Open Platform console…" autoComplete="off" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="daz-refresh">Refresh token (optional)</Label>
                <Input id="daz-refresh" value={dazRefresh} onChange={(e) => setDazRefresh(e.target.value)} placeholder="Optional — needed once the access token expires" autoComplete="off" />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="daz-account">Daraz account id (optional)</Label>
                <Input id="daz-account" value={dazAccount} onChange={(e) => setDazAccount(e.target.value)} placeholder="Optional" autoComplete="off" />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              disabled={(manualTarget === "instagram" && igPending) || (manualTarget === "daraz" && dazPending)}
              onClick={manualTarget === "instagram" ? saveInstagram : saveDaraz}
            >
              Save token
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}