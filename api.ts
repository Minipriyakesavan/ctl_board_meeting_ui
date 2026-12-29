// Thin fetch wrapper for the demo flow. Real data fetching (TanStack Query, error states,
// auth redirects) lands with the actual W1+ tickets — this just proves UI <-> backend works.
//
// Defaults to the same-origin "/api" path (nginx proxies it to the backend container in
// production — see nginx.conf), so most deployments never need to set VITE_API_BASE_URL at
// all. Only set it for a split-origin deployment (frontend and backend on different domains).
export const BASE = import.meta.env.VITE_API_BASE_URL || '/ctl-board-api'

// The session ends after 30 idle minutes (or 12 hours). Any 401 — other than a wrong password at
// sign-in — means that happened: tell App.tsx, which sends the person to the sign-in page instead
// of leaving them on a page that quietly shows nothing.
export const SESSION_ENDED = 'ctl-session-ended'
function checkSession(res: Response, path: string): void {
  if (res.status === 401 && !path.startsWith('/auth/login')) {
    window.dispatchEvent(new Event(SESSION_ENDED))
  }
}

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, { credentials: 'include', ...options })
  checkSession(res, path)
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.detail || `Request failed: ${res.status}`)
  }
  return res.json()
}

function qs(o: Record<string, string | number>): Record<string, string> {
  return Object.fromEntries(Object.entries(o).map(([k, v]) => [k, String(v)]))
}

export type Persona = {
  id: string
  name: string
  role: string
  votes: boolean
  email?: string | null
  must_change_password?: boolean
}
// Chair and secretary manage meeting dates and users (the API enforces the same).
export const isAdmin = (p: Persona | null | undefined) => p?.id === 'chair' || p?.id === 'sec'

export type UserRow = {
  id: string
  name: string
  role: string
  votes: boolean
  email: string | null
  active: boolean
  must_change_password?: boolean // admins only
  locked_until?: string | null // admins only: too many wrong passwords
  phone: string | null
  company: string | null
  committees: string | null
  joined_board: string | null // YYYY-MM-DD
  about: string | null
  photo_version: number | null // null = no photo
}
export type ProfileInput = Partial<
  Pick<UserRow, 'phone' | 'company' | 'committees' | 'joined_board' | 'about'>
>
export const photoUrl = (u: Pick<UserRow, 'id' | 'photo_version'>) =>
  u.photo_version ? `${BASE}/users/${encodeURIComponent(u.id)}/photo?v=${u.photo_version}` : null
// After adding a user or resetting a password: was the sign-in email sent?
export type EmailResult = { email_sent: boolean; email_message: string; first_password?: string }
export type MeetingRow = {
  id: string
  title: string
  date: string
  when: string
  upcoming: boolean
  pills: { label: string; fg: string; bg: string }[]
}
export type AgendaDoc = { name: string; type: string; updated?: string }
export type AgendaItem = {
  id: string
  title: string
  type: string
  presenter: string
  minutes: number
  plan_id?: string
  papers_updated?: boolean
  docs?: AgendaDoc[]
  papers?: { document_id: number; name: string }[] // CR-01 scheduled meetings
}
export type AgendaSuggestion = {
  id: string
  title: string
  presenter: string
  presenter_name: string
  minutes: number
  type: string
  why: string
  source: string
  plan_id?: string
}
export type Meeting = {
  id: string
  title: string
  date: string
  status: string
  published?: boolean
  agenda: AgendaItem[]
}
export type Motion = {
  id: string
  title: string
  text: string
  proposer: string
  seconder: string
  status: 'none' | 'open' | 'closed'
  tally: { for: number; against: number; abstain: number }
  tally_rows: { label: string; n: number; fg: string }[]
  voted_count: number
  director_count: number
  quorum: string
  quorum_met: boolean
  can_vote: boolean
  my_vote: string | null
  can_close: boolean
  can_open: boolean
  closes?: string
  closes_in_days?: number
  outcome?: 'Carried' | 'Not carried' | 'Passed' | 'Not passed' | 'No quorum'
  who_voted: { name: string; voted: boolean; choice: string | null; at: string }[]
}
export type VoteRow = { agenda_id: string; agenda_title: string; motion: Motion | null }
export type MinutesLine = {
  id: string
  kind: 'discussion' | 'decision' | 'action'
  text: string
  status: 'pending' | 'ok' | 'auto' | 'removed'
  source: string
  warn?: string
  owner?: string
  due?: string
}
export type MinutesItem = { agenda_id: string; title: string; lines: MinutesLine[] }
export type Minutes = {
  status: 'none' | 'draft' | 'approved'
  can_edit: boolean
  pending_count: number
  checked_count: number
  total_checkable: number
  present: string[]
  apologies: string[]
  also_there: string
  items: MinutesItem[]
}
export type HomeData = {
  persona: Persona
  today_label: string
  days_until_next: number
  has_upcoming_meeting: boolean
  // The next meeting, or the latest one; null until the chair sets the first date.
  next_meeting: (Meeting & { when?: string }) | null
  attention?: { text: string; link: string }[] // CR-01, empty with the flag off
  board_pack: { in: number; total: number; due: string }
  my_actions: {
    id: string
    title: string
    meta: string
    done: boolean
    meeting_id?: string // CR-01: from approved minutes of a scheduled meeting
    action_id?: string
  }[]
  my_notes_summary: { total: number; for_meeting: number }
}

