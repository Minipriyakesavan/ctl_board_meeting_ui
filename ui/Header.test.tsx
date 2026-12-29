import { render, screen } from '@testing-library/react'
import { Header } from './Header'

test('shows the CTL logo and app name', () => {
  render(<Header />)
  expect(screen.getByRole('banner')).toBeInTheDocument()
  expect(screen.getByText('CTL')).toBeInTheDocument()
  expect(screen.getByText('CTL Board Meeting')).toBeInTheDocument()
  expect(screen.getByText('Plans, progress and decisions')).toBeInTheDocument()
})
