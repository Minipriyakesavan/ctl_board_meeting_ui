import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { vi } from 'vitest'
import { api, type UserRow } from '../api'
import { PeoplePage, PersonPage } from './PeoplePage'

afterEach(() => vi.restoreAllMocks())

const bob: UserRow = {
  id: 'ellis',
  name: 'Bob Grote',
  role: 'Board member',
  votes: true,
  email: null,
  active: true,
  phone: null,
  company: null,
  committees: null,
  joined_board: null,
  about: null,
  photo_version: null,
}
const me = (id: string, role: string) => ({ id, name: 'Someone', role, votes: false })

test.each([
  ['sec', 'Board secretary', true],
  ['chair', 'Board chair', true],
  ['cio', 'CIO', false],
  ['ellis', 'Board member', false],
])('%s sees the people list; add form only for chair/secretary', async (id, role, admin) => {
  vi.spyOn(api, 'users').mockResolvedValue([bob])
  render(
    <MemoryRouter>
      <PeoplePage persona={me(id, role)} />
    </MemoryRouter>,
  )
  expect(await screen.findByText('Bob Grote')).toBeInTheDocument()
  expect(screen.getByText('No email yet')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Add board member' }) !== null).toBe(admin)
})

test('admins see who is still on the first password', async () => {
  vi.spyOn(api, 'users').mockResolvedValue([{ ...bob, must_change_password: true }])
  render(
    <MemoryRouter>
      <PeoplePage persona={me('sec', 'Board secretary')} />
    </MemoryRouter>,
  )
  expect(await screen.findByText('Still using the first password')).toBeInTheDocument()
})

test.each([
  ['sec', true],
  ['greene', false],
])("%s viewing Bob's profile: manage controls only for admins", async (id, admin) => {
  vi.spyOn(api, 'user').mockResolvedValue(bob)
  render(
    <MemoryRouter initialEntries={['/people/ellis']}>
      <Routes>
        <Route path="/people/:id" element={<PersonPage persona={me(id, 'x')} />} />
      </Routes>
    </MemoryRouter>,
  )
  expect(await screen.findByRole('heading', { name: 'Bob Grote' })).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Save details' }) !== null).toBe(admin)
  expect(screen.queryByRole('button', { name: 'Reset password' }) !== null).toBe(admin)
  expect(screen.queryByRole('button', { name: 'Turn off account' }) !== null).toBe(admin)
})

test('turning an account off needs the confirmation box first', async () => {
  vi.spyOn(api, 'user').mockResolvedValue(bob)
  render(
    <MemoryRouter initialEntries={['/people/ellis']}>
      <Routes>
        <Route path="/people/:id" element={<PersonPage persona={me('sec', 'Board secretary')} />} />
      </Routes>
    </MemoryRouter>,
  )
  expect(await screen.findByRole('button', { name: 'Turn off account' })).toBeDisabled()
})

const renderPerson = (viewer: string) =>
  render(
    <MemoryRouter initialEntries={['/people/ellis']}>
      <Routes>
        <Route path="/people/:id" element={<PersonPage persona={me(viewer, 'x')} />} />
      </Routes>
    </MemoryRouter>,
  )

test.each([
  ['ellis', true], // Bob himself
  ['sec', true],
  ['chair', true],
  ['greene', false],
  ['cio', false],
])('%s: photo and profile editing only for Bob himself or chair/secretary', async (id, can) => {
  vi.spyOn(api, 'user').mockResolvedValue({ ...bob, company: 'Grote Inc.', joined_board: '2024-02-11' })
  renderPerson(id)
  expect(await screen.findByText('Grote Inc.')).toBeInTheDocument()
  expect(screen.getByText('February 11, 2024')).toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'Upload photo' }) !== null).toBe(can)
  expect(screen.queryByRole('button', { name: 'Edit profile' }) !== null).toBe(can)
})

test('saving the profile sends the fields and shows them', async () => {
  vi.spyOn(api, 'user').mockResolvedValue(bob)
  const save = vi.spyOn(api, 'editProfile').mockResolvedValue({ ...bob, phone: '614-555-0100' })
  renderPerson('ellis')
  fireEvent.click(await screen.findByRole('button', { name: 'Edit profile' }))
  fireEvent.change(screen.getByLabelText('Phone'), { target: { value: '614-555-0100' } })
  fireEvent.click(screen.getByRole('button', { name: 'Save profile' }))
  expect(await screen.findByText('614-555-0100')).toBeInTheDocument()
  expect(save).toHaveBeenCalledWith('ellis', expect.objectContaining({ phone: '614-555-0100', joined_board: null }))
})

test('initials show until a photo is uploaded, then the photo', async () => {
  vi.spyOn(api, 'user').mockResolvedValue({ ...bob, photo_version: 42 })
  renderPerson('greene')
  const img = await screen.findByRole('img', { name: 'Photo of Bob Grote' })
  expect(img.getAttribute('src')).toContain('/users/ellis/photo?v=42')
})
