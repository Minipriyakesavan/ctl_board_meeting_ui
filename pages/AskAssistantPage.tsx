import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  api,
  ASSISTANT_CHAT_KEY,
  unsavedChat,
  type ChatFile,
  type ChatTurn,
  type Memory,
} from '../api'
import { buttonStyle, colors } from '../ui/theme'
import { DocumentViewer } from '../ui/DocumentViewer'
import { renderAnswer, renderMarkdown } from '../ui/markdown'
import { ReportWriter } from '../ui/ReportWriter'
import { ChatReportCard } from '../ui/ChatReportCard'
import { BusyText, Loading } from '../ui/Loading'

const clearButton = {
  minHeight: 50,
  padding: '0 18px',
  border: `1px solid #B9CDE6`,
  borderRadius: 10,
  background: '#E6EEF7',
  color: '#1E5C99',
  fontWeight: 600,
  fontSize: 16,
  cursor: 'pointer',
} as const

type Source = { label: string; document_id: number }
type Msg = {
  role: 'user' | 'assistant'
  text: string
  sources?: Source[]
  offer?: string // a request that looks like "write a report": ask before writing one
  report?: number // a report the assistant drafted (only its number is kept here)
  notes?: string[]
  asFile?: FileKind // asked for "as a PDF / Word / Excel": offered as a file under the answer
  files?: ChatFile[] // on a question: the files sent with it
  error?: boolean // "can't answer right now": nothing to save as a file
  suggestions?: string[] // questions the person could ask next (shown under the newest answer)
}
type FileKind = 'pdf' | 'docx' | 'xlsx'

// An answer with a Markdown table can also be saved as a spreadsheet.
const hasTable = (text: string) => /^\s*\|.*\|\s*$/m.test(text)
const fileIcon = (name: string) => (/\.(png|jpe?g)$/i.test(name) ? '🖼️' : '📄')

// A screenshot pasted with Ctrl+V comes as "image.png": name it so the person knows it.
function screenshotName(type: string, n: number, of: number): string {
  const t = new Date()
  const two = (x: number) => String(x).padStart(2, '0')
  const ext = type === 'image/jpeg' ? 'jpg' : 'png'
  return `Screenshot ${two(t.getHours())}-${two(t.getMinutes())}-${two(t.getSeconds())}${of > 1 ? `-${n + 1}` : ''}.${ext}`
}

// What the 📎 button accepts (the API reads all of these, pictures by OCR).
const ACCEPT = '.pdf,.doc,.docx,.pptx,.xls,.xlsx,.msg,.txt,.csv,.md,.png,.jpg,.jpeg'

// The last few turns go back with a question, so "and in 2025?" is understood.
function history(msgs: Msg[]): ChatTurn[] {
  return msgs
    .slice(1)
    .filter((m) => !m.offer && m.report === undefined)
    .slice(-12) // the API keeps up to 12 turns
    .map((m) => ({ role: m.role, text: m.text }))
}

function kb(size: number): string {
  return size < 1024 * 1024
    ? `${Math.max(1, Math.round(size / 1024))} KB`
    : `${(size / 1024 / 1024).toFixed(1)} MB`
}

// "Write / make / prepare … report", in either order. A guess, so the assistant asks first.
const REPORT_ASK =
  /\b(write|make|prepare|draft|create|generate|ready)\b[\s\S]*\breports?\b|\breports?\b[\s\S]*\b(write|make|prepare|draft|create|generate|ready)\b/i

// Sample questions checked against the live board papers: each gets a real answer with sources.
const SAMPLE_PROMPTS = [
  'When is the next board meeting and what is on its agenda?',
  'What did the CFO report in July 2025?',
  'Does the board approve the ESOP stock price?',
]

const WELCOME: Msg = {
  role: 'assistant',
  text: 'Ask me about the board papers, past minutes, upcoming meetings and the board protocol.\n\nI answer only from the board documents and the app’s meetings, and I show where each answer comes from. An answer can take up to a minute.',
}

