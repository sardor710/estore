import { redirect } from 'next/navigation'

// Banners are managed on the Homepage screen; old links and bookmarks keep working.
export default function BannersPage() {
  redirect('/admin/homepage')
}
