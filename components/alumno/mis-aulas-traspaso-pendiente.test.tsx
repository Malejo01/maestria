// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render } from '@testing-library/react'
import { MisAulas } from './mis-aulas'
import { olvidarLecturas } from '@/lib/pedir-json'
import { MIS_TAREAS_ALUMNO as T } from '@/lib/textos'

/**
 * LS69 · Una cuenta que todavía tiene la cookie de un invitado llega a /aulas con la lista del servidor SIN los grupos
 * del invitado (el traspaso sale recién en el navegador). Hasta que el traspaso responda no se dibuja «Todavía no
 * estás en ningún grupo»: se muestra «buscando». Datos ficticios.
 */
vi.mock('@/hooks/use-toast', () => ({ useToast: () => ({ toast: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ status: 'authenticated', data: null }) }))
vi.mock('next/navigation', () => ({ useSearchParams: () => new URLSearchParams('') }))
vi.mock('@/components/subject-content', () => ({ SubjectContent: () => null }))

const viewer = { isGuest: false, displayName: 'Sofi de Prueba' }
const aula = { id: 3, status: 'open', subjectName: 'Matemática de Prueba', teacherProgramId: 7, units: [], programaPendiente: false, assignments: [] }
const respuesta = (cuerpo: unknown) => ({ ok: true, status: 200, json: async () => cuerpo })

let responderElClaim: (r: unknown) => void
let rechazarElClaim: () => void

beforeEach(() => {
  olvidarLecturas()
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) => {
      if (String(url).includes('/guest/claim')) return new Promise((resolver, rechazar) => { responderElClaim = resolver; rechazarElClaim = () => rechazar(new Error('sin red')) })
      if (String(url).includes('/api/student/classrooms')) return Promise.resolve(respuesta({ classrooms: [aula], viewer }))
      return Promise.resolve(respuesta({}))
    }),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const vacioDelServidor = { classrooms: [], viewer }

describe('LS69 · «mis aulas» con un traspaso pendiente', () => {
  it('sin el aviso (cuenta sin cookie de invitado) el cartel de «sin grupo» sale de entrada, como siempre', async () => {
    const { findByText } = render(<MisAulas inicial={vacioDelServidor} />)
    expect(await findByText(T.sinGrupo.titulo)).toBeTruthy()
  })

  it('con el traspaso pendiente no aparece el cartel hasta que el claim responde; después aparece el grupo', async () => {
    const { findByText, queryByText } = render(<MisAulas inicial={{ ...vacioDelServidor, traspasoPendiente: true }} />)
    expect(await findByText(T.cargando)).toBeTruthy()
    expect(queryByText(T.sinGrupo.titulo), 'ni en la primera pintura').toBeNull()
    await act(async () => responderElClaim(respuesta({ claimed: true, movedAttempts: 2, movedMemberships: 1 })))
    expect(await findByText('Matemática de Prueba')).toBeTruthy()
    expect(queryByText(T.sinGrupo.titulo)).toBeNull()
  })

  it('si el claim dice que no había nada que pasar, se muestra lo que haya (el cartel)', async () => {
    const { findByText, queryByText } = render(<MisAulas inicial={{ ...vacioDelServidor, traspasoPendiente: true }} />)
    expect(queryByText(T.sinGrupo.titulo)).toBeNull()
    await act(async () => responderElClaim(respuesta({ claimed: false, reason: 'ya_reclamado' })))
    expect(await findByText(T.sinGrupo.titulo)).toBeTruthy()
  })

  it('si el claim falla, se muestra lo que haya (el cartel)', async () => {
    const { findByText } = render(<MisAulas inicial={{ ...vacioDelServidor, traspasoPendiente: true }} />)
    await act(async () => rechazarElClaim())
    expect(await findByText(T.sinGrupo.titulo)).toBeTruthy()
  })
})