// CR-01: the secretary's live notes (spec 06). Sent as a JSON body, never in the URL.
export type NoteDecision = { id: string; text: string }
export type NoteAction = { id: string; text: string; owner: string; due: string | null }
export type ItemNotes = {
  notes: string
  decisions: NoteDecision[]
  actions: NoteAction[]
  outcome?: 'approved' | 'not_approved' | 'postponed' | 'na' | null
  ayes?: string[] // persona IDs who said Aye
}
export type NotesData = { attendance: string[]; items: Record<string, ItemNotes> }
export type NotesSection = ScheduledAgendaItem & { key: string }
export type LiveNotes = {
  version: number
  data: NotesData
  ended: boolean
  ended_at: string | null
  handed_over?: boolean // taken by an assigned note-taker: ending sends the minutes to the secretary
  items: NotesSection[]
  removed: { key: string; title: string }[]
  people: { id: string; name: string; role: string; director: boolean }[]
  quorum: { text: string; met: boolean }
}
export type NotesStatus = {
  agenda_published: boolean
  started: boolean
  ended: boolean
  ended_at: string | null
  ended_by: string
  minutes_status: 'draft' | 'with_chair' | 'approved'
  can_take_notes: boolean
  can_undo_end: boolean
  can_reopen?: boolean // the note-taker, ended but not yet sent to the chair (23 Dec 2026)
  can_assign: boolean
  assignable: { id: string; name: string; role: string }[]
} & NoteTakerView
// Who takes a meeting's notes: the secretary, or the person she or the chair assigned.
export type NoteTakerView = {
  note_taker: { id: string; name: string; role: string }
  assigned: boolean
  assigned_by: string
}
export type MeetingMinutes = {
  status: 'draft' | 'with_chair' | 'approved'
  ended: boolean
  present: string[]
  apologies: string[]
  quorum: string
  items: MinutesSectionView[]
  removed_items: MinutesSectionView[]
}
export type MinutesSectionView = {
  title: string
  notes: string
  decisions: string[]
  actions: { text: string; owner: string; due: string | null }[]
  outcome?: 'approved' | 'not_approved' | 'postponed' | 'na' | null
  ayes?: string[] // names of those who said Aye
}
// CR-01: chair's annual meeting calendar.
export type ScheduledMeetingRow = {
  id: string
  title: string
  meeting_date: string
  start_time: string
  location: string | null
  agenda_lead_days: number | null
  publish_by: string
  created_by: string
  dinner_location?: string | null
  dinner_time?: string | null
  invited_at?: string | null
}
export type MeetingInput = {
  title: string
  meeting_date: string
  start_time: string
  location?: string
  dinner_location?: string
  dinner_time?: string
}

export type Answer = 'yes' | 'no' | 'maybe'
export type AttendanceMode = 'in_person' | 'virtual'
export const calendarUrl = (meetingId: string) =>
  `${BASE}/scheduled-meetings/${meetingId}/calendar.ics`
export type InvitationView = {
  when: string
  dinner: string | null
  has_dinner: boolean
  invited_at: string | null
  invited?: boolean // the invitation went to me (or I sent it)
  upcoming: boolean
  google_link: string
  mine: {
    attending: Answer
    dinner: Answer | null
    mode?: AttendanceMode | null
    updated_at: string
  } | null
  can_send: boolean
  answers?: {
    user_id: string
    name: string
    role: string
    invited?: boolean
    attending: Answer | null
    dinner: Answer | null
    mode?: AttendanceMode | null
    updated_at: string | null
    stand_in?: string | null // who stands in for this member (Leave & stand-in)
  }[]
  guests?: string[] // email addresses the invitation went to (no app account)
}
// Who an email goes to: all board members or only the chosen ones, plus guest addresses.
export type Recipients = { to: 'all' | 'selected'; user_ids: string[]; external: string[] }
export const attachmentUrl = (messageId: number, attachmentId: number) =>
  `${BASE}/messages/${messageId}/attachments/${attachmentId}`

// JSON when there are no files; otherwise a form with the same JSON as "payload" plus the files.
async function sendWithFiles<T>(path: string, payload: object, files: File[]): Promise<T> {
  if (!files.length) return postJson<T>(path, payload)
  const form = new FormData()
  form.append('payload', JSON.stringify(payload))
  files.forEach((f) => form.append('files', f))
  const res = await fetch(`${BASE}${path}`, { method: 'POST', credentials: 'include', body: form })
  checkSession(res, path)
  if (!res.ok) {
    const body = await res.json().catch(() => null)
    throw new Error(
      typeof body?.detail === 'string'
        ? body.detail
        : res.status === 413
          ? 'The files are too large to email. Remove a file or send a smaller copy.'
          : `Sending failed: ${res.status}`,
    )
  }
  return res.json()
}
export type BoardMessage = {
  id: number
  meeting_id: string | null
  meeting_title: string | null
  kind: 'invitation' | 'change' | 'note' | 'rsvp'
  subject: string
  body: string
  needs_ack: boolean
  sender: string
  sent_by_me: boolean
  created_at: string
  mine: { acknowledged_at: string | null; email_status: string } | null
  attachments?: { id: number; name: string; size: number }[]
  recipients?: {
    name: string // the member's name, or a guest's email address
    guest?: boolean
    email_status: string
    acknowledged_at: string | null
  }[]
}
export type Pending = {
  invitations: { meeting_id: string; title: string; when: string; dinner: string | null }[]
  // published agendas not yet answered ("Is this agenda okay?")
  agendas?: {
    meeting_id: string
    title: string
    when: string
    version: number
    items: { title: string; time: string; presenter: string }[]
  }[]
  acknowledge: BoardMessage[]
  // for the bell only: what was sent to this person or waits on them (as on Home)
  notices?: { text: string; link: string; late: boolean; message_id?: number }[]
}
export type AgendaVoteView = {
  version: number | null
  upcoming: boolean
  can_vote: boolean
  mine: { vote: 'yes' | 'no'; reason: string | null } | null
  invitation_sent?: boolean
  results?: {
    yes: number
    no: number
    waiting: number
    rows: { user_id: string; name: string; vote: 'yes' | 'no' | null; reason: string | null }[]
  }
}

// Personal notes — private to the signed-in user, per meeting.
export type PersonalNotesData = { general: string; items: Record<string, string> }
export type PersonalNotes = { version: number; data: PersonalNotesData }

// "offline" = the request never reached the server (keep the text, try again later);
// "conflict" = the notes were changed elsewhere (409).
export type SaveResult =
  | { ok: true; version: number; quorum: { text: string; met: boolean } }
  | { ok: false; reason: 'offline' | 'conflict' | 'error'; message: string }

// Unsaved notes are buffered in this browser per meeting; signing out clears them (spec 06).
export const NOTES_BUFFER_PREFIX = 'live-notes:'
// The assistant chat is kept in the browser between pages (AskAssistantPage).
export const ASSISTANT_CHAT_KEY = 'assistant-chat'
// When the browser's storage is full, the chat is kept here instead, for this tab only.
export const unsavedChat: { msgs: unknown[] | null } = { msgs: null }
export type StandIns = {
  stand_ins: {
    member_id: string
    member: string
    stand_in_id: string
    stand_in: string
    can_change: boolean
  }[]
  standing_in_for: string[]
  people: { id: string; name: string }[]
  me: string
  can_assign_for_anyone: boolean
  can_use: boolean // only the secretary names a stand-in, for herself
  upcoming: boolean
}
export type ChatTurn = { role: 'user' | 'assistant'; text: string }
export type ChatFile = { id: number; name: string; size: number }
export type Memory = { id: number; text: string; created: string }
export type AssistantChatAnswer = {
  answer: string
  citations: Citation[]
  remembered: Memory | null
  as_file: 'pdf' | 'docx' | 'xlsx' | null
  notes: string[]
  suggestions?: string[] // questions to ask next
}

