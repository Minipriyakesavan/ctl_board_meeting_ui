import { useState } from 'react'
import { api } from '../api'
import { ConfirmCheckbox } from '../pages/MeetingDetailPage'
import { buttonStyle, cardStyle, colors, shadow } from './theme'

type Initial = {
  id: string
  title: string
  meeting_date: string
  start_time: string
  location: string
  dinner_location: string
  dinner_time: string
}
// onCreate: the new meeting's id when one was made (not on edit or delete).
type Props = { onClose: () => void; onCreate: (newId?: string) => void; initial?: Initial }

export function CreateMeetingModal({ onClose, onCreate, initial }: Props) {
  const editing = !!initial
  const [title, setTitle] = useState(initial?.title ?? '')
  const [date, setDate] = useState(initial?.meeting_date ?? '')
  const [time, setTime] = useState(initial?.start_time ?? '13:00')
  const [location, setLocation] = useState(initial?.location ?? '')
  const [dinnerPlace, setDinnerPlace] = useState(initial?.dinner_location ?? '')
  const [dinnerTime, setDinnerTime] = useState(initial?.dinner_time ?? '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  // The meeting was saved but its Documents folder was not: offer Try again (never a duplicate).
  const [folderProblem, setFolderProblem] = useState<{ id: string; message: string } | null>(null)
  const todayIso = new Date().toLocaleDateString('en-CA')

  async function remove() {
    if (!initial) return
    setSaving(true)
    setError('')
    try {
      await api.deleteMeeting(initial.id)
      onCreate()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete the meeting.')
      setSaving(false)
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (!title.trim()) {
      setError('Give the meeting a title.')
      return
    }
    if (!date) {
      setError('Choose a date for the meeting.')
      return
    }
    if (!time) {
      setError('Choose a start time.')
      return
    }
    if (dinnerPlace.trim() && !dinnerTime) {
      setError('Choose the dinner time, or leave the dinner place empty.')
      return
    }
    if (date < todayIso && date !== initial?.meeting_date) {
      setError('That date has already passed. Choose today or a later date.')
      return
    }
    setSaving(true)
    setError('')
    try {
      const body = {
        title: title.trim(),
        meeting_date: date,
        start_time: time,
        location: location.trim() || undefined,
        dinner_location: dinnerPlace.trim(),
        dinner_time: dinnerTime,
      }
      if (editing) await api.editMeeting(initial.id, body)
      else {
        const made = await api.createMeeting(body)
        if (made.folder_error) {
          setFolderProblem({ id: made.id, message: made.folder_error })
          setSaving(false)
          return
        }
        return onCreate(made.id)
      }
      onCreate()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the meeting.')
      setSaving(false)
    }
  }

  async function retryFolder() {
    if (!folderProblem) return
    setSaving(true)
    try {
      await api.makeMeetingFolder(folderProblem.id)
      onCreate(folderProblem.id)
    } catch (err) {
      setFolderProblem({
        ...folderProblem,
        message: err instanceof Error ? err.message : folderProblem.message,
      })
      setSaving(false)
    }
  }

  const labelStyle = { fontSize: 15, fontWeight: 600, color: colors.ink, marginBottom: 6 }
  const inputStyle = {
    minHeight: 50,
    padding: '0 14px',
    fontSize: 16,
    border: `1px solid ${colors.borderStrong}`,
    borderRadius: 10,
    fontFamily: 'inherit',
    boxSizing: 'border-box' as const,
    width: '100%',
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,.35)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 999,
        padding: 20,
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="create-meeting-title"
        style={{
          ...cardStyle,
          width: '100%',
          maxWidth: 480,
          display: 'flex',
          flexDirection: 'column',
          gap: 20,
          boxShadow: shadow.lg,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 id="create-meeting-title" style={{ margin: 0, fontSize: 22, fontWeight: 600 }}>
            {editing ? 'Edit meeting' : 'New board meeting'}
          </h2>
          <button
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              fontSize: 22,
              cursor: 'pointer',
              color: colors.secondary,
              lineHeight: 1,
            }}
          >
            ×
          </button>
        </div>

        <form
          onSubmit={submit}
          noValidate
          style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label style={labelStyle}>Title</label>
            <input
              style={inputStyle}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. April 2027 Board Meeting"
              maxLength={256}
            />
          </div>

          <div style={{ display: 'flex', gap: 12 }}>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label style={labelStyle} htmlFor="meeting-date">
                Date <span style={{ fontWeight: 400, color: colors.secondary }}>(required)</span>
              </label>
              <input
                id="meeting-date"
                type="date"
                required
                style={inputStyle}
                value={date}
                min={editing ? undefined : todayIso}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
            <div style={{ width: 180, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label style={labelStyle} htmlFor="meeting-time">
                Start time{' '}
                <span style={{ fontWeight: 400, color: colors.secondary }}>(required)</span>
              </label>
              <input
                id="meeting-time"
                type="time"
                style={inputStyle}
                value={time}
                onChange={(e) => setTime(e.target.value)}
                required
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label style={labelStyle}>
              Location <span style={{ fontWeight: 400, color: colors.secondary }}>(optional)</span>
            </label>
            <input
              style={inputStyle}
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="e.g. CTL Boardroom, 2nd floor"
              maxLength={256}
            />
          </div>

          <div style={{ display: 'flex', gap: 12 }}>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label style={labelStyle} htmlFor="dinner-place">
                Dinner place{' '}
                <span style={{ fontWeight: 400, color: colors.secondary }}>(optional)</span>
              </label>
              <input
                id="dinner-place"
                style={inputStyle}
                value={dinnerPlace}
                onChange={(e) => setDinnerPlace(e.target.value)}
                placeholder="e.g. The Barn, New Albany"
                maxLength={256}
              />
            </div>
            <div style={{ width: 180, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <label style={labelStyle} htmlFor="dinner-time">
                Dinner time{' '}
                {dinnerPlace.trim() && (
                  <span style={{ fontWeight: 400, color: colors.secondary }}>(required)</span>
                )}
              </label>
              <input
                id="dinner-time"
                type="time"
                required={!!dinnerPlace.trim()}
                style={inputStyle}
                value={dinnerTime}
                onChange={(e) => setDinnerTime(e.target.value)}
              />
            </div>
          </div>
          {editing && (
            <div style={{ fontSize: 15, color: colors.secondary, lineHeight: 1.5 }}>
              If the invitation has gone out, a change to the date, time, place or dinner is sent to
              the board automatically, and each member is asked to acknowledge it.
            </div>
          )}

          {error && (
            <div
              role="alert"
              style={{
                fontSize: 15,
                color: '#A23B2A',
                background: '#F7E4DF',
                padding: '10px 14px',
                borderRadius: 10,
              }}
            >
              {error}
            </div>
          )}

          {folderProblem && (
            <div
              role="alert"
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
                fontSize: 16,
                color: '#8A5A12',
                background: '#F6EBD3',
                padding: '12px 14px',
                borderRadius: 10,
                lineHeight: 1.5,
              }}
            >
              {folderProblem.message}
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={retryFolder}
                  disabled={saving}
                  style={{ ...buttonStyle(true), opacity: saving ? 0.6 : 1 }}
                >
                  {saving ? 'Trying…' : 'Try again'}
                </button>
                <button
                  type="button"
                  onClick={() => onCreate(folderProblem.id)}
                  style={buttonStyle(false)}
                >
                  Close for now
                </button>
              </div>
            </div>
          )}

          <div
            style={{
              display: folderProblem ? 'none' : 'flex',
              justifyContent: 'flex-end',
              gap: 10,
              marginTop: 4,
            }}
          >
            <button type="button" onClick={onClose} style={buttonStyle(false)}>
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              style={{ ...buttonStyle(true), opacity: saving ? 0.6 : 1 }}
            >
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Create meeting'}
            </button>
          </div>
        </form>

        {editing && (
          <div
            style={{
              borderTop: `1px solid ${colors.border}`,
              paddingTop: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            {!deleting ? (
              <button
                type="button"
                onClick={() => setDeleting(true)}
                style={{
                  ...buttonStyle(false),
                  alignSelf: 'flex-start',
                  color: '#A23B2A',
                  borderColor: '#E3A99B',
                }}
              >
                Delete this meeting
              </button>
            ) : (
              <>
                <div style={{ fontSize: 16, lineHeight: 1.5 }}>
                  Use this only for a meeting created by mistake. Its agenda, reports, notes,
                  invitation and answers are deleted too. This cannot be undone.
                </div>
                <ConfirmCheckbox
                  checked={confirmDelete}
                  onToggle={() => setConfirmDelete(!confirmDelete)}
                  label={`Yes, delete the ${title || 'meeting'}`}
                />
                <div style={{ display: 'flex', gap: 10 }}>
                  <button
                    type="button"
                    onClick={remove}
                    disabled={!confirmDelete || saving}
                    style={{
                      ...buttonStyle(true),
                      background: '#A23B2A',
                      opacity: confirmDelete ? 1 : 0.45,
                    }}
                  >
                    Delete meeting
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleting(false)}
                    style={buttonStyle(false)}
                  >
                    Keep it
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
