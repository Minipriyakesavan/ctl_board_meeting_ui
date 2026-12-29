import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import { api, type Persona } from '../api'
import { SettingsPage } from './SettingsPage'

afterEach(() => vi.restoreAllMocks())

const ck: Persona = {
  id: 'chair',
  name: 'C.K. Satyapriya',
  role: 'Board chair',
  votes: true,
  email: 'c.k.satyapriya@example.com',
  must_change_password: true,
}

function renderPage(persona: Persona, onChanged = vi.fn()) {
  render(
    <MemoryRouter>
      <SettingsPage persona={persona} onChanged={onChanged} />
    </MemoryRouter>,
  )
  return onChanged
}

test('reminds, but does not force, a person still on the first password', async () => {
  const change = vi.spyOn(api, 'changeMyPassword').mockResolvedValue({ ok: true })
  const onChanged = renderPage(ck)
  expect(screen.getByText(/still using the password you were given/)).toBeInTheDocument()
  expect(screen.getByLabelText('Email')).toHaveValue('c.k.satyapriya@example.com')
  fireEvent.change(screen.getByLabelText('Current password'), { target: { value: 'CTL@4312' } })
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'ck-own-pass' } })
  fireEvent.change(screen.getByLabelText('New password again'), {
    target: { value: 'ck-own-pass' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Change password' }))
  await waitFor(() => expect(change).toHaveBeenCalledWith('CTL@4312', 'ck-own-pass'))
  expect(onChanged).toHaveBeenCalledWith({ ...ck, must_change_password: false })
})

test('the two new passwords must match', () => {
  const change = vi.spyOn(api, 'changeMyPassword')
  renderPage(ck)
  fireEvent.change(screen.getByLabelText('New password'), { target: { value: 'abcdefgh' } })
  fireEvent.change(screen.getByLabelText('New password again'), { target: { value: 'abcdefgX' } })
  fireEvent.click(screen.getByRole('button', { name: 'Change password' }))
  expect(screen.getByRole('alert')).toHaveTextContent('not the same')
  expect(change).not.toHaveBeenCalled()
})

test.each([
  ['chair', true],
  ['sec', true],
  ['ellis', false],
])('%s: pointer to People for managing others', (id, admin) => {
  renderPage({ ...ck, id })
  expect(screen.queryByText(/someone else's email/) !== null).toBe(admin)
})

test('each settings card starts closed and opens from its heading', () => {
  renderPage(ck)
  for (const title of ['Email address', 'Password']) {
    const card = screen.getByText(title).closest('details')!
    expect(card).not.toHaveAttribute('open')
    fireEvent.click(screen.getByText(title))
    expect(card).toHaveAttribute('open')
  }
})
