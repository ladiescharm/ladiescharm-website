// Bisect: minimal tree — header/title/prices/pill/details only.
import { ImageResponse } from "next/og";

const W = 840;
const name = "Test Product Name";
const price = 400;
const special = 298 as number | null;
const stock = 12;

const png = await new ImageResponse(
  (
    <div
      style={{
        width: W,
        display: "flex",
        flexDirection: "column",
        backgroundColor: "#FFFBF7",
        padding: "28px 36px",
      }}
    >
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
        <div style={{ fontStyle: "italic", fontSize: 28, color: "#8B3A62" }}>Ladies Charm</div>
        <div style={{ backgroundColor: "#D4728C", color: "#fff", borderRadius: 999, padding: "6px 18px" }}>DARAZ DRAFT</div>
      </div>
      <div style={{ fontSize: 29, marginBottom: 8 }}>{name}</div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 14, marginBottom: 10 }}>
        <div style={{ fontSize: 34, fontWeight: 700, color: "#8B3A62" }}>Rs. {special ?? price}</div>
        {special != null && <div style={{ textDecoration: "line-through" }}>Rs. {price}</div>}
      </div>
      <div style={{ alignSelf: "flex-start", borderRadius: 999, padding: "5px 16px" }}>{stock} in stock</div>
      <div style={{ backgroundColor: "#f5ebe0", borderRadius: 10, padding: "10px 16px" }}>SKU TEST</div>
    </div>
  ),
  { width: W, height: 500 }
);

console.log("rendered", (await png.arrayBuffer()).byteLength);