function savedChat(): Msg[] {
  if (unsavedChat.msgs) return unsavedChat.msgs as Msg[]
  try {
    const saved = JSON.parse(localStorage.getItem(ASSISTANT_CHAT_KEY) ?? '[]') as Msg[]
    return Array.isArray(saved) && saved.length ? saved : [WELCOME]
  } catch {
    return [WELCOME]
  }
}

// Written straight to storage, so an answer that arrives after the user left the page is kept.
function saveMessage(msg: Msg): Msg[] {
  return saveChat([...savedChat(), msg])
}

// The browser's storage can be full (about 5 MB per site, shared with anything else run at the
// same address). Then the newest messages are kept there, and the whole chat in this tab: asking
// must never stop because the chat could not be saved.
function saveChat(next: Msg[]): Msg[] {
  for (let keep = next.length; keep >= 1; keep = Math.floor(keep / 2)) {
    const kept = keep >= next.length ? next : [next[0], ...next.slice(-keep)]
    try {
      localStorage.setItem(ASSISTANT_CHAT_KEY, JSON.stringify(kept))
      unsavedChat.msgs = kept === next ? null : next
      return next
    } catch {
      // full: try with fewer of the older messages
    }
  }
  unsavedChat.msgs = next
  return next
}

const SHOW_MEMORY = false

