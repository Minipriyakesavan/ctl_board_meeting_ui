import { fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { Field } from './Field'

function Harness({ type }: { type: 'password' | 'email' }) {
  const [v, setV] = useState('CTL@4312')
  return <Field label="Password" type={type} value={v} onChange={setV} />
}

test('the eye button shows and hides the password', () => {
  render(<Harness type="password" />)
  const input = screen.getByLabelText('Password')
  const slash = () => document.querySelector('svg line') // the line that crosses the eye out
  expect(input).toHaveAttribute('type', 'password')
  expect(slash()).not.toBeNull() // hidden: closed (crossed) eye
  fireEvent.click(screen.getByRole('button', { name: 'Show password' }))
  expect(input).toHaveAttribute('type', 'text')
  expect(input).toHaveValue('CTL@4312')
  expect(slash()).toBeNull() // shown: open eye
  fireEvent.click(screen.getByRole('button', { name: 'Hide password' }))
  expect(input).toHaveAttribute('type', 'password')
  expect(slash()).not.toBeNull()
})

test('other fields have no eye button', () => {
  render(<Harness type="email" />)
  expect(screen.queryByRole('button', { name: /password/ })).not.toBeInTheDocument()
})
