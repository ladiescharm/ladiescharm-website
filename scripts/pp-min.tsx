// Bisect: minimal tree — header/title/prices/pill/details only.
import { ImageResponse } from "next/og";
import { writeFileSync } from "node:fs";

const W = 840;
const name = "Test Product Name";
const price = 400;
const special = 298 as number | null;
const stock = 12;

async function main() {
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
        <div style={{ alignSelf: "flex-start", borderRadius: 999, padding: "5px 16px" }}>{`${stock} in stock`}</div>
        <div style={{ backgroundColor: "#f5ebe0", borderRadius: 10, padding: "10px 16px" }}>SKU TEST</div>
      </div>
    ),
    { width: W, height: 500 }
  );

  writeFileSync("email-previews/pp-min.png", Buffer.from(await png.arrayBuffer()));
  console.log("rendered ok");
}

main();
