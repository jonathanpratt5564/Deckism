// run from frontend: npm test
// Author: Jonathan Pratt
// Current suite-load failure: Vite cannot resolve @supabase/supabase-js imported by src/lib/supabase.ts.
// Restore frontend dependencies with `npm install` from frontend; this package is declared in package.json.

import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'

import Login from './Login'

describe('Login', () => {
  it('shows an error for an invalid email', async () => {
    const user = userEvent.setup()

    render(
      <MemoryRouter>
        <Login onLogin={() => {}} />
      </MemoryRouter>,
    )

    await user.type(screen.getByPlaceholderText('Email'), 'not-an-email')
    await user.type(screen.getByPlaceholderText('Password'), 'deckism')
    await user.click(screen.getByRole('button', { name: 'Sign In' }))

    expect(screen.getByText('Enter a valid email address')).toBeInTheDocument()
  })

  it('accepts the known valid credentials and schedules a login callback', async () => {
    const user = userEvent.setup()
    const onLogin = vi.fn()
    const setTimeoutSpy = vi.spyOn(window, 'setTimeout')

    render(
      <MemoryRouter>
        <Login onLogin={onLogin} />
      </MemoryRouter>,
    )

    await user.type(screen.getByPlaceholderText('Email'), 'a@b.c')
    await user.type(screen.getByPlaceholderText('Password'), 'deckism')
    await user.click(screen.getByRole('button', { name: 'Sign In' }))

    expect(screen.getByText('Signed in successfully')).toBeInTheDocument()
    expect(setTimeoutSpy).toHaveBeenCalledWith(expect.any(Function), 2000)
    expect(onLogin).not.toHaveBeenCalled()
  })

  it('locks a user out after three failed attempts', async () => {
    const user = userEvent.setup()

    render(
      <MemoryRouter>
        <Login onLogin={() => {}} />
      </MemoryRouter>,
    )

    for (let attempt = 0; attempt < 3; attempt += 1) {
      await user.clear(screen.getByPlaceholderText('Email'))
      await user.type(screen.getByPlaceholderText('Email'), 'wrong@example.com')
      await user.clear(screen.getByPlaceholderText('Password'))
      await user.type(screen.getByPlaceholderText('Password'), 'badpass')
      await user.click(screen.getByRole('button', { name: 'Sign In' }))
    }

    expect(screen.getByText('Too many failed attempts, try again in 30 seconds.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Locked Out' })).toBeDisabled()
  })
})
