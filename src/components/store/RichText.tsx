import { isHtml } from '@/lib/rich-text'

/** Overview text: CKEditor HTML (already sanitized server-side) or legacy plain text, rendered as before. */
export default function RichText({ value, htmlClass, plainClass }: { value: string; htmlClass: string; plainClass: string }) {
  if (!value) return null
  if (isHtml(value)) return <div className={`rich-content ${htmlClass}`} dangerouslySetInnerHTML={{ __html: value }} />
  return <p className={plainClass}>{value}</p>
}
