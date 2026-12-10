/**
 * Product videos: YouTube links only. Stored as canonical URLs (`https://www.youtube.com/shorts/<id>` for Shorts,
 * `https://www.youtube.com/watch?v=<id>` otherwise) so the gallery knows the shape (Shorts are vertical).
 */
export type YouTubeVideo = { id: string; short: boolean; url: string }

export const MAX_PRODUCT_VIDEOS = 5

const ID = /^[\w-]{11}$/
const HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com'])

/** Any common YouTube link (watch, shorts, youtu.be, embed, live) → video, or null when it isn't one. */
export function parseYouTube(input: unknown): YouTubeVideo | null {
  if (typeof input !== 'string') return null
  let u: URL
  try {
    u = new URL(input.trim())
  } catch {
    return null
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null
  const host = u.hostname.toLowerCase()
  const parts = u.pathname.split('/').filter(Boolean)
  let id: string | undefined
  let short = false
  if (host === 'youtu.be') id = parts[0]
  else if (HOSTS.has(host)) {
    if (parts[0] === 'watch') id = u.searchParams.get('v') ?? undefined
    else if (parts[0] === 'shorts') [id, short] = [parts[1], true]
    else if (parts[0] === 'embed' || parts[0] === 'live' || parts[0] === 'v') id = parts[1]
  }
  if (!id || !ID.test(id)) return null
  return { id, short, url: short ? `https://www.youtube.com/shorts/${id}` : `https://www.youtube.com/watch?v=${id}` }
}

/** Privacy-friendly player URL (no cookies until the shopper plays). */
export const youTubeEmbed = (id: string) => `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&playsinline=1`
export const youTubeThumb = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`
