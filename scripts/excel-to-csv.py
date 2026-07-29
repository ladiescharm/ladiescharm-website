#!/usr/bin/env python3
# /// script
# requires-python = ">=3.13"
# dependencies = [
#     "openpyxl>=3.1",
# ]
# ///
"""
Convert Daraz seller-center Excel exports (scripts/excel/*.xlsx) into the
plain CSV files that scripts/schema/daraz_to_json.py expects
(scripts/schema/csv/*.csv), keeping only the columns daraz_to_json.py
actually reads.

FILES CONVERTED
---------------
basic*.xlsx       -> basic.csv
    sheet "template", header on row 1.
    Columns kept: Product ID, *Product Name(English), *Product Images1,
    Product Images2..8, White Background Image, Main Description,
    *Highlights

freight*.xlsx      -> freight.csv
    sheet "template", header on row 1.
    Columns kept: Product ID, *Product Name(English), SellerSKU,
    *Package Weight (kg), *Package Length (cm), *Package Width (cm),
    *Package Height (cm)

pricestock*.xlsx   -> pricestock.csv
    sheet "template", header on row 1.
    Columns kept: Product ID, *Product Name(English), status, SellerSKU,
    *Quantity, *Price, SpecialPrice, Variations Combo

skuimg*.xlsx        -> skuimg.csv
    sheet "template", header on row 1.
    Columns kept: Product ID, *Product Name(English), Images1..8, SellerSKU,
    Variations Combo
    NOTE: kept as "Product ID" (NOT renamed to "id") because
    daraz_to_json.py does skuimg["Product ID"] -- it needs that exact
    column name to join against basic/freight/pricestock.

attribute*.xlsx     -> attribute-<SheetName>.csv (one per leaf-category sheet)
    Every sheet in the attribute workbook EXCEPT:
      - sheets ending in "_hide" (Daraz's hidden reference/lookup sheets)
      - "INDEX" (table of contents sheet)
      - "ProcessResult" (Daraz's own import-log sheet)
      - "global_hide"
    Header is on ROW 2 (row 1 is a merged group label like "Basic
    Information" / "Product Attributes"), data starts row 3.
    ALL columns present in the sheet are kept (Product ID plus every
    attribute column) since daraz_to_json.py uses every non-Product-ID /
    non-name column for tags & highlights.

USAGE
-----
    python scripts/excel_to_csv.py
    python scripts/excel_to_csv.py --excel-dir scripts/excel --output-dir scripts/schema/csv

Then:
    python scripts/schema/daraz_to_json.py --input-dir scripts/schema/csv --output products.json
"""
import argparse
import csv
import sys
from pathlib import Path

from openpyxl import load_workbook

# ---------------------------------------------------------------------------
# Config: which columns to keep (and in what order) for each fixed export.
# ---------------------------------------------------------------------------

BASIC_COLUMNS = [
    "Product ID", "*Product Name(English)",
    "*Product Images1", "Product Images2", "Product Images3", "Product Images4",
    "Product Images5", "Product Images6", "Product Images7", "Product Images8",
    "White Background Image", "Main Description", "*Highlights",
]

FREIGHT_COLUMNS = [
    "Product ID", "*Product Name(English)", "SellerSKU",
    "*Package Weight (kg)", "*Package Length (cm)",
    "*Package Width (cm)", "*Package Height (cm)",
]

PRICESTOCK_COLUMNS = [
    "Product ID", "*Product Name(English)", "status", "SellerSKU",
    "*Quantity", "*Price", "SpecialPrice", "Variations Combo",
]

SKUIMG_SOURCE_COLUMNS = [
    "Product ID", "*Product Name(English)",
    "Images1", "Images2", "Images3", "Images4",
    "Images5", "Images6", "Images7", "Images8",
    "SellerSKU", "Variations Combo",
]
SKUIMG_RENAME = {}  # kept as "Product ID" -- see note above

# Sheets to skip entirely in the attribute workbook (besides *_hide ones).
ATTRIBUTE_SKIP_SHEETS = {"INDEX", "ProcessResult", "global_hide"}


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

def find_file(excel_dir: Path, prefix: str) -> Path:
    """Find the single xlsx file in excel_dir whose name starts with prefix
    (case-insensitive), ignoring Excel's ~$ lock files."""
    matches = sorted(
        f for f in excel_dir.glob(f"{prefix}*.xlsx")
        if not f.name.startswith("~$")
    )
    if not matches:
        sys.exit(f"[error] No '{prefix}*.xlsx' file found in {excel_dir}")
    if len(matches) > 1:
        print(f"[warn] Multiple '{prefix}*.xlsx' files found in {excel_dir}, "
              f"using the first: {matches[0].name}", file=sys.stderr)
    return matches[0]


def cell(val):
    """Normalize a cell value for CSV output: None -> ''."""
    if val is None:
        return ""
    return str(val)


def read_header_row(ws, header_row: int):
    """Return {column_name: 0-based column index} for the given row, skipping
    empty header cells."""
    header = {}
    row = next(ws.iter_rows(min_row=header_row, max_row=header_row, values_only=True))
    for idx, name in enumerate(row):
        if name is not None and str(name).strip() != "":
            # First occurrence wins if a name repeats.
            header.setdefault(str(name).strip(), idx)
    return header


