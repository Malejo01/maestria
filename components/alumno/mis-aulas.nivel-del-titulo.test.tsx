// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MisAulas } from './mis-aulas'
import { olvidarLecturas } from '@/lib/pedir-json'
import { ETIQUETAS_ACCESIBLES, MIS_TAREAS_ALUMNO as T } from '@/lib/textos'

vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated', data: null }) }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(''), useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }))
vi.mock('@/components/subject-content', () => ({
  SubjectContent: ({ nivelDelTitulo = 2 }: { nivelDelTitulo?: number }) => {
    const Titulo = `h${nivelDelTitulo}` as 'h2'
    return <Titulo>Titulo de la materia</Titulo>
  },
}))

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

/** EQB6.3b · Bajo el `h3` de cada grupo, el título de la materia que se practica es un `h4`, no un `h2`. */
describe('MisAulas · nivel del título de la materia', () => {
  it('al elegir varios temas, el título de la materia es un h4', async () => {
    render(<MisAulas />)
    fireEvent.click(await screen.findByRole('button', { name: ETIQUETAS_ACCESIBLES.conContexto(T.secciones.variosTemas, 'Matemática de Prueba') }))
    expect(await screen.findByRole('heading', { name: 'Titulo de la materia', level: 4 })).toBeTruthy()
    expect(screen.queryByRole('heading', { level: 2, name: 'Titulo de la materia' })).toBeNull()
  })
})
