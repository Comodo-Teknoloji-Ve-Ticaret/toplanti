import { Box, CircularProgress } from '@mui/material'
import { lazy, Suspense, type ReactNode } from 'react'
import { Navigate, Route, Routes, useLocation } from 'react-router-dom'
import type { Role } from './api/types'
import { useAuth } from './auth/AuthContext'
import AppLayout from './layout/AppLayout'
import LoginPage from './pages/LoginPage'

const DashboardPage = lazy(() => import('./pages/DashboardPage'))
const MeetingsPage = lazy(() => import('./pages/MeetingsPage'))
const MeetingDetailPage = lazy(() => import('./pages/meeting/MeetingDetailPage'))
const ScanPage = lazy(() => import('./pages/ScanPage'))
const BadgePrintPage = lazy(() => import('./pages/BadgePrintPage'))
const TemplatesPage = lazy(() => import('./pages/TemplatesPage'))
const CategoriesPage = lazy(() => import('./pages/CategoriesPage'))
const UsersPage = lazy(() => import('./pages/UsersPage'))
const SettingsPage = lazy(() => import('./pages/SettingsPage'))
const AuditPage = lazy(() => import('./pages/AuditPage'))
const ProfilePage = lazy(() => import('./pages/ProfilePage'))

const Loading = () => (
  <Box sx={{ display: 'grid', placeItems: 'center', minHeight: '50vh' }}><CircularProgress /></Box>
)

function Guard({ roles, children }: { roles?: Role[]; children: ReactNode }) {
  const { user, ready } = useAuth()
  const loc = useLocation()
  if (!ready) return <Loading />
  if (!user) return <Navigate to="/giris" replace state={{ from: loc.pathname }} />
  if (user.mustChangePassword && loc.pathname !== '/profil') return <Navigate to="/profil" replace />
  if (roles && !roles.includes(user.role)) return <Navigate to={user.role === 'Staff' ? '/okut' : '/'} replace />
  return <>{children}</>
}

export default function App() {
  return (
    <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/giris" element={<LoginPage />} />
        <Route path="/yaka-karti/:meetingId" element={<Guard roles={['Admin']}><BadgePrintPage /></Guard>} />
        <Route element={<Guard><AppLayout /></Guard>}>
          <Route index element={<Guard roles={['Admin', 'Viewer']}><DashboardPage /></Guard>} />
          <Route path="toplantilar" element={<MeetingsPage />} />
          <Route path="toplantilar/:id/*" element={<Guard roles={['Admin', 'Viewer']}><MeetingDetailPage /></Guard>} />
          <Route path="okut" element={<Guard roles={['Admin', 'Staff']}><ScanPage /></Guard>} />
          <Route path="okut/:meetingId" element={<Guard roles={['Admin', 'Staff']}><ScanPage /></Guard>} />
          <Route path="sablonlar" element={<Guard roles={['Admin']}><TemplatesPage /></Guard>} />
          <Route path="kategoriler" element={<Guard roles={['Admin']}><CategoriesPage /></Guard>} />
          <Route path="kullanicilar" element={<Guard roles={['Admin']}><UsersPage /></Guard>} />
          <Route path="entegrasyonlar" element={<Guard roles={['Admin']}><SettingsPage /></Guard>} />
          <Route path="islem-kayitlari" element={<Guard roles={['Admin']}><AuditPage /></Guard>} />
          <Route path="profil" element={<ProfilePage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