def convert_simple_sheet(xlsx_path: Path, sheet_name: str, header_row: int,
                          wanted_columns: list, rename: dict, out_csv: Path):
    """Extract `wanted_columns` (in order) from `sheet_name`, starting data
    at header_row + 1, and write them to out_csv. Missing source columns are
    written as empty ('') for every row and a warning is printed."""
    # NOTE: read_only=True mis-parses the dimensions/rows on these Daraz
    # export files (they were exported without a proper <dimension> tag), so
    # a normal (non-read_only) load is used here for correctness.
    wb = load_workbook(xlsx_path, data_only=True, read_only=False)
    if sheet_name not in wb.sheetnames:
        sys.exit(f"[error] Sheet '{sheet_name}' not found in {xlsx_path.name} "
                  f"(available: {wb.sheetnames})")
    ws = wb[sheet_name]
    col_index = read_header_row(ws, header_row)

    missing = [c for c in wanted_columns if c not in col_index]
    if missing:
        print(f"[warn] {xlsx_path.name}: columns not found and will be blank: "
              f"{missing}", file=sys.stderr)

    out_header = [rename.get(c, c) for c in wanted_columns]

    out_csv.parent.mkdir(parents=True, exist_ok=True)
    with out_csv.open("w", newline="", encoding="utf-8") as fh:
        writer = csv.writer(fh)
        writer.writerow(out_header)
        n = 0
        for row in ws.iter_rows(min_row=header_row + 1, values_only=True):
            if row is None or all(v is None for v in row):
                continue
            out_row = []
            for c in wanted_columns:
                idx = col_index.get(c)
                out_row.append(cell(row[idx]) if idx is not None and idx < len(row) else "")
            writer.writerow(out_row)
            n += 1
    wb.close()
    print(f"  wrote {out_csv.relative_to(out_csv.parents[1])} ({n} rows)")


def convert_attribute_workbook(xlsx_path: Path, header_row: int, out_dir: Path):
    """Convert every leaf-category sheet in the attribute workbook into its
    own attribute-<SheetName>.csv, keeping ALL columns present in that
    sheet."""
    wb = load_workbook(xlsx_path, data_only=True, read_only=False)
    leaf_sheets = [
        s for s in wb.sheetnames
        if not s.endswith("_hide") and s not in ATTRIBUTE_SKIP_SHEETS
    ]
    print(f"[info] {xlsx_path.name}: {len(leaf_sheets)} leaf-category sheets "
          f"found, {len(wb.sheetnames) - len(leaf_sheets)} skipped (_hide / index / log)")

    out_dir.mkdir(parents=True, exist_ok=True)
    for sheet_name in leaf_sheets:
        ws = wb[sheet_name]
        col_index = read_header_row(ws, header_row)
        if "Product ID" not in col_index:
            print(f"[warn] Sheet '{sheet_name}' has no 'Product ID' column, skipping",
                  file=sys.stderr)
            continue
        # Preserve the sheet's own left-to-right column order.
        ordered_columns = [name for name, _ in
                            sorted(col_index.items(), key=lambda kv: kv[1])]

        out_csv = out_dir / f"attribute-{sheet_name}.csv"
        with out_csv.open("w", newline="", encoding="utf-8") as fh:
            writer = csv.writer(fh)
            writer.writerow(ordered_columns)
            n = 0
            for row in ws.iter_rows(min_row=header_row + 1, values_only=True):
                if row is None or all(v is None for v in row):
                    continue
                out_row = [cell(row[col_index[c]]) if col_index[c] < len(row) else ""
                           for c in ordered_columns]
                writer.writerow(out_row)
                n += 1
        print(f"  wrote {out_csv.name} ({n} rows)")
    wb.close()


# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

def main():
    parser = argparse.ArgumentParser(
        description="Convert Daraz Excel exports into daraz_to_json.py-ready CSVs."
    )
    script_dir = Path(__file__).resolve().parent
    parser.add_argument("--excel-dir", type=Path,
                         default=script_dir / "excel",
                         help="Folder containing the Daraz .xlsx exports "
                              "(default: scripts/excel)")
    parser.add_argument("--output-dir", type=Path,
                         default=script_dir / "schema" / "csv",
                         help="Folder to write the CSV files to "
                              "(default: scripts/schema/csv)")
    args = parser.parse_args()

    excel_dir: Path = args.excel_dir
    out_dir: Path = args.output_dir
    if not excel_dir.is_dir():
        sys.exit(f"[error] --excel-dir '{excel_dir}' does not exist")

    print(f"Reading Excel files from: {excel_dir}")
    print(f"Writing CSV files to:     {out_dir}\n")

    print("basic.csv:")
    convert_simple_sheet(
        find_file(excel_dir, "basic"), "template", header_row=1,
        wanted_columns=BASIC_COLUMNS, rename={}, out_csv=out_dir / "basic.csv",
    )

    print("freight.csv:")
    convert_simple_sheet(
        find_file(excel_dir, "freight"), "template", header_row=1,
        wanted_columns=FREIGHT_COLUMNS, rename={}, out_csv=out_dir / "freight.csv",
    )

    print("pricestock.csv:")
    convert_simple_sheet(
        find_file(excel_dir, "pricestock"), "template", header_row=1,
        wanted_columns=PRICESTOCK_COLUMNS, rename={}, out_csv=out_dir / "pricestock.csv",
    )

    print("skuimg.csv:")
    convert_simple_sheet(
        find_file(excel_dir, "skuimg"), "template", header_row=1,
        wanted_columns=SKUIMG_SOURCE_COLUMNS, rename=SKUIMG_RENAME,
        out_csv=out_dir / "skuimg.csv",
    )

    print("attribute-*.csv:")
    convert_attribute_workbook(
        find_file(excel_dir, "attribute"), header_row=2, out_dir=out_dir,
    )

    print("\nDone. Next step:")
    print(f"  python scripts/schema/daraz_to_json.py --input-dir {out_dir} --output products.json")


if __name__ == "__main__":
    main()
