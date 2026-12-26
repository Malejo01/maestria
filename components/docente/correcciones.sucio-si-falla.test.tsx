// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
// EQB7.5: el borrador local toma el id de la sesión.
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { id: 'docente-1', role: 'DOCENTE' } }, status: 'authenticated' }) }))
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => '/teacher/correcciones',
  useSearchParams: () => new URLSearchParams(''),
}))

import { Correcciones } from './correcciones'
import { AvisoDeCambiosSinGuardar } from '@/components/sistema/aviso-de-cambios-sin-guardar'
import type { EnsayoParaCorregir } from '@/lib/correcciones-server'
import { CAMBIOS_SIN_GUARDAR as A, ENSAYO } from '@/lib/textos'
import { salirPorElLink } from '@/tests/lib/salir-por-un-link'

const T = ENSAYO.correcciones

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const ensayo = (id: number, sugerencia: EnsayoParaCorregir['sugerencia'] = null): EnsayoParaCorregir =>
  ({
    respuestaId: id,
    alumno: 'Alumna',
    grupo: 'Grupo',
    tarea: 'Tarea',
    consigna: 'Explicá',
    respuesta: 'Texto',
    guia: null,
    rubrica: [{ criterio: 'Claridad' }, { criterio: 'Ejemplos' }],
    sugerencia,
  }) as unknown as EnsayoParaCorregir

const sug = { criterios: [{ criterio: 'Claridad', nivel: 'logrado', devolucion: 'bien' }, { criterio: 'Ejemplos', nivel: 'parcial', devolucion: '' }], nota: 8, devolucion: 'Buen trabajo' }
const res = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

function montar() {
  return render(
    <>
      <AvisoDeCambiosSinGuardar />
      <a href="/hoy">Ir a Hoy</a>
      <Correcciones inicial={[ensayo(1, sug as never), ensayo(2)]} />
    </>,
  )
}

const cambiarNotaYConfirmar = async () => {
  fireEvent.change(screen.getAllByLabelText(T.nota)[0], { target: { value: '7' } })
  await act(async () => {
    fireEvent.click(screen.getAllByRole('button', { name: T.confirmarYSeguir })[0])
  })
}

/** LS466 · Una corrección sigue «con cambios» hasta que la confirmación sale bien (entonces se va de la lista). */
describe('Correcciones · aviso de cambios sin guardar según el resultado de confirmar', () => {
  it('si confirmar falla, al salir por un link aparece el aviso', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => res({ error: 'x' }, 500)))
    montar()
    await cambiarNotaYConfirmar()
    expect(await salirPorElLink()).toBe(false)
    expect(screen.getByText(A.titulo)).toBeTruthy()
  })

  it('si confirma bien, la corrección se va y el link sigue su camino', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => res({ ok: true })))
    montar()
    await cambiarNotaYConfirmar()
    expect(await salirPorElLink()).toBe(true)
    expect(screen.queryByText(A.titulo)).toBeNull()
  })

  it('sin tocar nada no pregunta', async () => {
    montar()
    expect(await salirPorElLink()).toBe(true)
  })
})
