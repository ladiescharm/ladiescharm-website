#!/usr/bin/env python3
# /// script
# requires-python = ">=3.13"
# dependencies = [
#     "bs4>=0.0.2",
#     "pandas>=3.0.3",
# ]
# ///
"""
Daraz CSV export -> Supabase-schema JSON converter (Ladies Charm store).

Reads the 6 Daraz seller-center export CSVs and produces a single JSON file
shaped like:

{
  "categories": [
    {
      "name": ..., "slug": ..., "description": ..., "image_url": ...,
      "parent_id": null, "sort_order": ...,
      "products": [
        {
          "daraz_id": ..., "name": ..., "slug": ..., "product_description": ...,
          "highlights": ..., "price": ..., "special_price": ..., "weight": ...,
          "length": ..., "width": ..., "height": ..., "stock": ..., "sku": ...,
          "weight_unit": "kg", "dimension_unit": "cm",
          "dimensions_at_variant_level": bool,
          "is_featured": false, "is_new": false, "tags": [...],
          "product_images": [{"image_url": ..., "sort_order": ...}, ...],
          "product_options": [
            {"name": ..., "has_images": bool,
             "product_option_values": [{"value": ...}, ...]}
          ],
          "product_variants": [
            {"price": ..., "special_price": ..., "weight": ..., "length": ...,
             "width": ..., "height": ..., "stock": ..., "sku": ...,
             "availability": bool, "weight_unit": "kg", "dimension_unit": "cm",
             "variant_options": [{"name": ..., "value": ...}],
             "variant_images": [{"image_url": ..., "sort_order": ...}, ...]}
          ]
        }
      ]
    }
  ]
}

USAGE
-----
    uv run scripts/csv-to-json.py --input-dir scripts/csv --output scripts/products.json

The --input-dir must contain these files, named exactly as Daraz exports them:
    basic.csv
    freight.csv
    pricestock.csv
    skuimg.csv
    attribute-*.csv   (optional, any number -- auto-discovered; each one is
                       used for category assignment + tags/highlights. Any
                       file with "_hide" in its name is skipped.)

NOTES / ASSUMPTIONS (read before trusting the output blindly)
---------------------------------------------------------------
1. "Product ID" (basic/freight/pricestock/skuimg) are treated as
   the same product-level key. "SellerSKU" is the variant-level key shared
   by freight/pricestock/skuimg.
2. A product is treated as "simple" (no variants) if it has exactly one
   SellerSKU row in pricestock.csv, and "multi-variant" if it has more than
   one. Simple products get their price/stock/dimensions on the product
   itself; multi-variant products get everything on product_variants and
   dimensions_at_variant_level = true.
3. Daraz's "Variations Combo" column (e.g. "Yellow 250pcs", "30gms") is a
   single free-text string with no separate column telling us which part is
   "color" vs "size". Rather than guess and risk mislabeling data, every
   multi-variant product gets ONE product_option called "Variant" whose
   values are the distinct combo strings. If you want real Size/Color option
   splitting, that needs a per-category parsing rule -- see split_combo()
   below, which you can customize.
4. "availability" on a variant = status == "active" AND quantity > 0.
5. Category is assigned by checking which attribute-*.csv file (if any)
   contains the Product ID. Every attribute-*.csv file present in
   --input-dir is picked up automatically (any file with "_hide" in its
   name is skipped, mirroring Daraz's hidden template sheets) -- you don't
   need to register new categories anywhere. If the auto-derived category
   name (from the filename) isn't pretty enough, add an override in
   CATEGORY_DISPLAY_NAMES. Products in no attribute file land in
   "Uncategorized".
6. Main Description HTML is stripped to plain text for product_description.
   Install beautifulsoup4 (`pip install beautifulsoup4`) for cleaner results;
   falls back to a regex tag-stripper if it isn't installed.
7. Daraz escapes literal commas inside fields as "<coma>" -- this is undone
   everywhere via clean_text().
"""
# uv run daraz_to_json.py --input-dir csv/
import argparse
import json
import re
import sys
from pathlib import Path

import pandas as pd

# ---------------------------------------------------------------------------
# Config
# ---------------------------------------------------------------------------

REQUIRED_FILES = ["basic.csv", "freight.csv", "pricestock.csv", "skuimg.csv"]

