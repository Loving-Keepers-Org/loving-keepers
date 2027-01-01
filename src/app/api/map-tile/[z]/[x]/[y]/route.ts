import { NextResponse, type NextRequest } from "next/server"

// Map tiles for the location picker. The browser asks here and we ask Geoapify, so the API key stays
// on the server. Only tiles over Nigeria are served, at street-finding zoom levels, so the key's
// daily allowance can't be spent on maps of elsewhere. Tiles are cached by the CDN for a week.

const MIN_ZOOM = 5
const MAX_ZOOM = 19
// Nigeria, with a margin: west, south, east, north.
const BOUNDS = { w: 2.4, s: 3.9, e: 14.9, n: 14.1 }

function tileX(lng: number, z: number) {
  return Math.floor(((lng + 180) / 360) * 2 ** z)
}
function tileY(lat: number, z: number) {
  const r = (lat * Math.PI) / 180
  return Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * 2 ** z)
}

export function GET(_req: NextRequest, ctx: { params: Promise<{ z: string; x: string; y: string }> }) {
  return serve(ctx)
}

async function serve(ctx: { params: Promise<{ z: string; x: string; y: string }> }) {
  const key = process.env.GEOAPIFY_API_KEY
  if (!key) return new NextResponse(null, { status: 404 })
  const p = await ctx.params
  const [z, x, y] = [p.z, p.x, p.y.replace(/\.png$/, "")].map((v) => (/^\d{1,7}$/.test(v) ? Number(v) : NaN))
  if (![z, x, y].every(Number.isInteger) || z < MIN_ZOOM || z > MAX_ZOOM) return new NextResponse(null, { status: 400 })
  if (x < tileX(BOUNDS.w, z) || x > tileX(BOUNDS.e, z) || y < tileY(BOUNDS.n, z) || y > tileY(BOUNDS.s, z)) {
    return new NextResponse(null, { status: 404 })
  }
  try {
    const res = await fetch(`https://maps.geoapify.com/v1/tile/osm-bright/${z}/${x}/${y}.png?apiKey=${key}`, {
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    })
    if (!res.ok) return new NextResponse(null, { status: 502 })
    return new NextResponse(await res.arrayBuffer(), {
      headers: { "Content-Type": "image/png", "Cache-Control": "public, max-age=86400, s-maxage=604800, immutable" },
    })
  } catch {
    return new NextResponse(null, { status: 502 })
  }
}