export function AskAssistantPage() {
  const [msgs, setMsgs] = useState<Msg[]>(savedChat)
  const [confirmClear, setConfirmClear] = useState(false)
  const [draft, setDraft] = useState('')
  const [typing, setTyping] = useState(false)
  const [viewing, setViewing] = useState<string | null>(null)
  const navigate = useNavigate()
  const logRef = useRef<HTMLDivElement>(null)
  const [params] = useSearchParams()
  const [openReport, setOpenReport] = useState(Number(params.get('report')) || undefined)
  // ?new=report&meeting=… (from "Write it with the assistant"): a new report for that meeting.
  const forMeeting = params.get('new') === 'report' ? params.get('meeting') : null
  const [mode, setMode] = useState<'ask' | 'report'>(openReport || forMeeting ? 'report' : 'ask')
  // "Generate a report" shows only when the API offers it (404 with FEATURE_BOARD_CYCLE off).
  const [canWrite, setCanWrite] = useState(false)
  useEffect(() => {
    api
      .assistantReports()
      .then(() => setCanWrite(true))
      .catch(() => setCanWrite(false))
  }, [])
  // Files waiting in the box (not sent yet), files already sent in this conversation (they go
  // with every later question too), and the notes the assistant keeps for this person.
  const [files, setFiles] = useState<ChatFile[]>([])
  const [sent, setSent] = useState<ChatFile[]>([])
  const [saving, setSaving] = useState<number | null>(null) // the answer whose "Save as a file" is open
  const [uploading, setUploading] = useState(false)
  const [fileError, setFileError] = useState('')
  const [memories, setMemories] = useState<Memory[]>([])
  const [showMemory, setShowMemory] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!canWrite) return
    api
      .assistantFiles()
      .then((all) => {
        const used = new Set(savedChat().flatMap((m) => (m.files ?? []).map((f) => f.id)))
        setSent(all.filter((f) => used.has(f.id)))
        setFiles(all.filter((f) => !used.has(f.id)))
      })
      .catch(() => {})
    api
      .assistantMemories()
      .then(setMemories)
      .catch(() => {})
  }, [canWrite])

  async function attach(list: FileList | File[] | null) {
    if (!list?.length) return
    setFileError('')
    setUploading(true)
    try {
      const added = await api.addAssistantFiles(Array.from(list))
      setFiles((f) => [...f, ...added])
    } catch (e) {
      setFileError(e instanceof Error ? e.message : 'The files could not be read. Try again.')
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  // Ctrl+V of a screenshot (or a copied picture) attaches it, like the 📎 button.
  function paste(e: React.ClipboardEvent) {
    const pics = Array.from(e.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'))
    if (!canWrite || !pics.length) return
    e.preventDefault()
    void attach(
      pics.map((f, n) => new File([f], screenshotName(f.type, n, pics.length), { type: f.type })),
    )
  }

  async function detach(id: number) {
    await api.removeAssistantFile(id).catch(() => {})
    setFiles((f) => f.filter((x) => x.id !== id))
  }

  // A question and every answer under it, up to the next question. Only in this browser.
  function removeQuestion(i: number) {
    if (typing) return
    const next = msgs.findIndex((m, j) => j > i && m.role === 'user')
    const kept = msgs.filter((_, j) => j < i || (next !== -1 && j >= next))
    setMsgs(saveChat(kept.length ? kept : [WELCOME]))
    // Its files go too: they are no longer sent with later questions.
    const gone = new Set(
      msgs.filter((m) => !kept.includes(m)).flatMap((m) => (m.files ?? []).map((f) => f.id)),
    )
    if (gone.size) {
      setSent((s) => s.filter((f) => !gone.has(f.id)))
      gone.forEach((id) => void api.removeAssistantFile(id).catch(() => {}))
    }
  }

  async function download(i: number, format: FileKind) {
    const question = [...msgs.slice(0, i)].reverse().find((m) => m.role === 'user')?.text ?? ''
    const title = question.replace(/\s+/g, ' ').trim().slice(0, 100) || 'Answer from the assistant'
    try {
      await api.downloadAnswer(title, msgs[i].text, format)
    } catch (e) {
      setFileError(e instanceof Error ? e.message : 'The file could not be made. Try again.')
    }
  }

  // Like a chat app: the conversation fills the screen down to the box you type in, which stays
  // in view (the header wraps at tablet width, the file tray and errors come and go: measured).
  // Release 1 (board cycle off) keeps its fixed 420px conversation.
  const composerRef = useRef<HTMLDivElement>(null)
  const [logH, setLogH] = useState<number | null>(null)
  const firstScreen = msgs.length <= 1
  useLayoutEffect(() => {
    if (!canWrite || mode !== 'ask') return setLogH(null)
    // How far the page runs past (or stops short of) the screen bottom: the chat takes it up.
    function fit() {
      const log = logRef.current
      const page = log?.closest('main')
      if (!log || !page) return
      const over = page.getBoundingClientRect().bottom + window.scrollY - window.innerHeight
      // the style height is the inside: padding and border are on top of it
      const h = Math.max(280, Math.round(parseFloat(getComputedStyle(log).height) - over))
      setLogH((old) => (old === h ? old : h))
    }
    fit()
    window.addEventListener('resize', fit)
    const watch = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit)
    if (watch && composerRef.current) watch.observe(composerRef.current) // tray, errors
    if (watch) watch.observe(document.body) // the header wrapping, fonts arriving
    return () => {
      window.removeEventListener('resize', fit)
      watch?.disconnect()
    }
  }, [canWrite, mode, files.length, uploading, fileError, firstScreen])

  // The newest message in view: after a new one, and after the conversation is resized.
  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: 'smooth' })
  }, [msgs, typing, logH])

  async function ask(question: string) {
    if (!question.trim() || typing) return
    // The files in the box go with this question: shown on it, and sent with later ones too.
    const withFiles = files
    const ids = [...sent, ...withFiles].map((f) => f.id)
    setMsgs(
      saveMessage({
        role: 'user',
        text: question,
        files: withFiles.length ? withFiles : undefined,
      }),
    )
    setSent((s) => [...s, ...withFiles])
    setFiles([])
    setDraft('')
    if (canWrite && REPORT_ASK.test(question)) {
      setMsgs(
        saveMessage({
          role: 'assistant',
          text: 'Shall I write this as a report? I will draft it from the board documents and what you wrote. You then read it, choose who gets it and send it.',
          offer: question,
        }),
      )
      return
    }
    await answer(question, ids)
  }

  // The person chose: the offer's buttons go, and the choice is carried out.
  function choose(i: number, asReport: boolean) {
    const request = msgs[i].offer
    if (!request || typing) return
    setMsgs(saveChat(savedChat().map((m, j) => (j === i ? { ...m, offer: undefined } : m))))
    if (asReport) void writeReport(request)
    else void answer(request)
  }

  async function writeReport(request: string) {
    setTyping(true)
    let id: number | null = null
    try {
      const title = request.trim().replace(/\s+/g, ' ').slice(0, 120)
      id = (await api.newAssistantReport(title, null)).id
      const r = await api.draftAssistantReport(id, request, true)
      setMsgs(
        saveMessage({
          role: 'assistant',
          text: `Here is a first draft of “${r.title}”. Read it, choose who should get it, then send it.`,
          report: id,
          notes: r.notes,
        }),
      )
    } catch (e) {
      const why = e instanceof Error ? e.message : 'Something went wrong.'
      setMsgs(
        saveMessage({
          role: 'assistant',
          text: id
            ? `${why} The report is saved under “Generate a report”, so nothing is lost.`
            : why,
          report: id ?? undefined,
        }),
      )
    } finally {
      setTyping(false)
    }
  }

  async function answer(question: string, ids = [...sent, ...files].map((f) => f.id)) {
    setTyping(true)
    try {
      const res = canWrite
        ? await api.assistantChat(
            question,
            // the question itself was just saved: send only what came before it
            history(savedChat().slice(0, -1)),
            ids,
          )
        : { ...(await api.assistantAsk(question)), remembered: null, as_file: null, notes: [] }
      if (res.remembered) setMemories((m) => [...m, res.remembered!])
      const all = res.citations.map((c) => ({
        label:
          c.document_id <= 0
            ? `${c.filename} — ${c.meeting}`
            : `${c.filename} (${c.meeting}${c.page_number ? `, page ${c.page_number}` : ''})`,
        document_id: c.document_id,
      }))
      // Pages of one file without page numbers read the same: list each line once.
      const sources = all.filter((x, n) => all.findIndex((y) => y.label === x.label) === n)
      setMsgs(
        saveMessage({
          role: 'assistant',
          text: res.answer,
          sources,
          notes: res.notes.length ? res.notes : undefined,
          asFile: res.as_file ?? undefined,
          suggestions: res.suggestions?.length ? res.suggestions : undefined,
        }),
      )
    } catch (e) {
      setMsgs(
        saveMessage({
          role: 'assistant',
          text: e instanceof Error ? e.message : 'Something went wrong.',
          error: true,
        }),
      )
    } finally {
      setTyping(false)
    }
  }

  return (
    <main
      style={{
        maxWidth: 920,
        margin: '0 auto',
        padding: '32px 28px',
        display: 'flex',
        flexDirection: 'column',
        gap: 16,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 16, flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 400px', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <h1 style={{ fontSize: 32, fontWeight: 600, margin: 0, letterSpacing: '-.01em' }}>
            Ask the assistant
          </h1>
          <div style={{ fontSize: 18, color: colors.secondary }}>
            Ask in your own words. Answers come only from the board documents, and show where they
            came from. Your conversation stays here until you clear it or sign out.
          </div>
        </div>
        {mode === 'ask' &&
          msgs.length > 1 &&
          (confirmClear ? (
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ fontSize: 16 }}>Delete all messages?</span>
              <button
                onClick={() => {
                  localStorage.removeItem(ASSISTANT_CHAT_KEY)
                  unsavedChat.msgs = null
                  setMsgs([WELCOME])
                  setConfirmClear(false)
                  if (files.length || sent.length) void api.clearAssistantFiles().catch(() => {})
                  setFiles([])
                  setSent([])
                }}
                style={{ ...clearButton, color: '#A23B2A', borderColor: '#E3A99B' }}
              >
                Yes, clear
              </button>
              <button onClick={() => setConfirmClear(false)} style={clearButton}>
                Cancel
              </button>
            </div>
          ) : (
            <button onClick={() => setConfirmClear(true)} style={clearButton}>
              Clear chat
            </button>
          ))}
        {/* Memory button hidden on request (memories are still saved; turn back on to manage them). */}
        {SHOW_MEMORY && mode === 'ask' && canWrite && (
          <button
            onClick={() => setShowMemory((v) => !v)}
            aria-expanded={showMemory}
            style={clearButton}
          >
            Memory ({memories.length})
          </button>
        )}
      </div>

      {SHOW_MEMORY && mode === 'ask' && canWrite && showMemory && (
        <MemoryPanel memories={memories} setMemories={setMemories} />
      )}

      {canWrite && (
        <div
          role="tablist"
          aria-label="What do you want to do?"
          style={{ display: 'flex', gap: 8 }}
        >
          {(
            [
              ['ask', 'Ask a question'],
              ['report', 'Generate a report'],
            ] as const
          ).map(([m, text]) => (
            <button
              key={m}
              data-tour={`mode-${m}`}
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              style={{
                minHeight: 50,
                padding: '0 20px',
                borderRadius: 10,
                fontSize: 16,
                fontWeight: 600,
                cursor: 'pointer',
                border: mode === m ? 'none' : `1px solid ${colors.primary}`,
                background: mode === m ? colors.primary : '#fff',
                color: mode === m ? '#fff' : colors.primary,
              }}
            >
              {text}
            </button>
          ))}
        </div>
      )}

      {canWrite && mode === 'report' ? (
        <ReportWriter key={openReport} openId={openReport} meetingId={forMeeting} />
      ) : (
        <>
          <div
            ref={logRef}
            style={{
              height: logH ?? 420,
              overflow: 'auto',
              background: '#FAFBFC',
              border: `1px solid ${colors.border}`,
              borderRadius: 14,
              padding: 20,
              display: 'flex',
              flexDirection: 'column',
              gap: 16,
            }}
          >
            {msgs.map((m, i) => (
              <div
                key={i}
                style={{
                  alignSelf: m.role === 'user' ? 'flex-end' : 'flex-start',
                  maxWidth: 'min(640px, 92%)',
                  borderRadius: 14,
                  padding: '16px 18px',
                  background: m.role === 'user' ? colors.primary : '#fff',
                  color: m.role === 'user' ? '#fff' : colors.ink,
                  border: m.role === 'user' ? 'none' : `1px solid ${colors.border}`,
                  fontSize: 17,
                  lineHeight: 1.55,
                }}
              >
                {!!m.files?.length && (
                  <div
                    aria-label="Files sent with this question"
                    style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}
                  >
                    {m.files.map((f) => (
                      <span
                        key={f.id}
                        style={{
                          padding: '4px 10px',
                          borderRadius: 16,
                          background: 'rgba(255,255,255,.18)',
                          fontSize: 15,
                        }}
                      >
                        {fileIcon(f.name)} {f.name}
                      </span>
                    ))}
                  </div>
                )}
                {m.role === 'assistant' ? renderAnswer(m.text) : renderMarkdown(m.text)}
                {m.role === 'user' && (
                  <button
                    onClick={() => removeQuestion(i)}
                    disabled={typing}
                    aria-label={`Delete this question and its answer: ${m.text.slice(0, 60)}`}
                    title="Delete this question and its answer"
                    style={{
                      display: 'block',
                      marginTop: 10,
                      marginLeft: 'auto',
                      minHeight: 44,
                      padding: '0 14px',
                      border: '1px solid rgba(255,255,255,.6)',
                      borderRadius: 10,
                      background: 'transparent',
                      color: '#fff',
                      fontSize: 15,
                      fontWeight: 600,
                      cursor: typing ? 'not-allowed' : 'pointer',
                    }}
                  >
                    🗑 Delete
                  </button>
                )}
                {m.offer && (
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 12 }}>
                    <button
                      onClick={() => choose(i, true)}
                      disabled={typing}
                      style={buttonStyle(true)}
                    >
                      Write this as a report
                    </button>
                    <button
                      onClick={() => choose(i, false)}
                      disabled={typing}
                      style={buttonStyle(false)}
                    >
                      Just answer
                    </button>
                  </div>
                )}
                {m.role === 'assistant' && !!m.notes?.length && m.report === undefined && (
                  <div style={{ fontSize: 15, color: '#8A5A12', marginTop: 8 }}>
                    {m.notes.join(' ')}
                  </div>
                )}
                {canWrite &&
                  m.role === 'assistant' &&
                  i > 0 &&
                  !m.offer &&
                  m.report === undefined &&
                  !m.asFile &&
                  !m.error &&
                  saving !== i && (
                    <button
                      onClick={() => setSaving(i)}
                      style={{ ...clearButton, display: 'block', marginTop: 12 }}
                    >
                      Save as a file
                    </button>
                  )}
                {(m.asFile || saving === i) && (
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      flexWrap: 'wrap',
                      marginTop: 12,
                      padding: 12,
                      border: `1px solid ${colors.border}`,
                      borderRadius: 12,
                      background: '#F7F9FC',
                    }}
                  >
                    <span aria-hidden style={{ fontSize: 28 }}>
                      📄
                    </span>
                    <span style={{ flex: '1 1 160px', fontWeight: 600 }}>
                      This answer as a file
                    </span>
                    <button
                      onClick={() => download(i, 'pdf')}
                      style={buttonStyle(m.asFile === 'pdf')}
                    >
                      Download PDF
                    </button>
                    <button
                      onClick={() => download(i, 'docx')}
                      style={buttonStyle(m.asFile === 'docx')}
                    >
                      Download Word
                    </button>
                    {(hasTable(m.text) || m.asFile === 'xlsx') && (
                      <button
                        onClick={() => download(i, 'xlsx')}
                        style={buttonStyle(m.asFile === 'xlsx')}
                      >
                        Download Excel
                      </button>
                    )}
                  </div>
                )}
                {m.report !== undefined && (
                  <ChatReportCard
                    id={m.report}
                    notes={m.notes}
                    onEdit={() => {
                      setOpenReport(m.report)
                      setMode('report')
                    }}
                  />
                )}
                {!!m.sources?.length && (
                  <div style={{ borderTop: '1px solid #EEF0F3', marginTop: 10, paddingTop: 10 }}>
                    <div style={{ fontSize: 14, fontWeight: 600, color: colors.secondary }}>
                      Where this comes from
                    </div>
                    {m.sources.map((s, j) => (
                      <button
                        key={j}
                        // 0 = the board protocol guide, -1 = the app's meeting calendar: their own pages
                        onClick={() =>
                          s.document_id === 0
                            ? navigate('/protocol')
                            : s.document_id < 0
                              ? navigate('/meetings')
                              : setViewing(String(s.document_id))
                        }
                        style={{
                          display: 'block',
                          border: 'none',
                          background: 'none',
                          padding: 0,
                          fontSize: 15,
                          color: colors.primary,
                          textDecoration: 'underline',
                          cursor: 'pointer',
                          textAlign: 'left',
                        }}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                )}
                {canWrite && !typing && i === msgs.length - 1 && !!m.suggestions?.length && (
                  <div
                    role="group"
                    aria-label="You could ask next"
                    style={{ borderTop: '1px solid #EEF0F3', marginTop: 10, paddingTop: 10 }}
                  >
                    <div style={{ fontSize: 14, fontWeight: 600, color: colors.secondary }}>
                      You could ask next
                    </div>
                    {m.suggestions.map((q) => (
                      <button
                        key={q}
                        onClick={() => ask(q)}
                        style={{
                          display: 'block',
                          width: '100%',
                          minHeight: 50,
                          marginTop: 8,
                          padding: '8px 14px',
                          border: `1px solid ${colors.border}`,
                          borderRadius: 10,
                          background: '#EAF0F9',
                          color: colors.primary,
                          fontSize: 16,
                          fontWeight: 600,
                          textAlign: 'left',
                          cursor: 'pointer',
                        }}
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ))}
            {typing && (
              <div
                style={{
                  alignSelf: 'flex-start',
                  background: '#fff',
                  border: `1px solid ${colors.border}`,
                  borderRadius: 14,
                  padding: '14px 18px',
                  fontSize: 16,
                  color: colors.secondary,
                }}
              >
                <Loading text="Searching the board documents… this can take up to a minute (a report up to three)." />
              </div>
            )}
          </div>

          <div ref={composerRef} style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {(!canWrite || firstScreen) && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {SAMPLE_PROMPTS.map((p) => (
                  <button
                    key={p}
                    onClick={() => ask(p)}
                    style={{
                      minHeight: 46,
                      padding: '0 16px',
                      border: `1px solid ${colors.borderStrong}`,
                      borderRadius: 23,
                      background: '#fff',
                      fontSize: 15,
                      cursor: 'pointer',
                    }}
                  >
                    {p}
                  </button>
                ))}
              </div>
            )}

            {canWrite && (files.length > 0 || uploading || fileError) && (
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                {files.map((f) => (
                  <span
                    key={f.id}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '4px 4px 4px 12px',
                      border: `1px solid ${colors.border}`,
                      borderRadius: 20,
                      background: '#fff',
                      fontSize: 15,
                    }}
                  >
                    {fileIcon(f.name)} {f.name}{' '}
                    <span style={{ color: colors.secondary }}>({kb(f.size)})</span>
                    <button
                      onClick={() => detach(f.id)}
                      aria-label={`Remove ${f.name}`}
                      style={{
                        minWidth: 36,
                        minHeight: 36,
                        border: 'none',
                        borderRadius: 18,
                        background: '#F0F2F5',
                        cursor: 'pointer',
                        fontSize: 16,
                      }}
                    >
                      ✕
                    </button>
                  </span>
                ))}
                {uploading && <Loading text="Reading your files…" />}
                {fileError && (
                  <div role="alert" style={{ color: '#A23B2A', fontSize: 15 }}>
                    ⚠ {fileError}
                  </div>
                )}
              </div>
            )}

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {canWrite && (
                <>
                  <input
                    ref={fileRef}
                    type="file"
                    multiple
                    accept={ACCEPT}
                    hidden
                    data-testid="chat-files"
                    onChange={(e) => attach(e.target.files)}
                  />
                  <button
                    onClick={() => fileRef.current?.click()}
                    disabled={uploading}
                    aria-label="Attach files"
                    title="Attach files (PDF, Word, PowerPoint, Excel, email, text or pictures)"
                    style={{
                      minWidth: 56,
                      minHeight: 56,
                      border: `1px solid ${colors.borderStrong}`,
                      borderRadius: 10,
                      background: '#fff',
                      fontSize: 22,
                      cursor: 'pointer',
                    }}
                  >
                    <BusyText busy={uploading}>📎</BusyText>
                  </button>
                </>
              )}
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && ask(draft)}
                onPaste={paste}
                placeholder={
                  canWrite
                    ? 'Type your question, or paste a screenshot with Ctrl+V'
                    : 'Type your question, e.g. What was decided about the New Albany building?'
                }
                style={{
                  flex: '1 1 320px',
                  height: 56,
                  padding: '0 16px',
                  border: `1px solid ${colors.borderStrong}`,
                  borderRadius: 10,
                  fontSize: 17,
                }}
              />
              <button
                onClick={() => ask(draft)}
                style={{
                  minHeight: 56,
                  padding: '0 30px',
                  border: 'none',
                  borderRadius: 10,
                  background: colors.primary,
                  color: '#fff',
                  fontSize: 17,
                  fontWeight: 600,
                  cursor: 'pointer',
                }}
              >
                Ask
              </button>
            </div>
          </div>
        </>
      )}

      {viewing && <DocumentViewer file={viewing} onClose={() => setViewing(null)} />}
    </main>
  )
}

