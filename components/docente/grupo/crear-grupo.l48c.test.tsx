// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { CrearGrupo } from './crear-grupo'
import type { TeacherProgram } from '@/lib/types'

/** L48-6 (J3): la materia del curso del instituto no se ofrece para un grupo nuevo. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }))
afterEach(cleanup)

const materias = (...lista: Partial<TeacherProgram>[]) => lista as TeacherProgram[]
const delCurso = { id: 1, subjectName: 'Didáctica', delInstituto: true }
const propia = { id: 2, subjectName: 'Física' }

describe('CrearGrupo · materias del instituto', () => {
  it('ofrece solo las personales', () => {
    render(<CrearGrupo materias={materias(delCurso, propia)} />)
    fireEvent.click(screen.getByRole('button', { name: /Crear grupo/ }))
    expect(screen.queryByRole('button', { name: /Didáctica/ })).toBeNull()
    expect(screen.getByRole('button', { name: /Física/ }).getAttribute('aria-pressed')).toBe('true')
  })
  it('si solo tiene la del instituto, no hay botón', () => {
    render(<CrearGrupo materias={materias(delCurso)} />)
    expect(screen.queryByRole('button', { name: /Crear grupo/ })).toBeNull()
  })
})
