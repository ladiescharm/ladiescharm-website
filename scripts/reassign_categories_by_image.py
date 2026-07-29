#!/usr/bin/env python3
# /// script
# requires-python = ">=3.13"
# dependencies = []
# ///
"""
Reassign product categories in products.json based on an image-URL lookup
table (new-categories-by-json.json), and write out a new products.json.

HOW MATCHING WORKS
-------------------
new-categories-by-json.json looks like:

    {
      "Jewelry": ["//static-01.daraz.pk/p/<hash>.jpg", ...],
      "Acrylic Beads": ["//static-01.daraz.pk/p/<hash>.png", ...],
      ...
    }

products.json has, per product, a "product_images" list of
{"image_url": "https://static-01.daraz.pk/p/<hash>.<ext>", ...}.

For each product we compare the *image hash* (filename without extension,
protocol, or query string) of every one of its product_images against every
image hash in new-categories-by-json.json. Whichever new category has the
most matching images among that product's photos wins and becomes the
product's new category. A product whose photos match no image in the
lookup table keeps its current/original category untouched.

USAGE
-----
    python scripts/reassign_categories_by_image.py
    python scripts/reassign_categories_by_image.py \\
        --products scripts/products.json \\
        --categories-map scripts/new-categories-by-json.json \\
        --output scripts/products.recategorized.json
"""
import argparse
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path


def image_key(url: str) -> str:
    """Normalize an image URL down to its comparable identity: the bare
    filename hash, ignoring protocol (http:, https:, or protocol-relative
    //), query string, and extension."""
    if not url:
        return ""
    u = re.sub(r"^https?:", "", url.strip())  # drop http:/https: (keep //)
    u = u.split("?", 1)[0]                     # drop query string
    base = u.rsplit("/", 1)[-1]                 # filename only
    return base.rsplit(".", 1)[0].lower()        # strip extension


def slugify(name: str) -> str:
    if not name:
        return None
    s = name.lower()
    s = re.sub(r"[^a-z0-9]+", "-", s)
    return s.strip("-") or None


def build_hash_to_category(categories_map: dict) -> dict:
    """Return {image_hash: category_name}. If the same hash legitimately
    appears twice under the SAME category (duplicates in the source list)
    that's fine; if it appears under two DIFFERENT categories, the first
    category encountered (dict iteration / insertion order) wins and a
    warning is printed, since the source data had no conflicts as of
    writing but this keeps the script safe if that ever changes."""
    hash_to_cat = {}
    conflicts = defaultdict(set)
    for cat_name, urls in categories_map.items():
        for url in urls:
            h = image_key(url)
            if not h:
                continue
            if h in hash_to_cat and hash_to_cat[h] != cat_name:
                conflicts[h].add(hash_to_cat[h])
                conflicts[h].add(cat_name)
                continue  # keep first-seen category
            hash_to_cat[h] = cat_name

    if conflicts:
        print(f"[warn] {len(conflicts)} image hash(es) matched more than one "
              f"category; kept the first one seen for each:", file=sys.stderr)
        for h, cats in list(conflicts.items())[:10]:
            print(f"        {h} -> {sorted(cats)}", file=sys.stderr)

    return hash_to_cat


def best_category_for_product(product: dict, hash_to_cat: dict):
    """Return (new_category_or_None, match_count, total_images)."""
    images = product.get("product_images") or []
    votes = Counter()
    for img in images:
        h = image_key(img.get("image_url", ""))
        cat = hash_to_cat.get(h)
        if cat:
            votes[cat] += 1
    if not votes:
        return None, 0, len(images)
    # Most-voted category wins; ties broken by first-encountered order in
    # Counter (insertion order of first occurrence), which is deterministic
    # given a fixed product_images order.
    winner, count = votes.most_common(1)[0]
    return winner, count, len(images)


