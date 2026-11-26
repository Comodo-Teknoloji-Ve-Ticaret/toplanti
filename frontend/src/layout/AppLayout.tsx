import DashboardIcon from '@mui/icons-material/SpaceDashboardOutlined'
import EventIcon from '@mui/icons-material/EventOutlined'
import QrIcon from '@mui/icons-material/QrCodeScannerOutlined'
import MailIcon from '@mui/icons-material/ForwardToInboxOutlined'
import PeopleIcon from '@mui/icons-material/ManageAccountsOutlined'
import LabelIcon from '@mui/icons-material/LabelOutlined'
import SettingsIcon from '@mui/icons-material/SettingsInputComponentOutlined'
import HistoryIcon from '@mui/icons-material/ManageHistoryOutlined'
import MenuIcon from '@mui/icons-material/Menu'
import LogoutIcon from '@mui/icons-material/Logout'
import KeyIcon from '@mui/icons-material/KeyOutlined'
import DarkIcon from '@mui/icons-material/DarkModeOutlined'
import LightIcon from '@mui/icons-material/LightModeOutlined'
import {
  AppBar, Avatar, Box, Divider, Drawer, IconButton, List, ListItemButton, ListItemIcon, ListItemText, ListSubheader, Menu, MenuItem,
  Stack, Toolbar, Tooltip, Typography, useColorScheme, useMediaQuery, useTheme,
} from '@mui/material'
import { useState, type ReactNode } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import type { Role } from '../api/types'
import { DEMO } from '../api/client'
import { roleLabel, useAuth } from '../auth/AuthContext'
import DemoBanner from '../demo/DemoBanner'
import { appPath } from '../lib/paths'

const W = 248

interface Item { to: string; label: string; icon: ReactNode; roles: Role[]; group: string }
const items: Item[] = [
  { to: '/', label: 'Pano', icon: <DashboardIcon />, roles: ['Admin', 'Viewer'], group: 'Etkinlik' },
  { to: '/toplantilar', label: 'Toplantılar', icon: <EventIcon />, roles: ['Admin', 'Viewer', 'Staff'], group: 'Etkinlik' },
  { to: '/okut', label: 'QR Okut', icon: <QrIcon />, roles: ['Admin', 'Staff'], group: 'Etkinlik' },
  { to: '/sablonlar', label: 'Mesaj Şablonları', icon: <MailIcon />, roles: ['Admin'], group: 'Yönetim' },
  { to: '/kategoriler', label: 'Kategoriler', icon: <LabelIcon />, roles: ['Admin'], group: 'Yönetim' },
  { to: '/kullanicilar', label: 'Kullanıcılar ve Roller', icon: <PeopleIcon />, roles: ['Admin'], group: 'Yönetim' },
  { to: '/entegrasyonlar', label: 'Entegrasyonlar', icon: <SettingsIcon />, roles: ['Admin'], group: 'Yönetim' },
  { to: '/islem-kayitlari', label: 'İşlem Kayıtları', icon: <HistoryIcon />, roles: ['Admin'], group: 'Yönetim' },
]

