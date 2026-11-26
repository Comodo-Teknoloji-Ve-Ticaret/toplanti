import type { User } from './types'

/**
 * API istemcisi. Erişim anahtarı yalnız bellekte tutulur (localStorage'a yazılmaz → XSS ile çalınamaz).
 * Yenileme anahtarı httpOnly çerezde; 401 gelirse bir kez sessizce yenilenir.
 */
const BASE = (import.meta.env.VITE_API_URL as string | undefined)?.replace(/\/$/, '') ?? ''
/** GitHub Pages demo: istekler tarayıcı içi taklit API'ye gider (veriler bu cihazda). */
export const DEMO = import.meta.env.VITE_DEMO === 'true'
const mock = () => import('../demo/mockApi')

let accessToken: string | null = null
let refreshing: Promise<boolean> | null = null
let onSession: ((user: User | null) => void) | null = null

export class ApiError extends Error {
  status: number
  errors?: Record<string, string[]>
  constructor(status: number, message: string, errors?: Record<string, string[]>) {
    super(message)
    this.status = status
    this.errors = errors
  }
}

export function setSessionListener(fn: (user: User | null) => void) {
  onSession = fn
}

interface TokenResponse {
  accessToken: string
  expiresAt: string
  user: User
}

function accept(r: TokenResponse) {
  accessToken = r.accessToken
  onSession?.(r.user)
  return r.user
}

export async function refreshSession(): Promise<boolean> {
  if (!refreshing) {
    refreshing = (async () => {
      if (DEMO) {
        try { accept((await (await mock()).mockRequest('POST', '/auth/refresh')) as TokenResponse); return true }
        catch { accessToken = null; onSession?.(null); return false }
        finally { setTimeout(() => (refreshing = null), 0) }
      }
      try {
        const res = await fetch(`${BASE}/api/auth/refresh`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'X-Requested-With': 'toplanti' },
        })
        if (!res.ok) {
          accessToken = null
          onSession?.(null)
          return false
        }
        accept(await res.json())
        return true
      } catch {
        return false
      } finally {
        setTimeout(() => (refreshing = null), 0)
      }
    })()
  }
  return refreshing
}

async function parseError(res: Response): Promise<ApiError> {
  try {
    const body = await res.json()
    return new ApiError(res.status, body.title ?? `Hata (${res.status})`, body.errors)
  } catch {
    return new ApiError(res.status, res.status === 429 ? 'Çok fazla istek. Biraz bekleyin.' : `Sunucu hatası (${res.status})`)
  }
}

export async function request<T>(method: string, path: string, body?: unknown, retry = true): Promise<T> {
  if (DEMO) return (await mock()).mockRequest(method, path, body) as Promise<T>
  const headers: Record<string, string> = { 'X-Requested-With': 'toplanti' }
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`
  let payload: BodyInit | undefined
  if (body instanceof FormData) payload = body
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }
  let res: Response
  try {
    res = await fetch(`${BASE}/api${path}`, { method, headers, body: payload, credentials: 'include' })
  } catch {
    throw new ApiError(0, 'Sunucuya ulaşılamıyor. İnternet bağlantınızı kontrol edin.')
  }
  if (res.status === 401 && retry && !path.startsWith('/auth/')) {
    if (await refreshSession()) return request<T>(method, path, body, false)
  }
  if (!res.ok) throw await parseError(res)
  if (res.status === 204) return undefined as T
  const type = res.headers.get('content-type') ?? ''
  return (type.includes('json') ? res.json() : res.blob()) as Promise<T>
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body),
  put: <T>(path: string, body?: unknown) => request<T>('PUT', path, body),
  del: <T>(path: string) => request<T>('DELETE', path),
}

export async function login(userName: string, password: string) {
  return accept(await request<TokenResponse>('POST', '/auth/login', { userName, password }))
}

export async function logout() {
  try {
    await request('POST', '/auth/logout')
  } finally {
    accessToken = null
    onSession?.(null)
  }
}

/** Dosya indirme (Excel rapor/şablon): yetkili istekle alınır, tarayıcıya kaydettirilir. */
export async function download(path: string, fallbackName: string) {
  const blob = await request<Blob>('GET', path)
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = fallbackName
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export function qs(params: Record<string, string | number | boolean | null | undefined>) {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v))
  const s = p.toString()
  return s ? `?${s}` : ''
}
