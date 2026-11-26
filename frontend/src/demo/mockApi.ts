/**
 * DEMO MODU (GitHub Pages): .NET API'nin tarayıcı içi taklidi. Veriler bu cihazın localStorage'ında tutulur.
 * Kurallar arka uçla aynıdır (roller, tek kabul, konum mesafesi, Excel önizleme, gönderim akışı); mesajlar gerçekte gitmez.
 */
import { ApiError } from '../api/client'
import type {
  AudiencePreview, AuditEntry, Badge, Campaign, Category, CheckIn, CheckInResult, DeskParticipant, ImportBatch, ImportResult, Meeting,
  Paged, Participant, Recipient, Report, Role, ScanResult, Setting, Template, User,
} from '../api/types'

type U = User & { password: string; failed: number; stamp: string }
type M = Omit<Meeting, 'invited' | 'attended'>
type P = Omit<Participant, 'categoryName' | 'categoryColor'>
type C = Omit<Category, 'participantCount'>
interface CI { id: string; meetingId: string; participantId: string | null; userId: string; result: CheckInResult; method: 'Qr' | 'Manual'; latitude: number | null; longitude: number | null; accuracyMeters: number | null; distanceMeters: number | null; gate: string | null; rawCode: string | null; createdAt: string }
type CA = Omit<Campaign, 'categoryName' | 'createdBy'> & { categoryId: string | null; createdById: string; providerTemplateId: string | null; providerParams: string | null; includeQr: boolean; participantIds: string[] | null }
type R = Recipient & { campaignId: string }
interface DB {
  v: 2
  users: U[]
  categories: C[]
  meetings: M[]
  staff: { meetingId: string; userId: string; gate: string | null }[]
  participants: P[]
  checkins: CI[]
  templates: Template[]
  campaigns: CA[]
  recipients: R[]
  settings: Record<string, string>
  audit: AuditEntry[]
  imports: ImportBatch[]
}

const KEY = 'toplanti-demo:v2'
const SESSION = 'toplanti-demo:oturum'
// Modülün sonunda yüklenir (yardımcı fonksiyonlar tanımlandıktan sonra).
let db: DB

// ---------- yardımcılar ----------
const now = () => new Date().toISOString()
const uid = () => crypto.randomUUID()
const err = (status: number, msg: string): never => { throw new ApiError(status, msg) }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(db)) } catch { /* depolama dolu/kapalı */ } }
const clean = (s: unknown, max = 200) => (typeof s === 'string' && s.trim() ? s.trim().slice(0, max) : null)

export function normalize(s?: string | null) {
  if (!s) return ''
  const map: Record<string, string> = { İ: 'i', I: 'i', ı: 'i', Ş: 's', ş: 's', Ğ: 'g', ğ: 'g', Ü: 'u', ü: 'u', Ö: 'o', ö: 'o', Ç: 'c', ç: 'c' }
  return [...s.trim()].map((c) => map[c] ?? c.toLowerCase()).join('')
}
export function phone(raw?: string | null) {
  if (!raw) return null
  let d = raw.replace(/\D/g, '')
  if (d.startsWith('00')) d = d.slice(2)
  if (d.length === 10 && d[0] === '5') d = '90' + d
  else if (d.length === 11 && d[0] === '0') d = '9' + d
  return d.length >= 10 && d.length <= 15 ? d : null
}
const email = (raw?: string | null) => {
  const v = clean(raw, 254)?.toLowerCase()
  if (!v) return null
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) err(400, `Geçersiz e-posta: ${v}`)
  return v
}
const distance = (a: number, b: number, c: number, d: number) => {
  const r = 6371000, rad = (x: number) => (x * Math.PI) / 180
  const h = Math.sin(rad(c - a) / 2) ** 2 + Math.cos(rad(a)) * Math.cos(rad(c)) * Math.sin(rad(d - b) / 2) ** 2
  return 2 * r * Math.asin(Math.min(1, Math.sqrt(h)))
}
const badgeCode = () => {
  const a = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const b = crypto.getRandomValues(new Uint8Array(20))
  return 'TPL1-' + [...b].map((x) => a[x % a.length]).join('')
}
const searchText = (p: P) => normalize([p.fullName, p.organization, p.title, p.email, p.phone].filter(Boolean).join(' '))
const page = <T,>(items: T[], q: URLSearchParams, max = 1000): Paged<T> => {
  const p = Math.max(1, Number(q.get('page') ?? 1)), s = Math.min(max, Math.max(1, Number(q.get('pageSize') ?? 25)))
  return { items: items.slice((p - 1) * s, p * s), total: items.length, page: p, pageSize: s }
}

// ---------- oturum ----------
function me(): U {
  const id = sessionStorage.getItem(SESSION)
  const u = db.users.find((x) => x.id === id && x.isActive)
  return u ?? err(401, 'Oturum geçersiz.')
}
const pub = (u: U): User => { const { password: _p, failed: _f, stamp: _s, ...rest } = u; void _p; void _f; void _s; return rest }
function need(...roles: Role[]) { const u = me(); if (!roles.includes(u.role)) err(403, 'Bu işlem için yetkiniz yok.'); return u }
function audit(action: string, details?: string, entity?: string, entityId?: string) {
  const u = (() => { try { return me() } catch { return null } })()
  db.audit.unshift({ id: (db.audit[0]?.id ?? 0) + 1, createdAt: now(), userName: u?.userName ?? null, action, entity: entity ?? null, entityId: entityId ?? null, details: details ?? null, ip: 'demo' })
  if (db.audit.length > 2000) db.audit.length = 2000
}
function meeting(id: string) {
  const u = me()
  const m = db.meetings.find((x) => x.id === id) ?? err(404, 'Toplantı bulunamadı.')
  if (u.role === 'Staff' && !db.staff.some((s) => s.meetingId === id && s.userId === u.id)) err(403, 'Bu toplantıya atanmadınız.')
  return m
}
const withCounts = (m: M): Meeting => ({ ...m, invited: db.participants.filter((p) => p.meetingId === m.id).length, attended: db.participants.filter((p) => p.meetingId === m.id && p.checkedInAt).length })
const cat = (id: string | null) => db.categories.find((c) => c.id === id)
const fullP = (p: P, showCode: boolean): Participant => ({ ...p, badgeCode: showCode ? p.badgeCode : null, categoryName: cat(p.categoryId)?.name ?? null, categoryColor: cat(p.categoryId)?.color ?? null })
const desk = (p: P): DeskParticipant => ({ id: p.id, fullName: p.fullName, title: p.title, organization: p.organization, categoryName: cat(p.categoryId)?.name ?? null, categoryColor: cat(p.categoryId)?.color ?? null, checkedInAt: p.checkedInAt })
const pwPolicy = (pw: unknown) => { if (typeof pw !== 'string' || pw.length < 10 || !/[a-zA-ZçğıöşüÇĞİÖŞÜ]/.test(pw) || !/\d/.test(pw)) err(400, 'Şifre en az 10 karakter olmalı, harf ve rakam içermelidir.') }

