// Differentiate tags for shared variant photos.
//
// Two+ variants can reference the SAME photo (e.g. one picture with both a
// circle shape and a square shape in it). The admin tags a point on that
// photo per variant so customers can tell them apart.
//
// Model: group full variant combos by their identical image URL list. Each
// member variant is its own taggable unit and its tag lives on its own variant
// row in DB (variant_images.tag_x/y). Nothing about a variant's option NAME
// decides tagging — grouping is purely by which photos the variant uses.
//
// In form state tags are keyed by the variant's full comboKey (the same
// JSON.stringify key variantDataMap uses): a combo already determines its
// image list, so no image-list key is needed.

export interface TagPoint {
  x: number;
  y: number;
}

/** Image URL → tag point, for one variant. */
export type ImageTags = Record<string, TagPoint>;

/** Variant comboKey → that variant's image tags. */
export type VariantTagMap = Record<string, ImageTags>;

/** The variant_images tag columns for one row. */
export function tagColumns(tag?: TagPoint | null): { tag_x: number | null; tag_y: number | null } {
  return { tag_x: tag?.x ?? null, tag_y: tag?.y ?? null };
}

/** A variant_images insert row carrying its optional differentiation tag. */
export function variantImageRow(
  variantId: number,
  url: string,
  sortOrder: number,
  tag?: TagPoint | null
) {
  return { variant_id: variantId, image_url: url, sort_order: sortOrder, ...tagColumns(tag) };
}

export type VariantImageRow = ReturnType<typeof variantImageRow>;

/** variant_images rows → image tags; undefined when no row carries a tag. */
export function imageTagsFromRows(
  rows: { image_url: string; tag_x: number | null; tag_y: number | null }[] = []
): ImageTags | undefined {
  const tags: ImageTags = {};
  for (const r of rows) {
    if (r.tag_x != null && r.tag_y != null) tags[r.image_url] = { x: r.tag_x, y: r.tag_y };
  }
  return Object.keys(tags).length > 0 ? tags : undefined;
}

/** Pointer position inside `el` as 0..1 fractions, clamped and rounded. */
export function pointFromEvent(e: { clientX: number; clientY: number }, el: Element): TagPoint {
  const r = el.getBoundingClientRect();
  const f = (v: number) => Math.min(1, Math.max(0, Math.round(v * 1000) / 1000));
  return { x: f((e.clientX - r.left) / r.width), y: f((e.clientY - r.top) / r.height) };
}

export interface TagGroupInput {
  comboKey: string;
  combo: Record<string, string>;
  images: string[];
  /** Manually flagged "this photo contains multiple items" — keep the group
   *  even when only one combo references the photo. */
  force?: boolean;
}

export interface TagGroup {
  /** JSON.stringify of the identical image list — stable across src files. */
  sig: string;
  images: string[];
  /** `label` is the option value(s) that tell this member apart from the rest. */
  members: (TagGroupInput & { label: string })[];
}

/** Full variant combos grouped by identical image list; only ≥2-member groups. */
export function groupVariantsByImages(items: TagGroupInput[]): TagGroup[] {
  const byImages = new Map<string, TagGroupInput[]>();
  for (const it of items) {
    if (!it.images || it.images.length === 0) continue;
    const sig = JSON.stringify(it.images);
    const arr = byImages.get(sig);
    if (arr) arr.push(it);
    else byImages.set(sig, [it]);
  }
  const groups: TagGroup[] = [];
  for (const [sig, allMembers] of byImages) {
    // A combo can be listed twice for the same photo (its full entry plus a
    // force entry for the same flagged image). Keep one member per comboKey
    // so group keys stay unique, carrying force forward.
    const members = Array.from(
      allMembers.reduce((m, it) => {
        const prev = m.get(it.comboKey);
        m.set(it.comboKey, prev ? { ...prev, force: prev.force || it.force } : it);
        return m;
      }, new Map<string, TagGroupInput>()).values()
    );
    if (members.length < 2 && !members.some(m => m.force)) continue;
    const combos = members.map((m) => m.combo);
    groups.push({
      sig,
      images: members[0].images,
      members: members.map((m) => ({ ...m, label: differentiatingLabel(m.combo, combos) })),
    });
  }
  return groups;
}

/**
 * The option value(s) that differ between this combo and the siblings sharing
 * its photo — the only values that actually distinguish them, so a chip can
 * stay short. Falls back to the full combo when nothing differs.
 */
export function differentiatingLabel(
  combo: Record<string, string>,
  siblingCombos: Record<string, string>[]
): string {
  const differing = Object.entries(combo)
    .filter(([name, value]) => value && siblingCombos.some((s) => s[name] !== value))
    .map(([, value]) => value);
  const values = differing.length > 0 ? differing : Object.values(combo).filter(Boolean);
  return values.join(", ");
}
