/** Uygulama içi mutlak adres (GitHub Pages'te /toplanti/ alt yolu dahil). */
export const appPath = (p: string) => import.meta.env.BASE_URL.replace(/\/$/, '') + p
export const appUrl = (p: string) => window.location.origin + appPath(p)
