// Where blog pictures live: the public blog-images bucket. Used on the server and in the editor.
export const BLOG_BUCKET = "blog-images"

export function blogImagePrefix(): string {
  return `${process.env.NEXT_PUBLIC_SUPABASE_URL ?? ""}/storage/v1/object/public/${BLOG_BUCKET}/`
}

export function blogImageUrl(path: string | null | undefined): string | null {
  return path ? `${blogImagePrefix()}${path}` : null
}
