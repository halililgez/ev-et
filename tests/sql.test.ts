// @vitest-environment node
/**
 * Supabase göç dosyasını PGlite (WASM Postgres) üzerinde, auth/storage taklitleriyle çalıştırır
 * ve satır düzeyi güvenlik (RLS) kurallarını dener.
 */
import { beforeAll, describe, expect, it } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { pgcrypto } from '@electric-sql/pglite/contrib/pgcrypto'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

const A = '11111111-1111-1111-1111-111111111111'
const B = '22222222-2222-2222-2222-222222222222'
const C = '33333333-3333-3333-3333-333333333333'

let db: PGlite

async function as<T = Record<string, unknown>>(uid: string | null, sql: string, params: unknown[] = []) {
  await db.exec(`reset role; set request.uid = '${uid ?? ''}'; set role ${uid ? 'authenticated' : 'anon'};`)
  try {
    return (await db.query<T>(sql, params)).rows
  } finally {
    await db.exec('reset role')
  }
}

beforeAll(async () => {
  db = new PGlite({ extensions: { pgcrypto } })
  await db.exec(`
    create role anon; create role authenticated;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.uid', true), '')::uuid $$;
    create schema storage;
    create table storage.buckets (id text primary key, name text, public boolean);
    create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
    alter table storage.objects enable row level security;
    create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
    create publication supabase_realtime;
    grant usage on schema public, auth, storage to authenticated, anon;
  `)
  const dir = fileURLToPath(new URL('../supabase/migrations', import.meta.url))
  for (const f of readdirSync(dir).sort()) await db.exec(readFileSync(join(dir, f), 'utf8'))
  await db.exec(`
    grant select, insert, update, delete on all tables in schema public to authenticated;
    grant select on storage.objects to authenticated;
    grant execute on all functions in schema auth to authenticated, anon;
    insert into auth.users values ('${A}'), ('${B}'), ('${C}');
  `)
}, 30_000)

describe('Supabase şeması ve RLS', () => {
  let ws: { id: string; invite_code: string; share_token: string }
  let catId: string
  let itemId: string

  it('create_workspace alan ve sahip üyeliği oluşturur', async () => {
    ;[ws] = await as<typeof ws>(A, `select * from create_workspace('Test', '2027-06-01', 1000, 'Ayşe', 'bride')`)
    expect(ws.invite_code).toMatch(/^[A-Z2-9]{7}$/)
    expect(await as(A, 'select * from workspaces')).toHaveLength(1)
    expect(await as(B, 'select * from workspaces')).toHaveLength(0)
  })

  it('üye kategori/ürün ekler, yabancı ekleyemez', async () => {
    ;[{ id: catId }] = await as<{ id: string }>(A, `insert into categories (workspace_id, name) values ($1, 'Mutfak') returning id`, [ws.id])
    ;[{ id: itemId }] = await as<{ id: string }>(A, `insert into items (workspace_id, category_id, name) values ($1, $2, 'Tencere') returning id`, [ws.id, catId])
    await expect(as(B, `insert into categories (workspace_id, name) values ($1, 'X')`, [ws.id])).rejects.toThrow()
  })

  it('davet koduyla katılan eş listeyi görür ve düzenler', async () => {
    await as(B, `select * from join_workspace($1, 'Mehmet', 'groom')`, [ws.invite_code.toLowerCase()])
    expect(await as(B, 'select * from items')).toHaveLength(1)
    expect(await as(B, `update items set status = 'bought' where id = $1 returning id`, [itemId])).toHaveLength(1)
    await expect(as(B, `select * from join_workspace('YANLIS', 'x', null)`)).rejects.toThrow(/Davet kodu geçersiz/)
  })

  it('üye rolünü değiştiremez, davet kodunu yalnız sahip yeniler', async () => {
    await expect(as(B, `update members set role = 'owner' where user_id = $1`, [B])).rejects.toThrow()
    await expect(as(B, `select regenerate_invite_code($1)`, [ws.id])).rejects.toThrow()
    const [{ regenerate_invite_code: code }] = await as<{ regenerate_invite_code: string }>(A, `select regenerate_invite_code($1)`, [ws.id])
    expect(code).not.toBe(ws.invite_code)
  })

  it('yorumlar yalnız üyelerce ve kendi adına yazılır', async () => {
    await as(B, `insert into comments (workspace_id, item_id, body, author_id) values ($1, $2, 'Güzel', $3)`, [ws.id, itemId, B])
    await expect(as(B, `insert into comments (workspace_id, item_id, body, author_id) values ($1, $2, 'x', $3)`, [ws.id, itemId, A])).rejects.toThrow()
    await expect(as(C, `insert into comments (workspace_id, item_id, body, author_id) values ($1, $2, 'x', $3)`, [ws.id, itemId, C])).rejects.toThrow()
  })

  it('salt-okunur paylaşım: kapalıyken boş, açıkken anonim; fiyat/not gizlenebilir', async () => {
    const shared = async () => (await as<{ s: Record<string, never> | null }>(null, `select get_shared_workspace($1) as s`, [ws.share_token]))[0].s
    expect(await shared()).toBeNull()
    await as(A, `update workspaces set share_enabled = true, share_show_prices = false where id = $1`, [ws.id])
    await as(A, `update items set planned_price = 500, notes = 'gizli' where id = $1`, [itemId])
    const snap = (await shared()) as unknown as { workspace: { name: string }; items: Array<{ planned_price: number | null; notes: string }> }
    expect(snap.workspace.name).toBe('Test')
    expect(snap.items[0].planned_price).toBeNull()
    expect(snap.items[0].notes).toBe('')
    await expect(as(null, 'select * from items')).rejects.toThrow()
  })

  it('başka alanın kategorisine ürün bağlanamaz', async () => {
    const [ws2] = await as<{ id: string }>(C, `select * from create_workspace('C', null, 0, 'C', null)`)
    await expect(as(C, `insert into items (workspace_id, category_id, name) values ($1, $2, 'sızma')`, [ws2.id, catId])).rejects.toThrow()
  })

  it('alan silinince bağlı her şey silinir', async () => {
    await as(A, `delete from workspaces where id = $1`, [ws.id])
    const [{ n }] = (await db.query<{ n: number }>(`select count(*)::int as n from items`)).rows
    expect(n).toBe(0)
  })
})

