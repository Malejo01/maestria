// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MisAulas } from './mis-aulas'
import { olvidarLecturas } from '@/lib/pedir-json'
import { ETIQUETAS_ACCESIBLES, MIS_TAREAS_ALUMNO as T } from '@/lib/textos'

vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated', data: null }) }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(''), useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }))
vi.mock('@/components/subject-content', () => ({ SubjectContent: () => null }))

const unidades = [{ id: 'u', name: 'Unidad', topics: [{ id: 't', name: 'Tema' }] }]
const aula = (id: number, subjectName: string) => ({ id, status: 'open', subjectName, teacherProgramId: id, units: unidades, unidadesDePractica: unidades, programaPendiente: false, assignments: [] })
const respuesta = (cuerpo: unknown) => ({ ok: true, status: 200, json: async () => cuerpo })

beforeEach(() => {
  olvidarLecturas()
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) =>
      String(url).includes('/api/student/classrooms')
        ? respuesta({ classrooms: [aula(1, 'Matemática de Prueba'), aula(2, 'Historia de Prueba')], viewer: { isGuest: false, displayName: 'Sofi de Prueba' } })
        : respuesta({}),
    ),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/** LS473 · «Elegir varios temas» se repite en cada grupo: cada uno dice de cuál (y empieza con lo visible, 2.5.3). */
describe('MisAulas · nombre de «Elegir varios temas»', () => {
  it('con dos grupos, dos botones con el nombre de su materia', async () => {
    render(<MisAulas />)
    const a = await screen.findByRole('button', { name: ETIQUETAS_ACCESIBLES.conContexto(T.secciones.variosTemas, 'Matemática de Prueba') })
    const b = await screen.findByRole('button', { name: ETIQUETAS_ACCESIBLES.conContexto(T.secciones.variosTemas, 'Historia de Prueba') })
    expect(a).not.toBe(b)
    expect(a.textContent).toBe(T.secciones.variosTemas)
  })
})
