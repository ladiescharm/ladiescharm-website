"use client";

import {
  useMemo,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from "react";
import { toast } from "sonner";
import {
  Check,
  Copy,
  GripVertical,
  Image as ImageIcon,
  ImagePlus,
  ClipboardPaste,
  Link2,
  Loader2,
  Pencil,
  Plus,
  Star,
  Trash2,
  Upload,
  X,
} from "lucide-react";

import { cn } from "cn";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { ImageLightbox } from "@/components/ui/ImageLightbox";
import { Field, SectionHeading } from "@/components/ui/admin-form";
import {
  Sortable,
  SortableContent,
  SortableItem,
  SortableItemHandle,
  SortableOverlay,
} from "@/components/ui/sortable";
import type { PendingImage } from "@/hooks/useImageUpload";

type ImageCombo = {
  key: string;
  label: string;
};

function copyUrl(url: string) {
  navigator.clipboard?.writeText(url).then(() => toast("Image link copied"));
}

function IconButton({
  label,
  onClick,
  children,
  destructive = false,
  className,
}: {
  label: string;
  onClick: () => void;
  children: ReactNode;
  destructive?: boolean;
  className?: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className={cn(
        "inline-flex size-8 items-center justify-center rounded-lg",
        "bg-background/95 text-muted-foreground ring-1 ring-border/70",
        "backdrop-blur hover:text-foreground",
        destructive && "hover:text-destructive",
        className,
      )}
    >
      {children}
    </button>
  );
}

// URLs never contain whitespace, so newlines/spaces from a pasted list split too.
const splitUrls = (text: string) => text.split(/[\s,，]+/).filter(Boolean);

function MediaToolbar({
  onUpload,
  onAddLink,
}: {
  onUpload: (files: FileList | null) => void;
  onAddLink: (urls: string[]) => void;
}) {
  const [value, setValue] = useState("");

  const submit = (text = value) => {
    const urls = [...new Set(splitUrls(text))];

    if (urls.length) onAddLink(urls);

    setValue("");
  };

  // One-click paste skips the input box, so only trust clipboard text that is
  // entirely http(s) URLs; anything else falls back to a manual prompt.
  const pasteFromClipboard = async () => {
    let text = "";
    try {
      text = await navigator.clipboard.readText();
    } catch {
      // Clipboard read denied / insecure context.
    }
    const parts = splitUrls(text);
    if (!parts.length || !parts.every((url) => /^https?:\/\//i.test(url))) {
      text = window.prompt("Paste image URL(s), comma-separated") ?? "";
    }
    if (text.trim()) submit(text);
  };

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="relative gap-2 overflow-hidden"
      >
        <Upload className="size-3.5" />
        Upload images

        <input
          type="file"
          accept="image/*"
          multiple
          className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
          onChange={async (event) => {
            await onUpload(event.target.files);
            event.currentTarget.value = "";
          }}
        />
      </Button>

      <Button
        type="button"
        variant="outline"
        size="sm"
        className="gap-2"
        onClick={pasteFromClipboard}
      >
        <ClipboardPaste className="size-3.5" />
        Paste URL
      </Button>

      <div
        className="flex min-w-64 flex-1 items-center gap-2"
        onKeyDown={(event) => {
          if (event.key === "Enter" && value.trim()) {
            event.preventDefault();
            submit();
          }
        }}
      >
        <Input
          value={value}
          onChange={(event) => setValue(event.target.value)}
          placeholder="Paste image URL(s), comma-separated"
          className="min-w-0 flex-1"
          aria-label="Image URLs"
        />

        <Button
          type="button"
          variant="outline"
          size="sm"
          className="gap-2"
          disabled={!value.trim()}
          onClick={() => submit()}
        >
          <Link2 className="size-3.5" />
          Add URL
        </Button>
      </div>
    </div>
  );
}

function DropZone({
  active,
  hasImages,
  onUpload,
  children,
}: {
  active: boolean;
  hasImages: boolean;
  onUpload: (files: FileList | null) => void;
  children: ReactNode;
}) {
  return (
    <div
      onDragOver={(event) => {
        event.preventDefault();

        if (event.dataTransfer.types.includes("Files")) {
          event.currentTarget.dataset.dragging = "true";
        }
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node)) {
          delete event.currentTarget.dataset.dragging;
        }
      }}
      onDrop={(event) => {
        event.preventDefault();
        delete event.currentTarget.dataset.dragging;

        if (event.dataTransfer.files.length) {
          onUpload(event.dataTransfer.files);
        }
      }}
      className={cn(
        "relative rounded-2xl",
        !hasImages && "border border-dashed border-border",
        active && "border-primary bg-primary/4 ring-2 ring-primary/20",
      )}
    >
      {children}

      {active && (
        <div className="pointer-events-none absolute inset-0 z-30 flex items-center justify-center rounded-2xl bg-background/70 backdrop-blur-sm">
          <div className="flex items-center gap-2 rounded-xl bg-foreground px-4 py-2.5 text-sm font-medium text-background">
            <Upload className="size-4" />
            Drop images to upload
          </div>
        </div>
      )}
    </div>
  );
}

