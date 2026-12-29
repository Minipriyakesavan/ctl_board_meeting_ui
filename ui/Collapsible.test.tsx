import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useEffect } from 'react'
import { Collapsible } from './Collapsible'
import { reveal } from './reveal'

test('a card starts closed (17 Dec 2026), opens from its heading, and folds again', () => {
  render(
    <Collapsible title="Email address">
      <p>Inside</p>
    </Collapsible>,
  )
  const heading = screen.getByText('Email address')
  const card = heading.closest('details')!
  expect(card).not.toHaveAttribute('open')
  expect(screen.getByText('Open ▼')).toBeInTheDocument()
  fireEvent.click(heading.closest('summary')!)
  expect(card).toHaveAttribute('open')
  expect(screen.getByText('Close ▲')).toBeInTheDocument()
  fireEvent.click(heading.closest('summary')!)
  expect(card).not.toHaveAttribute('open')
})

test('a card can start open', () => {
  render(
    <Collapsible title="Now" defaultOpen>
      <p>Inside</p>
    </Collapsible>,
  )
  expect(screen.getByText('Now').closest('details')).toHaveAttribute('open')
})

test('a #link to the card opens it', () => {
  window.location.hash = '#minutes'
  try {
    render(
      <Collapsible id="minutes" title="Minutes">
        <p>Inside</p>
      </Collapsible>,
    )
    expect(screen.getByText('Minutes').closest('details')).toHaveAttribute('open')
  } finally {
    window.location.hash = ''
  }
})

test('reveal opens the closed cards around something, keeping the label right', async () => {
  render(
    <Collapsible title="Outer">
      <Collapsible title="Inner">
        <p>Deep inside</p>
      </Collapsible>
    </Collapsible>,
  )
  act(() => reveal(screen.getByText('Deep inside')))
  expect(screen.getByText('Outer').closest('details')).toHaveAttribute('open')
  expect(screen.getByText('Inner').closest('details')).toHaveAttribute('open')
  await waitFor(() => expect(screen.getAllByText('Close ▲')).toHaveLength(2))
})

test('openWhen opens the card each time it turns true; it can still be closed', () => {
  const card = (openWhen: boolean) => (
    <Collapsible title="Publish the agenda" openWhen={openWhen}>
      Publish here
    </Collapsible>
  )
  const { rerender } = render(card(false))
  const details = () => screen.getByText('Publish the agenda').closest('details')!
  expect(details()).not.toHaveAttribute('open')
  rerender(card(true)) // something new to publish
  expect(details()).toHaveAttribute('open')
  fireEvent.click(screen.getByText('Publish the agenda')) // closed by hand
  expect(details()).not.toHaveAttribute('open')
  rerender(card(false))
  rerender(card(true)) // something new again
  expect(details()).toHaveAttribute('open')
})

test('openOn opens the card when its value changes, not when it first shows', () => {
  const card = (count: number) => (
    <Collapsible title="Agenda items" openOn={count}>
      Items
    </Collapsible>
  )
  const { rerender } = render(card(2))
  const details = () => screen.getByText('Agenda items').closest('details')!
  expect(details()).not.toHaveAttribute('open')
  rerender(card(2))
  expect(details()).not.toHaveAttribute('open')
  rerender(card(3)) // an item was added
  expect(details()).toHaveAttribute('open')
})

// Live bug (22 Dec 2026): a …#report link opened the card (its own check) and reveal() clicked its
// heading in the same commit, so the click toggled it shut again. reveal() now only opens.
test('a #link and reveal() together leave the card open', async () => {
  window.location.hash = '#report'
  function Page() {
    useEffect(() => reveal(document.getElementById('report')), [])
    return (
      <div id="report">
        <Collapsible title="Executive reports">Accept here</Collapsible>
      </div>
    )
  }
  render(<Page />)
  await waitFor(() => expect(screen.getByText('Close ▲')).toBeInTheDocument())
  expect(screen.getByText('Executive reports').closest('details')).toHaveAttribute('open')
  window.location.hash = ''
})
