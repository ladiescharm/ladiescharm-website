import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const ROOT = process.cwd();
const GLOBALS_CSS_PATH = path.join(ROOT, "src/app/globals.css");
const LOGO_COMPONENT_PATH = path.join(ROOT, "src/components/svg/LadiesCharmLogo.tsx");

// Inside viewBox="0 0 150 150", x = 78.8 aligns the mark horizontally
// with the original logo placement (slightly left-shifted from visual center).
const MARK_VIEWBOX_SIZE = 150;
const MARK_CENTER_X = 78.8;
const MARK_CENTER_Y = 75.0;

/**
 * Extracts and resolves CSS custom properties from the `:root` block in globals.css.
 */
function readRootTokens(cssPath) {
  const css = fs.readFileSync(cssPath, "utf8");
  const rootMatch = css.match(/:root\s*\{([\s\S]*?)\n\}/);
  if (!rootMatch) {
    throw new Error(`Could not find :root block in ${cssPath}`);
  }

  const rawTokens = new Map();
  const declRegex = /^\s*(--[\w-]+)\s*:\s*([^;]+);/gm;
  for (const match of rootMatch[1].matchAll(declRegex)) {
    rawTokens.set(match[1], match[2].trim());
  }

  const resolveValue = (name, seen = new Set()) => {
    if (seen.has(name)) {
      throw new Error(`Circular CSS variable reference for ${name}`);
    }
    const raw = rawTokens.get(name);
    if (!raw) return undefined;

    seen.add(name);
    return raw.replace(/var\(\s*(--[\w-]+)\s*\)/g, (_, refName) => {
      const resolved = resolveValue(refName, new Set(seen));
      if (!resolved) {
        throw new Error(`Unresolved CSS variable reference: ${refName}`);
      }
      return resolved;
    });
  };

  const resolved = new Map();
  for (const key of rawTokens.keys()) {
    resolved.set(key, resolveValue(key));
  }
  return resolved;
}

/**
 * Extracts the `<path d="...">` data from LadiesCharmLogo.tsx.
 */
function readLogoPath(componentPath) {
  const source = fs.readFileSync(componentPath, "utf8");
  const match = source.match(/<path[^>]*\bd="([^"]+)"/);
  if (!match) {
    throw new Error(`Could not find <path d="..."> in ${componentPath}`);
  }
  return match[1];
}

function buildCenteredMark(pathData, canvas, fillRatio, markColor) {
  const scale = (canvas * fillRatio) / MARK_VIEWBOX_SIZE;
  const tx = canvas / 2 - MARK_CENTER_X * scale;
  const ty = canvas / 2 - MARK_CENTER_Y * scale;
  return `<g transform="translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${scale.toFixed(5)})"><path d="${pathData}" fill="${markColor}"/></g>`;
}

function buildGradientDefs(primary, primaryStrong) {
  return `<defs><linearGradient id="lc-grad" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${primary}"/><stop offset="100%" stop-color="${primaryStrong}"/></linearGradient></defs>`;
}

function circleBadgeSvg(canvas, fillRatio, { pathData, primary, primaryStrong, background }) {
  const r = canvas / 2;
  return [
    `<svg width="${canvas}" height="${canvas}" viewBox="0 0 ${canvas} ${canvas}" fill="none" xmlns="http://www.w3.org/2000/svg">`,
    buildGradientDefs(primary, primaryStrong),
    `<circle cx="${r}" cy="${r}" r="${r}" fill="url(#lc-grad)"/>`,
    buildCenteredMark(pathData, canvas, fillRatio, background),
    `</svg>`,
  ].join("");
}

function squareBadgeSvg(canvas, fillRatio, { pathData, primary, primaryStrong, background }) {
  return [
    `<svg width="${canvas}" height="${canvas}" viewBox="0 0 ${canvas} ${canvas}" fill="none" xmlns="http://www.w3.org/2000/svg">`,
    buildGradientDefs(primary, primaryStrong),
    `<rect width="${canvas}" height="${canvas}" fill="url(#lc-grad)"/>`,
    buildCenteredMark(pathData, canvas, fillRatio, background),
    `</svg>`,
  ].join("");
}