function PendingTile({
  image,
  aspect,
}: {
  image: PendingImage;
  aspect: string;
}) {
  return (
    <div
      className={cn(
        "relative overflow-hidden rounded-xl border border-primary/30 bg-muted",
        aspect,
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={image.localUrl}
        alt="Uploading image"
        className="h-full w-full object-cover opacity-50"
      />

      <div className="absolute inset-0 flex items-center justify-center bg-background/30">
        <div className="flex size-9 items-center justify-center rounded-full bg-background/95">
          <Loader2 className="size-4 animate-spin text-primary" />
        </div>
      </div>

      <div className="absolute inset-x-2 bottom-2 rounded-lg bg-background/90 px-2.5 py-1.5 text-center text-[10px] font-medium text-muted-foreground backdrop-blur">
        Uploading…
      </div>
    </div>
  );
}

function ImageCard({
  url,
  index,
  alt,
  aspect,
  isCover,
  onCopy,
  onEdit,
  onRemove,
  onPreview,
  footer,
}: {
  url: string;
  index: number;
  alt: string;
  aspect: string;
  isCover?: boolean;
  onCopy: () => void;
  onEdit: (url: string) => void;
  onRemove: () => void;
  onPreview: () => void;
  footer?: ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(url);

  const commitEdit = () => {
    if (!draft.trim()) return;

    onEdit(draft.trim());
    setEditing(false);
  };

  return (
    <>
      <div
        role="button"
        tabIndex={0}
        aria-label={`${alt}. Press Enter to preview.`}
        onClick={() => {
          if (!editing) onPreview();
        }}
        onKeyDown={(event) => {
          if (
            !editing &&
            (event.key === "Enter" || event.key === " ")
          ) {
            event.preventDefault();
            onPreview();
          }
        }}
        className={cn("relative overflow-hidden", aspect)}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={url}
          alt={alt}
          loading="lazy"
          className="h-full w-full object-cover"
          onError={(event) => {
            event.currentTarget.style.opacity = "0";
          }}
        />

        <div className="absolute inset-0 bg-linear-to-t from-black/40 via-transparent to-black/10" />

        <div className="absolute left-2 top-2 flex items-center gap-1.5">
          {isCover ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-background/95 px-2 py-1 text-[10px] font-semibold backdrop-blur">
              <Star className="size-2.5 fill-amber-500 text-amber-500" />
              Cover
            </span>
          ) : (
            <span className="flex size-6 items-center justify-center rounded-full bg-background/90 text-[10px] font-semibold tabular-nums">
              {index + 1}
            </span>
          )}
        </div>

        <div className="absolute right-2 top-2 flex flex-col gap-1">
          <SortableItemHandle asChild>
            <button
              type="button"
              aria-label="Drag to reorder"
              title="Drag to reorder"
              onClick={(event) => event.stopPropagation()}
              className="inline-flex size-8 cursor-grab items-center justify-center rounded-lg bg-background/95 text-muted-foreground ring-1 ring-border/70 backdrop-blur hover:text-foreground active:cursor-grabbing"
            >
              <GripVertical className="size-3.5" />
            </button>
          </SortableItemHandle>

          <IconButton label="Copy image URL" onClick={onCopy}>
            <Copy className="size-3.5" />
          </IconButton>

          <IconButton
            label="Edit image URL"
            onClick={() => setEditing(true)}
          >
            <Pencil className="size-3.5" />
          </IconButton>

          <IconButton
            label="Remove image"
            destructive
            onClick={onRemove}
          >
            <Trash2 className="size-3.5" />
          </IconButton>
        </div>

        {editing && (
          <div
            className="absolute inset-x-2 bottom-2 z-20 flex items-center gap-1.5 rounded-lg bg-background/95 p-1.5 ring-1 ring-border backdrop-blur"
            onClick={(event) => event.stopPropagation()}
          >
            <Input
              autoFocus
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") commitEdit();
                if (event.key === "Escape") setEditing(false);
              }}
              className="h-7 min-w-0 flex-1 text-[10px] font-mono"
              placeholder="Image URL"
            />

            <IconButton label="Save URL" onClick={commitEdit}>
              <Check className="size-3.5 text-primary" />
            </IconButton>

            <IconButton
              label="Cancel"
              onClick={() => setEditing(false)}
            >
              <X className="size-3.5" />
            </IconButton>
          </div>
        )}
      </div>

      {footer && (
        <div
          className="border-t border-border/60 bg-background px-2.5 py-2"
          onClick={(event) => event.stopPropagation()}
        >
          {footer}
        </div>
      )}
    </>
  );
}

