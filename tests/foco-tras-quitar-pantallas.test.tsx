// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: null, status: 'unauthenticated' }) }))

import { FocoTrasQuitar } from '@/components/sistema/foco-tras-quitar'
import { AvisoDeReporte, olvidarAvisosDeReporte } from '@/components/caparazon/aviso-de-reporte'
import { PrimerosPasos } from '@/components/docente/primeros-pasos'
import { Correcciones } from '@/components/docente/correcciones'
import type { EnsayoParaCorregir } from '@/lib/correcciones-server'
import { calcularOnboarding, type DatosOnboarding } from '@/lib/onboarding-docente'
import { useAppStore } from '@/lib/store'
import { PRIMEROS_PASOS } from '@/lib/textos'
import { dejarPasar } from '@/tests/lib/turnos'

/**
 * LS468 · En pantallas reales: después de la acción que saca del documento el botón tocado, `document.activeElement` no es `<body>`.
 * `FocoTrasQuitar` es lo que monta `AppGuards` para toda la app; acá se monta al lado de cada pantalla.
 */
const esperar = (ms = 80) => act(async () => { await dejarPasar(ms) })
const res = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('aviso a quien reportó · «Entendido»', () => {
  beforeEach(() => {
    olvidarAvisosDeReporte()
    window.sessionStorage.clear()
    useAppStore.setState({ activeView: 'dashboard' })
    vi.stubGlobal('fetch', async (url: string) =>
      res(url.endsWith('/visto') ? { marcados: 1 } : { avisos: [{ id: 6, reportadoEl: '2026-11-20T18:40:00.000Z', cuestionario: 'Matemática', respuesta: 'Listo.', respondidoPor: 'Mauro', respondidoEl: '2026-11-21T18:40:00.000Z' }] }),
    )
  })

  it('cerrar el aviso deja el foco en el contenedor, no en body', async () => {
    render(
      <main id="contenido">
        <FocoTrasQuitar />
        <AvisoDeReporte quien="invitado:Clarita" />
      </main>,
    )
    const entendido = await screen.findByRole('button', { name: 'Entendido' })
    entendido.focus()
    await act(async () => {
      fireEvent.click(entendido)
    })
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Entendido' })).toBeNull())
    await esperar()
    expect(document.activeElement).not.toBe(document.body)
    expect(document.activeElement?.isConnected).toBe(true)
  })
})

describe('primeros pasos · cerrar la lista', () => {
  it('el foco no cae en body', async () => {
    window.localStorage.clear()
    const nada: DatosOnboarding = { materias: 0, temas: 0, alumnos: 0, tareasAprobadas: 0, tareasMandadas: 0, intentos: 0 }
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) => (url === '/api/teacher/onboarding' ? res({ onboarding: calcularOnboarding(nada) }) : res({ disponible: true, ejemplos: [] }))),
    )
    render(
      <main id="contenido">
        <FocoTrasQuitar />
        <PrimerosPasos refrescarCon={0} />
      </main>,
    )
    const cerrar = await screen.findByRole('button', { name: PRIMEROS_PASOS.cerrarLista })
    cerrar.focus()
    await act(async () => {
      fireEvent.click(cerrar)
    })
    await esperar()
    expect(document.activeElement).not.toBe(document.body)
    expect(document.activeElement?.isConnected).toBe(true)
  })
})

describe('corregir respuestas · confirmar una corrección (sale de la lista)', () => {
  const ensayo = (id: number) =>
    ({
      respuestaId: id,
      alumno: `Alumna ${id}`,
      grupo: 'Grupo',
      tarea: 'Tarea',
      consigna: 'Explicá',
      respuesta: 'Texto',
      guia: null,
      rubrica: [{ criterio: 'Claridad' }],
      sugerencia: { criterios: [{ criterio: 'Claridad', nivel: 'logrado', devolucion: 'bien' }], nota: 8, devolucion: 'Bien' },
    }) as unknown as EnsayoParaCorregir

  it('el foco pasa a la corrección siguiente', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => res({ ok: true })))
    render(
      <main id="contenido">
        <FocoTrasQuitar />
        <Correcciones inicial={[ensayo(1), ensayo(2)]} />
      </main>,
    )
    const [primera] = screen.getAllByRole('button', { name: 'Confirmar y pasar al siguiente' })
    primera.focus()
    await act(async () => {
      fireEvent.click(primera)
    })
    await waitFor(() => expect(screen.getAllByRole('button', { name: 'Confirmar y mostrar al alumno' })).toHaveLength(1))
    await esperar()
    expect(document.activeElement).not.toBe(document.body)
    expect(document.activeElement?.closest('[data-ensayo]')?.getAttribute('data-ensayo')).toBe('2')
  })
})
