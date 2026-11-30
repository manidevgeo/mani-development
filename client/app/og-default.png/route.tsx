import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";

/**
 * The default link-preview image (1200×630): the official gold stacked logo on brand black with the
 * brand book's construction lines and slogan, like the brand book's closing page. Used when a page
 * has no image of its own and the admin set no default (lib/seo/metadata.ts). Rendered once at build.
 *
 * The logo is the client's PNG, unchanged: the artwork box inside its 1400×1400 canvas is shown by
 * clipping, exactly as components/brand/Logo.tsx does.
 */
const LOGO_BOX = { x: 354, y: 212, w: 696, h: 894 }; // public/brand/logo-en-gold.png
const LOGO_H = 330;

const LINES =
  "data:image/svg+xml," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630" preserveAspectRatio="none"><g fill="none" stroke-width="1"><path stroke="#b5975b" stroke-opacity=".6" d="M1000 0 1200 630M1057 0 1200 480"/><path stroke="#f2f1ec" stroke-opacity=".14" d="M480 630 1200 110M575 630 1200 236M0 505 770 520M866 0 1200 410M620 0V630"/></g></svg>`,
  );

export async function GET() {
  const png = await readFile(path.join(process.cwd(), "public/brand/logo-en-gold.png"));
  const logo = `data:image/png;base64,${png.toString("base64")}`;
  const k = LOGO_H / LOGO_BOX.h;

  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", backgroundColor: "#010101", position: "relative" }}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={LINES} width={1200} height={630} alt="" style={{ position: "absolute", left: 0, top: 0 }} />
        <div style={{ display: "flex", alignItems: "center", gap: 72, padding: "0 96px", width: "100%" }}>
          <div style={{ display: "flex", position: "relative", overflow: "hidden", width: LOGO_BOX.w * k, height: LOGO_H }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={logo}
              alt=""
              width={1400 * k}
              height={1400 * k}
              style={{ position: "absolute", left: -LOGO_BOX.x * k, top: -LOGO_BOX.y * k }}
            />
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
            <div style={{ display: "flex", width: 96, height: 1, backgroundColor: "#b5975b" }} />
            <div style={{ display: "flex", color: "#b5975b", fontSize: 64, fontWeight: 700, letterSpacing: 6 }}>BUILT TO LAST</div>
            <div style={{ display: "flex", color: "#9a9993", fontSize: 28 }}>manidevelopment.ge</div>
          </div>
        </div>
      </div>
    ),
    { width: 1200, height: 630 },
  );
}
