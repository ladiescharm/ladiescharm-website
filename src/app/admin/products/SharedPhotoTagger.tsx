"use client";

import { useState } from "react";
import { X as XIcon } from "lucide-react";
import { TagChip } from "@/components/ui/TagChip";
import { pointFromEvent, type TagGroup, type TagPoint, type VariantTagMap } from "@/lib/variant-tags";

/** Tags one group of variants that share the same photo(s). */
export function SharedPhotoTagger({
  group,
  tags,
  onTag,
}: {
  group: TagGroup;
  tags: VariantTagMap;
  /** Set a variant's tag on an image; omit `point` to remove it. */
  onTag: (variantKey: string, url: string, point?: TagPoint) => void;
}) {
  const { members } = group;
  const [activeKey, setActiveKey] = useState(members[0].comboKey);
  const active = members.find(m => m.comboKey === activeKey) ?? members[0];
  const tagAt = (key: string, url: string) => tags[key]?.[url];

  return (
    <div className="rounded-lg border border-border/60 bg-background p-4 space-y-3">
      <div className="space-y-1">
        <p className="text-sm font-medium text-foreground">
          {members.map(m => m.label).join(", ")} share the same photo{group.images.length === 1 ? "" : "s"}
        </p>
        <p className="text-xs text-muted-foreground">
          Click the photo to mark where it appears. Drag a marker to move it.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {group.images.map((url, i) => {
          const remaining = members.find(m => !tagAt(m.comboKey, url));
          return (
            <div key={url} className="space-y-2">
              <p className="text-xs text-muted-foreground">
                {remaining && (<>Tag <span className="font-medium text-foreground">{remaining.label}</span></>)}
              </p>
            <div
              className="relative cursor-crosshair overflow-hidden rounded-md border border-border/60 bg-muted/10"
              onClick={e => {
                const toTag = remaining ?? active;
                onTag(toTag.comboKey, url, pointFromEvent(e, e.currentTarget));
                // Move on to the next variant still missing a tag on this photo.
                const next = members.find(m => m.comboKey !== toTag.comboKey && !tagAt(m.comboKey, url));
                if (next) setActiveKey(next.comboKey);
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt={`Shared photo ${i + 1}`} className="h-auto w-full" />
              {members.map(m => {
                const pos = tagAt(m.comboKey, url);
                if (!pos) return null;
                return (
                  <TagChip
                    key={m.comboKey}
                    label={m.label}
                    className="cursor-grab touch-none select-none active:cursor-grabbing"
                    style={{ left: `${pos.x * 100}%`, top: `${pos.y * 100}%`, transform: "translate(-50%, -50%)" }}
                    onClick={e => e.stopPropagation()}
                    onPointerDown={e => {
                      e.stopPropagation();
                      e.currentTarget.setPointerCapture(e.pointerId);
                      setActiveKey(m.comboKey);
                    }}
                    onPointerMove={e => {
                      if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
                      onTag(m.comboKey, url, pointFromEvent(e, e.currentTarget.parentElement!));
                    }}
                  />
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              {members.map(m => {
                if (!tagAt(m.comboKey, url)) return null;
                return (
                  <button
                    key={m.comboKey}
                    type="button"
                    onClick={() => onTag(m.comboKey, url)}
                    className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-destructive"
                  >
                    <XIcon className="h-3 w-3" /> Remove {m.label} tag
                  </button>
                );
              })}
            </div>
          </div>
        );
        })}
      </div>
    </div>
  );
}
