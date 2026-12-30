// @vitest-environment jsdom
/** L59 (K7) · La ficha del admin dice cómo se pasa a coordinación. */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { DocentesDelInstituto } from './docentes-del-instituto'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }))
afterEach(cleanup)

describe('K7', () => {
  it('a coordinación se pasa solo con el link', () => {
    render(<DocentesDelInstituto institucionId={3} invitaciones={[]} docentes={[]} />)
    expect(screen.getByText('A coordinación se pasa solo con el link. Si sumaste a alguien por error, quitalo y mandale el link de coordinación.')).toBeTruthy()
  })
})
