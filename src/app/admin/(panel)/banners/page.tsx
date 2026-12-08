import { redirect } from 'next/navigation'
import { requirePermission } from '@/lib/admin/session'

// Banners are managed on the Homepage screen; old links and bookmarks keep working.
export default async function BannersPage() {
  await requirePermission('banners')
  redirect('/admin/homepage')
}
