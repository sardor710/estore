import { describe, it, expect } from 'vitest'
import { parseYouTube } from '@/lib/video'

describe('parseYouTube', () => {
  it('reads a Shorts share link, dropping the tracking parameter', () => {
    expect(parseYouTube('https://youtube.com/shorts/MGGxl2WStl0?si=XgaDKbZKEBOd5zAf')).toEqual({
      id: 'MGGxl2WStl0',
      short: true,
      url: 'https://www.youtube.com/shorts/MGGxl2WStl0',
    })
  })
  it('reads watch, youtu.be, embed, mobile and live links as normal videos', () => {
    for (const u of [
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10s',
      'https://youtu.be/dQw4w9WgXcQ?si=abc',
      'https://www.youtube.com/embed/dQw4w9WgXcQ',
      'https://m.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://www.youtube.com/live/dQw4w9WgXcQ',
      '  https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ  ',
    ]) {
      expect(parseYouTube(u), u).toEqual({ id: 'dQw4w9WgXcQ', short: false, url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' })
    }
  })
  it('rejects other sites, lookalike hosts, bad ids and non-links', () => {
    for (const u of [
      'https://vimeo.com/123456789',
      'https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ',
      'https://notyoutube.com/watch?v=dQw4w9WgXcQ',
      'https://www.youtube.com/watch?v=short',
      'https://www.youtube.com/channel/UC123',
      'javascript:alert(1)',
      'not a url',
      42,
      null,
    ]) {
      expect(parseYouTube(u), String(u)).toBeNull()
    }
  })
})
