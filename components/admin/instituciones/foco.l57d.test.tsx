// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/** L57 (C684) · El botón se deshabilita mientras guarda: al terminar, el foco vuelve a él y no queda en el <body>. */
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }))

import type React from 'react'
import { EditorDeInstitucion } from './editor-de-institucion'
import { NuevaInstitucion } from './nueva-institucion'
import { CalendarioDelInstituto } from './calendario-del-instituto'
import { ADMIN_INSTITUCIONES as T } from '@/lib/textos'

const INST: React.ComponentProps<typeof EditorDeInstitucion>['institucion'] = { id: 4, nombre: 'Instituto Demo', slug: 'instituto-demo', descripcion: '', portalActivo: false, carreras: [], programaIds: [] }
const fetchSim = vi.fn()
let responder: (r: Response) => void

beforeEach(() => {
  fetchSim.mockReset().mockImplementation(() => new Promise<Response>((r) => { responder = r }))
  vi.stubGlobal('fetch', fetchSim)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/** jsdom no le saca el foco a un botón que se deshabilita; el navegador sí. */
function irAlBody() {
  const otro = document.body.appendChild(document.createElement('button'))
  otro.focus()
  otro.blur()
  otro.remove()
}

async function apretar(nombre: string, status: number) {
  const boton = screen.getByRole('button', { name: nombre })
  boton.focus()
  fireEvent.click(boton)
  await waitFor(() => expect(fetchSim).toHaveBeenCalled())
  irAlBody()
  expect(document.activeElement).toBe(document.body)
  await act(async () => responder(new Response(JSON.stringify(status === 200 ? {} : { error: 'No se pudo eqa' }), { status })))
  return boton
}

const editor = () => render(<EditorDeInstitucion institucion={INST} programas={[]} base="https://staging.ejemplo.test/" />)

describe('C684 · el foco no se cae', () => {
  it('«Crear instituto» con error', async () => {
    render(<NuevaInstitucion />)
    const boton = await apretar(T.nueva.boton, 400)
    expect(document.activeElement).toBe(boton)
  })
  it.each([
    ['Guardar datos', () => T.datos.guardar],
    ['Guardar programas', () => T.asignar.guardar],
    ['Prender el portal', () => T.llave.prender],
  ])('«%s», salga bien o mal', async (_nombre, texto) => {
    for (const status of [200, 500]) {
      fetchSim.mockClear()
      editor()
      const boton = await apretar(texto(), status)
      expect(boton.isConnected).toBe(true)
      expect(document.activeElement).toBe(boton)
      cleanup()
    }
  })
  it('«Guardar calendario», salga bien o mal', async () => {
    for (const status of [200, 500]) {
      fetchSim.mockClear()
      render(<CalendarioDelInstituto institucionId={4} calendario={[{ tipo: 'mesa', nombre: 'Mesa eqa', desde: '2027-02-08', hasta: '2027-03-12' }]} conCalendario />)
      const boton = await apretar(T.calendario.guardar, status)
      expect(document.activeElement).toBe(boton)
      cleanup()
    }
  })
  it('si mientras tanto la persona fue a otro campo, no se le saca', async () => {
    editor()
    const boton = screen.getByRole('button', { name: T.datos.guardar })
    boton.focus()
    fireEvent.click(boton)
    const campo = screen.getByLabelText(T.carreras.nueva)
    campo.focus()
    await act(async () => responder(new Response('{}', { status: 200 })))
    expect(document.activeElement).toBe(campo)
  })
})
