'use server'

import { revalidatePath } from 'next/cache'
import { requirePermission } from '@/lib/admin/session'
import { saveHomepageConfig } from '@/lib/homepage'
import type { HomepageConfig } from '@/lib/homepage-shared'

export async function saveHomepageAction(input: HomepageConfig): Promise<{ ok: true }> {
  const staff = await requirePermission('banners')
  const r = await saveHomepageConfig(input, staff)
  revalidatePath('/', 'layout')
  return r
}