// On sign-out: board content typed or read on this computer must not stay for the next person.
export function clearNotesBuffers(): void {
  for (const key of Object.keys(localStorage)) {
    if (key.startsWith(NOTES_BUFFER_PREFIX) || key === ASSISTANT_CHAT_KEY)
      localStorage.removeItem(key)
  }
  unsavedChat.msgs = null
}

export async function saveLiveNotes(
  meetingId: string,
  version: number,
  data: NotesData,
): Promise<SaveResult> {
  let res: Response
  try {
    res = await fetch(`${BASE}/scheduled-meetings/${meetingId}/live-notes`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version, data }),
    })
  } catch {
    return { ok: false, reason: 'offline', message: '' }
  }
  checkSession(res, '/live-notes')
  const body = await res.json().catch(() => ({}))
  if (res.ok) return { ok: true, version: body.version, quorum: body.quorum }
  return {
    ok: false,
    reason: res.status === 409 ? 'conflict' : 'error',
    message: body.detail || `Request failed: ${res.status}`,
  }
}

// CR-01: executive reports (spec 10). Bodies are JSON, never in the URL.
export type ReportDoc = { id: number; name: string }
export type ReportFileView = { id: number; name: string; size: number } // uploaded by an executive
export const reportFileUrl = (id: number) => `${BASE}/report-files/${id}`

// Uploads go as multipart form data. nginx answers 413 with an HTML page (not JSON) when a file
// is over its own limit, so say that plainly instead of "Request failed".
export const uploadReportFile = (meetingId: string, file: File) =>
  uploadTo(`/scheduled-meetings/${meetingId}/reports/mine/files`, file)
// The CEO/COO upload the consolidated report before sending the pack to the chair.
export const uploadConsolidatedFile = (meetingId: string, file: File) =>
  uploadTo(`/scheduled-meetings/${meetingId}/reports/consolidated/files`, file)

async function uploadTo<T = ReportFileView>(path: string, file: File): Promise<T> {
  const form = new FormData()
  form.append('file', file)
  const res = await fetch(`${BASE}${path}`, {
    method: 'POST',
    credentials: 'include',
    body: form,
  })
  checkSession(res, path)
  if (res.status === 413) {
    const body = await res.json().catch(() => null)
    throw new Error(
      body?.detail || 'The file is too large for the server. Save a smaller copy and try again.',
    )
  }
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.detail || `Upload failed: ${res.status}`)
  }
  return res.json()
}
export const uploadAgendaFile = (meetingId: string, file: File) =>
  uploadTo(`/scheduled-meetings/${meetingId}/agenda/files`, file)

// The chair's agenda file: the server keeps it and returns the items it found, as a preview.
export type ImportedItem = {
  title: string
  presenter: string
  minutes: number
  type: string
  minutes_given: boolean
}
export const importAgendaFile = (meetingId: string, file: File) =>
  uploadTo<{ file: ReportFileView; items: ImportedItem[] }>(
    `/scheduled-meetings/${meetingId}/agenda/import`,
    file,
  )
export const addImportedItems = (meetingId: string, items: ImportedItem[], source: string) =>
  postJson<{ added: number }>(`/scheduled-meetings/${meetingId}/agenda/import/add`, {
    items,
    source,
  })