# Optional "pretty" display-name overrides for specific attribute-*.csv
# files. Every attribute-*.csv file in --input-dir is discovered and used
# automatically (see discover_attribute_files() below) -- you only need an
# entry here if the auto-derived name from the filename isn't good enough.
CATEGORY_DISPLAY_NAMES = {
    "attribute-beads.csv": "Beads",
    "attribute-DIYaccessoriesandothers.csv": "DIY Accessories & Others",
}


# ---------------------------------------------------------------------------
# Small helpers
# ---------------------------------------------------------------------------

def clean_text(val):
    """Undo Daraz's '<coma>' comma-escape and trim whitespace. None if empty."""
    if val is None or (isinstance(val, float) and pd.isna(val)):
        return None
    s = str(val).replace("<coma>", ",").strip()
    return s if s else None


def strip_html(html):
    if not html:
        return None
    try:
        from bs4 import BeautifulSoup
        text = BeautifulSoup(html, "html.parser").get_text(separator="\n")
    except ImportError:
        text = re.sub(r"<[^>]+>", " ", html)
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n{2,}", "\n", text).strip()
    return text or None


def slugify(name):
    if not name:
        return None
    s = name.lower()
    s = re.sub(r"[^a-z0-9]+", "-", s)
    return s.strip("-") or None


def to_float(val):
    if val is None or (isinstance(val, float) and pd.isna(val)):
        return None
    try:
        return float(val)
    except (TypeError, ValueError):
        return None


def to_int(val, default=0):
    if val is None or (isinstance(val, float) and pd.isna(val)):
        return default
    try:
        return int(float(val))
    except (TypeError, ValueError):
        return default


def row_images(row, cols):
    """Build a product_images / variant_images style list from a row + column list."""
    imgs = []
    order = 0
    for c in cols:
        url = clean_text(row.get(c))
        if url:
            imgs.append({"image_url": url, "sort_order": order})
            order += 1
    return imgs


def split_combo(combo: str):
    """
    Customization point: turn a raw 'Variations Combo' string into
    [{"name": ..., "value": ...}, ...] pairs if you know your naming
    convention for a given category. Left as a single generic 'Variant'
    option by default -- see module docstring, point 3.
    """
    return [{"name": "Variant", "value": combo}]


def load_csv(path: Path) -> pd.DataFrame:
    return pd.read_csv(path, dtype=str, keep_default_na=True)


def prettify_attribute_filename(fname: str) -> str:
    """
    Best-effort human-readable category name derived from an
    'attribute-<slug>.csv' filename, e.g. 'attribute-beads.csv' -> 'Beads'.
    Checks CATEGORY_DISPLAY_NAMES first. Acronym-run filenames like
    'DIYaccessoriesandothers' (no capital at the start of each word) can't
    be perfectly reversed automatically -- add an override in
    CATEGORY_DISPLAY_NAMES for those instead of relying on this guess.
    """
    if fname in CATEGORY_DISPLAY_NAMES:
        return CATEGORY_DISPLAY_NAMES[fname]
    stem = re.sub(r"^attribute-", "", fname, flags=re.IGNORECASE)
    stem = re.sub(r"\.csv$", "", stem, flags=re.IGNORECASE)
    stem = re.sub(r"([A-Z]+)([A-Z][a-z])", r"\1 \2", stem)  # ABCDef -> ABC Def
    stem = re.sub(r"([a-z0-9])([A-Z])", r"\1 \2", stem)      # abcDef -> abc Def
    return stem.replace("-", " ").replace("_", " ").strip().title()


def discover_attribute_files(input_dir: Path) -> dict:
    """
    Return {csv_filename: category_display_name} for every 'attribute-*.csv'
    file found in input_dir, skipping any whose name contains '_hide'
    (mirrors the Daraz template's hidden reference sheets).
    """
    found = {}
    for fpath in sorted(input_dir.glob("attribute-*.csv")):
        if "_hide" in fpath.name.lower():
            continue
        found[fpath.name] = prettify_attribute_filename(fpath.name)
    return found


# ---------------------------------------------------------------------------
# Core conversion
# ---------------------------------------------------------------------------

