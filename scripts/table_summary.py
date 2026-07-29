# /// script
# requires-python = ">=3.13"
# dependencies = [
#     "pandas>=3.0.3",
# ]
# ///
import glob
import os

import pandas as pd


MAX_CELL_LENGTH = 30
PREVIEW_ROWS = 10
MAX_UNIQUE = 10


def truncate(value):
    if pd.isna(value):
        return ""
    value = str(value)
    return value[:MAX_CELL_LENGTH] + "..." if len(value) > MAX_CELL_LENGTH else value


def summarize_csv(csv_path):
    print("\n" + "=" * 100)
    print(f"FILE: {os.path.basename(csv_path)}")
    print("=" * 100)

    df = pd.read_csv(csv_path)

    # Row count
    print(f"\nRows: {len(df):,}")

    # Columns
    print(f"\nColumns ({len(df.columns)}):")
    print(", ".join(df.columns))

    # Preview
    print(f"\nFirst {min(PREVIEW_ROWS, len(df))} rows:")
    preview = df.head(PREVIEW_ROWS).copy()
    preview = preview.map(truncate)
    print(preview.to_string(index=False))

    # Unique values
    print("\nUnique values:")
    for col in df.columns:
        uniques = df[col].dropna().unique()
        total = len(uniques)

        shown = [truncate(v) for v in uniques[:MAX_UNIQUE]]

        print(f"\n- {col} ({total} unique)")
        for value in shown:
            print(f"    {value}")

        if total > MAX_UNIQUE:
            print(f"    ... ({total - MAX_UNIQUE} more)")


if __name__ == "__main__":
    # Examples:
    # "*.csv"           -> all CSVs in current folder
    # "data/*.csv"      -> all CSVs in data/
    # "exports/*.csv"   -> all CSVs in exports/
    # "products.csv"    -> one file

    pattern = "*.csv"

    files = sorted(glob.glob(pattern))

    if not files:
        print(f"No CSV files found matching '{pattern}'")
    else:
        print(f"Found {len(files)} CSV file(s).\n")
        for file in files:
            summarize_csv(file)