describe('üye sınırı (en fazla 2 kişi)', () => {
  let w: { id: string; invite_code: string }

  it('ikinci kişi katılır, üçüncü kişi "dolu" hatası alır', async () => {
    ;[w] = await as<typeof w>(C, `select * from create_workspace('Sınır', null, 0, 'Can', 'groom')`)
    await as(A, `select * from join_workspace($1, 'Ayşe', 'bride')`, [w.invite_code])
    await expect(as(B, `select * from join_workspace($1, 'Mehmet', null)`, [w.invite_code])).rejects.toThrow(/Bu liste dolu/)
    expect(await as(C, 'select user_id from members where workspace_id = $1', [w.id])).toHaveLength(2)
  })

  it('zaten üye olan linke tekrar tıklayınca hata almaz', async () => {
    const [again] = await as<{ id: string }>(A, `select * from join_workspace($1, 'Ayşe', 'bride')`, [w.invite_code])
    expect(again.id).toBe(w.id)
  })

  it('doğrudan üye eklemeye çalışmak da sınıra takılır', async () => {
    await expect(as(C, `insert into members (workspace_id, user_id) values ($1, $2)`, [w.id, B])).rejects.toThrow()
  })

  it('yalnız sahip üye çıkarır; çıkarınca davet kodu yenilenir', async () => {
    await expect(as(A, `select remove_member($1, $2)`, [w.id, C])).rejects.toThrow(/Yalnızca alan sahibi/)
    await expect(as(C, `select remove_member($1, $2)`, [w.id, C])).rejects.toThrow(/kendini çıkaramaz/)
    const [{ remove_member: code }] = await as<{ remove_member: string }>(C, `select remove_member($1, $2)`, [w.id, A])
    expect(code).not.toBe(w.invite_code)
    expect(await as(A, 'select * from workspaces where id = $1', [w.id])).toHaveLength(0)
    await expect(as(A, `select * from join_workspace($1, 'Ayşe', null)`, [w.invite_code])).rejects.toThrow(/Davet kodu geçersiz/)
    await as(B, `select * from join_workspace($1, 'Mehmet', null)`, [code])
    expect(await as(C, 'select user_id from members where workspace_id = $1', [w.id])).toHaveLength(2)
  })
})

