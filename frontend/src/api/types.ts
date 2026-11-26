export type Role = 'Admin' | 'Staff' | 'Viewer'
export type MeetingStatus = 'Draft' | 'Active' | 'Completed' | 'Cancelled'
export type CheckInResult = 'Accepted' | 'Duplicate' | 'Unknown' | 'WrongMeeting'
export type Channel = 'Email' | 'WhatsApp' | 'Sms'
export type Audience = 'All' | 'Attended' | 'NotAttended' | 'Category'
export type CampaignStatus = 'Queued' | 'Sending' | 'Completed' | 'Failed' | 'Cancelled'
export type RecipientStatus = 'Pending' | 'Sent' | 'Failed' | 'Skipped'

export interface User {
  id: string
  userName: string
  fullName: string
  email: string | null
  phone: string | null
  role: Role
  isActive: boolean
  lastLoginAt: string | null
  lockoutEnd: string | null
  mustChangePassword: boolean
  createdAt: string
}

export interface Paged<T> {
  items: T[]
  total: number
  page: number
  pageSize: number
}

export interface Category {
  id: string
  name: string
  color: string
  sortOrder: number
  participantCount: number
}

export interface Meeting {
  id: string
  title: string
  description: string | null
  venue: string | null
  address: string | null
  startsAt: string
  endsAt: string | null
  latitude: number | null
  longitude: number | null
  geofenceMeters: number
  status: MeetingStatus
  invited: number
  attended: number
  createdAt: string
}

export interface Staff {
  userId: string
  userName: string
  fullName: string
  role: Role
  gate: string | null
}

export interface Participant {
  id: string
  meetingId: string
  fullName: string
  title: string | null
  organization: string | null
  email: string | null
  phone: string | null
  categoryId: string | null
  categoryName: string | null
  categoryColor: string | null
  badgeCode: string | null
  notes: string | null
  checkedInAt: string | null
  badgePrintedAt: string | null
  lastMessagedAt: string | null
  createdAt: string
}

export interface DeskParticipant {
  id: string
  fullName: string
  title: string | null
  organization: string | null
  categoryName: string | null
  categoryColor: string | null
  checkedInAt: string | null
}

export interface Badge {
  id: string
  fullName: string
  title: string | null
  organization: string | null
  categoryName: string | null
  categoryColor: string | null
  badgeCode: string
}

export interface ImportResult {
  dryRun: boolean
  totalRows: number
  added: number
  updated: number
  skipped: number
  errors: { row: number; message: string }[]
  preview: { row: number; fullName: string; title: string | null; organization: string | null; email: string | null; phone: string | null; category: string | null; action: string }[]
}

export interface ImportBatch {
  id: string
  fileName: string
  totalRows: number
  added: number
  updated: number
  skipped: number
  createdBy: string | null
  createdAt: string
}

export interface ScanResult {
  result: CheckInResult
  message: string
  participant: DeskParticipant | null
  firstCheckInAt: string | null
  firstCheckInBy: string | null
  distanceMeters: number | null
  outsideGeofence: boolean
  invited: number
  attended: number
}

export interface CheckIn {
  id: string
  createdAt: string
  result: CheckInResult
  method: 'Qr' | 'Manual'
  participantId: string | null
  participantName: string | null
  organization: string | null
  categoryName: string | null
  staffName: string
  gate: string | null
  latitude: number | null
  longitude: number | null
  accuracyMeters: number | null
  distanceMeters: number | null
  outsideGeofence: boolean
  rawCode: string | null
}

export interface Report {
  meetingId: string
  title: string
  invited: number
  attended: number
  notAttended: number
  rate: number
  totalScans: number
  duplicates: number
  unknown: number
  wrongMeeting: number
  outsideGeofence: number
  manualCheckIns: number
  byCategory: { name: string; color: string; invited: number; attended: number }[]
  byTime: { start: string; count: number }[]
  byStaff: { fullName: string; gate: string | null; accepted: number; duplicate: number; rejected: number }[]
  locations: { latitude: number; longitude: number; result: CheckInResult; name: string | null; time: string; outsideGeofence: boolean }[]
  recent: { fullName: string; organization: string | null; categoryName: string | null; categoryColor: string | null; time: string; staffName: string }[]
  venueLatitude: number | null
  venueLongitude: number | null
  geofenceMeters: number
  generatedAt: string
}

export interface Template {
  id: string
  name: string
  channel: Channel
  subject: string | null
  body: string
  providerTemplateId: string | null
  providerParams: string | null
  includeQr: boolean
  isActive: boolean
  createdAt: string
}

export interface Campaign {
  id: string
  meetingId: string
  channel: Channel
  subject: string | null
  body: string
  audience: Audience
  categoryName: string | null
  status: CampaignStatus
  total: number
  sentCount: number
  failedCount: number
  skippedCount: number
  simulated: boolean
  createdBy: string
  createdAt: string
  startedAt: string | null
  completedAt: string | null
}

export interface Recipient {
  id: string
  participantId: string
  fullName: string
  address: string | null
  status: RecipientStatus
  error: string | null
  sentAt: string | null
}

export interface AudiencePreview {
  total: number
  reachable: number
  missingAddress: number
  providerConfigured: boolean
}

export interface Setting {
  key: string
  group: string
  label: string
  isSecret: boolean
  value: string | null
  hasValue: boolean
  hint: string | null
  updatedAt: string | null
}

export interface IntegrationStatus {
  email: boolean
  whatsApp: boolean
  sms: boolean
  smsProvider: string
}

export interface AuditEntry {
  id: number
  createdAt: string
  userName: string | null
  action: string
  entity: string | null
  entityId: string | null
  details: string | null
  ip: string | null
}
