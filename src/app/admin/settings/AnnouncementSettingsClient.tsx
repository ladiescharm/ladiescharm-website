"use client";

import { useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Loader2,
  Save,
  Megaphone,
  Image as ImageIconLucide,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { UnsavedChangesDialog } from "@/components/admin/UnsavedChangesDialog";
import { useUnsavedChangesGuard } from "@/hooks/useUnsavedChangesGuard";
import { setAnnouncementConfig, uploadImage } from "../actions";
import {
  ANNOUNCEMENT_ICONS,
  ANNOUNCEMENT_ICON_KEYS,
  type AnnouncementConfig,
  type AnnouncementBarItem,
  type AnnouncementIconKey,
} from "@/lib/announcement";

// ── Local layout helpers (mirrors ShippingSettingsClient's pattern) ────────

function SectionHeading({ title, hint, icon: Icon }: { title: string; hint?: string; icon: React.ComponentType<{ className?: string }> }) {
  return (
    <div className="flex items-start gap-2.5 py-4 border-b border-border mb-6">
      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary mt-0.5">
        <Icon className="h-3.5 w-3.5" />
      </span>
      <div>
        <h2 className="text-sm font-semibold uppercase tracking-wider text-muted-foreground">{title}</h2>
        {hint && <p className="text-xs text-muted-foreground mt-1 normal-case tracking-normal">{hint}</p>}
      </div>
    </div>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[220px_1fr] gap-6 items-start py-4 border-b border-border last:border-0">
      <div>
        <p className="text-sm font-medium text-foreground">{label}</p>
        {hint && <p className="text-xs text-muted-foreground mt-0.5">{hint}</p>}
      </div>
      <div>{children}</div>
    </div>
  );
}

function emptyItem(): AnnouncementBarItem {
  return { icon: "Sparkles", label: "", highlight: "", suffix: "" };
}

export function AnnouncementSettingsClient({ initialConfig }: { initialConfig: AnnouncementConfig }) {
  const [config, setConfig] = useState<AnnouncementConfig>(initialConfig);
  const [baseline, setBaseline] = useState<AnnouncementConfig>(initialConfig);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isUploading, setIsUploading] = useState(false);

  const isDirty = useMemo(() => JSON.stringify(config) !== JSON.stringify(baseline), [config, baseline]);
  const { isConfirmOpen, confirmLeave, cancelLeave, setClean } = useUnsavedChangesGuard(isDirty);

  function updateItem(index: number, patch: Partial<AnnouncementBarItem>) {
    setConfig((c) => ({
      ...c,
      bar: { ...c.bar, items: c.bar.items.map((it, i) => (i === index ? { ...it, ...patch } : it)) },
    }));
  }

  function addItem() {
    setConfig((c) => ({ ...c, bar: { ...c.bar, items: [...c.bar.items, emptyItem()] } }));
  }

  function removeItem(index: number) {
    setConfig((c) => ({ ...c, bar: { ...c.bar, items: c.bar.items.filter((_, i) => i !== index) } }));
  }

  async function handlePosterUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    const input = e.target;
    if (!file) return;

    try {
      setIsUploading(true);
      const formData = new FormData();
      formData.append("file", file);
      const result = await uploadImage(formData);
      if (result.error) throw new Error(result.error);
      if (result.url) {
        setConfig((c) => ({ ...c, popup: { ...c.popup, imageUrl: result.url! } }));
        toast.success("Image uploaded successfully");
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : "Error uploading image";
      toast.error(message);
    } finally {
      setIsUploading(false);
      input.value = "";
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (config.bar.enabled && config.bar.items.length === 0) {
      toast.error("Add at least one bar item, or turn the announcement bar off.");
      return;
    }
    if (config.popup.enabled && !config.popup.imageUrl.trim()) {
      toast.error("Add a poster image, or turn the popup off.");
      return;
    }
    setIsSubmitting(true);
    try {
      const result = await setAnnouncementConfig(config);
      if (result?.error) {
        toast.error(result.error);
        return;
      }
      setBaseline(config);
      setClean();
      toast.success("Announcement settings saved");
    } catch (err) {
      console.error(err);
      toast.error("Failed to save announcement settings");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      {/* ── Announcement Bar ───────────────────────────────────────────── */}
      <div>
        <SectionHeading
          title="Announcement Bar"
          icon={Megaphone}
          hint="Scrolling marquee shown at the top of every storefront page."
        />
        <Field label="Enabled">
          <div className="flex items-center gap-3">
            <Switch
              checked={config.bar.enabled}
              onCheckedChange={(v) => setConfig((c) => ({ ...c, bar: { ...c.bar, enabled: v } }))}
            />
            <span className="text-sm text-muted-foreground">
              {config.bar.enabled ? "Shown" : "Hidden"}
            </span>
          </div>
        </Field>
        <Field label="Items" hint="Each item shows an icon, a label, a highlighted value, and an optional suffix in the scrolling bar.">
          <div className="space-y-3">
            {config.bar.items.map((item, i) => {
              const Icon = ANNOUNCEMENT_ICONS[item.icon];
              return (
                <div key={i} className="flex items-start gap-3 rounded-lg border border-border p-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-border bg-muted/40 text-foreground">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="grid flex-1 grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="text-xs text-muted-foreground mb-1 block">Icon</label>
                      <select
                        value={item.icon}
                        onChange={(e) => updateItem(i, { icon: e.target.value as AnnouncementIconKey })}
                        className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        {ANNOUNCEMENT_ICON_KEYS.map((key) => (
                          <option key={key} value={key}>{key}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground mb-1 block">Label</label>
                      <Input
                        value={item.label}
                        onChange={(e) => updateItem(i, { label: e.target.value })}
                        placeholder="e.g. Visit us at Expo Lahore"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground mb-1 block">Highlight</label>
                      <Input
                        value={item.highlight}
                        onChange={(e) => updateItem(i, { highlight: e.target.value })}
                        placeholder="e.g. 14–16 Aug"
                      />
                    </div>
                    <div>
                      <label className="text-xs text-muted-foreground mb-1 block">Suffix (optional)</label>
                      <Input
                        value={item.suffix ?? ""}
                        onChange={(e) => updateItem(i, { suffix: e.target.value })}
                        placeholder="e.g. on-site"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeItem(i)}
                    className="mt-1 shrink-0 rounded-full p-1.5 text-muted-foreground transition-colors hover:text-destructive"
                    aria-label="Remove item"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              );
            })}
            <Button type="button" variant="outline" size="sm" onClick={addItem} className="gap-1.5">
              <Plus className="h-3.5 w-3.5" />
              Add Item
            </Button>
          </div>
        </Field>
      </div>

      {/* ── Popup Poster ───────────────────────────────────────────────── */}
      <div>
        <SectionHeading
          title="Popup Poster"
          icon={ImageIconLucide}
          hint="One-time image popup shown to storefront visitors."
        />
        <Field label="Enabled">
          <div className="flex items-center gap-3">
            <Switch
              checked={config.popup.enabled}
              onCheckedChange={(v) => setConfig((c) => ({ ...c, popup: { ...c.popup, enabled: v } }))}
            />
            <span className="text-sm text-muted-foreground">
              {config.popup.enabled ? "Shown" : "Hidden"}
            </span>
          </div>
        </Field>
        <Field label="Poster Image" hint="Provide a link or upload a file">
          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <Input
                value={config.popup.imageUrl}
                onChange={(e) => setConfig((c) => ({ ...c, popup: { ...c.popup, imageUrl: e.target.value } }))}
                placeholder="https://..."
                className="flex-1"
              />
              <div className="relative">
                <Button type="button" variant="outline" disabled={isUploading} className="border-border text-foreground hover:bg-muted relative overflow-hidden">
                  {isUploading ? "Uploading..." : <><Upload className="w-4 h-4 mr-2" /> Upload</>}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handlePosterUpload}
                    className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                    disabled={isUploading}
                  />
                </Button>
              </div>
            </div>
            {config.popup.imageUrl ? (
              <div className="group relative w-40 overflow-hidden rounded-lg border border-border bg-muted/20">
                <img src={config.popup.imageUrl} alt="Popup poster preview" className="h-28 w-full object-cover" />
                <button
                  type="button"
                  onClick={() => setConfig((c) => ({ ...c, popup: { ...c.popup, imageUrl: "" } }))}
                  className="absolute right-2 top-2 rounded-full bg-background/90 p-1 text-muted-foreground shadow-sm transition-colors hover:text-destructive"
                  aria-label="Remove image"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ) : null}
          </div>
        </Field>
        <Field label="Alt Text" hint="Accessible description of the poster image">
          <Textarea
            value={config.popup.alt}
            onChange={(e) => setConfig((c) => ({ ...c, popup: { ...c.popup, alt: e.target.value } }))}
            placeholder="Describe the poster for screen readers"
            className="min-h-20"
          />
        </Field>
      </div>

      {/* ── Actions ────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-end gap-4 pt-6 border-t border-border">
        <Button type="submit" disabled={isSubmitting || !isDirty} size="sm">
          {isSubmitting ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Saving…
            </>
          ) : (
            <>
              <Save className="mr-2 h-4 w-4" />
              Save Changes
            </>
          )}
        </Button>
      </div>

      <UnsavedChangesDialog open={isConfirmOpen} onStay={cancelLeave} onLeave={confirmLeave} />
    </form>
  );
}
