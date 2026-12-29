// A notice opened in one place (Home "Needs your attention", the bell's list, the side pop-up)
// is gone from all three (client request, 23 Dec 2026). Home and the bell get the same items from
// the API (text + link). Kept in this browser, per person; a notice whose text changes (e.g. "3 of
// 4 reports" becomes "4 of 4") is a new notice and shows again.
import { useEffect, useState } from 'react'

export type NoticeLike = { text: string; link: string }
export const noticeKey = (n: NoticeLike) => `${n.link}|${n.text}`

export const NOTICE_OPENED = 'ctl-notice-opened'
const storeKey = (userId: string) => `${NOTICE_OPENED}-${userId}`

export function readOpened(userId: string): string[] {
  try {
    return JSON.parse(localStorage.getItem(storeKey(userId)) ?? '[]')
  } catch {
    return []
  }
}

export function markOpened(userId: string, n: NoticeLike) {
  const opened = readOpened(userId)
  if (opened.includes(noticeKey(n))) return
  localStorage.setItem(storeKey(userId), JSON.stringify([...opened, noticeKey(n)]))
  window.dispatchEvent(new Event(NOTICE_OPENED))
}

export function useOpened(userId: string): string[] {
  const [opened, setOpened] = useState(() => readOpened(userId))
  useEffect(() => {
    const reread = () => setOpened(readOpened(userId))
    reread()
    window.addEventListener(NOTICE_OPENED, reread)
    return () => window.removeEventListener(NOTICE_OPENED, reread)
  }, [userId])
  return opened
}

// The notices last loaded for the person signed in (set by App), so a choice made elsewhere can
// mark the matching notice opened.
let current: { userId: string; notices: NoticeLike[] } | null = null
export function rememberNotices(userId: string, notices: NoticeLike[]) {
  current = { userId, notices }
}

// "How would you like to write your report?" answered, with the assistant or by uploading a file
// (client request, 23 Dec 2026): that meeting's "Your … report is due on …" (or "was returned")
// notice is dealt with, so it goes from the side pop-up, the bell and Home. The API sends it with
// the meeting page as its link (services/reports.py, attention).
export function markReportNoticeOpened(meetingId: string) {
  if (!current) return
  const { userId, notices } = current
  const link = `/real-meetings/${meetingId}`
  notices
    .filter((n) => n.link === link && /^Your .*report (is due|was returned)/.test(n.text))
    .forEach((n) => markOpened(userId, n))
}
