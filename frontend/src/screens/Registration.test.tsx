// run from frontend: npm test
// Author: Jonathan Pratt
// Current suite-load failure: Vite cannot resolve @supabase/supabase-js imported by src/lib/supabase.ts.
// Restore frontend dependencies with `npm install` from frontend; this package is declared in package.json.

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import Registration from './Registration'

describe('Registration', () => {
  it('rejects empty form fields', async () => {
    const user = userEvent.setup()

    render(
      <MemoryRouter>
        <Registration />
      </MemoryRouter>,
    )

    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(screen.getByText('Please fill out all fields')).toBeInTheDocument()
  })

  it('rejects invalid email addresses', async () => {
    const user = userEvent.setup()

    render(
      <MemoryRouter>
        <Registration />
      </MemoryRouter>,
    )

    await user.type(screen.getByPlaceholderText('Email'), 'bad-email')
    await user.type(screen.getByPlaceholderText('Password'), 'password1')
    await user.type(screen.getByPlaceholderText('Confirm Password'), 'password1')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument()
  })

  it('rejects mismatched passwords', async () => {
    const user = userEvent.setup()

    render(
      <MemoryRouter>
        <Registration />
      </MemoryRouter>,
    )

    await user.type(screen.getByPlaceholderText('Email'), 'user@example.com')
    await user.type(screen.getByPlaceholderText('Password'), 'password1')
    await user.type(screen.getByPlaceholderText('Confirm Password'), 'password2')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(screen.getByText("Passwords don't match")).toBeInTheDocument()
  })

  it('accepts a valid registration and schedules a redirect', async () => {
    const user = userEvent.setup()
    const setTimeoutSpy = vi.spyOn(window, 'setTimeout')

    render(
      <MemoryRouter>
        <Registration />
      </MemoryRouter>,
    )

    await user.type(screen.getByPlaceholderText('Email'), 'newuser@example.com')
    await user.type(screen.getByPlaceholderText('Password'), 'password1')
    await user.type(screen.getByPlaceholderText('Confirm Password'), 'password1')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(screen.getByText('Account registered... navigating to login')).toBeInTheDocument()
    expect(setTimeoutSpy).toHaveBeenCalledWith(expect.any(Function), 2000)
  })
})