function transparentMarkSvg(canvas, fillRatio, color, pathData) {
  return [
    `<svg width="${canvas}" height="${canvas}" viewBox="0 0 ${canvas} ${canvas}" fill="none" xmlns="http://www.w3.org/2000/svg">`,
    buildCenteredMark(pathData, canvas, fillRatio, color),
    `</svg>`,
  ].join("");
}

function rasterizeSvg(svg, size, rawPngPath) {
  execFileSync("rsvg-convert", ["-w", String(size), "-h", String(size), "-o", rawPngPath], {
    input: svg,
  });
}

function renderOptimizedPng(svg, size, outPath, tmpDir, name) {
  const rawPngPath = path.join(tmpDir, `${name}.raw.png`);
  rasterizeSvg(svg, size, rawPngPath);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  execFileSync("magick", [rawPngPath, "-strip", "-define", "png:compression-level=9", outPath]);
  return outPath;
}

function main() {
  const tokens = readRootTokens(GLOBALS_CSS_PATH);
  const primary = tokens.get("--primary");
  const primaryStrong = tokens.get("--primary-strong");
  const background = tokens.get("--background");

  if (!primary || !primaryStrong || !background) {
    throw new Error(
      `Missing required theme tokens in ${GLOBALS_CSS_PATH}: --primary=${primary}, --primary-strong=${primaryStrong}, --background=${background}`
    );
  }

  const pathData = readLogoPath(LOGO_COMPONENT_PATH);
  const theme = { pathData, primary, primaryStrong, background };
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "lc-brand-"));
  const written = [];

  try {
    // Logo PNGs
    written.push(
      renderOptimizedPng(
        circleBadgeSvg(1080, 0.67, theme),
        1080,
        path.join(ROOT, "public/logo.png"),
        tmpDir,
        "logo"
      )
    );
    written.push(
      renderOptimizedPng(
        squareBadgeSvg(1080, 0.67, theme),
        1080,
        path.join(ROOT, "public/logo-square.png"),
        tmpDir,
        "logo-square"
      )
    );
    written.push(
      renderOptimizedPng(
        transparentMarkSvg(1080, 0.67, primaryStrong, pathData),
        1080,
        path.join(ROOT, "public/logo-light-transparent.png"),
        tmpDir,
        "logo-light-transparent"
      )
    );
    written.push(
      renderOptimizedPng(
        transparentMarkSvg(1080, 0.67, background, pathData),
        1080,
        path.join(ROOT, "public/logo-dark-transparent.png"),
        tmpDir,
        "logo-dark-transparent"
      )
    );
    written.push(
      renderOptimizedPng(
        transparentMarkSvg(64, 0.75, primaryStrong, pathData),
        64,
        path.join(ROOT, "public/logo-transparent-64.png"),
        tmpDir,
        "logo-transparent-64"
      )
    );

    // App Router favicons & Apple touch icon
    const iconSvg = circleBadgeSvg(512, 0.72, theme);
    const iconSvgPath = path.join(ROOT, "src/app/icon.svg");
    fs.writeFileSync(iconSvgPath, `${iconSvg}\n`, "utf8");
    written.push(iconSvgPath);

    const icoSizes = [16, 32, 48];
    const icoPngs = icoSizes.map((size) => {
      const p = path.join(tmpDir, `favicon-${size}.png`);
      rasterizeSvg(iconSvg, size, p);
      return p;
    });
    const faviconIcoPath = path.join(ROOT, "src/app/favicon.ico");
    execFileSync("magick", [...icoPngs, faviconIcoPath]);
    written.push(faviconIcoPath);

    written.push(
      renderOptimizedPng(
        squareBadgeSvg(180, 0.68, theme),
        180,
        path.join(ROOT, "src/app/apple-icon.png"),
        tmpDir,
        "apple-icon"
      )
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }

  console.log(
    `Theme tokens -> --primary: ${primary}, --primary-strong: ${primaryStrong}, --background: ${background}`
  );
  for (const filePath of written) {
    const rel = path.relative(ROOT, filePath);
    const size = fs.statSync(filePath).size;
    console.log(`  generated ${rel} (${size} bytes)`);
  }
}

main();
