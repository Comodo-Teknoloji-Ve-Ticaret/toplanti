import { Box, Card, CardContent, LinearProgress, Stack, Typography } from '@mui/material'
import type { ReactNode } from 'react'

interface Props { label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode; color?: string; progress?: number }

export default function StatCard({ label, value, hint, icon, color = 'primary.main', progress }: Props) {
  return (
    <Card sx={{ height: '100%' }}>
      <CardContent>
        <Stack direction="row" justifyContent="space-between" alignItems="flex-start">
          <Box>
            <Typography variant="body2" color="text.secondary" fontWeight={500}>{label}</Typography>
            <Typography variant="h4" sx={{ mt: 0.5, fontVariantNumeric: 'tabular-nums' }}>{value}</Typography>
          </Box>
          {icon && <Box sx={{ color, bgcolor: 'action.hover', borderRadius: 2, p: 1, display: 'flex' }}>{icon}</Box>}
        </Stack>
        {progress !== undefined && <LinearProgress variant="determinate" value={Math.min(100, progress)} sx={{ mt: 1.5, height: 8, borderRadius: 4 }} />}
        {hint && <Typography variant="caption" color="text.secondary" sx={{ mt: 1, display: 'block' }}>{hint}</Typography>}
      </CardContent>
    </Card>
  )
}