// The notes the assistant keeps for this person: only what they asked it to remember.
function MemoryPanel({
  memories,
  setMemories,
}: {
  memories: Memory[]
  setMemories: (m: Memory[]) => void
}) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const [confirmAll, setConfirmAll] = useState(false)

  async function add() {
    if (!text.trim()) return
    setError('')
    try {
      setMemories([...memories, await api.addAssistantMemory(text)])
      setText('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'The note could not be saved. Try again.')
    }
  }

  async function remove(id: number) {
    await api.deleteAssistantMemory(id).catch(() => {})
    setMemories(memories.filter((m) => m.id !== id))
  }

  async function removeAll() {
    await api.clearAssistantMemories().catch(() => {})
    setMemories([])
    setConfirmAll(false)
  }

  return (
    <section
      aria-label="Memory"
      style={{
        background: '#fff',
        border: `1px solid ${colors.border}`,
        borderRadius: 14,
        padding: 20,
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
      }}
    >
      <h2 style={{ fontSize: 20, margin: 0 }}>What the assistant remembers about you</h2>
      <div style={{ fontSize: 16, color: colors.secondary }}>
        Only you see these notes. The assistant uses them in every answer. Add one here, or type
        “remember …” in the chat, e.g. “remember that I prefer short answers”.
      </div>
      {memories.length === 0 && <div style={{ fontSize: 16 }}>Nothing yet.</div>}
      {memories.map((m) => (
        <div
          key={m.id}
          style={{
            display: 'flex',
            gap: 12,
            alignItems: 'center',
            borderTop: '1px solid #EEF0F3',
            paddingTop: 10,
          }}
        >
          <div style={{ flex: 1, fontSize: 16 }}>
            {m.text}
            <div style={{ fontSize: 14, color: colors.secondary }}>Saved {m.created}</div>
          </div>
          <button
            onClick={() => remove(m.id)}
            aria-label={`Delete: ${m.text}`}
            style={{ ...clearButton, color: '#A23B2A', borderColor: '#E3A99B', background: '#fff' }}
          >
            Delete
          </button>
        </div>
      ))}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
          aria-label="Something for the assistant to remember"
          placeholder="e.g. I am the CFO; answer in short bullet points"
          maxLength={500}
          style={{
            flex: '1 1 280px',
            height: 50,
            padding: '0 14px',
            border: `1px solid ${colors.borderStrong}`,
            borderRadius: 10,
            fontSize: 16,
          }}
        />
        <button onClick={add} disabled={!text.trim()} style={buttonStyle(true)}>
          Remember this
        </button>
      </div>
      {error && (
        <div role="alert" style={{ color: '#A23B2A', fontSize: 15 }}>
          ⚠ {error}
        </div>
      )}
      {memories.length > 0 &&
        (confirmAll ? (
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <span style={{ fontSize: 16 }}>Delete everything the assistant remembers?</span>
            <button
              onClick={removeAll}
              style={{ ...clearButton, color: '#A23B2A', borderColor: '#E3A99B' }}
            >
              Yes, delete all
            </button>
            <button onClick={() => setConfirmAll(false)} style={clearButton}>
              Cancel
            </button>
          </div>
        ) : (
          <button
            onClick={() => setConfirmAll(true)}
            style={{ ...clearButton, alignSelf: 'flex-start' }}
          >
            Delete all
          </button>
        ))}
    </section>
  )
}