export type ReportView = {
  executive: string
  name: string
  role: string
  status: 'requested' | 'submitted' | 'returned' | 'accepted'
  summary: string | null
  documents: ReportDoc[]
  files: ReportFileView[]
  return_reason: string | null
  submitted_at: string | null
}
export type MyReport = ReportView & {
  due: string
  sent_to_chair: boolean
  can_submit: boolean
  sent_to?: string // who it went to, names
}
export type ReportPackView = {
  sent_by: string
  sent_at: string
  note: string | null
  cover: ReportDoc | null // a library document (older packs)
  cover_file: ReportFileView | null // the consolidated report the CEO/COO uploaded
  reports: ReportView[]
  not_included: string[]
  documents: ReportDoc[]
  files: ReportFileView[]
  sent_to?: string // who the consolidated report went to, names
}
export type AllReports = {
  due: string
  requests: ReportView[]
  received: number
  total: number
  pack: ReportPackView | null
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  return request<T>(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
}

// CR-01: the chair's agenda for a scheduled meeting (spec 03).
export type ScheduledAgendaItem = {
  id: number
  title: string
  presenter: string
  minutes: number
  type: string
  start_time: string
  end_time: string
  papers?: AgendaPaper[] // linked papers from the executive report pack
}
// A linked paper is either a library document or an uploaded report file.
export type AgendaPaper = { document_id?: number; file_id?: number; name: string }
export type AgendaVersionRow = { version: number; published_at: string; published_by: string }
export type ScheduledAgenda = {
  can_edit: boolean
  items: ScheduledAgendaItem[]
  published_version: number | null
  versions: AgendaVersionRow[]
  // Editors only:
  has_unpublished_changes?: boolean
  locked?: boolean // minutes approved: the agenda is part of the record
  publish?: { publish_by: string; late: boolean; text: string }
  lead_days?: number
  meeting_length?: number
  // Chair only: supporting documents uploaded directly to the agenda
  chair_files?: ReportFileView[]
}
export type AgendaItemInput = {
  title: string
  presenter: string
  minutes: number
  item_type: string
}
export type ScheduledSuggestion = {
  id: string
  title: string
  presenter: string
  minutes: number
  type: string
  why: string
  on_agenda?: boolean
  paper?: AgendaPaper // consolidated reports: the file, for "Open"
  from?: 'minutes' | 'report' | 'both' | 'agenda' // where it came from: MOM, report, last agenda
}

export type ProposedItem = {
  title: string
  presenter: string
  minutes: number
  type: string
  why?: string
  start_time?: string
  end_time?: string
  from?: 'minutes' | 'report' | 'both' | 'agenda' // the document the item came from (MOM, report)
}

// A document the assistant read for the suggestions. Minutes of a scheduled meeting have no file:
// they open on that meeting's Minutes tab.
export type ProposalSource = {
  kind: 'minutes' | 'report' | 'previous_report' // previous_report: listed to open, not read
  name: string
  document_id?: number
  file_id?: number
  meeting_id?: string
  report_id?: number // a consolidated report sent from Ask the assistant: opens there
}

export type ProposedGroup = {
  month?: string // "February 2027": the meeting's month, for the card heading
  key?: string // older meetings only: matches the older suggestion "o-<key>"
  label: string
  source: string | null
  ai: boolean
  items: ProposedItem[]
  sources?: ProposalSource[] // this meeting: the documents read, then the previous report; older: report and MOM
  missing?: string[] // this meeting only: a sentence for each source that isn't there
}

export type MinutesApproval = {
  status: 'draft' | 'with_chair' | 'approved'
  return_reason: string | null
  can_send: boolean
  can_approve: boolean
  notes_open?: boolean // a return reopened the notes: correct them and end the meeting again
  can_correct?: boolean
  can_return?: boolean // only once the secretary has sent them (not on a direct approval)
  note_taker_name?: string | null // someone else took the notes (e.g. the secretary was away)
  chair_name: string
  secretary_name: string
}

export const api = {
  personas: () => request<Persona[]>('/users'), // signed-in only
  // People with no email yet sign in by choosing their name (empty once everyone has one).
  signInNames: () => request<{ id: string; name: string }[]>('/auth/sign-in-names'),
  signIn: (body: { email?: string; user_id?: string; password: string }) =>
    postJson<Persona>('/auth/login', body),
  logout: () => request<{ ok: boolean }>('/logout', { method: 'POST' }),
  me: () => request<Persona>('/me'),
  changeMyPassword: (current_password: string, new_password: string) =>
    postJson<{ ok: boolean }>('/me/password', { current_password, new_password }),
  changeMyEmail: (email: string, current_password: string) =>
    postJson<UserRow>('/me/email', { email, current_password }),
  users: () => request<UserRow[]>('/users'),
  user: (id: string) => request<UserRow>(`/users/${encodeURIComponent(id)}`),
  editProfile: (id: string, body: ProfileInput) =>
    request<UserRow>(`/users/${encodeURIComponent(id)}/profile`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  uploadPhoto: (id: string, file: File) =>
    uploadTo<UserRow>(`/users/${encodeURIComponent(id)}/photo`, file),
  deletePhoto: (id: string) =>
    request<UserRow>(`/users/${encodeURIComponent(id)}/photo/delete`, { method: 'POST' }),
  addUser: (body: { name: string; email: string; password?: string }) =>
    postJson<{ user: UserRow } & EmailResult>('/users', body),
  editUser: (id: string, body: { name?: string; email?: string; votes?: boolean }) =>
    request<UserRow>(`/users/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  resetUserPassword: (id: string, password?: string) =>
    postJson<{ ok: boolean } & EmailResult>(`/users/${encodeURIComponent(id)}/reset-password`, {
      password: password || null,
    }),
  unlockUser: (id: string) => postJson<UserRow>(`/users/${encodeURIComponent(id)}/unlock`, {}),
  setUserActive: (id: string, active: boolean) =>
    postJson<UserRow>(`/users/${encodeURIComponent(id)}/${active ? 'enable' : 'disable'}`, {
      confirmed: true,
    }),
  home: () => request<HomeData>('/home'),
  meetings: () => request<MeetingRow[]>('/meetings'),
  olderMeetings: () => request<MeetingRow[]>('/meetings?older=true'), // every past one, newest first
  meeting: (id: string) => request<Meeting>(`/meetings/${id}`),
  // Real meetings (CTL-Docs): real agenda, shown by RealMeetingPage instead of the full
  // MeetingDetailPage (decisions/votes come from a separate call — see realMeetingDecisions).
  realMeeting: (id: string) =>
    request<{
      id: string
      title: string
      folder: string
      date: string
      when: string
      status: string
      agenda: RealAgendaItem[]
      time_range: string | null
      scheduled?: boolean // CR-01: a meeting that hasn't happened yet
      publish_by?: string
    }>(`/real-meetings/${id}`),
  realMeetingDecisions: (id: string) => request<RealDecision[]>(`/real-meetings/${id}/decisions`),
  // CR-01: the chair's agenda. 404 for non-editors until the first version is published.
  scheduledAgenda: (id: string) => request<ScheduledAgenda>(`/scheduled-meetings/${id}/agenda`),
  agendaVersion: (id: string, version: number) =>
    request<{ version: number; items: ScheduledAgendaItem[] }>(
      `/scheduled-meetings/${id}/agenda/versions/${version}`,
    ),
  addScheduledItem: (id: string, item: AgendaItemInput) =>
    request<ScheduledAgendaItem>(
      `/scheduled-meetings/${id}/agenda/items?${new URLSearchParams(qs(item))}`,
      { method: 'POST' },
    ),
  updateScheduledItem: (id: string, itemId: number, item: AgendaItemInput) =>
    request<ScheduledAgendaItem>(
      `/scheduled-meetings/${id}/agenda/items/${itemId}?${new URLSearchParams(qs(item))}`,
      { method: 'POST' },
    ),
  deleteScheduledItem: (id: string, itemId: number) =>
    request<{ ok: boolean }>(`/scheduled-meetings/${id}/agenda/items/${itemId}/delete`, {
      method: 'POST',
    }),
  moveScheduledItem: (id: string, from: number, to: number) =>
    request<{ ok: boolean }>(
      `/scheduled-meetings/${id}/agenda/move?from_index=${from}&to_index=${to}`,
      { method: 'POST' },
    ),
  publishScheduledAgenda: (id: string) =>
    request<{ version: number }>(`/scheduled-meetings/${id}/agenda/publish?confirmed=true`, {
      method: 'POST',
    }),
  setAgendaLeadDays: (id: string, days: number) =>
    request<{ lead_days: number }>(`/scheduled-meetings/${id}/agenda/lead-days?days=${days}`, {
      method: 'POST',
    }),
  // Default: the previous meeting's agenda. older=true: earlier meetings, then the 2025 agendas.
  scheduledSuggestions: (id: string, older = false) =>
    request<ScheduledSuggestion[]>(
      `/scheduled-meetings/${id}/agenda/suggestions${older ? '?older=true' : ''}`,
    ),
  proposedAgenda: (id: string, older = false) =>
    request<ProposedGroup[]>(
      `/scheduled-meetings/${id}/agenda/proposed${older ? '?older=true' : ''}`,
    ),
  acceptScheduledSuggestion: (id: string, sugId: string) =>
    request<ScheduledAgendaItem>(
      `/scheduled-meetings/${id}/agenda/suggestions/${encodeURIComponent(sugId)}/accept`,
      { method: 'POST' },
    ),
  deleteAgendaFile: (id: string, fileId: number) =>
    request<{ ok: boolean }>(`/scheduled-meetings/${id}/agenda/files/${fileId}/delete`, {
      method: 'POST',
    }),
  // CR-01: executive reports. Each call 404s for roles it isn't for.
  myReport: (id: string) => request<MyReport>(`/scheduled-meetings/${id}/reports/mine`),
  submitMyReport: (
    id: string,
    documentIds: number[],
    summary: string,
    fileIds: number[] = [],
    recipients?: string[], // "Send to"; left out = the CEO and COO
  ) =>
    postJson<{ status: string; sent_to?: string }>(`/scheduled-meetings/${id}/reports/mine`, {
      document_ids: documentIds,
      file_ids: fileIds,
      summary,
      confirmed: true,
      recipients,
    }),
  allReports: (id: string) => request<AllReports>(`/scheduled-meetings/${id}/reports`),
  acceptReport: (id: string, executive: string) =>
    request<{ status: string }>(`/scheduled-meetings/${id}/reports/${executive}/accept`, {
      method: 'POST',
    }),
  returnReport: (id: string, executive: string, reason: string) =>
    postJson<{ status: string }>(`/scheduled-meetings/${id}/reports/${executive}/return`, {
      reason,
    }),
  sendReportsToChair: (id: string, coverFileId: number, note: string, recipients?: string[]) =>
    postJson<{ sent: boolean; sent_to?: string }>(`/scheduled-meetings/${id}/reports/send`, {
      cover_file_id: coverFileId,
      note,
      confirmed: true,
      recipients, // left out = the chair
    }),
  reportPack: (id: string) => request<ReportPackView>(`/scheduled-meetings/${id}/reports/pack`),
  attachPaper: (id: string, itemId: number, paper: { document_id?: number; file_id?: number }) =>
    postJson<ScheduledAgendaItem>(`/scheduled-meetings/${id}/agenda/items/${itemId}/papers`, paper),
  detachPaper: (id: string, itemId: number, paper: AgendaPaper) =>
    request<ScheduledAgendaItem>(
      paper.file_id != null
        ? `/scheduled-meetings/${id}/agenda/items/${itemId}/papers/${paper.file_id}/delete?kind=file`
        : `/scheduled-meetings/${id}/agenda/items/${itemId}/papers/${paper.document_id}/delete`,
      { method: 'POST' },
    ),
  deleteReportFile: (id: string, fileId: number) =>
    request<{ ok: boolean }>(`/scheduled-meetings/${id}/reports/mine/files/${fileId}/delete`, {
      method: 'POST',
    }),
  // CR-01: live notes (secretary only; 409 until the agenda is published).
  liveNotes: (id: string) => request<LiveNotes>(`/scheduled-meetings/${id}/live-notes`),
  // "Polish with the assistant": tidied text to check; nothing is saved by this call.
  // With an instruction ("Describe your change"), the assistant writes from it and the agenda item.
  polishLiveNotes: (id: string, text: string, instruction?: string, itemKey?: string) =>
    postJson<{ text: string }>(
      `/scheduled-meetings/${id}/live-notes/polish`,
      instruction ? { text, instruction, item_key: itemKey } : { text },
    ),
  liveNotesStatus: (id: string) =>
    request<NotesStatus>(`/scheduled-meetings/${id}/live-notes/status`),
  noteTaker: (id: string) => request<NoteTakerView>(`/scheduled-meetings/${id}/note-taker`),
  assignNoteTaker: (id: string, userId: string | null) =>
    postJson<NoteTakerView>(`/scheduled-meetings/${id}/note-taker`, { user_id: userId }),
  endMeeting: (id: string) =>
    request<{ ended: boolean }>(`/scheduled-meetings/${id}/live-notes/end?confirmed=true`, {
      method: 'POST',
    }),
  // The note-taker goes back to change the notes before sending the minutes (23 Dec 2026).
  reopenNotes: (id: string) =>
    request<{ ended: boolean }>(`/scheduled-meetings/${id}/live-notes/reopen`, { method: 'POST' }),
  undoEndMeeting: (id: string) =>
    request<{ ended: boolean }>(`/scheduled-meetings/${id}/live-notes/undo-end`, {
      method: 'POST',
    }),
  scheduledMinutes: (id: string) => request<MeetingMinutes>(`/scheduled-meetings/${id}/minutes`),
  // CR-01: chair approves the minutes. 404 when FEATURE_BOARD_CYCLE is off or for other meetings.
  minutesApproval: (id: string) =>
    request<MinutesApproval>(`/real-meetings/${id}/minutes-approval`),
  sendMinutesToChair: (id: string) =>
    request<{ status: string }>(
      `/real-meetings/${id}/minutes-approval/send-to-chair?confirmed=true`,
      {
        method: 'POST',
      },
    ),
  returnMinutes: (id: string, reason: string) =>
    request<{ status: string }>(
      `/real-meetings/${id}/minutes-approval/return?reason=${encodeURIComponent(reason)}`,
      { method: 'POST' },
    ),
  approveMinutesAsChair: (id: string) =>
    request<{ status: string }>(`/real-meetings/${id}/minutes-approval/approve?confirmed=true`, {
      method: 'POST',
    }),
  markActionDone: (id: string) =>
    request<{ id: string; done: boolean }>(`/actions/${id}/done`, { method: 'POST' }),
  markScheduledActionDone: (meetingId: string, actionId: string) =>
    request<{ done: boolean }>(`/scheduled-meetings/${meetingId}/actions/${actionId}/done`, {
      method: 'POST',
    }),
  planItems: () => request<PlanItem[]>('/plan-items'),
  planItem: (id: string) => request<PlanItemDetail>(`/plan-items/${id}`),
  planChanges: () => request<PlanChange[]>('/plan-changes'),
  documents: () => request<DocGroup[]>('/documents'),
  notes: () => request<Note[]>('/notes'),
  chatPrompts: () => request<string[]>('/chat/prompts'),
  chat: (question: string) =>
    request<{ answer: string; sources: string[] }>(
      `/chat?question=${encodeURIComponent(question)}`,
      {
        method: 'POST',
      },
    ),
  // Real "Ask the assistant" — grounded Q&A over actual CTL board documents.
  assistantAsk: (question: string) =>
    request<{ answer: string; citations: Citation[] }>(
      `/assistant/ask?question=${encodeURIComponent(question)}`,
      { method: 'POST' },
    ),
  reportTypes: () =>
    request<{ id: string; title: string; description: string }[]>('/reports/types'),
  reportFilters: () => request<ReportFilters>('/reports/filters'),
  report: (type: string, q: ReportQuery) => {
    const params = new URLSearchParams({ period: q.period, owner: q.owner })
    q.areas.forEach((a) => params.append('areas', a))
    q.statuses.forEach((s) => params.append('statuses', s))
    return request<Report>(`/reports/${type}?${params}`)
  },
  reportPdfUrl: (type: string, q: ReportQuery) => {
    const params = new URLSearchParams({ period: q.period, owner: q.owner })
    q.areas.forEach((a) => params.append('areas', a))
    q.statuses.forEach((s) => params.append('statuses', s))
    return `${BASE}/reports/${type}/pdf?${params}`
  },
  sendReport: (type: string, recipients: string[]) => {
    const params = new URLSearchParams({ report_type: type })
    recipients.forEach((r) => params.append('recipients', r))
    return request<{ message: string }>(`/reports/send?${params}`, { method: 'POST' })
  },
  meetingVotes: (meetingId: string) => request<VoteRow[]>(`/meetings/${meetingId}/votes`),
  motions: () => request<Motion[]>('/motions'),
  createMotion: (body: {
    title: string
    text: string
    proposer: string
    seconder?: string
    meeting_label?: string
    closes_at: string
  }) =>
    request<Motion>('/motions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, confirmed: true }),
    }),
  castVote: (motionId: string, choice: 'for' | 'against' | 'abstain') =>
    request<Motion>(`/motions/${motionId}/vote?choice=${choice}&confirmed=true`, {
      method: 'POST',
    }),
  closeVote: (motionId: string) =>
    request<Motion>(`/motions/${motionId}/close?confirmed=true`, { method: 'POST' }),
  meetingMinutes: (meetingId: string) => request<Minutes>(`/meetings/${meetingId}/minutes`),
  acceptMinutesLine: (meetingId: string, lineId: string) =>
    request<MinutesLine>(`/meetings/${meetingId}/minutes/lines/${lineId}/accept`, {
      method: 'POST',
    }),
  removeMinutesLine: (meetingId: string, lineId: string) =>
    request<MinutesLine>(`/meetings/${meetingId}/minutes/lines/${lineId}/remove`, {
      method: 'POST',
    }),
  approveMinutes: (meetingId: string) =>
    request<{ status: string }>(`/meetings/${meetingId}/minutes/approve?confirmed=true`, {
      method: 'POST',
    }),
  moveAgendaItem: (meetingId: string, fromIndex: number, toIndex: number) =>
    request<AgendaItem[]>(
      `/meetings/${meetingId}/agenda/move?from_index=${fromIndex}&to_index=${toIndex}`,
      { method: 'POST' },
    ),
  publishAgenda: (meetingId: string) =>
    request<{ published: boolean }>(`/meetings/${meetingId}/agenda/publish?confirmed=true`, {
      method: 'POST',
    }),
  agendaSuggestions: (meetingId: string) =>
    request<AgendaSuggestion[]>(`/meetings/${meetingId}/agenda/suggestions`),
  acceptSuggestion: (meetingId: string, sugId: string) =>
    request<AgendaItem[]>(`/meetings/${meetingId}/agenda/suggestions/${sugId}/accept`, {
      method: 'POST',
    }),
  addAgendaItem: (meetingId: string, title: string) =>
    request<AgendaItem[]>(`/meetings/${meetingId}/agenda/add?title=${encodeURIComponent(title)}`, {
      method: 'POST',
    }),
  updateAgendaItem: (meetingId: string, itemId: string, title: string) =>
    request<AgendaItem>(
      `/meetings/${meetingId}/agenda/${itemId}/update?title=${encodeURIComponent(title)}`,
      { method: 'POST' },
    ),
  documentContent: (name: string) =>
    request<{
      heading: string
      where: string
      paragraphs: string[]
      original?: boolean // the original file is on the server (view / download it)
      message?: string | null // why there is no text to show
    }>(`/documents/${encodeURIComponent(name)}/content`),
  filePreview: (id: number) => request<FilePreviewView>(`/report-files/${id}/preview`),
  makeMeetingFolder: (id: string) =>
    request<{ folder: string }>(`/scheduled-meetings/${id}/folder`, { method: 'POST' }),
  documentDownloadUrl: (name: string, inline = false) =>
    `${BASE}/documents/${encodeURIComponent(name)}/download${inline ? '?inline=true' : ''}`,
  createNote: (body: {
    file: string
    kind: 'note' | 'comment' | 'highlight'
    text?: string
    paragraph?: number
    page?: number // on the original pages instead of the Text view
    quote?: string
    start?: number // the selected words: where they start and end in the block's text
    end?: number
  }) => postJson<Note | { removed: true; id: number }>('/notes', body),
  editNote: (id: number, text: string) => postJson<Note>(`/notes/${id}`, { text }),
  documentPagesUrl: (name: string) => `${BASE}/documents/${encodeURIComponent(name)}/pages`,
  deleteNote: (id: number) => request<{ ok: boolean }>(`/notes/${id}/delete`, { method: 'POST' }),
  documentNotes: (file: string) => request<Note[]>(`/notes?file=${encodeURIComponent(file)}`),
  myMeetingNotes: () => request<MeetingNotesSummary[]>('/my-notes'),
  toggleFollow: (itemId: string) =>
    request<{ id: string; followed: boolean }>(`/plan-items/${itemId}/follow`, { method: 'POST' }),
  // CR-01: chair manages annual meeting dates.
  scheduledMeetings: () => request<ScheduledMeetingRow[]>('/scheduled-meetings'),
  createMeeting: (body: MeetingInput) =>
    postJson<ScheduledMeetingRow & { folder?: string | null; folder_error?: string | null }>(
      '/scheduled-meetings',
      body,
    ),
  editMeeting: (id: string, body: MeetingInput) =>
    request<ScheduledMeetingRow>(`/scheduled-meetings/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }),
  deleteMeeting: (id: string) =>
    postJson<{ ok: boolean }>(`/scheduled-meetings/${id}/delete`, { confirmed: true }),
  // Invitations, RSVPs and the board message log.
  invitation: (id: string) => request<InvitationView>(`/scheduled-meetings/${id}/invitation`),
  sendInvitation: (
    id: string,
    note: string,
    to: Recipients = { to: 'all', user_ids: [], external: [] },
    files: File[] = [],
  ) =>
    sendWithFiles<{ sent_to: number; summary: string }>(
      `/scheduled-meetings/${id}/invite`,
      { note, ...to, confirmed: true },
      files,
    ),
  answerInvitation: (
    id: string,
    attending: Answer,
    dinner: Answer | null,
    mode: AttendanceMode | null = null,
  ) =>
    request<{ attending: Answer; dinner: Answer | null; mode: AttendanceMode | null }>(
      `/scheduled-meetings/${id}/rsvp`,
      {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ attending, dinner, mode: attending === 'yes' ? mode : null }),
      },
    ),
  messages: () => request<BoardMessage[]>('/messages'),
  sendMessage: (
    body: {
      meeting_id: string | null
      subject: string
      body: string
      needs_ack: boolean
    },
    to: Recipients = { to: 'all', user_ids: [], external: [] },
    files: File[] = [],
  ) =>
    sendWithFiles<{ id: number; summary: string }>(
      '/messages',
      { ...body, ...to, confirmed: true },
      files,
    ),
  acknowledge: (id: number) =>
    request<{ acknowledged_at: string }>(`/messages/${id}/acknowledge`, { method: 'POST' }),
  emailMeCopy: (id: number) =>
    request<{ sent_to: string }>(`/messages/${id}/email-me`, { method: 'POST' }),
  pending: () => request<Pending>('/me/pending'),
  protocol: () =>
    request<{ title: string; sections: { id: string; title: string; text: string }[] }>(
      '/governance/protocol',
    ),
  esopMaterial: () => request<EsopMaterial>('/governance/esop-material'),
  assistantReports: () => request<AssistantReportList>('/assistant/reports'),
  assistantReport: (id: number) => request<AssistantReport>(`/assistant/reports/${id}`),
  newAssistantReport: (title: string, meetingId: string | null) =>
    postJson<AssistantReport>('/assistant/reports', { title, meeting_id: meetingId }),
  saveAssistantReport: (id: number, edit: AssistantReportEdit) =>
    postJson<AssistantReport>(`/assistant/reports/${id}`, edit),
  deleteAssistantReport: (id: number) =>
    request<{ deleted: number }>(`/assistant/reports/${id}/delete`, { method: 'POST' }),
  addAssistantReportFile: (id: number, file: File) => {
    const form = new FormData()
    form.append('file', file)
    return request<AssistantReport>(`/assistant/reports/${id}/files`, {
      method: 'POST',
      body: form,
    })
  },
  removeAssistantReportFile: (id: number, fileId: number) =>
    request<AssistantReport>(`/assistant/reports/${id}/files/${fileId}/delete`, { method: 'POST' }),
  // useDocuments: asked for in the chat, so the matching board documents are read too
  draftAssistantReport: (id: number, instructions: string, useDocuments = false) =>
    postJson<AssistantReport>(`/assistant/reports/${id}/draft`, {
      instructions,
      use_documents: useDocuments,
    }),
  submitAssistantReport: (
    id: number,
    edit: AssistantReportEdit,
    kind?: 'general' | 'consolidated',
    reportDate?: string, // YYYY-MM-DD: a consolidated report's date
  ) =>
    postJson<AssistantReport>(`/assistant/reports/${id}/submit`, {
      ...edit,
      confirmed: true,
      report_date: reportDate || undefined,
      kind,
    }),
  // "Add to supporting files": into this person's latest draft for the meeting (or a new one).
  collectForReport: (
    meetingId: string | null,
    source: { file_id?: number; report_id?: number; document_id?: number },
  ) =>
    postJson<{ created: boolean; report: AssistantReport }>('/assistant/reports/collect', {
      meeting_id: meetingId,
      ...source,
    }),
  readAssistantReport: (id: number) =>
    request<AssistantReport>(`/assistant/reports/${id}/read`, { method: 'POST' }),
  // "Is this agenda okay?" (CR-01, 404 with the flag off).
  agendaVote: (id: string) => request<AgendaVoteView>(`/scheduled-meetings/${id}/agenda/vote`),
  answerAgenda: (id: string, version: number, vote: 'yes' | 'no', reason: string | null) =>
    request<AgendaVoteView>(`/scheduled-meetings/${id}/agenda/vote`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ version, vote, reason, confirmed: true }),
    }),
  // Leave & stand-in (CR-01, 404 with the flag off).
  standIns: (id: string) => request<StandIns>(`/scheduled-meetings/${id}/stand-ins`),
  assignStandIn: (id: string, memberId: string, standInId: string) =>
    postJson<StandIns>(`/scheduled-meetings/${id}/stand-ins`, {
      member_id: memberId,
      stand_in_id: standInId,
      confirmed: true,
    }),
  removeStandIn: (id: string, memberId: string) =>
    request<StandIns>(`/scheduled-meetings/${id}/stand-ins/${memberId}/delete`, { method: 'POST' }),
  sendStandInNotes: (id: string) =>
    postJson<{ sent_to: string }>(`/scheduled-meetings/${id}/stand-in/send-notes`, {
      confirmed: true,
    }),
  // Ask the assistant with memory and attached files (CR-01, 404 with the flag off).
  assistantChat: (question: string, history: ChatTurn[], fileIds: number[]) =>
    postJson<AssistantChatAnswer>('/assistant/chat', { question, history, file_ids: fileIds }),
  assistantFiles: () => request<ChatFile[]>('/assistant/files'),
  addAssistantFiles: (files: File[]) => {
    const form = new FormData()
    files.forEach((f) => form.append('files', f))
    return request<ChatFile[]>('/assistant/files', { method: 'POST', body: form })
  },
  removeAssistantFile: (id: number) =>
    request<{ deleted: number }>(`/assistant/files/${id}/delete`, { method: 'POST' }),
  clearAssistantFiles: () =>
    request<{ deleted: number }>('/assistant/files/clear', { method: 'POST' }),
  assistantMemories: () => request<Memory[]>('/assistant/memories'),
  addAssistantMemory: (text: string) => postJson<Memory>('/assistant/memories', { text }),
  deleteAssistantMemory: (id: number) =>
    request<{ deleted: number }>(`/assistant/memories/${id}/delete`, { method: 'POST' }),
  clearAssistantMemories: () =>
    request<{ deleted: number }>('/assistant/memories/clear', { method: 'POST' }),
  // An answer as a PDF or Word file: downloaded straight away.
  downloadAnswer: async (title: string, text: string, format: 'pdf' | 'docx' | 'xlsx') => {
    const res = await fetch(`${BASE}/assistant/answer-file`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, text, format }),
    })
    checkSession(res, '/assistant/answer-file')
    if (!res.ok) {
      const body = await res.json().catch(() => ({}))
      throw new Error(body.detail || 'The file could not be made. Try again.')
    }
    const url = URL.createObjectURL(await res.blob())
    const a = document.createElement('a')
    a.href = url
    a.download = `${
      title
        .replace(/[^\w .-]+/g, '')
        .trim()
        .slice(0, 80) || 'Answer'
    }.${format}`
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 10_000)
  },
  // Personal notes — private to the signed-in persona, any meeting.
  myNotes: (meetingId: string) => request<PersonalNotes>(`/meetings/${meetingId}/my-notes`),
  saveMyNotes: (meetingId: string, version: number, data: PersonalNotesData) =>
    postJson<PersonalNotes>(`/meetings/${meetingId}/my-notes`, { version, data }),
}

