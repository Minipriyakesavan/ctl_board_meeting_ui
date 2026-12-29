import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import { api } from '../api'
import { LoginPage } from './LoginPage'

afterEach(() => vi.restoreAllMocks())

const signedIn = { id: 'chair', name: 'C.K. Satyapriya', role: 'Board chair', votes: true }

function renderPage(onSignedIn = vi.fn()) {
  render(
    <MemoryRouter>
      <LoginPage onSignedIn={onSignedIn} />
    </MemoryRouter>,
  )
  return onSignedIn
}

test('signs in with email and password', async () => {
  vi.spyOn(api, 'signInNames').mockResolvedValue([])
  const signIn = vi.spyOn(api, 'signIn').mockResolvedValue(signedIn)
  const onSignedIn = renderPage()
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: ' ck@example.com ' } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'secret-1' } })
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  await waitFor(() => expect(onSignedIn).toHaveBeenCalledWith(signedIn))
  expect(signIn).toHaveBeenCalledWith({ email: 'ck@example.com', password: 'secret-1' })
  // Nobody is missing an email, so there is no "sign in with your name" option.
  expect(screen.queryByText(/Sign in with your name/)).not.toBeInTheDocument()
})

test('people without an email sign in by choosing their name', async () => {
  vi.spyOn(api, 'signInNames').mockResolvedValue([
    { id: 'ellis', name: 'Bob Grote' },
    { id: 'nair', name: 'Judy Huang' },
  ])
  const signIn = vi.spyOn(api, 'signIn').mockResolvedValue(signedIn)
  renderPage()
  fireEvent.click(await screen.findByText('No email in the app yet? Sign in with your name'))
  fireEvent.click(screen.getByRole('button', { name: /Your name/ }))
  fireEvent.click(screen.getByRole('option', { name: 'Judy Huang' }))
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'CTL@4312' } })
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  await waitFor(() =>
    expect(signIn).toHaveBeenCalledWith({ user_id: 'nair', password: 'CTL@4312' }),
  )
})

test('shows the server message when sign-in fails', async () => {
  vi.spyOn(api, 'signInNames').mockResolvedValue([])
  vi.spyOn(api, 'signIn').mockRejectedValue(
    new Error('Too many attempts. Try again in 15 minutes or ask the secretary.'),
  )
  renderPage()
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'a@b.com' } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'x' } })
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('Too many attempts')
})

test('after the session runs out, the page says why; there is no forgot-password link', async () => {
  vi.spyOn(api, 'signInNames').mockResolvedValue([])
  sessionStorage.setItem('ctl-session-expired', '1')
  renderPage()
  expect(
    screen.getByText(/signed out because the app was not used for a while/),
  ).toBeInTheDocument()
  expect(sessionStorage.getItem('ctl-session-expired')).toBeNull() // said once
  expect(screen.queryByText(/Forgot your password/)).toBeNull() // removed: not wanted
})
