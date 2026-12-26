import { describe, expect, it, vi } from 'vitest'

const { leerModalidad } = vi.hoisted(() => ({ leerModalidad: vi.fn() }))
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('404') } }))
vi.mock('@/lib/auth-session', () => ({ getTeacherViewer: async () => ({ id: 'docente-prueba' }) }))
vi.mock('@/lib/modalidad-server', () => ({ leerModalidad }))
vi.mock('@/lib/db', () => ({ sql: async () => [{ id: 7, title: 'Tarea de prueba', subject_name: 'Matemática', questions: [{ question: '¿2+2?', options: ['3', '4'], correctAnswer: 1 }] }] }))

import Pagina from './page'

describe('EQB30.1b · imprimir-una', () => {
  it.each(['particular', 'curso', null])('le pasa a la hoja la modalidad del docente (%s)', async (modalidad) => {
    leerModalidad.mockResolvedValue(modalidad)
    const hoja = await Pagina({ params: Promise.resolve({ id: '7' }) })
    expect(leerModalidad).toHaveBeenCalledWith('docente-prueba')
    expect(hoja.props.modalidad).toBe(modalidad)
  })
})