export type PlanItem = {
  id: string
  name: string
  area: string
  owner: string
  owner_id: string
  status: string
  status_label: string
  fg: string
  bg: string
  pct: number
  due: string
  latest: string
  changed: boolean
  followed: boolean
}
export type PlanItemDetail = PlanItem & {
  owner_name: string
  next: string
  rows: [string, string, string][]
  history: { meeting: string; date: string; text: string; changed?: boolean }[]
}
export type ReportFilters = {
  periods: { id: string; label: string }[]
  areas: string[]
  statuses: { id: string; label: string }[]
  owners: { id: string; name: string }[]
}
export type RealAgendaItem = {
  id: string
  title: string
  presenter: string
  minutes: number
  type: string
  start_time?: string
  end_time?: string
}
export type RealDecision = {
  id: string
  agenda_id: string
  title: string
  proposer: string
  seconder: string
  outcome: string
  for_count: number
  against_count: number
  abstain_count: number
}

export type Citation = {
  citation_index: number
  document_id: number
  filename: string
  meeting: string
  page_number: number | null
}

export type PlanChange = {
  id: string
  meeting: string
  date: string
  field: string
  was: string
  now: string
  why: string
  by: string
  item_name: string
  by_name: string
  source_doc: string
  source_label: string
  vote?: { meeting_id: string; label: string }
}
export type DocGroup = {
  group: string
  year?: number | null // for the year list on the Documents page
  meeting_id?: string | null // set for a scheduled meeting's folder
  docs: {
    id: string // lookup key for documentContent() — not `name`, which can repeat across meetings
    name: string
    type: string
    source: string // 'CTL-Docs' or 'Upload'
    status: string
    note: string
    attention_note?: string
    file_id?: number // an upload: open it with openFile(file_id)
    report_id?: number // a report sent from Ask the assistant for this meeting: opens there
    kind?: 'general' | 'consolidated' // with report_id
  }[]
}
// What the preview window can show for an uploaded file.
// Reports written in Ask the assistant: draft -> submitted (sent) -> read.
export type AssistantReportSummary = {
  id: number
  title: string
  status: 'draft' | 'submitted' | 'read'
  status_label: string
  author: string
  author_name: string
  recipient: string | null
  recipient_name: string // every recipient, comma-separated
  recipients?: string[]
  read_by?: string[] // names of those who have opened it
  meeting_id: string | null
  meeting_title: string | null
  submitted: string | null
  sent_at?: string | null // ISO, for sorting
  read: string | null
  kind?: 'general' | 'consolidated' | null
}
export type AssistantReport = AssistantReportSummary & {
  body: string
  files: { id: number; name: string; size: number }[]
  can_edit: boolean
  notes?: string[]
  email?: string // after sending: what happened to the email copy
}
export type AssistantReportList = {
  mine: AssistantReportSummary[]
  to_me: AssistantReportSummary[]
  // Sent to me from a meeting page ("Upload from your computer"), listed here too.
  from_meeting_page?: MeetingPageReport[]
  recipients: { id: string; name: string }[]
  meetings: { id: string; title: string; date: string }[]
  can_send_consolidated?: boolean // only the COO (17 Dec 2026)
}
export type MeetingPageReport = {
  meeting_id: string
  meeting_title: string
  kind: 'report' | 'pack'
  sender: string
  sender_name: string
  file_id: number | null
  sent: string | null
  sent_at?: string | null // ISO, for sorting
  read: boolean
}
export type AssistantReportEdit = {
  title: string
  body: string
  meeting_id: string | null
  recipients: string[] // one or more board members
}
export const assistantReportExportUrl = (
  reportId: number,
  format: 'docx' | 'pdf',
  inline = false,
) => `${BASE}/assistant/reports/${reportId}/export?format=${format}${inline ? '&inline=true' : ''}`
export const assistantReportFileUrl = (reportId: number, fileId: number) =>
  `${BASE}/assistant/reports/${reportId}/files/${fileId}`

// The ESOP Association's guide, copied in with its source; message when there is no copy.
export type EsopMaterial = {
  title: string
  publisher: string
  url: string
  retrieved: string | null
  sections: { id: string; title: string; text: string }[]
  message: string | null
}

export type FilePreviewView = {
  heading: string
  where: string
  size: number
  kind: 'pdf' | 'text' | 'none'
  paragraphs: string[]
  message: string | null
}
export type Note = {
  id: number
  file: string // the document id
  document_name: string
  meeting: string
  kind: 'highlight' | 'note' | 'comment'
  text: string
  quote: string
  paragraph: number | null
  page?: number | null // made on the original pages (paragraph is then null)
  start: number | null // null = the whole block
  end: number | null
  mine: boolean
  author_name: string
  at: string
  visibility_label: string
}
export type MeetingNotesSummary = {
  meeting_id: string
  meeting_title: string
  updated: string
  general: string
  items: { title: string; text: string }[]
}
export type Report = {
  title: string
  subtitle: string
  count: number
  rows: { title: string; pill: string; fg: string; bg: string; meta: string; body: string }[]
}
export type ReportQuery = {
  period: string
  areas: string[]
  statuses: string[]
  owner: string
}