describe('hediye listesi', () => {
  let w: { id: string; gift_token: string }
  let catId: string
  let listed: string
  let unlisted: string
  type Snap = { workspace: { name: string }; categories: unknown[]; items: Array<{ id: string; price: number | null; claimed: boolean }> }
  const list = async (token = w.gift_token) => (await as<{ s: Snap | null }>(null, `select get_gift_list($1) as s`, [token]))[0].s
  const claim = (item: string, name: string, note = '', token = w.gift_token) =>
    as(null, `select claim_gift($1, $2, $3, $4)`, [token, item, name, note])

  it('get_gift_list kapalıyken null, açıkken yalnız işaretli ürünler; ad/not hiç dönmez', async () => {
    const [{ id }] = await as<{ id: string }>(A, `select id from create_workspace('Hediye', null, 0, 'Ayşe', 'bride')`)
    ;[w] = await as<typeof w>(A, `select id, gift_token from workspaces where id = $1`, [id])
    expect(w.gift_token).toMatch(/^[0-9a-f]{36}$/)
    ;[{ id: catId }] = await as<{ id: string }>(A, `insert into categories (workspace_id, name) values ($1, 'Mutfak') returning id`, [w.id])
    ;[{ id: listed }] = await as<{ id: string }>(A, `insert into items (workspace_id, category_id, name, planned_price, notes, gift_listed) values ($1, $2, 'Tencere', 900, 'gizli not', true) returning id`, [w.id, catId])
    ;[{ id: unlisted }] = await as<{ id: string }>(A, `insert into items (workspace_id, category_id, name) values ($1, $2, 'Tava') returning id`, [w.id, catId])
    expect(await list()).toBeNull()
    await as(A, `update workspaces set gift_enabled = true where id = $1`, [w.id])
    const s = (await list())!
    expect(s.workspace.name).toBe('Hediye')
    expect(s.items.map((i) => i.id)).toEqual([listed])
    expect(s.items[0].price).toBeNull()
    expect(s.items[0].claimed).toBe(false)
    expect(JSON.stringify(s)).not.toMatch(/gizli not|notes|guest_name/)
    await as(A, `update workspaces set gift_show_prices = true where id = $1`, [w.id])
    expect((await list())!.items[0].price).toBe(900)
  })

  it('anon seçer, ürün gifted olur, ikinci seçim reddedilir', async () => {
    await claim(listed, '  Zeynep ', 'Mutluluklar')
    const [it0] = await as<{ status: string }>(A, `select status from items where id = $1`, [listed])
    expect(it0.status).toBe('gifted')
    const s = (await list())!
    expect(s.items[0].claimed).toBe(true)
    expect(JSON.stringify(s)).not.toMatch(/Zeynep|Mutluluklar/)
    await expect(claim(listed, 'Ali')).rejects.toThrow(/az önce seçildi/)
  })

  it('anon gift_claims tablosunu okuyamaz, yabancı üye de okuyamaz', async () => {
    await expect(as(null, 'select * from gift_claims')).rejects.toThrow()
    expect(await as(C, 'select * from gift_claims')).toHaveLength(0)
    await expect(as(C, `insert into gift_claims (item_id, workspace_id, guest_name) values ($1, $2, 'x')`, [unlisted, w.id])).rejects.toThrow()
    const rows = await as<{ guest_name: string; note: string }>(A, 'select * from gift_claims')
    expect(rows).toHaveLength(1)
    expect(rows[0]).toMatchObject({ guest_name: 'Zeynep', note: 'Mutluluklar' })
  })

  it('geçersiz ad, listede olmayan ürün, kapalı link reddedilir', async () => {
    await as(A, `update items set gift_listed = true where id = $1`, [unlisted])
    await expect(claim(unlisted, '   ')).rejects.toThrow(/adınızı/)
    await expect(claim(unlisted, 'x'.repeat(81))).rejects.toThrow(/adınızı/)
    await expect(claim(unlisted, 'Ali', 'n'.repeat(1001))).rejects.toThrow(/Not çok uzun/)
    await as(A, `update items set gift_listed = false where id = $1`, [unlisted])
    await expect(claim(unlisted, 'Ali')).rejects.toThrow(/listede değil/)
    await as(A, `update items set gift_listed = true where id = $1`, [unlisted])
    await as(A, `update workspaces set gift_enabled = false where id = $1`, [w.id])
    await expect(claim(unlisted, 'Ali')).rejects.toThrow(/listede değil/)
    await as(A, `update workspaces set gift_enabled = true where id = $1`, [w.id])
  })

  it('release_gift yalnız üye; seçimi siler, ürünü todo yapar', async () => {
    await expect(as(C, `select release_gift($1)`, [listed])).rejects.toThrow(/Yetki yok/)
    await expect(as(null, `select release_gift($1)`, [listed])).rejects.toThrow()
    await as(A, `select release_gift($1)`, [listed])
    expect(await as(A, 'select * from gift_claims')).toHaveLength(0)
    const [it0] = await as<{ status: string }>(A, `select status from items where id = $1`, [listed])
    expect(it0.status).toBe('todo')
    expect((await list())!.items.find((i) => i.id === listed)!.claimed).toBe(false)
  })

  it('seçim purchased_at doldurur, kaldırma temizler; alınmış ürün seçilemez', async () => {
    await claim(listed, 'Zeynep')
    const [x] = await as<{ purchased_at: string | null }>(A, `select purchased_at from items where id = $1`, [listed])
    expect(x.purchased_at).not.toBeNull()
    await as(A, `select release_gift($1)`, [listed])
    const [y] = await as<{ purchased_at: string | null; status: string }>(A, `select purchased_at, status from items where id = $1`, [listed])
    expect(y).toEqual({ purchased_at: null, status: 'todo' })
    await as(A, `update items set status = 'bought' where id = $1`, [unlisted])
    expect((await list())!.items.find((i) => i.id === unlisted)!.claimed).toBe(true)
    await expect(claim(unlisted, 'Ali')).rejects.toThrow(/az önce seçildi/)
    await as(A, `update items set status = 'todo' where id = $1`, [unlisted])
  })

  it('token yenilenince eski link ölür; ürün silinince seçim silinir', async () => {
    await expect(as(C, `select regenerate_gift_token($1)`, [w.id])).rejects.toThrow(/Yetki yok/)
    const [{ t }] = await as<{ t: string }>(A, `select regenerate_gift_token($1) as t`, [w.id])
    expect(t).not.toBe(w.gift_token)
    expect(await list()).toBeNull()
    await expect(claim(listed, 'Ali')).rejects.toThrow(/listede değil/)
    await claim(listed, 'Ali', '', t)
    await as(A, `delete from items where id = $1`, [listed])
    expect(await as(A, 'select * from gift_claims')).toHaveLength(0)
  })
})
