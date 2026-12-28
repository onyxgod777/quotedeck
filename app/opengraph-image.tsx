import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";

export const alt = "QuoteDeck — quotes and invoices for service businesses";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Share preview image for links to quotedeck.co (social posts, chats, email). */
export default async function OpengraphImage() {
  const icon = await readFile(join(process.cwd(), "app/icon.svg"));
  const iconSrc = `data:image/svg+xml;base64,${icon.toString("base64")}`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: "#14213d",
          padding: "72px 80px",
          fontFamily: "sans-serif",
          color: "#ffffff",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
          <img src={iconSrc} width={84} height={84} alt="" />
          <span style={{ fontSize: 46, fontWeight: 700, letterSpacing: -1 }}>
            QuoteDeck
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
          <span
            style={{
              fontSize: 25,
              letterSpacing: 2,
              textTransform: "uppercase",
              color: "#f6a26b",
            }}
          >
            Quotes and invoices for service businesses
          </span>
          <span
            style={{
              fontSize: 66,
              fontWeight: 700,
              lineHeight: 1.1,
              letterSpacing: -2,
            }}
          >
            Send the quote. Turn it into an invoice. Get paid.
          </span>
        </div>

        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            fontSize: 27,
            color: "#cbd5e1",
          }}
        >
          <span>Clients, quotes, invoices and online payments in one place.</span>
          <span style={{ color: "#ffffff", fontWeight: 700 }}>
            quotedeck.co
          </span>
        </div>
      </div>
    ),
    { ...size }
  );
}