def reassign(products_data: dict, categories_map: dict):
    hash_to_cat = build_hash_to_category(categories_map)

    # Flatten every product out of its current category, deciding its final
    # category name (new, if matched; otherwise its original name).
    flat = []  # list of (final_category_name, product_dict)
    original_order = []  # preserves first-seen order of category names
    seen_cat_names = set()

    stats = {
        "total": 0,
        "reassigned": 0,
        "unchanged_no_match": 0,
        "reassigned_to_new_cat_name": Counter(),
    }

    for cat in products_data["categories"]:
        old_name = cat["name"]
        if old_name not in seen_cat_names:
            seen_cat_names.add(old_name)
            original_order.append(old_name)
        for product in cat["products"]:
            stats["total"] += 1
            new_cat, matches, total_imgs = best_category_for_product(product, hash_to_cat)
            if new_cat and new_cat != old_name:
                stats["reassigned"] += 1
                stats["reassigned_to_new_cat_name"][new_cat] += 1
                final_name = new_cat
            elif new_cat:
                final_name = new_cat  # matched, but same as current category
            else:
                stats["unchanged_no_match"] += 1
                final_name = old_name
            flat.append((final_name, product))

    # New category names (from categories_map) that didn't exist before go
    # at the end, in the order they appear in categories_map.
    for cat_name in categories_map.keys():
        if cat_name not in seen_cat_names:
            original_order.append(cat_name)
            seen_cat_names.add(cat_name)

    grouped = defaultdict(list)
    for final_name, product in flat:
        grouped[final_name].append(product)

    # Preserve original category metadata (description/image_url/parent_id)
    # where a category already existed; brand-new categories get defaults.
    old_meta = {c["name"]: c for c in products_data["categories"]}

    new_categories = []
    for i, name in enumerate(original_order):
        if name not in grouped:
            continue  # category ended up with zero products, drop it
        meta = old_meta.get(name, {})
        new_categories.append({
            "name": name,
            "slug": meta.get("slug") or slugify(name),
            "description": meta.get("description"),
            "image_url": meta.get("image_url"),
            "parent_id": meta.get("parent_id"),
            "sort_order": i,
            "products": grouped[name],
        })

    return {"categories": new_categories}, stats


def main():
    parser = argparse.ArgumentParser(
        description="Reassign product categories in products.json by "
                    "matching product images against new-categories-by-json.json."
    )
    script_dir = Path(__file__).resolve().parent
    parser.add_argument("--products", type=Path,
                         default=script_dir / "products.json",
                         help="Path to the existing products.json (default: scripts/products.json)")
    parser.add_argument("--categories-map", type=Path,
                         default=script_dir / "new-categories-by-json.json",
                         help="Path to new-categories-by-json.json "
                              "(default: scripts/new-categories-by-json.json)")
    parser.add_argument("--output", type=Path,
                         default=script_dir / "products.recategorized.json",
                         help="Where to write the new products.json "
                              "(default: scripts/products.recategorized.json; "
                              "pass the same path as --products to overwrite it)")
    args = parser.parse_args()

    if not args.products.exists():
        sys.exit(f"[error] products file not found: {args.products}")
    if not args.categories_map.exists():
        sys.exit(f"[error] categories map file not found: {args.categories_map}")

    products_data = json.loads(args.products.read_text(encoding="utf-8"))
    categories_map = json.loads(args.categories_map.read_text(encoding="utf-8"))

    new_data, stats = reassign(products_data, categories_map)

    args.output.write_text(json.dumps(new_data, indent=2, ensure_ascii=False), encoding="utf-8")

    print(f"Total products:            {stats['total']}")
    print(f"Reassigned to new category:{stats['reassigned']:>5}")
    print(f"Left unchanged (no match): {stats['unchanged_no_match']:>5}")
    if stats["reassigned_to_new_cat_name"]:
        print("\nBreakdown of reassignments by destination category:")
        for cat, n in stats["reassigned_to_new_cat_name"].most_common():
            print(f"  {cat}: {n}")
    print(f"\nWrote {sum(len(c['products']) for c in new_data['categories'])} "
          f"products across {len(new_data['categories'])} categories to {args.output}")


if __name__ == "__main__":
    main()
