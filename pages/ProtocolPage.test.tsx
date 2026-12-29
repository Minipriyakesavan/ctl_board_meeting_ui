// The ESOP Association's guide on the Board protocol page: its sections with the source link, and
// a clear message with the link still there when there is no copy or it cannot load.
import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { vi } from 'vitest'
import { api } from '../api'
import { ProtocolPage } from './ProtocolPage'

const SOURCE = 'https://www.esopassociation.org/articles/esop-fiduciary-rules'
const base = { title: 'ESOP Fiduciary Rules', publisher: 'The ESOP Association', url: SOURCE }

afterEach(() => vi.restoreAllMocks())

const show = () => {
  vi.spyOn(api, 'protocol').mockResolvedValue({
    title: 'Board protocol and ERISA fiduciary oversight',
    sections: [{ id: 'introduction', title: 'Introduction', text: 'CTL text.' }],
  })
  return render(
    <MemoryRouter>
      <ProtocolPage />
    </MemoryRouter>,
  )
}

test('the ESOP Association guide shows with its source and the date it was copied', async () => {
  vi.spyOn(api, 'esopMaterial').mockResolvedValue({
    ...base,
    retrieved: 'December 3, 2026',
    message: null,
    sections: [{ id: 'esop-prudent-man-rule', title: 'Prudent Man Rule', text: 'Act with care.' }],
  })
  show()
  const link = await screen.findByRole('link', { name: /Source: The ESOP Association/ })
  expect(link).toHaveAttribute('href', SOURCE)
  expect(link).toHaveAttribute('target', '_blank')
  expect(screen.getByText(/Copied on December 3, 2026/)).toBeInTheDocument()
  fireEvent.click(screen.getByRole('button', { name: /Prudent Man Rule/ }))
  expect(screen.getByText('Act with care.')).toBeInTheDocument()
  expect(screen.queryByRole('status')).not.toBeInTheDocument()
})

test('with no copy, the page says so and keeps the link', async () => {
  vi.spyOn(api, 'esopMaterial').mockResolvedValue({
    ...base,
    retrieved: null,
    sections: [],
    message: 'The ESOP Association’s guide could not be retrieved, so it is not shown here.',
  })
  show()
  expect(await screen.findByRole('status')).toHaveTextContent('could not be retrieved')
  expect(screen.getByRole('link', { name: /Source: The ESOP Association/ })).toHaveAttribute(
    'href',
    SOURCE,
  )
})

test('when the guide cannot load at all, the link to the original is still there', async () => {
  vi.spyOn(api, 'esopMaterial').mockRejectedValue(new Error('network'))
  show()
  expect(await screen.findByRole('status')).toHaveTextContent('could not be loaded')
  expect(screen.getByRole('link', { name: /Source: The ESOP Association/ })).toHaveAttribute(
    'href',
    SOURCE,
  )
  expect(screen.getByText('CTL text.')).toBeInTheDocument() // CTL's own protocol is unaffected
})
