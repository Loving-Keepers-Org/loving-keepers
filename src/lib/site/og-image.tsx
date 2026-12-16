import { readFile } from "node:fs/promises"
import path from "node:path"
import { ImageResponse } from "next/og"

// Social preview images (1200 x 630) for the public pages, drawn in the brand: mist background, ink
// heading in Nunito, the "Held" mark, and the cupped curve under the title as the one teal highlight.
export const OG_SIZE = { width: 1200, height: 630 }
export const OG_CONTENT_TYPE = "image/png"

const FONTS = path.join(process.cwd(), "src/assets/fonts")

export async function ogImage({ title, line }: { title: string; line: string }) {
  const [heading, body] = await Promise.all([
    readFile(path.join(FONTS, "nunito-latin-800-normal.woff")),
    readFile(path.join(FONTS, "nunito-sans-latin-400-normal.woff")),
  ])
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "#eef1f5", color: "#294451" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <svg width="72" height="72" viewBox="0 0 64 64">
            <circle cx="32" cy="18" r="7" fill="#2D7F83" />
            <path d="M12 29.5a20 20 0 0 0 40 0" fill="none" stroke="#2D7F83" strokeWidth="6" strokeLinecap="round" />
            <path d="M23 32.5a9 9 0 0 0 18 0" fill="none" stroke="#B8CEC7" strokeWidth="6" strokeLinecap="round" />
          </svg>
          <div style={{ fontFamily: "Nunito", fontSize: 40 }}>Loving Keepers</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontFamily: "Nunito", fontSize: title.length > 40 ? 64 : 76, lineHeight: 1.08, maxWidth: 980 }}>{title}</div>
          <svg width="360" height="28" viewBox="0 0 360 28" style={{ marginTop: 14 }}>
            <path d="M6 6 C 120 30, 240 30, 354 6" fill="none" stroke="#2D7F83" strokeWidth="8" strokeLinecap="round" />
          </svg>
          <div style={{ fontFamily: "Nunito Sans", fontSize: 32, lineHeight: 1.35, marginTop: 24, maxWidth: 960, color: "#4a6470" }}>{line}</div>
        </div>
      </div>
    ),
    {
      ...OG_SIZE,
      fonts: [
        { name: "Nunito", data: heading, weight: 800, style: "normal" },
        { name: "Nunito Sans", data: body, weight: 400, style: "normal" },
      ],
    },
  )
}
