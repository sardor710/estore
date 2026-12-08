import { describe, it, expect } from 'vitest'
import { prisma } from '@/lib/db'
import { cleanUsername, linkTelegramContactDirect } from '@/lib/account/login'
import { deleteAccount, updateProfile } from '@/lib/account/profile'

const PHONE = '+998901234567'
const T0 = new Date('2026-12-08T10:00:00Z')

/** Phone shared in the bot; returns whether it counted as a new sign-up. */
async function link(tg: string, o: { phone?: string; username?: string; now?: Date } = {}) {
  let isNew = false
  const r = await linkTelegramContactDirect(
    { telegramUserId: tg, chatId: tg, contactUserId: tg, phone: o.phone ?? PHONE, name: 'Tg Name', username: o.username },
    { now: o.now ?? T0, onNewAccount: () => void (isNew = true) },
  )
  expect(r).toBe('ok')
  return isNew
}
const row = (phone = PHONE) => prisma.customer.findUniqueOrThrow({ where: { phone } })
const orderOnly = () => prisma.customer.create({ data: { phone: PHONE, name: 'From Order', region: '', tags: [] } })

describe('which phone shares are new sign-ups', () => {
  it('a new customer: username stored, name question opened', async () => {
    expect(await link('1', { username: 'ali_dev' })).toBe(true)
    expect(await row()).toMatchObject({ telegramUsername: 'ali_dev', nameAskedAt: T0, name: 'Tg Name' })
  })
  it('an order-only client signing up is new and keeps the order name until answering', async () => {
    await orderOnly()
    expect(await link('1')).toBe(true)
    expect(await row()).toMatchObject({ name: 'From Order', nameAskedAt: T0 })
  })
  it('the same account sharing again is not new', async () => {
    await link('1', { username: 'ali_dev' })
    await prisma.customer.update({ where: { phone: PHONE }, data: { nameAskedAt: null } })
    expect(await link('1', { username: 'ali_new' })).toBe(false)
    expect(await row()).toMatchObject({ nameAskedAt: null, telegramUsername: 'ali_new' })
  })
  it('a number moved to another Telegram user is new and takes that username', async () => {
    await link('1', { username: 'old_person' })
    expect(await link('2')).toBe(true)
    expect(await row()).toMatchObject({ telegramUserId: '2', telegramUsername: null, nameAskedAt: T0 })
  })
})

describe('clearing', () => {
  it('changing the phone releases the old row with its username and question', async () => {
    await link('1', { username: 'ali_dev' })
    await link('1', { phone: '+998907654321', username: 'ali_dev' })
    expect(await row()).toMatchObject({ telegramUsername: null, nameAskedAt: null, telegramUserId: null })
  })
  it('account deletion clears both on a row kept for its orders', async () => {
    await link('1', { username: 'ali_dev' })
    const c = await row()
    await prisma.order.create({ data: { number: 1, name: 'n', phone: PHONE, region: 'r', address: 'a', locale: 'uz', totalUzs: 1 } })
    expect(await deleteAccount(c.id)).toBe(true)
    expect(await row()).toMatchObject({ telegramUsername: null, nameAskedAt: null })
  })
  it('saving the profile closes the question so a later bot text cannot overwrite the name', async () => {
    await link('1')
    await updateProfile((await row()).id, { name: 'My Own', locale: 'uz', notifyTelegram: true })
    expect((await row()).nameAskedAt).toBeNull()
  })
  it('only plausible usernames are stored', () => {
    expect(cleanUsername('ali_dev')).toBe('ali_dev')
    for (const bad of ['', 'ab', 'has space', 'x'.repeat(33), '<b>', 5, null, undefined]) expect(cleanUsername(bad)).toBeNull()
  })
})