// ---------- ana yönlendirici ----------
export async function mockRequest(method: string, fullPath: string, body?: unknown): Promise<unknown> {
  await new Promise((r) => setTimeout(r, 60 + Math.random() * 90)) // ağ gecikmesi hissi
  const [path, qsPart] = fullPath.split('?')
  const q = new URLSearchParams(qsPart ?? '')
  const s = path.split('/').filter(Boolean)
  const b = (body ?? {}) as Record<string, unknown>
  const res = route(method, s, q, b, body)
  const out = res instanceof Promise ? await res : res
  save()
  return out === undefined ? undefined : JSON.parse(JSON.stringify(out))
}

function route(method: string, s: string[], q: URLSearchParams, b: Record<string, unknown>, raw: unknown): unknown {
  const [a0, a1, a2, a3, a4] = s
  const is = (m: string, len: number) => method === m && s.length === len

  // ----- kimlik -----
  if (a0 === 'auth') {
    if (a1 === 'login') return login(String(b.userName ?? ''), String(b.password ?? ''))
    if (a1 === 'refresh') { const u = me(); return token(u) }
    if (a1 === 'logout') { sessionStorage.removeItem(SESSION); return undefined }
    if (a1 === 'me') return pub(me())
    if (a1 === 'change-password') {
      const u = me()
      if (u.password !== b.currentPassword) err(400, 'Mevcut şifre hatalı.')
      pwPolicy(b.newPassword)
      u.password = String(b.newPassword); u.mustChangePassword = false
      audit('auth.password.changed'); sessionStorage.removeItem(SESSION)
      return undefined
    }
  }
  if (a0 === 'health') return { status: 'ok' }

  // ----- kullanıcılar -----
  if (a0 === 'users') {
    need('Admin')
    if (is('GET', 1)) return db.users.map(pub)
    if (is('POST', 1)) {
      const name = String(b.userName ?? '').trim().toLowerCase()
      if (!/^[a-z0-9._@-]{3,64}$/.test(name)) err(400, 'Kullanıcı adı 3-64 karakter olmalı; harf, rakam ve . _ - @ içerebilir.')
      if (db.users.some((u) => u.userName === name)) err(409, 'Bu kullanıcı adı kullanılıyor.')
      pwPolicy(b.password)
      const u: U = { id: uid(), userName: name, fullName: clean(b.fullName, 120) ?? err(400, 'Ad Soyad zorunludur.'), email: email(b.email as string), phone: phone(b.phone as string), role: b.role as Role, isActive: true, lastLoginAt: null, lockoutEnd: null, mustChangePassword: true, createdAt: now(), password: String(b.password), failed: 0, stamp: uid() }
      db.users.push(u); audit('user.created', `${u.userName} (${u.role})`)
      return pub(u)
    }
    const u = db.users.find((x) => x.id === a1) ?? err(404, 'Kullanıcı bulunamadı.')
    if (is('PUT', 2)) {
      const demoted = u.role === 'Admin' && (b.role !== 'Admin' || !b.isActive)
      if (demoted && u.id === me().id) err(400, 'Kendi yönetici yetkinizi kaldıramazsınız.')
      if (demoted && db.users.filter((x) => x.role === 'Admin' && x.isActive).length <= 1) err(400, 'En az bir aktif yönetici kalmalıdır.')
      Object.assign(u, { fullName: clean(b.fullName, 120) ?? u.fullName, email: email(b.email as string), phone: phone(b.phone as string), role: b.role, isActive: !!b.isActive })
      audit('user.updated', `${u.userName}: rol=${u.role}, aktif=${u.isActive}`); return pub(u)
    }
    if (a2 === 'reset-password') { pwPolicy(b.newPassword); u.password = String(b.newPassword); u.mustChangePassword = u.id !== me().id; u.failed = 0; u.lockoutEnd = null; audit('user.password.reset', u.userName); return undefined }
    if (a2 === 'unlock') { u.failed = 0; u.lockoutEnd = null; audit('user.unlocked', u.userName); return undefined }
  }

  // ----- kategoriler -----
  if (a0 === 'categories') {
    if (is('GET', 1)) { need('Admin', 'Staff', 'Viewer'); return [...db.categories].sort((x, y) => x.sortOrder - y.sortOrder).map((c) => ({ ...c, participantCount: db.participants.filter((p) => p.categoryId === c.id).length })) }
    need('Admin')
    if (is('POST', 1) || is('PUT', 2)) {
      const name = clean(b.name, 60) ?? err(400, 'Kategori adı zorunludur.')
      if (db.categories.some((c) => c.name === name && c.id !== a1)) err(409, 'Bu isimde kategori var.')
      const c = a1 ? db.categories.find((x) => x.id === a1) ?? err(404, 'Kategori bulunamadı.') : { id: uid(), name, color: '#1565C0', sortOrder: 0 }
      Object.assign(c, { name, color: /^#[0-9a-f]{6}$/i.test(String(b.color)) ? String(b.color).toUpperCase() : '#1565C0', sortOrder: Number(b.sortOrder) || 0 })
      if (!a1) db.categories.push(c)
      audit(a1 ? 'category.updated' : 'category.created', name); return { ...c, participantCount: 0 }
    }
    if (is('DELETE', 2)) { db.participants.forEach((p) => { if (p.categoryId === a1) p.categoryId = null }); db.categories = db.categories.filter((c) => c.id !== a1); audit('category.deleted'); return undefined }
  }

  // ----- Excel şablonu -----
  if (a0 === 'import' && a1 === 'template') { need('Admin'); return excelTemplate() }

  // ----- toplantılar -----
  if (a0 === 'meetings') {
    if (is('GET', 1)) {
      const u = need('Admin', 'Staff', 'Viewer')
      return db.meetings.filter((m) => u.role !== 'Staff' || db.staff.some((x) => x.meetingId === m.id && x.userId === u.id))
        .sort((x, y) => y.startsAt.localeCompare(x.startsAt)).map(withCounts)
    }
    if (is('POST', 1) || is('PUT', 2)) {
      need('Admin')
      const m: M = a1 ? meeting(a1) : { id: uid(), title: '', description: null, venue: null, address: null, startsAt: now(), endsAt: null, latitude: null, longitude: null, geofenceMeters: 300, status: 'Active', createdAt: now() }
      Object.assign(m, {
        title: clean(b.title, 200) ?? err(400, 'Toplantı adı zorunludur.'), description: clean(b.description, 4000), venue: clean(b.venue), address: clean(b.address, 500),
        startsAt: b.startsAt ?? m.startsAt, endsAt: b.endsAt ?? null, latitude: b.latitude ?? null, longitude: b.longitude ?? null,
        geofenceMeters: Math.min(50000, Math.max(20, Number(b.geofenceMeters) || 300)), status: b.status ?? 'Active',
      })
      if (m.endsAt && m.endsAt < m.startsAt) err(400, 'Bitiş, başlangıçtan önce olamaz.')
      if (!a1) db.meetings.push(m)
      audit(a1 ? 'meeting.updated' : 'meeting.created', m.title); return withCounts(m)
    }
    const m = meeting(a1)
    if (is('GET', 2)) return withCounts(m)
    if (is('DELETE', 2)) {
      need('Admin')
      const camp = db.campaigns.filter((c) => c.meetingId === a1).map((c) => c.id)
      db.recipients = db.recipients.filter((r) => !camp.includes(r.campaignId))
      db.campaigns = db.campaigns.filter((c) => c.meetingId !== a1)
      db.checkins = db.checkins.filter((c) => c.meetingId !== a1)
      db.participants = db.participants.filter((p) => p.meetingId !== a1)
      db.staff = db.staff.filter((x) => x.meetingId !== a1)
      db.meetings = db.meetings.filter((x) => x.id !== a1)
      audit('meeting.deleted', m.title); return undefined
    }
    if (a2 === 'staff') {
      if (method === 'PUT') {
        need('Admin')
        const list = raw as { userId: string; gate: string | null }[]
        if (list.some((x) => !db.users.some((u) => u.id === x.userId && u.isActive && u.role !== 'Viewer'))) err(400, 'Listede okutma yetkisi olmayan veya pasif kullanıcı var.')
        db.staff = db.staff.filter((x) => x.meetingId !== a1).concat(list.map((x) => ({ meetingId: a1, userId: x.userId, gate: clean(x.gate, 40) })))
        audit('meeting.staff.updated', `${list.length} görevli`)
      }
      return db.staff.filter((x) => x.meetingId === a1).map((x) => { const u = db.users.find((y) => y.id === x.userId)!; return { userId: u.id, userName: u.userName, fullName: u.fullName, role: u.role, gate: x.gate } })
    }
    if (a2 === 'participants') return participants(method, m, a3, a4, q, b)
    if (a2 === 'import') return importExcel(m, raw as FormData, q)
    if (a2 === 'imports') { need('Admin'); return db.imports.filter((x) => (x as ImportBatch & { meetingId?: string }).meetingId === a1) }
    if (a2 === 'scan') return scan(m, b, 'Qr')
    if (a2 === 'checkin-manual') return scan(m, b, 'Manual')
    if (a2 === 'checkins') {
      if (method === 'DELETE') {
        need('Admin')
        const c = db.checkins.find((x) => x.id === a3 && x.meetingId === a1) ?? err(404, 'Okutma bulunamadı.')
        if (c.result !== 'Accepted' || !c.participantId) err(400, 'Yalnız kabul edilmiş girişler geri alınabilir.')
        const p = db.participants.find((x) => x.id === c.participantId)!
        p.checkedInAt = null
        db.checkins = db.checkins.filter((x) => !(x.participantId === p.id && x.result === 'Accepted'))
        audit('checkin.undone', p.fullName); return undefined
      }
      const u = me()
      let list = db.checkins.filter((c) => c.meetingId === a1 && (!q.get('result') || c.result === q.get('result')) && (u.role !== 'Staff' || c.userId === u.id))
      list = [...list].sort((x, y) => y.createdAt.localeCompare(x.createdAt))
      return page(list.map((c) => checkinDto(c, m)), q, 500)
    }
    if (a2 === 'report' && a3 === 'export') return exportExcel(m)
    if (a2 === 'report') return report(m)
    if (a2 === 'campaigns') return campaigns(method, m, a3, a4, q, b)
  }

  // ----- şablonlar -----
  if (a0 === 'templates') {
    need('Admin')
    if (is('GET', 1)) return db.templates
    if (is('DELETE', 2)) { db.templates = db.templates.filter((t) => t.id !== a1); audit('template.deleted'); return undefined }
    const t: Template = a1 ? db.templates.find((x) => x.id === a1) ?? err(404, 'Şablon bulunamadı.') : { id: uid(), createdAt: now() } as Template
    Object.assign(t, {
      name: clean(b.name, 120) ?? err(400, 'Şablon adı zorunludur.'), channel: b.channel, subject: clean(b.subject, 250), body: clean(b.body, 20000) ?? err(400, 'Mesaj metni zorunludur.'),
      providerTemplateId: clean(b.providerTemplateId, 100), providerParams: clean(b.providerParams, 500), includeQr: !!b.includeQr && b.channel === 'Email', isActive: !!b.isActive,
    })
    if (t.channel === 'Email' && !t.subject) err(400, 'E-posta şablonunda konu zorunludur.')
    if (!a1) db.templates.push(t)
    audit(a1 ? 'template.updated' : 'template.created', t.name); return t
  }

  // ----- ayarlar -----
  if (a0 === 'settings') {
    if (a1 === 'status') { need('Admin', 'Staff', 'Viewer'); return status() }
    need('Admin')
    if (a1 === 'test') return { success: false, providerMessageId: null, error: 'Demo sürümünde gerçek gönderim yapılmaz.' }
    if (method === 'PUT') {
      for (const [k, v] of Object.entries((b.values ?? {}) as Record<string, string | null>)) { if (v) db.settings[k] = v; else delete db.settings[k] }
      audit('settings.updated', Object.keys(b.values as object).join(', '))
    }
    return settingDefs.map(([key, group, label, isSecret, def, hint]) => ({
      key, group, label, isSecret, value: isSecret ? null : db.settings[key] ?? def ?? null, hasValue: !!db.settings[key], hint: hint ?? null, updatedAt: null,
    } satisfies Setting))
  }

  if (a0 === 'audit') {
    need('Admin')
    const t = normalize(q.get('q'))
    return page(db.audit.filter((x) => !t || normalize(`${x.action} ${x.userName} ${x.details}`).includes(t)), q, 500)
  }
  return err(404, 'Uç nokta bulunamadı.')
}

function token(u: U) {
  return { accessToken: 'demo.' + u.stamp, expiresAt: new Date(Date.now() + 15 * 60000).toISOString(), user: pub(u) }
}

function login(userName: string, password: string) {
  const u = db.users.find((x) => x.userName === userName.trim().toLowerCase())
  if (!u) return err(401, 'Kullanıcı adı veya şifre hatalı.')
  if (u.lockoutEnd && u.lockoutEnd > now()) return err(401, `Çok fazla hatalı deneme. Hesap ${Math.ceil((Date.parse(u.lockoutEnd) - Date.now()) / 60000)} dakika kilitli.`)
  if (u.password !== password || !u.isActive) {
    u.failed++
    if (u.failed >= 5) { u.lockoutEnd = new Date(Date.now() + 15 * 60000).toISOString(); u.failed = 0 }
    save()
    return err(401, 'Kullanıcı adı veya şifre hatalı.')
  }
  u.failed = 0; u.lockoutEnd = null; u.lastLoginAt = now()
  sessionStorage.setItem(SESSION, u.id)
  audit('auth.login')
  return token(u)
}

// ---------- katılımcılar ----------
function participants(method: string, m: M, a3: string | undefined, a4: string | undefined, q: URLSearchParams, b: Record<string, unknown>): unknown {
  const u = me()
  const mine = db.participants.filter((p) => p.meetingId === m.id)
  if (a3 === 'desk') {
    need('Admin', 'Staff')
    const t = normalize(q.get('q'))
    return t.length < 2 ? [] : mine.filter((p) => searchText(p).includes(t)).sort((x, y) => x.fullName.localeCompare(y.fullName, 'tr')).slice(0, 20).map(desk)
  }
  if (method === 'GET' && !a3) {
    if (u.role === 'Staff') err(403, 'Görevliler katılımcı listesini göremez; okutma ekranındaki aramayı kullanın.')
    const t = normalize(q.get('search'))
    let list = mine.filter((p) => (!t || searchText(p).includes(t)) && (!q.get('categoryId') || p.categoryId === q.get('categoryId')))
    const st = q.get('status')
    if (st === 'geldi') list = list.filter((p) => p.checkedInAt)
    if (st === 'gelmedi') list = list.filter((p) => !p.checkedInAt)
    if (st === 'kartBasilmadi') list = list.filter((p) => !p.badgePrintedAt)
    list.sort((x, y) => x.fullName.localeCompare(y.fullName, 'tr'))
    return page(list.map((p) => fullP(p, u.role === 'Admin')), q)
  }
  need('Admin')
  if (a3 === 'delete') {
    const ids = (b.ids as string[]) ?? []
    db.participants = db.participants.filter((p) => !(p.meetingId === m.id && ids.includes(p.id)))
    db.recipients = db.recipients.filter((r) => !ids.includes(r.participantId))
    db.checkins.forEach((c) => { if (c.participantId && ids.includes(c.participantId)) c.participantId = null })
    audit('participant.deleted', `${ids.length} katılımcı silindi`); return { deleted: ids.length }
  }
  if (a3 === 'badges' && a4 === 'printed') {
    const ids = (b.ids as string[]) ?? []
    mine.forEach((p) => { if (ids.includes(p.id)) p.badgePrintedAt = now() })
    audit('badges.printed', `${ids.length} yaka kartı basıldı`); return { updated: ids.length }
  }
  if (a3 === 'badges') {
    const ids = (b.ids as string[]) ?? []
    return mine.filter((p) => !ids.length || ids.includes(p.id))
      .sort((x, y) => (cat(x.categoryId)?.sortOrder ?? 999) - (cat(y.categoryId)?.sortOrder ?? 999) || x.fullName.localeCompare(y.fullName, 'tr'))
      .map((p): Badge => ({ id: p.id, fullName: p.fullName, title: p.title, organization: p.organization, categoryName: cat(p.categoryId)?.name ?? null, categoryColor: cat(p.categoryId)?.color ?? null, badgeCode: p.badgeCode! }))
  }
  if (a4 === 'regenerate-code') {
    const p = mine.find((x) => x.id === a3) ?? err(404, 'Katılımcı bulunamadı.')
    p.badgeCode = badgeCode(); p.badgePrintedAt = null
    audit('participant.code.regenerated', p.fullName); return fullP(p, true)
  }
  // ekle / güncelle
  const p: P = a3 ? mine.find((x) => x.id === a3) ?? err(404, 'Katılımcı bulunamadı.') : { id: uid(), meetingId: m.id, badgeCode: badgeCode(), createdAt: now(), checkedInAt: null, badgePrintedAt: null, lastMessagedAt: null } as P
  const ph = b.phone ? phone(b.phone as string) ?? err(400, `Geçersiz telefon: ${b.phone}`) : null
  const em = email(b.email as string)
  if (em && mine.some((x) => x.id !== p.id && x.email === em)) err(409, 'Bu e-posta ile kayıtlı bir katılımcı var.')
  if (ph && mine.some((x) => x.id !== p.id && x.phone === ph)) err(409, 'Bu telefon ile kayıtlı bir katılımcı var.')
  Object.assign(p, { fullName: clean(b.fullName, 150) ?? err(400, 'Ad Soyad zorunludur.'), title: clean(b.title, 150), organization: clean(b.organization), email: em, phone: ph, categoryId: (b.categoryId as string) || null, notes: clean(b.notes, 1000) })
  if (!a3) db.participants.push(p)
  audit(a3 ? 'participant.updated' : 'participant.created', p.fullName); return fullP(p, true)
}

// ---------- okutma ----------
function scan(m: M, b: Record<string, unknown>, method: 'Qr' | 'Manual'): ScanResult {
  const u = need('Admin', 'Staff')
  meeting(m.id)
  if (m.status === 'Cancelled' || m.status === 'Completed') err(400, 'Bu toplantı kapalı (iptal edildi veya tamamlandı). Okutma yapılamaz.')
  let p: P | undefined
  let result: CheckInResult
  let message: string
  let rawCode: string | null = null
  if (method === 'Qr') {
    const code = String(b.code ?? '').trim().toUpperCase().slice(0, 64)
    if (!code) err(400, 'QR kod okunamadı.')
    p = db.participants.find((x) => x.badgeCode === code)
    if (!p) { result = 'Unknown'; message = 'Geçersiz kart: bu kod sistemde kayıtlı değil.'; rawCode = code }
    else if (p.meetingId !== m.id) { p = undefined; result = 'WrongMeeting'; message = 'Bu kart başka bir toplantıya ait.'; rawCode = code }
  } else p = db.participants.find((x) => x.id === b.participantId && x.meetingId === m.id) ?? err(404, 'Katılımcı bulunamadı.')
  let firstAt: string | null = null, firstBy: string | null = null
  if (p) {
    if (!p.checkedInAt) { p.checkedInAt = now(); result = 'Accepted'; message = `Hoş geldiniz, ${p.fullName}` }
    else {
      result = 'Duplicate'
      const first = db.checkins.find((c) => c.participantId === p!.id && c.result === 'Accepted')
      firstAt = first?.createdAt ?? p.checkedInAt
      firstBy = db.users.find((x) => x.id === first?.userId)?.fullName ?? null
      const t = new Date(firstAt).toLocaleTimeString('tr-TR', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit' })
      message = `Bu kart ${t} saatinde zaten okutuldu${firstBy ? ` (${firstBy}${first?.gate ? ', ' + first.gate : ''})` : ''}.`
    }
  }
  const lat = typeof b.latitude === 'number' ? b.latitude : null, lng = typeof b.longitude === 'number' ? b.longitude : null
  const dist = lat != null && lng != null && m.latitude != null && m.longitude != null ? Math.round(distance(m.latitude, m.longitude, lat, lng) * 10) / 10 : null
  const gate = clean(b.gate, 40) ?? db.staff.find((x) => x.meetingId === m.id && x.userId === u.id)?.gate ?? null
  db.checkins.push({ id: uid(), meetingId: m.id, participantId: p?.id ?? null, userId: u.id, result: result!, method, latitude: lat, longitude: lng, accuracyMeters: typeof b.accuracy === 'number' ? Math.round(b.accuracy) : null, distanceMeters: dist, gate, rawCode, createdAt: now() })
  const c = withCounts(m)
  return { result: result!, message: message!, participant: p ? desk(p) : null, firstCheckInAt: result! === 'Accepted' ? p!.checkedInAt : firstAt, firstCheckInBy: firstBy, distanceMeters: dist, outsideGeofence: dist != null && dist > m.geofenceMeters, invited: c.invited, attended: c.attended }
}

function checkinDto(c: CI, m: M): CheckIn {
  const p = db.participants.find((x) => x.id === c.participantId)
  return { id: c.id, createdAt: c.createdAt, result: c.result, method: c.method, participantId: c.participantId, participantName: p?.fullName ?? null, organization: p?.organization ?? null, categoryName: cat(p?.categoryId ?? null)?.name ?? null, staffName: db.users.find((u) => u.id === c.userId)?.fullName ?? '?', gate: c.gate, latitude: c.latitude, longitude: c.longitude, accuracyMeters: c.accuracyMeters, distanceMeters: c.distanceMeters, outsideGeofence: c.distanceMeters != null && c.distanceMeters > m.geofenceMeters, rawCode: c.rawCode }
}

function report(m: M): Report {
  const people = db.participants.filter((p) => p.meetingId === m.id)
  const scans = db.checkins.filter((c) => c.meetingId === m.id)
  const accepted = scans.filter((s) => s.result === 'Accepted')
  const attended = people.filter((p) => p.checkedInAt).length
  const byCategory = [...db.categories].sort((x, y) => x.sortOrder - y.sortOrder).map((c) => ({ name: c.name, color: c.color, invited: people.filter((p) => p.categoryId === c.id).length, attended: people.filter((p) => p.categoryId === c.id && p.checkedInAt).length })).filter((c) => c.invited)
  const none = people.filter((p) => !cat(p.categoryId))
  if (none.length) byCategory.push({ name: 'Kategorisiz', color: '#9E9E9E', invited: none.length, attended: none.filter((p) => p.checkedInAt).length })
  const buckets = new Map<string, number>()
  for (const s of accepted) { const t = Date.parse(s.createdAt); const k = new Date(t - (t % 900000)).toISOString(); buckets.set(k, (buckets.get(k) ?? 0) + 1) }
  const staff = new Map<string, { fullName: string; gate: string | null; accepted: number; duplicate: number; rejected: number }>()
  for (const s of scans) {
    const name = db.users.find((u) => u.id === s.userId)?.fullName ?? '?'
    const k = `${name}|${s.gate}`
    const e = staff.get(k) ?? { fullName: name, gate: s.gate, accepted: 0, duplicate: 0, rejected: 0 }
    if (s.result === 'Accepted') e.accepted++; else if (s.result === 'Duplicate') e.duplicate++; else e.rejected++
    staff.set(k, e)
  }
  const pName = (id: string | null) => db.participants.find((p) => p.id === id)
  return {
    meetingId: m.id, title: m.title, invited: people.length, attended, notAttended: people.length - attended, rate: people.length ? Math.round((attended * 1000) / people.length) / 10 : 0,
    totalScans: scans.length, duplicates: scans.filter((s) => s.result === 'Duplicate').length, unknown: scans.filter((s) => s.result === 'Unknown').length,
    wrongMeeting: scans.filter((s) => s.result === 'WrongMeeting').length, outsideGeofence: accepted.filter((s) => (s.distanceMeters ?? 0) > m.geofenceMeters).length,
    manualCheckIns: accepted.filter((s) => s.method === 'Manual').length, byCategory,
    byTime: [...buckets.entries()].sort().map(([start, count]) => ({ start, count })),
    byStaff: [...staff.values()].sort((x, y) => y.accepted - x.accepted),
    locations: scans.filter((s) => s.latitude != null).slice(-1000).map((s) => ({ latitude: s.latitude!, longitude: s.longitude!, result: s.result, name: pName(s.participantId)?.fullName ?? null, time: s.createdAt, outsideGeofence: (s.distanceMeters ?? 0) > m.geofenceMeters })),
    recent: [...accepted].sort((x, y) => y.createdAt.localeCompare(x.createdAt)).slice(0, 12).map((s) => { const p = pName(s.participantId); return { fullName: p?.fullName ?? '?', organization: p?.organization ?? null, categoryName: cat(p?.categoryId ?? null)?.name ?? null, categoryColor: cat(p?.categoryId ?? null)?.color ?? null, time: s.createdAt, staffName: db.users.find((u) => u.id === s.userId)?.fullName ?? '?' } }),
    venueLatitude: m.latitude, venueLongitude: m.longitude, geofenceMeters: m.geofenceMeters, generatedAt: now(),
  }
}

// ---------- mesajlaşma ----------
const settingDefs: [string, string, string, boolean, string?, string?][] = [
  ['smtp.host', 'E-posta (SMTP)', 'SMTP sunucusu', false, undefined, 'ör. smtp.yandex.com, smtp.office365.com'], ['smtp.port', 'E-posta (SMTP)', 'Port', false, '587'],
  ['smtp.security', 'E-posta (SMTP)', 'Güvenlik', false, 'StartTls'], ['smtp.user', 'E-posta (SMTP)', 'Kullanıcı adı', false], ['smtp.password', 'E-posta (SMTP)', 'Şifre', true],
  ['smtp.fromEmail', 'E-posta (SMTP)', 'Gönderen adresi', false], ['smtp.fromName', 'E-posta (SMTP)', 'Gönderen adı', false, 'Toplantı Organizasyonu'],
  ['gupshup.apiKey', 'WhatsApp (Gupshup)', 'API anahtarı', true], ['gupshup.source', 'WhatsApp (Gupshup)', 'Gönderen numara', false, undefined, 'Ülke koduyla, + olmadan'],
  ['gupshup.appName', 'WhatsApp (Gupshup)', 'Uygulama adı (src.name)', false], ['gupshup.apiUrl', 'WhatsApp (Gupshup)', 'API adresi', false, 'https://api.gupshup.io/wa/api/v1'],
  ['sms.provider', 'SMS', 'Sağlayıcı', false, 'None'], ['sms.user', 'SMS', 'Kullanıcı kodu (Netgsm)', false], ['sms.password', 'SMS', 'Şifre (Netgsm)', true],
  ['sms.apiKey', 'SMS', 'API anahtarı (İleti Merkezi)', false], ['sms.apiSecret', 'SMS', 'API gizli anahtarı (İleti Merkezi)', true], ['sms.header', 'SMS', 'Mesaj başlığı', false],
]
// Demo sürümünde hiçbir sağlayıcı gerçekten bağlanmaz: gönderimler her zaman simülasyondur.
const status = () => ({ email: false, whatsApp: false, sms: false, smsProvider: db.settings['sms.provider'] ?? 'None' })

function audience(m: M, b: Record<string, unknown>) {
  const ids = b.participantIds as string[] | null
  const all = db.participants.filter((p) => p.meetingId === m.id)
  if (ids?.length) return all.filter((p) => ids.includes(p.id))
  switch (b.audience) {
    case 'Attended': return all.filter((p) => p.checkedInAt)
    case 'NotAttended': return all.filter((p) => !p.checkedInAt)
    case 'Category': return all.filter((p) => p.categoryId === b.categoryId)
    default: return all
  }
}
const addr = (p: P, ch: unknown) => (ch === 'Email' ? p.email : p.phone)
const campaignDto = (c: CA): Campaign => ({ ...c, categoryName: cat(c.categoryId)?.name ?? null, createdBy: db.users.find((u) => u.id === c.createdById)?.fullName ?? '?' })

function campaigns(method: string, m: M, a3: string | undefined, a4: string | undefined, q: URLSearchParams, b: Record<string, unknown>): unknown {
  need('Admin')
  if (a3 === 'preview') {
    const list = audience(m, b)
    const reach = list.filter((p) => addr(p, b.channel)).length
    return { total: list.length, reachable: reach, missingAddress: list.length - reach, providerConfigured: false } satisfies AudiencePreview
  }
  if (method === 'GET' && !a3) return db.campaigns.filter((c) => c.meetingId === m.id).sort((x, y) => y.createdAt.localeCompare(x.createdAt)).map(campaignDto)
  if (method === 'POST' && !a3) {
    const body = clean(b.body, 20000) ?? err(400, 'Mesaj metni zorunludur.')
    if (b.channel === 'Email' && !clean(b.subject)) err(400, 'E-posta konusu zorunludur.')
    const list = audience(m, b)
    if (!list.length) err(400, 'Seçilen hedef kitlede kimse yok.')
    const c: CA = {
      id: uid(), meetingId: m.id, channel: b.channel as CA['channel'], subject: clean(b.subject, 250), body, audience: (b.audience as CA['audience']) ?? 'All', categoryId: (b.categoryId as string) || null,
      status: 'Queued', total: list.length, sentCount: 0, failedCount: 0, skippedCount: 0, simulated: true, createdById: me().id, createdAt: now(), startedAt: null, completedAt: null,
      providerTemplateId: clean(b.providerTemplateId, 100), providerParams: clean(b.providerParams, 500), includeQr: !!b.includeQr, participantIds: (b.participantIds as string[]) ?? null,
    }
    for (const p of list) {
      const a = addr(p, c.channel)
      db.recipients.push({ id: uid(), campaignId: c.id, participantId: p.id, fullName: p.fullName, address: a, status: a ? 'Pending' : 'Skipped', error: a ? null : c.channel === 'Email' ? 'E-posta adresi yok' : 'Telefon numarası yok', sentAt: null })
    }
    c.skippedCount = list.filter((p) => !addr(p, c.channel)).length
    db.campaigns.push(c)
    audit('campaign.created', `${c.channel}: ${list.length} kişi (simülasyon)`)
    process(c.id)
    return campaignDto(c)
  }
  const c = db.campaigns.find((x) => x.id === a3 && x.meetingId === m.id) ?? err(404, 'Gönderim bulunamadı.')
  if (a4 === 'recipients') {
    const list = db.recipients.filter((r) => r.campaignId === c.id && (!q.get('status') || r.status === q.get('status'))).sort((x, y) => x.fullName.localeCompare(y.fullName, 'tr'))
    return page(list, q, 500)
  }
  if (a4 === 'cancel') { if (c.status !== 'Queued' && c.status !== 'Sending') err(400, 'Bu gönderim artık iptal edilemez.'); c.status = 'Cancelled'; c.completedAt = now(); audit('campaign.cancelled'); return undefined }
  if (a4 === 'retry') return campaignDto(c)
  return campaignDto(c)
}

/** Simülasyon: alıcıları zamanla "gönderildi" yapar (gerçek mesaj gitmez). */
function process(id: string) {
  const tick = () => {
    const c = db.campaigns.find((x) => x.id === id)
    if (!c || c.status === 'Cancelled') return
    c.status = 'Sending'; c.startedAt ??= now()
    const batch = db.recipients.filter((r) => r.campaignId === id && r.status === 'Pending').slice(0, 4)
    for (const r of batch) {
      r.status = 'Sent'; r.sentAt = now(); c.sentCount++
      const p = db.participants.find((x) => x.id === r.participantId); if (p) p.lastMessagedAt = now()
    }
    if (!db.recipients.some((r) => r.campaignId === id && r.status === 'Pending')) { c.status = 'Completed'; c.completedAt = now(); save(); return }
    save(); setTimeout(tick, 350)
  }
  setTimeout(tick, 400)
}

// ---------- Excel ----------
async function excelTemplate() {
  const { default: write } = await import('write-excel-file/browser')
  const H = (v: string) => ({ value: v, fontWeight: 'bold' as const, color: '#FFFFFF', backgroundColor: '#1F3A93' })
  return write([
    ['Ad Soyad', 'Unvan', 'Kurum', 'E-posta', 'Telefon', 'Kategori', 'Not'].map(H),
    ['Ayşe Yılmaz', 'Genel Müdür', 'Örnek A.Ş.', 'ayse@ornek.com', '0532 111 22 33', 'VIP', ''],
    ['Mehmet Demir', 'Satış Müdürü', 'Demir Ltd.', 'mehmet@demir.com.tr', '5321234567', 'Katılımcı', 'Vejetaryen menü'],
    ['Zeynep Kaya', 'Konuşmacı', 'Üniversite', 'zeynep@uni.edu.tr', '+90 533 765 43 21', 'Konuşmacı', ''],
  ], { sheet: 'Katılımcılar', columns: [{ width: 22 }, { width: 18 }, { width: 18 }, { width: 26 }, { width: 18 }, { width: 14 }, { width: 20 }] }).toBlob()
}

const headerMap: Record<string, string> = {
  'ad soyad': 'full', 'adi soyadi': 'full', adsoyad: 'full', isim: 'full', 'isim soyisim': 'full', katilimci: 'full', name: 'full', 'full name': 'full',
  ad: 'first', adi: 'first', 'first name': 'first', soyad: 'last', soyadi: 'last', soyisim: 'last', 'last name': 'last', surname: 'last',
  unvan: 'title', unvani: 'title', gorev: 'title', gorevi: 'title', pozisyon: 'title', title: 'title',
  kurum: 'org', kurumu: 'org', firma: 'org', sirket: 'org', organization: 'org', company: 'org',
  'e-posta': 'email', eposta: 'email', 'e-mail': 'email', email: 'email', mail: 'email', 'e posta': 'email',
  telefon: 'phone', tel: 'phone', gsm: 'phone', cep: 'phone', 'cep telefonu': 'phone', phone: 'phone', mobile: 'phone',
  kategori: 'cat', grup: 'cat', tip: 'cat', category: 'cat', not: 'notes', notlar: 'notes', aciklama: 'notes', notes: 'notes',
}

async function importExcel(m: M, form: FormData, q: URLSearchParams): Promise<ImportResult> {
  need('Admin')
  const file = form.get('file') as File
  if (!file || !file.name.toLowerCase().endsWith('.xlsx')) err(400, 'Yalnız .xlsx (Excel) dosyası yüklenebilir.')
  if (file.size > 10 * 1024 * 1024) err(400, 'Dosya 10 MB\'tan büyük.')
  const sig = new Uint8Array(await file.slice(0, 2).arrayBuffer())
  if (sig[0] !== 0x50 || sig[1] !== 0x4b) err(400, 'Dosya geçerli bir Excel dosyası değil.')
  const { readSheet } = await import('read-excel-file/browser')
  let rows: unknown[][]
  try { rows = (await readSheet(file)) as unknown[][] } catch { return err(400, 'Excel dosyası okunamadı.') }
  if (!rows.length) err(400, 'Excel dosyası boş.')
  const cols: Record<string, number> = {}
  rows[0].forEach((h, i) => { const k = headerMap[normalize(String(h ?? ''))]; if (k && cols[k] === undefined) cols[k] = i })
  if (cols.full === undefined && cols.first === undefined) err(400, 'İlk satırda "Ad Soyad" (veya "Ad" ve "Soyad") sütunu bulunamadı. Örnek şablonu indirip kullanabilirsiniz.')
  const dry = q.get('dryRun') !== 'false', upd = q.get('updateExisting') === 'true'
  const get = (r: unknown[], k: string) => (cols[k] === undefined || r[cols[k]] == null ? null : String(r[cols[k]]).trim() || null)
  const existing = db.participants.filter((p) => p.meetingId === m.id)
  const seenE = new Set<string>(), seenP = new Set<string>()
  const errors: ImportResult['errors'] = [], preview: ImportResult['preview'] = []
  let added = 0, updated = 0, skipped = 0
  rows.slice(1).forEach((r, i) => {
    const row = i + 2
    const name = clean(get(r, 'full') ?? [get(r, 'first'), get(r, 'last')].filter(Boolean).join(' '), 150)
    if (!name) { if ([get(r, 'email'), get(r, 'phone'), get(r, 'org')].some(Boolean)) { errors.push({ row, message: 'Ad Soyad boş.' }); skipped++ } return }
    let em: string | null
    try { em = email(get(r, 'email')) } catch (e) { errors.push({ row, message: (e as Error).message }); skipped++; return }
    const ph = phone(get(r, 'phone'))
    if (get(r, 'phone') && !ph) { errors.push({ row, message: `Geçersiz telefon: ${get(r, 'phone')}` }); skipped++; return }
    if ((em && seenE.has(em)) || (ph && seenP.has(ph))) { errors.push({ row, message: 'Dosyada tekrar eden kişi (aynı e-posta/telefon).' }); skipped++; return }
    if (em) seenE.add(em); if (ph) seenP.add(ph)
    const catName = clean(get(r, 'cat'), 60)
    let c = catName ? db.categories.find((x) => normalize(x.name) === normalize(catName)) : undefined
    if (catName && !c && !dry) { c = { id: uid(), name: catName, color: '#00838F', sortOrder: db.categories.length + 1 }; db.categories.push(c) }
    const match = existing.find((p) => (em && p.email === em) || (ph && p.phone === ph))
    let action: string
    if (match) {
      if (!upd) { skipped++; action = 'Atlandı (zaten kayıtlı)' }
      else { updated++; action = 'Güncellenecek'; if (!dry) Object.assign(match, { fullName: name, title: clean(get(r, 'title'), 150) ?? match.title, organization: clean(get(r, 'org')) ?? match.organization, email: em ?? match.email, phone: ph ?? match.phone, categoryId: c?.id ?? match.categoryId }) }
    } else {
      added++; action = 'Eklenecek'
      if (!dry) db.participants.push({ id: uid(), meetingId: m.id, fullName: name, title: clean(get(r, 'title'), 150), organization: clean(get(r, 'org')), email: em, phone: ph, categoryId: c?.id ?? null, badgeCode: badgeCode(), notes: clean(get(r, 'notes'), 1000), checkedInAt: null, badgePrintedAt: null, lastMessagedAt: null, createdAt: now() })
    }
    if (preview.length < 50) preview.push({ row, fullName: name, title: clean(get(r, 'title'), 150), organization: clean(get(r, 'org')), email: em, phone: ph, category: catName, action })
  })
  if (!dry) {
    db.imports.unshift({ id: uid(), fileName: file.name, totalRows: rows.length - 1, added, updated, skipped, createdBy: me().fullName, createdAt: now(), meetingId: m.id } as ImportBatch)
    audit('participants.imported', `${file.name}: +${added}, ~${updated}, atlanan ${skipped}`)
  }
  return { dryRun: dry, totalRows: rows.length - 1, added, updated, skipped, errors, preview }
}

async function exportExcel(m: M) {
  const { default: write } = await import('write-excel-file/browser')
  const r = report(m)
  const tr = (s: string | null) => (s ? new Date(s).toLocaleString('tr-TR', { timeZone: 'Europe/Istanbul' }) : '')
  const H = (v: string) => ({ value: v, fontWeight: 'bold' as const, color: '#FFFFFF', backgroundColor: '#1F3A93' })
  const people = db.participants.filter((p) => p.meetingId === m.id).sort((x, y) => x.fullName.localeCompare(y.fullName, 'tr'))
  const scans = db.checkins.filter((c) => c.meetingId === m.id).map((c) => checkinDto(c, m))
  const label = { Accepted: 'Kabul', Duplicate: 'Tekrar', Unknown: 'Geçersiz kart', WrongMeeting: 'Başka toplantı' }
  audit('report.exported', m.title)
  return write([
    { sheet: 'Özet', columns: [{ width: 28 }, { width: 22 }, { width: 12 }, { width: 12 }], data: [
      [{ value: m.title, fontWeight: 'bold' as const, fontSize: 14 }], [],
      ['Davetli', r.invited], ['Katılan', r.attended], ['Katılmayan', r.notAttended], ['Katılım oranı (%)', r.rate], ['Toplam okutma', r.totalScans],
      ['Tekrar okutma', r.duplicates], ['Geçersiz kart', r.unknown + r.wrongMeeting], ['Elle giriş', r.manualCheckIns], ['Rapor saati', tr(r.generatedAt)], [],
      ['Kategori', 'Davetli', 'Katılan', 'Oran (%)'].map(H), ...r.byCategory.map((c) => [c.name, c.invited, c.attended, c.invited ? Math.round((c.attended * 1000) / c.invited) / 10 : 0]),
    ] },
    { sheet: 'Katılımcılar', columns: [{ width: 22 }, { width: 18 }, { width: 18 }, { width: 12 }, { width: 26 }, { width: 15 }, { width: 10 }, { width: 20 }], data: [
      ['Ad Soyad', 'Unvan', 'Kurum', 'Kategori', 'E-posta', 'Telefon', 'Durum', 'Giriş saati'].map(H),
      ...people.map((p) => [p.fullName, p.title ?? '', p.organization ?? '', cat(p.categoryId)?.name ?? '', p.email ?? '', p.phone ?? '', p.checkedInAt ? 'Geldi' : 'Gelmedi', tr(p.checkedInAt)]),
    ] },
    { sheet: 'Okutmalar', columns: [{ width: 20 }, { width: 14 }, { width: 8 }, { width: 22 }, { width: 16 }, { width: 8 }, { width: 11 }, { width: 11 }, { width: 10 }], data: [
      ['Zaman', 'Sonuç', 'Yöntem', 'Katılımcı', 'Görevli', 'Kapı', 'Enlem', 'Boylam', 'Uzaklık (m)'].map(H),
      ...scans.map((c) => [tr(c.createdAt), label[c.result], c.method === 'Qr' ? 'QR' : 'Elle', c.participantName ?? c.rawCode ?? '', c.staffName, c.gate ?? '', c.latitude ?? '', c.longitude ?? '', c.distanceMeters ?? '']),
    ] },
  ]).toBlob()
}

// ---------- demo verisi ----------
export function resetDemo() {
  localStorage.removeItem(KEY)
  sessionStorage.removeItem(SESSION)
  db = seed()
  save()
}

function load(): DB {
  try { const d = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (d?.v === 2) return d } catch { /* bozuk veri */ }
  const d = seed()
  try { localStorage.setItem(KEY, JSON.stringify(d)) } catch { /* yok say */ }
  return d
}

function seed(): DB {
  const t0 = new Date(); t0.setUTCHours(7, 0, 0, 0) // bugün 10:00 (TR)
  const iso = (min: number) => new Date(t0.getTime() + min * 60000).toISOString()
  const mk = (userName: string, fullName: string, role: Role, password: string, must = false): U => ({ id: uid(), userName, fullName, email: null, phone: null, role, isActive: true, lastLoginAt: null, lockoutEnd: null, mustChangePassword: must, createdAt: now(), password, failed: 0, stamp: uid() })
  const admin = mk('admin', 'Sistem Yöneticisi', 'Admin', 'Admin2026!guvenli')
  const g1 = mk('gorevli1', 'Ali Kapı', 'Staff', 'Gorevli2026!'), g2 = mk('gorevli2', 'Elif Giriş', 'Staff', 'Gorevli2026!'), v = mk('izleyici', 'Rapor İzleyici', 'Viewer', 'Gorevli2026!')
  const cats: C[] = [['VIP', '#C62828'], ['Konuşmacı', '#6A1B9A'], ['Katılımcı', '#1565C0'], ['Basın', '#EF6C00'], ['Organizasyon', '#2E7D32']].map(([name, color], i) => ({ id: uid(), name, color, sortOrder: i + 1 }))
  const m: M = { id: uid(), title: '2026 Yıl Sonu Bayi Toplantısı', description: 'Bölge bayileriyle yıllık değerlendirme ve 2027 hedefleri.', venue: 'Denizli Kongre Merkezi - Salon A', address: 'Sırakapılar, Denizli', startsAt: iso(0), endsAt: iso(360), latitude: 37.7765, longitude: 29.0864, geofenceMeters: 300, status: 'Active', createdAt: now() }
  const first = ['Ayşe', 'Mehmet', 'Zeynep', 'Mustafa', 'Fatma', 'Ahmet', 'Elif', 'Hüseyin', 'Emine', 'Murat', 'Selin', 'Burak', 'Merve', 'Emre', 'Derya', 'Can', 'Gizem', 'Oğuz', 'Büşra', 'Kerem']
  const last = ['Yılmaz', 'Kaya', 'Demir', 'Şahin', 'Çelik', 'Yıldız', 'Aydın', 'Öztürk', 'Arslan', 'Doğan', 'Kılıç', 'Aslan', 'Koç', 'Kurt', 'Özdemir']
  const orgs = ['Ege Ticaret', 'Pamukkale Tekstil', 'Denizli Yapı', 'Anadolu Gıda', 'Lider Otomotiv', 'Merkez Bayi', 'Kuzey Lojistik', 'Güney Enerji']
  const titles = ['Genel Müdür', 'Bayi Sahibi', 'Satış Müdürü', 'Bölge Sorumlusu', 'Pazarlama Uzmanı', 'Finans Müdürü']
  const people: P[] = Array.from({ length: 64 }, (_, i) => ({
    id: uid(), meetingId: m.id, fullName: `${first[i % 20]} ${last[(i * 7) % 15]}`, title: titles[i % 6], organization: orgs[i % 8],
    email: `katilimci${i + 1}@ornek.com.tr`, phone: `90532${String(1000000 + ((i * 7919) % 8999999)).padStart(7, '0')}`,
    categoryId: cats[i < 6 ? 0 : i < 10 ? 1 : i < 56 ? 2 : i < 61 ? 3 : 4].id, badgeCode: badgeCode(), notes: null, checkedInAt: null, badgePrintedAt: null, lastMessagedAt: null, createdAt: now(),
  }))
  const checkins: CI[] = []
  people.slice(0, 41).forEach((p, i) => {
    const t = iso(-30 + i * 1.8 + Math.random()), gate = i % 2
    p.checkedInAt = t
    checkins.push({ id: uid(), meetingId: m.id, participantId: p.id, userId: (gate ? g2 : g1).id, result: 'Accepted', method: i % 13 === 5 ? 'Manual' : 'Qr', latitude: 37.7765 + (gate ? -0.00015 : 0.0002) + Math.random() * 0.0001, longitude: 29.0864 + (gate ? -0.0002 : 0.0001) + Math.random() * 0.0001, accuracyMeters: 8 + Math.round(Math.random() * 20), distanceMeters: 15 + Math.round(Math.random() * 25), gate: gate ? 'Kapı 2' : 'Kapı 1', rawCode: null, createdAt: t })
  })
  checkins.push({ id: uid(), meetingId: m.id, participantId: people[3].id, userId: g2.id, result: 'Duplicate', method: 'Qr', latitude: 37.7764, longitude: 29.0862, accuracyMeters: 12, distanceMeters: 22, gate: 'Kapı 2', rawCode: null, createdAt: iso(20) })
  checkins.push({ id: uid(), meetingId: m.id, participantId: null, userId: g1.id, result: 'Unknown', method: 'Qr', latitude: 37.7767, longitude: 29.0865, accuracyMeters: 10, distanceMeters: 18, gate: 'Kapı 1', rawCode: 'HTTPS://ORNEK.COM/ESKI-KART', createdAt: iso(25) })
  const tpl = (name: string, channel: Template['channel'], body: string, subject: string | null = null, includeQr = false, providerParams: string | null = null): Template =>
    ({ id: uid(), name, channel, subject, body, providerTemplateId: null, providerParams, includeQr, isActive: true, createdAt: now() })
  return {
    v: 2, users: [admin, g1, g2, v], categories: cats, meetings: [m],
    staff: [{ meetingId: m.id, userId: g1.id, gate: 'Kapı 1' }, { meetingId: m.id, userId: g2.id, gate: 'Kapı 2' }],
    participants: people, checkins,
    templates: [
      tpl('Davetiye (QR kodlu)', 'Email', 'Sayın {AdSoyad},\n\n{Tarih} günü saat {Saat}\'te {Yer} adresinde gerçekleşecek "{Toplanti}" toplantımıza davetlisiniz.\n\nAdres: {Adres}\n\nGirişte aşağıdaki QR kodu veya size verilecek yaka kartını okutmanız yeterlidir.\n\nSaygılarımızla', 'Davetlisiniz: {Toplanti}', true),
      tpl('Hatırlatma', 'WhatsApp', 'Merhaba {AdSoyad}, {Toplanti} toplantısı {Tarih} saat {Saat}\'te {Yer}\'de başlıyor. Görüşmek üzere!', null, false, 'AdSoyad,Toplanti,Tarih,Saat,Yer'),
      tpl('Hatırlatma SMS', 'Sms', 'Sayin {AdSoyad}, {Toplanti} {Tarih} {Saat} - {Yer}. Giriste yaka kartinizi okutunuz.'),
      tpl('Katılım teşekkürü', 'Email', 'Sayın {AdSoyad},\n\n"{Toplanti}" toplantımıza katıldığınız için teşekkür ederiz.\n\nSaygılarımızla', 'Katılımınız için teşekkürler'),
    ],
    campaigns: [], recipients: [], settings: {}, audit: [], imports: [],
  }
}

db = load()
