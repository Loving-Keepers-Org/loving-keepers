// Uploads a file to a one-time signed upload link from Supabase Storage.
// Same request supabase-js makes for uploadToSignedUrl, without loading the whole client on the page.

export async function uploadToSignedUrl(bucket: string, path: string, token: string, file: Blob): Promise<boolean> {
  const url = new URL(`${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/upload/sign/${bucket}/${path}`)
  url.searchParams.set("token", token)
  const body = new FormData()
  body.append("cacheControl", "3600")
  body.append("", file)
  try {
    const res = await fetch(url, {
      method: "PUT",
      body,
      headers: {
        apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
        Authorization: `Bearer ${process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY}`,
        "x-upsert": "false",
      },
    })
    return res.ok
  } catch {
    return false
  }
}
