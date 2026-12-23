import { ImageResponse } from "next/og";

export const alt = "Ladies Charm — Jewelry & Craft Store";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "64px 76px",
          background:
            "linear-gradient(135deg, #FAF9F7 0%, #F6ECEF 55%, #F2F0EC 100%)",
          color: "#141214",
          fontFamily: "Georgia, serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "12px",
              fontSize: "20px",
              letterSpacing: "0.24em",
              textTransform: "uppercase",
              color: "#6E1D3B",
              fontFamily: "sans-serif",
              fontWeight: 600,
            }}
          >
            <span>Ladies Charm Pakistan</span>
          </div>
          <div
            style={{
              display: "flex",
              padding: "10px 22px",
              borderRadius: "9999px",
              background: "#6E1D3B",
              color: "#FAF9F7",
              fontSize: "18px",
              fontFamily: "sans-serif",
              fontWeight: 600,
            }}
          >
            Cash on Delivery Nationwide
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              display: "flex",
              fontSize: "84px",
              lineHeight: 1.05,
              fontWeight: 700,
              letterSpacing: "-0.02em",
            }}
          >
            <span>Ladies</span>
            <span style={{ color: "#9F2B56", marginLeft: "20px" }}>Charm</span>
          </div>
          <div
            style={{
              display: "flex",
              fontSize: "30px",
              lineHeight: 1.4,
              color: "#575156",
              fontFamily: "sans-serif",
              maxWidth: "880px",
            }}
          >
            Handcrafted Jewelry, Glass &amp; Marble Beads, Findings, and Custom Bracelets.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "2px solid #E6E2DC",
            paddingTop: "28px",
            fontSize: "20px",
            fontFamily: "sans-serif",
            color: "#665F63",
          }}
        >
          <span>Beads · Necklaces · Earrings · Bangles · Jewelry Findings</span>
          <span style={{ color: "#6E1D3B", fontWeight: 600 }}>ladiescharm.com</span>
        </div>
      </div>
    ),
    size
  );
}
