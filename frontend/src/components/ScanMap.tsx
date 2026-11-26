import { Circle, CircleMarker, MapContainer, TileLayer, Tooltip } from 'react-leaflet'
import type { Report } from '../api/types'
import { fmtTime, resultLabel } from '../lib/format'

const color = { Accepted: '#2E7D32', Duplicate: '#ED6C02', Unknown: '#D32F2F', WrongMeeting: '#D32F2F' } as const

export default function ScanMap({ report }: { report: Report }) {
  const first = report.locations[0]
  const center: [number, number] = report.venueLatitude != null && report.venueLongitude != null
    ? [report.venueLatitude, report.venueLongitude]
    : first ? [first.latitude, first.longitude] : [39.0, 35.0]
  const zoom = report.venueLatitude != null || first ? 17 : 5
  return (
    <MapContainer center={center} zoom={zoom} style={{ height: '100%', width: '100%' }} scrollWheelZoom={false}>
      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; OpenStreetMap" maxZoom={19} />
      {report.venueLatitude != null && report.venueLongitude != null && (
        <Circle center={[report.venueLatitude, report.venueLongitude]} radius={report.geofenceMeters} pathOptions={{ color: '#1F3A93', fillOpacity: 0.06, weight: 1.5, dashArray: '6 4' }} />
      )}
      {report.locations.map((l, i) => (
        <CircleMarker key={i} center={[l.latitude, l.longitude]} radius={6} pathOptions={{ color: '#fff', weight: 1.5, fillColor: l.outsideGeofence ? '#7B1FA2' : color[l.result], fillOpacity: 0.9 }}>
          <Tooltip>{l.name ?? 'Bilinmeyen kart'} · {resultLabel[l.result]} · {fmtTime(l.time)}{l.outsideGeofence ? ' · KONUM DIŞI' : ''}</Tooltip>
        </CircleMarker>
      ))}
    </MapContainer>
  )
}