def build_products(input_dir: Path) -> dict:
    basic = load_csv(input_dir / "basic.csv")
    freight = load_csv(input_dir / "freight.csv")
    pricestock = load_csv(input_dir / "pricestock.csv")
    skuimg = load_csv(input_dir / "skuimg.csv")

    basic["Product ID"] = basic["Product ID"].astype(str).str.strip()
    freight["Product ID"] = freight["Product ID"].astype(str).str.strip()
    pricestock["Product ID"] = pricestock["Product ID"].astype(str).str.strip()
    skuimg["Product ID"] = skuimg["Product ID"].astype(str).str.strip()

    freight_r = freight.rename(columns={"Product ID": "product_id"})
    pricestock_r = pricestock.rename(columns={"Product ID": "product_id"})
    skuimg_r = skuimg.rename(columns={"Product ID": "product_id"})

    freight_cols = ["product_id", "SellerSKU", "*Package Weight (kg)",
                    "*Package Length (cm)", "*Package Width (cm)",
                    "*Package Height (cm)"]
    freight_cols = [c for c in freight_cols if c in freight_r.columns]

    skuimg_img_cols = [c for c in skuimg_r.columns if c.startswith("Images")]
    skuimg_cols = ["product_id", "SellerSKU"] + skuimg_img_cols
    skuimg_cols = [c for c in skuimg_cols if c in skuimg_r.columns]

    sku_level = pricestock_r.merge(
        freight_r[freight_cols], on=["product_id", "SellerSKU"], how="left"
    ).merge(
        skuimg_r[skuimg_cols], on=["product_id", "SellerSKU"], how="left"
    )

    # ---- category + attribute (tags/highlights) lookup ----
    category_for_id = {}
    attribute_data = {}
    for fname, cat_name in discover_attribute_files(input_dir).items():
        fpath = input_dir / fname
        df = load_csv(fpath)
        if "Product ID" not in df.columns:
            continue
        df["Product ID"] = df["Product ID"].astype(str).str.strip()
        for _, r in df.iterrows():
            pid = r["Product ID"]
            category_for_id.setdefault(pid, cat_name)
            attrs = attribute_data.setdefault(pid, {})
            for col in df.columns:
                if col in ("Product ID", "*Product Name(English)"):
                    continue
                val = clean_text(r.get(col))
                if val:
                    for piece in val.split(","):
                        piece = piece.strip()
                        if piece:
                            attrs.setdefault(col, set()).add(piece)

    basic_img_cols = [
        c for c in basic.columns
        if c.startswith("*Product Images") or c.startswith("Product Images")
        or c == "White Background Image"
    ]

    categories: dict[str, list] = {}
    skipped_no_sku_data = []

    for _, prow in basic.iterrows():
        pid = prow["Product ID"]
        name = clean_text(prow.get("*Product Name(English)"))
        if not name:
            continue

        variants_df = sku_level[sku_level["product_id"] == pid]
        is_multi_variant = len(variants_df) > 1

        product_description = strip_html(clean_text(prow.get("Main Description")))
        product_images = row_images(prow, basic_img_cols)

        cat_name = category_for_id.get(pid, "Uncategorized")
        attrs = attribute_data.get(pid, {})
        tags = sorted({v for vals in attrs.values() for v in vals})
        highlights = "\n".join(
            f"{k}: {', '.join(sorted(v))}" for k, v in attrs.items()
        ) or None

        product = {
            "daraz_id": to_int(pid, None),
            "name": name,
            "slug": slugify(name),
            "product_description": product_description,
            "highlights": highlights,
            "weight_unit": "kg",
            "dimension_unit": "cm",
            "dimensions_at_variant_level": is_multi_variant,
            "is_featured": False,
            "is_new": False,
            "tags": [],
            "product_images": product_images,
            "product_options": [],
            "product_variants": [],
        }

        if is_multi_variant:
            product.update({
                "price": 0, "special_price": None, "weight": None,
                "length": None, "width": None, "height": None,
                "stock": 0, "sku": None,
            })

            combos = []
            for _, vrow in variants_df.iterrows():
                combo = clean_text(vrow.get("Variations Combo")) or clean_text(vrow.get("SellerSKU"))
                combos.append(combo)
            distinct_combos = sorted({c for c in combos if c})
            has_variant_images = any(
                row_images(vrow, skuimg_img_cols) for _, vrow in variants_df.iterrows()
            )

            product["product_options"] = [{
                "name": "Variant",
                "has_images": has_variant_images,
                "product_option_values": [{"value": v} for v in distinct_combos],
            }]

            for _, vrow in variants_df.iterrows():
                combo = clean_text(vrow.get("Variations Combo")) or clean_text(vrow.get("SellerSKU"))
                status = (clean_text(vrow.get("status")) or "").lower()
                qty = to_int(vrow.get("*Quantity"))
                variant = {
                    "price": to_float(vrow.get("*Price")) or 0,
                    "special_price": to_float(vrow.get("SpecialPrice")),
                    "weight": to_float(vrow.get("*Package Weight (kg)")),
                    "length": to_float(vrow.get("*Package Length (cm)")),
                    "width": to_float(vrow.get("*Package Width (cm)")),
                    "height": to_float(vrow.get("*Package Height (cm)")),
                    "stock": qty,
                    "sku": clean_text(vrow.get("SellerSKU")),
                    "availability": (status == "active") and qty > 0,
                    "weight_unit": "kg",
                    "dimension_unit": "cm",
                    "variant_options": split_combo(combo) if combo else [],
                    "variant_images": row_images(vrow, skuimg_img_cols),
                }
                product["product_variants"].append(variant)

        else:
            if len(variants_df) == 1:
                vrow = variants_df.iloc[0]
                status = (clean_text(vrow.get("status")) or "").lower()
                product.update({
                    "price": to_float(vrow.get("*Price")) or 0,
                    "special_price": to_float(vrow.get("SpecialPrice")),
                    "weight": to_float(vrow.get("*Package Weight (kg)")),
                    "length": to_float(vrow.get("*Package Length (cm)")),
                    "width": to_float(vrow.get("*Package Width (cm)")),
                    "height": to_float(vrow.get("*Package Height (cm)")),
                    "stock": to_int(vrow.get("*Quantity")),
                    "sku": clean_text(vrow.get("SellerSKU")),
                })
            else:
                # product exists in basic.csv but has no matching row in
                # pricestock/freight/skuimg -- flag it, fill zeros so the
                # JSON is still valid.
                skipped_no_sku_data.append(pid)
                product.update({
                    "price": 0, "special_price": None, "weight": None,
                    "length": None, "width": None, "height": None,
                    "stock": 0, "sku": None,
                })

        categories.setdefault(cat_name, []).append(product)

    result = {"categories": []}
    for i, (cat_name, products) in enumerate(categories.items()):
        result["categories"].append({
            "name": cat_name,
            "slug": slugify(cat_name),
            "description": None,
            "image_url": None,
            "parent_id": None,
            "sort_order": i,
            "products": products,
        })

    if skipped_no_sku_data:
        print(
            f"[warn] {len(skipped_no_sku_data)} product(s) had no matching "
            f"pricestock/freight row and were given zeroed price/stock: "
            f"{', '.join(skipped_no_sku_data[:10])}"
            + (" ..." if len(skipped_no_sku_data) > 10 else ""),
            file=sys.stderr,
        )

    return result


def main():
    parser = argparse.ArgumentParser(
        description="Convert Daraz export CSVs into Supabase-schema JSON."
    )
    parser.add_argument("--input-dir", required=True, type=Path,
                         help="Folder containing the Daraz export CSVs")
    parser.add_argument("--output", default="products.json", type=Path,
                         help="Output JSON path (default: ./products.json)")
    args = parser.parse_args()

    missing = [f for f in REQUIRED_FILES if not (args.input_dir / f).exists()]
    if missing:
        sys.exit(f"Missing required file(s) in {args.input_dir}: {', '.join(missing)}")

    data = build_products(args.input_dir)
    args.output.write_text(json.dumps(data, indent=2, ensure_ascii=False))

    total_products = sum(len(c["products"]) for c in data["categories"])
    total_variants = sum(
        len(p["product_variants"]) for c in data["categories"] for p in c["products"]
    )
    print(
        f"Wrote {total_products} products ({total_variants} variants) "
        f"across {len(data['categories'])} categories to {args.output}"
    )


if __name__ == "__main__":
    main()
