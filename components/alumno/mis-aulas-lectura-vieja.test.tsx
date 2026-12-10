// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { MisAulas } from './mis-aulas'
import { olvidarLecturas } from '@/lib/pedir-json'
import { MIS_TAREAS_ALUMNO as MIS_AULAS } from '@/lib/textos'

/**
 * LS61 · Una lectura de «mis aulas» que salió ANTES de un cambio (unirse a un grupo, pasar lo del invitado a la
 * cuenta) no puede ser la respuesta de la lectura que se pide DESPUÉS de ese cambio: mostraría «Todavía no estás
 * en ningún grupo» para alguien que sí está. Datos ficticios.
 */
const toast = vi.hoisted(() => vi.fn())
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated', data: null }) }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams(''), useRouter: () => ({ replace: vi.fn(), push: vi.fn() }) }))
vi.mock('@/components/subject-content', () => ({ SubjectContent: () => null }))

const viewer = { isGuest: false, displayName: 'Sofi de Prueba' }
const aula = { id: 3, status: 'open', subjectName: 'Matemática de Prueba', teacherProgramId: 7, units: [], programaPendiente: false, assignments: [] }
const respuesta = (cuerpo: unknown) => ({ ok: true, status: 200, json: async () => cuerpo })

let lecturasDeAulas: number
let soltarLaPrimera: () => void

beforeEach(() => {
  olvidarLecturas()
  lecturasDeAulas = 0
  let primera: ((r: unknown) => void) | null = null
  soltarLaPrimera = () => primera?.(respuesta({ classrooms: [], viewer }))
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string) => {
      if (String(url).includes('/guest/claim')) return respuesta({ claimed: true, movedAttempts: 2, movedMemberships: 1 })
      if (!String(url).includes('/api/student/classrooms')) return respuesta({})
      lecturasDeAulas++
      // La primera lectura sale antes de que el traspaso termine y vuelve tarde (sin el grupo); las siguientes ya lo ven.
      if (lecturasDeAulas === 1) return new Promise((resolver) => (primera = resolver))
      return respuesta({ classrooms: [aula], viewer })
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('LS61 · «mis aulas» después de pasar lo del invitado a la cuenta', () => {
  it('la lectura posterior al traspaso no reutiliza la que salió antes: el grupo aparece', async () => {
    const { findByText, queryByText } = render(<MisAulas />)
    // El traspaso termina mientras la primera lectura sigue viajando: se vuelve a leer (no se une a la que viaja).
    await waitFor(() => expect(lecturasDeAulas).toBeGreaterThanOrEqual(2), { timeout: 2000 })
    // La vieja vuelve DESPUÉS de la nueva, sin el grupo: no pisa lo ya mostrado.
    await findByText('Matemática de Prueba')
    // `act` espera a que se asienten las promesas que dispara soltarla (sin un tiempo fijo). Con LS64 la lectura vieja,
    // invalidada por el traspaso, se descarta; con el contador de lecturas (LS61) tampoco pisaría: se prueban los dos.
    await act(async () => {
      soltarLaPrimera()
    })
    expect(await findByText('Matemática de Prueba')).toBeTruthy()
    expect(queryByText(MIS_AULAS.sinGrupo.titulo)).toBeNull()
  })
})