function ImageGroup({
  images,
  setImages,
  pending,
  onUpload,
  onAddUrls,
  aspect,
  gridClassName,
  showCover = false,
  getAlt,
  emptyMessage,
  renderFooter,
}: {
  images: string[];
  setImages: (updater: (previous: string[]) => string[]) => void;
  pending: PendingImage[];
  onUpload: (files: FileList | null) => void;
  onAddUrls: (urls: string[]) => void;
  aspect: string;
  gridClassName: string;
  showCover?: boolean;
  getAlt: (index: number) => string;
  emptyMessage: string;
  renderFooter?: (url: string) => ReactNode;
}) {
  const [dropActive, setDropActive] = useState(false);
  const [previewIndex, setPreviewIndex] = useState<number | null>(null);

  const hasImages = images.length > 0 || pending.length > 0;

  return (
    <div
      className="space-y-3"
      onPaste={(event) => {
        if (!event.clipboardData.files.length) return;

        event.preventDefault();
        onUpload(event.clipboardData.files);
      }}
    >
      <MediaToolbar
        onUpload={onUpload}
        onAddLink={onAddUrls}
      />

      <DropZone
        active={dropActive}
        hasImages={hasImages}
        onUpload={onUpload}
      >
        {hasImages ? (
          <div
            className={cn(
              "p-1",
              dropActive && "rounded-2xl bg-primary/3",
            )}
            onDragEnter={(event) => {
              if (event.dataTransfer.types.includes("Files")) {
                setDropActive(true);
              }
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node)) {
                setDropActive(false);
              }
            }}
          >
            <Sortable
              value={images}
              onValueChange={(next) => setImages(() => next)}
              orientation="mixed"
            >
              <SortableContent asChild>
                <div className={cn("grid", gridClassName)}>
                  {images.map((url, index) => (
                    <SortableItem
                      key={url}
                      value={url}
                      className="group relative overflow-hidden rounded-xl bg-muted ring-1 ring-border/70 hover:ring-border"
                    >
                      <ImageCard
                        url={url}
                        index={index}
                        alt={getAlt(index)}
                        aspect={aspect}
                        isCover={showCover && index === 0}
                        onCopy={() => copyUrl(url)}
                        onEdit={(newUrl) =>
                          setImages((previous) =>
                            previous.map((item, i) =>
                              i === index ? newUrl : item,
                            ),
                          )
                        }
                        onRemove={() =>
                          setImages((previous) =>
                            previous.filter((_, i) => i !== index),
                          )
                        }
                        onPreview={() => setPreviewIndex(index)}
                        footer={renderFooter?.(url)}
                      />
                    </SortableItem>
                  ))}

                  {pending.map((item) => (
                    <PendingTile
                      key={item.localUrl}
                      image={item}
                      aspect={aspect}
                    />
                  ))}

                  <label
                    className={cn(
                      "group flex cursor-pointer flex-col items-center justify-center rounded-xl",
                      "border border-dashed border-border bg-muted/20",
                      "hover:border-primary/40 hover:bg-primary/3",
                      aspect,
                    )}
                  >
                    <div className="flex size-10 items-center justify-center rounded-xl bg-background ring-1 ring-border/70">
                      <Plus className="size-4 text-muted-foreground" />
                    </div>

                    <span className="mt-2 text-xs font-medium text-muted-foreground">
                      Add image
                    </span>

                    <input
                      type="file"
                      accept="image/*"
                      multiple
                      className="sr-only"
                      onChange={async (event) => {
                        await onUpload(event.target.files);
                        event.currentTarget.value = "";
                      }}
                    />
                  </label>
                </div>
              </SortableContent>

              <SortableOverlay>
                {({ value }) => (
                  <div
                    className={cn(
                      "overflow-hidden rounded-xl bg-muted shadow-xl ring-2 ring-primary",
                      aspect,
                    )}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={String(value)}
                      alt=""
                      className="h-full w-full object-cover"
                    />
                  </div>
                )}
              </SortableOverlay>
            </Sortable>
          </div>
        ) : (
          <label
            className={cn(
              "block min-h-52 cursor-pointer",
            )}
            onDragEnter={(event) => {
              if (event.dataTransfer.types.includes("Files")) {
                setDropActive(true);
              }
            }}
            onDragLeave={() => setDropActive(false)}
          >
            <Empty>
              <EmptyMedia variant="icon">
                <ImagePlus className="size-4" />
              </EmptyMedia>
              <EmptyHeader>
                <EmptyTitle>Drop images here or browse</EmptyTitle>
                <EmptyDescription>{emptyMessage}</EmptyDescription>
              </EmptyHeader>
              <EmptyContent>
                <span className="inline-flex h-8 items-center rounded-lg border border-border bg-background px-3 text-xs font-medium">
                  Choose images
                </span>
              </EmptyContent>
            </Empty>

            <input
              type="file"
              accept="image/*"
              multiple
              className="sr-only"
              onChange={async (event) => {
                await onUpload(event.target.files);
                event.currentTarget.value = "";
              }}
            />
          </label>
        )}
      </DropZone>

      <ImageLightbox
        open={previewIndex !== null}
        onClose={() => setPreviewIndex(null)}
        src={previewIndex !== null ? images[previewIndex] : undefined}
        alt={previewIndex !== null ? getAlt(previewIndex) : undefined}
        onPrev={
          images.length > 1
            ? () =>
                setPreviewIndex(
                  (previous) =>
                    ((previous ?? 0) - 1 + images.length) %
                    images.length,
                )
            : undefined
        }
        onNext={
          images.length > 1
            ? () =>
                setPreviewIndex(
                  (previous) => ((previous ?? 0) + 1) % images.length,
                )
            : undefined
        }
      />
    </div>
  );
}

