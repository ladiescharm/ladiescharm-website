export type BoostPattern = "uniform" | "head" | "underdog" | "pure";

export type BoostParams = {
  minBase: number;
  maxBase: number;
  multiplier: number;
  pattern: BoostPattern;
  seed?: number;
};

export const DEFAULT_BOOST_PARAMS: BoostParams = {
  minBase: 15,
  maxBase: 100,
  multiplier: 1.25,
  pattern: "uniform",
  seed: undefined,
};

export const BOOST_PATTERNS: { value: BoostPattern; label: string; hint: string }[] = [
  { value: "uniform", label: "Uniform", hint: "Random base + multiplier × real sales" },
  { value: "head", label: "Head", hint: "Base scales up with real-sales rank — top sellers get more" },
  { value: "underdog", label: "Underdog", hint: "Base scales down with real-sales rank — low sellers get more" },
  { value: "pure", label: "Pure Random", hint: "Random base only, ignores real sales" },
];

/** Deterministic PRNG (mulberry32). Same seed → same sequence. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export type BoostValidationError =
  | "minBase"
  | "maxBase"
  | "multiplier"
  | "pattern"
  | "seed";

export function validateBoostParams(params: BoostParams): BoostValidationError | null {
  if (!Number.isFinite(params.minBase) || params.minBase < 0) return "minBase";
  if (!Number.isFinite(params.maxBase) || params.maxBase < params.minBase) return "maxBase";
  if (!Number.isFinite(params.multiplier) || params.multiplier < 0) return "multiplier";
  if (!BOOST_PATTERNS.some((p) => p.value === params.pattern)) return "pattern";
  if (params.seed !== undefined && (!Number.isFinite(params.seed) || params.seed < 0)) return "seed";
  return null;
}

/** Percentile rank (0 = lowest of `sorted`, 1 = highest). Ties share the first position. */
export function rankPercentile(value: number, sorted: number[]): number {
  if (sorted.length <= 1) return 0;
  let lo = 0;
  let hi = sorted.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (sorted[mid] < value) lo = mid + 1;
    else hi = mid;
  }
  return lo / (sorted.length - 1);
}

/**
 * Boost formula: `physical_sales_count`. `rank01` is the product's percentile rank
 * of real sales (0 = lowest, 1 = highest), used only by head/underdog.
 * Returns a clamped integer ≥ 0.
 */
export function computeBoost({
  realSales,
  rank01,
  params,
  random,
}: {
  realSales: number;
  rank01: number;
  params: BoostParams;
  random: () => number;
}): number {
  const span = params.maxBase - params.minBase;
  const base = params.minBase + random() * span;
  let value: number;
  switch (params.pattern) {
    case "pure":
      value = base;
      break;
    case "head":
      value = base * (0.6 + 1.4 * rank01) + params.multiplier * realSales;
      break;
    case "underdog":
      value = base * (1.6 - 1.0 * rank01) + params.multiplier * realSales;
      break;
    default:
      value = base + params.multiplier * realSales;
      break;
  }
  return Math.max(0, Math.round(value));
}

/** Human-readable formula readout for the dialog. */
export function boostFormulaHint(params: BoostParams): string {
  const base = `${params.minBase}–${params.maxBase}`;
  switch (params.pattern) {
    case "pure":
      return `physical ≈ random ${base}`;
    case "head":
      return `physical ≈ base(${base}, × rank up to 2×) + ${params.multiplier}× real`;
    case "underdog":
      return `physical ≈ base(${base}, × rank down to 0.6×) + ${params.multiplier}× real`;
    default:
      return `physical ≈ random ${base} + ${params.multiplier}× real sales`;
  }
}