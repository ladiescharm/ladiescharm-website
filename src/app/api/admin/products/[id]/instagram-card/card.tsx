// Brand colors — Modern Editorial Rose & Obsidian
export const ROSE = "#9F2B56";
export const BLUSH = "#F6ECEF";
export const CHAMPAGNE = "#F2F0EC";
export const IVORY = "#FAF9F7";
export const CHARCOAL = "#141214";
// Antique-gold accent, used sparingly for the charm-chain divider — a nod
// to the brand name (a chain of small charms with one pendant at centre).
export const GOLD = "#C5A059";
// Deep velvet wine for the QR modules — darker than ROSE so it stays
// scannable, still unmistakably on-brand.
export const VELVET = "#6E1D3B";

// Light (white/cream) transparent wordmark — always placed on a solid ROSE
// chip below so it actually shows up against light photos/backgrounds.
const LOGO_URL = "https://ladiescharm.com/logo-light-transparent.png";

export interface InstagramCardProps {
  imageUrl: string | null;
  qrDataUrl: string;
  productName: string;
  variantLines: string[];
  variantSectionHeight: number;
  description: string;
  serif: string;
  sansSemi: string;
}

export function InstagramCard({
  imageUrl,
  qrDataUrl,
  productName,
  variantLines,
  variantSectionHeight,
  description,
  serif,
  sansSemi,
}: InstagramCardProps) {
  return (
    <div
      style={{
        position: "relative",
        width: 1080, height: 1440, display: "flex", flexDirection: "column", alignItems: "center",
        paddingTop: 22,
        background: `linear-gradient(165deg, ${BLUSH}, ${CHAMPAGNE} 55%, ${IVORY})`,
      }}
    >
      {/* decorative corner blobs — bookend the composition top-right / bottom-left */}
      <div
        style={{
          position: "absolute", right: -100, top: -120, width: 420, height: 420, borderRadius: 9999,
          background: "rgba(159,43,86,0.12)",
        }}
      />
      <div
        style={{
          position: "absolute", left: -120, bottom: -140, width: 380, height: 380, borderRadius: 9999,
          background: "rgba(201,169,97,0.12)",
        }}
      />

      {/* photo with the product QR code centered on it */}
      <div
        style={{
          position: "relative", display: "flex", width: 1032, height: 504, borderRadius: 44,
        }}
      >
        {imageUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={imageUrl}
            style={{ width: 1032, height: 504, objectFit: "cover", borderRadius: 44 }}
            alt=""
          />
        ) : (
          <div
            style={{
              width: 1032, height: 504, display: "flex", alignItems: "center", justifyContent: "center",
              borderRadius: 44,
              background: `linear-gradient(135deg, ${ROSE}, ${CHARCOAL})`,
            }}
          >
            <div style={{ color: IVORY, fontSize: 88, fontFamily: serif, fontStyle: "italic" }}>Ladies Charm</div>
          </div>
        )}
        {/* QR code, centered on the photo */}
        <div
          style={{
            position: "absolute", bottom: -144, left: "50%", transform: "translateX(-50%)",
            width: 288, height: 288,
            display: "flex", alignItems: "center", justifyContent: "center",
            backgroundColor: IVORY, borderRadius: 40, padding: 20,
            boxShadow: "0 24px 48px rgba(20,18,20,0.20)",
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={qrDataUrl} style={{ width: 248, height: 248 }} alt="QR" />
        </div>
      </div>

      {/* text block below the photo */}
      <div
        style={{
          display: "flex", flexDirection: "column", alignItems: "center",
          marginTop: 226, paddingLeft: 64, paddingRight: 64,
        }}
      >
        {/* brand lockup — logo mark sits directly above the "LADIES CHARM" wordmark, on a
            solid rose badge so the light/white logo reads clearly */}

        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={LOGO_URL} style={{ width: 130, height: 130, objectFit: "contain" }} alt="" />
        <div style={{ fontSize: 24, letterSpacing: 8, fontWeight: 700, color: ROSE, fontFamily: sansSemi, marginTop: 10 }}>
          LADIES CHARM
        </div>
        <div
          style={{
            fontSize: 44, lineHeight: 1.27, textAlign: "center", color: CHARCOAL,
            fontFamily: serif, fontWeight: 700, marginTop: 18,
            fontVariantNumeric: "lining-nums",
            maxWidth: 920, maxHeight: 112, overflow: "hidden",
          }}
        >
          {productName}
        </div>
        {variantLines.length > 0 && (
          <div
            style={{
              display: "flex", flexDirection: "column", alignItems: "center", gap: 4,
              marginTop: 22, maxHeight: variantSectionHeight, overflow: "hidden",
            }}
          >
            {variantLines.map((line) => (
              <div key={line} style={{ fontSize: 26, fontWeight: 500, color: "rgba(20,18,20,0.72)", fontFamily: sansSemi, textAlign: "center" }}>
                {line}
              </div>
            ))}
          </div>
        )}
        {variantLines.length > 0 && (
          <div style={{ width: 72, height: 3, borderRadius: 2, backgroundColor: ROSE, marginTop: 24 }} />
        )}
        {description && (
          <div
            style={{
              fontSize: 26, lineHeight: 1.5, textAlign: "center", color: CHARCOAL,
              fontFamily: sansSemi, fontWeight: 500,
              marginTop: 20, maxWidth: 900, maxHeight: 117, overflow: "hidden",
            }}
          >
            {description}
          </div>
        )}
        {/* charm-chain divider — signature element: a little bracelet of
            beads with one solid pendant charm at the centre */}
        <div style={{ display: "flex", flexDirection: "row", alignItems: "center", gap: 12, marginTop: 24 }}>
          {[10, 14, 18, 22, 18, 14, 10].map((size, i) => (
            <div
              key={i}
              style={{
                width: size, height: size, borderRadius: 9999,
                backgroundColor: i === 3 ? ROSE : "transparent",
                border: `2.5px solid ${i === 3 ? ROSE : GOLD}`,
              }}
            />
          ))}
        </div>
        <div style={{ fontSize: 20, marginTop: 22, color: "rgba(20,18,20,0.72)", fontFamily: sansSemi, fontWeight: 500 }}>
          Scan to shop · ladiescharm.com
        </div>
      </div>
    </div>
  );
}