export function ProductImagesSection({
  images,
  setImages,
  pending = [],
  onUpload,
  onAddUrls,
}: {
  images: string[];
  setImages: Dispatch<SetStateAction<string[]>>;
  pending?: PendingImage[];
  onUpload: (files: FileList | null) => void;
  onAddUrls: (urls: string[]) => void;
}) {
  return (
    <div>
      <SectionHeading
        title="Product images"
        icon={ImageIcon}
        action={
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">
              First image is the cover
            </span>

            <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium tabular-nums">
              {images.length}
            </span>
          </div>
        }
      />

      <Field
        label="Gallery"
        hint="Drag images to reorder them. The first image is used as the product cover. You can also paste an image directly with Ctrl+V."
      >
        <ImageGroup
          images={images}
          setImages={setImages}
          pending={pending}
          onUpload={onUpload}
          onAddUrls={onAddUrls}
          aspect="aspect-[3/4]"
          gridClassName="grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5"
          showCover
          getAlt={(index) => `Product image ${index + 1}`}
          emptyMessage="Upload product photos, paste an image, or add image URLs."
        />
      </Field>
    </div>
  );
}

export function VariantImagesSection({
  combos,
  variantImagesMap,
  setVariantImagesMap,
  multiItemImages,
  setMultiItemImages,
  pending = [],
  onUpload,
  onAddUrls,
}: {
  combos: ImageCombo[];
  variantImagesMap: Record<string, string[]>;
  setVariantImagesMap: Dispatch<
    SetStateAction<Record<string, string[]>>
  >;
  multiItemImages: Record<string, string[]>;
  setMultiItemImages: Dispatch<
    SetStateAction<Record<string, string[]>>
  >;
  pending?: PendingImage[];
  onUpload: (
    files: FileList | null,
    comboKey: string,
  ) => void;
  onAddUrls: (
    comboKey: string,
    urls: string[],
  ) => void;
}) {
  // A URL reused across multiple combos is already a "multiple items" photo —
  // the Shared Photo tagger differentiates it. Such images can't be unchecked.
  const sharedUrls = useMemo(() => {
    const count = new Map<string, number>();
    for (const list of Object.values(variantImagesMap)) {
      for (const url of new Set(list)) {
        count.set(url, (count.get(url) ?? 0) + 1);
      }
    }
    return new Set([...count.entries()].filter(([, c]) => c > 1).map(([url]) => url));
  }, [variantImagesMap]);

  if (!combos.length) return null;

  const toggleMultiItem = (
    comboKey: string,
    url: string,
    checked: boolean,
  ) => {
    setMultiItemImages((previous) => {
      const current = previous[comboKey] ?? [];

      const next = checked
        ? current.includes(url)
          ? current
          : [...current, url]
        : current.filter((item) => item !== url);

      return {
        ...previous,
        [comboKey]: next,
      };
    });
  };

  return (
    <div>
      <SectionHeading
        title="Variant images"
        icon={ImageIcon}
        action={
          <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-medium tabular-nums">
            {combos.length}{" "}
            {combos.length === 1 ? "combination" : "combinations"}
          </span>
        }
      />

      <Field
        label="Image sets"
        hint="Each combination has its own gallery. Mark photos containing multiple items when you need to differentiate their positions."
        stacked
      >
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {combos.map((combo) => {
            const images = variantImagesMap[combo.key] ?? [];
            const comboPending = pending.filter(
              (item) => item.group === combo.key,
            );
            const multiItem =
              multiItemImages[combo.key] ?? [];

            return (
              <div
                key={combo.key}
                className="overflow-hidden rounded-2xl border border-border bg-background"
              >
                <div className="flex items-center justify-between gap-3 border-b border-border/70 px-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">
                      {combo.label}
                    </p>

                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {images.length
                        ? `${images.length} image${
                            images.length === 1 ? "" : "s"
                          }`
                        : "No images yet"}
                    </p>
                  </div>

                  <div className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted">
                    <ImageIcon className="size-3.5 text-muted-foreground" />
                  </div>
                </div>

                <div className="p-3">
                  <ImageGroup
                    images={images}
                    setImages={(updater) =>
                      setVariantImagesMap((previous) => ({
                        ...previous,
                        [combo.key]: updater(
                          previous[combo.key] ?? [],
                        ),
                      }))
                    }
                    pending={comboPending}
                    onUpload={(files) =>
                      onUpload(files, combo.key)
                    }
                    onAddUrls={(urls) =>
                      onAddUrls(combo.key, urls)
                    }
                    aspect="aspect-square"
                    gridClassName="grid-cols-2 gap-2"
                    getAlt={() => combo.label}
                    emptyMessage={`Add photos for ${combo.label}.`}
                    renderFooter={(url) => {
                      const isShared = sharedUrls.has(url);
                      return (
                        <label
                          className={cn(
                            "flex items-center gap-2",
                            !isShared && "cursor-pointer",
                          )}
                        >
                          <Checkbox
                            checked={isShared || multiItem.includes(url)}
                            disabled={isShared}
                            onCheckedChange={(checked) =>
                              toggleMultiItem(
                                combo.key,
                                url,
                                !!checked,
                              )
                            }
                            className="size-3.5"
                          />

                          <span className="truncate text-[11px] text-muted-foreground">
                            {isShared
                              ? "Auto-detected multiple items"
                              : "Contains multiple items"}
                          </span>
                        </label>
                      );
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </Field>
    </div>
  );
}