export default function AppLayout() {
  const { user, logout } = useAuth()
  const theme = useTheme()
  const desktop = useMediaQuery(theme.breakpoints.up('md'))
  const [open, setOpen] = useState(false)
  const [menu, setMenu] = useState<HTMLElement | null>(null)
  const nav = useNavigate()
  const loc = useLocation()
  const { mode, setMode } = useColorScheme()
  if (!user) return null
  const visible = items.filter((i) => i.roles.includes(user.role))
  const groups = [...new Set(visible.map((i) => i.group))]

  const drawer = (
    <Box sx={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <Toolbar sx={{ gap: 1.5 }}>
        <Box component="img" src={appPath('/favicon.svg')} alt="" sx={{ width: 34, height: 34 }} />
        <Box>
          <Typography fontWeight={800} lineHeight={1.1}>Toplantı Takip</Typography>
          <Typography variant="caption" color="text.secondary">Katılımcı & giriş yönetimi</Typography>
        </Box>
      </Toolbar>
      <Divider />
      {groups.map((g) => (
        <List key={g} dense subheader={<ListSubheader sx={{ bgcolor: 'transparent', lineHeight: '36px' }}>{g}</ListSubheader>}>
          {visible.filter((i) => i.group === g).map((i) => (
            <ListItemButton
              key={i.to}
              component={NavLink}
              to={i.to}
              end={i.to === '/'}
              onClick={() => setOpen(false)}
              sx={{ mx: 1, borderRadius: 2, '&.active': { bgcolor: 'action.selected', color: 'primary.main', '& .MuiListItemIcon-root': { color: 'primary.main' } } }}
            >
              <ListItemIcon sx={{ minWidth: 38 }}>{i.icon}</ListItemIcon>
              <ListItemText primary={i.label} />
            </ListItemButton>
          ))}
        </List>
      ))}
      <Box sx={{ flex: 1 }} />
      <Box sx={{ p: 2, color: 'text.secondary' }}>
        <Typography variant="caption">Comodo Teknoloji · v1.0</Typography>
      </Box>
    </Box>
  )

  const fullBleed = loc.pathname.startsWith('/okut')

  return (
    <Box sx={{ display: 'flex', minHeight: '100vh' }}>
      <AppBar position="fixed" color="inherit" elevation={0} sx={{ borderBottom: 1, borderColor: 'divider', bgcolor: 'background.paper', width: { md: `calc(100% - ${W}px)` }, ml: { md: `${W}px` } }}>
        <Toolbar>
          {!desktop && (
            <IconButton edge="start" onClick={() => setOpen(true)} sx={{ mr: 1 }} aria-label="Menü"><MenuIcon /></IconButton>
          )}
          {!desktop && <Typography fontWeight={800}>Toplantı Takip</Typography>}
          <Box sx={{ flex: 1 }} />
          <Tooltip title={mode === 'dark' ? 'Açık tema' : 'Koyu tema'}>
            <IconButton onClick={() => setMode(mode === 'dark' ? 'light' : 'dark')}>{mode === 'dark' ? <LightIcon /> : <DarkIcon />}</IconButton>
          </Tooltip>
          <Stack direction="row" spacing={1} alignItems="center" sx={{ cursor: 'pointer', ml: 1 }} onClick={(e) => setMenu(e.currentTarget)}>
            <Avatar sx={{ width: 34, height: 34, bgcolor: 'primary.main', fontSize: 15 }}>{user.fullName.slice(0, 1)}</Avatar>
            {desktop && (
              <Box>
                <Typography variant="body2" fontWeight={600} lineHeight={1.2}>{user.fullName}</Typography>
                <Typography variant="caption" color="text.secondary">{roleLabel[user.role]}</Typography>
              </Box>
            )}
          </Stack>
          <Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(null)}>
            <MenuItem onClick={() => { setMenu(null); nav('/profil') }}><ListItemIcon><KeyIcon fontSize="small" /></ListItemIcon>Şifre değiştir</MenuItem>
            <MenuItem onClick={async () => { setMenu(null); await logout(); nav('/giris') }}><ListItemIcon><LogoutIcon fontSize="small" /></ListItemIcon>Çıkış yap</MenuItem>
          </Menu>
        </Toolbar>
      </AppBar>
      <Drawer
        variant={desktop ? 'permanent' : 'temporary'}
        open={desktop || open}
        onClose={() => setOpen(false)}
        sx={{ width: W, flexShrink: 0, '& .MuiDrawer-paper': { width: W, boxSizing: 'border-box' } }}
      >
        {drawer}
      </Drawer>
      <Box component="main" sx={{ flex: 1, minWidth: 0, px: fullBleed ? { xs: 0, md: 3 } : { xs: 2, md: 3 }, pb: 3, pt: { xs: fullBleed ? 7 : 9, sm: 11 } }}>
        {DEMO && !fullBleed && <DemoBanner />}
        <Outlet />
      </Box>
    </Box>
  )
}
