// Client-safe helpers for fields that hold either legacy plain text or CKEditor HTML
// (overview section text and FAQ answers). Plain stays plain until somebody actually edits it.

const TAG_RE = /<\/?(p|br|strong|b|em|i|u|s|ul|ol|li|h[2-4]|a|blockquote|figure|figcaption|img|table|thead|tbody|tfoot|tr|th|td|span|div|iframe)(\s[^<>]*)?\/?>/i

/** True when the value is markup, not plain text that merely contains "<" or "&". */
export function isHtml(s: string): boolean {
  return TAG_RE.test(s)
}

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** What the editor is seeded with: blank line = new paragraph, single newline = line break. HTML passes through. */
export function plainToHtml(s: string): string {
  if (!s.trim()) return ''
  if (isHtml(s)) return s
  return s
    .split(/\r?\n\s*\r?\n/)
    .map((p) => `<p>${escape(p).split(/\r?\n/).join('<br>')}</p>`)
    .join('')
}

/** The value to store: the editor re-serializes what it loads, so an unchanged field keeps its original string. */
export function editedValue(original: string, initial: string, current: string): string {
  return current === initial ? original : current
}
