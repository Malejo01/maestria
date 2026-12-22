// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { id: 'docente-1', role: 'DOCENTE' } }, status: 'authenticated' }) }))

import { Correcciones } from './correcciones'
import type { EnsayoParaCorregir } from '@/lib/correcciones-server'
import { BORRADOR_LOCAL as B, ENSAYO } from '@/lib/textos'
import { guardar, leer } from '@/lib/borrador-local'

const T = ENSAYO.correcciones

const ensayo = (id: number): EnsayoParaCorregir =>
  ({
    respuestaId: id, alumno: 'Alumna', grupo: 'Grupo', tarea: 'Tarea', consigna: 'Explicá', respuesta: 'Texto', guia: null,
    rubrica: [{ criterio: 'Claridad' }], sugerencia: null,
  }) as unknown as EnsayoParaCorregir

const guardado = { niveles: ['logrado'], devoluciones: ['Muy clara'], nota: '9', devolucion: 'Excelente' }
const res = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } })

beforeEach(() => localStorage.clear())
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('EQB7.5 · Correcciones con borrador local', () => {
  it('aparece el aviso y «Recuperarlos» repone nota y devoluciones', async () => {
    guardar(localStorage, 'docente-1', 'correccion-1', guardado)
    render(<Correcciones inicial={[ensayo(1)]} />)
    fireEvent.click(await screen.findByRole('button', { name: B.recuperar }))
    expect((screen.getByLabelText(T.nota) as HTMLInputElement).value).toBe('9')
    expect((screen.getByLabelText(T.devolucionGeneral) as HTMLTextAreaElement).value).toBe('Excelente')
    expect(screen.queryByRole('button', { name: B.recuperar })).toBeNull()
  })

  it('el borrador de otra pregunta o de otra cuenta no aparece', async () => {
    guardar(localStorage, 'docente-1', 'correccion-2', guardado)
    guardar(localStorage, 'otra-docente', 'correccion-1', guardado)
    render(<Correcciones inicial={[ensayo(1)]} />)
    await act(async () => {})
    expect(screen.queryByRole('button', { name: B.recuperar })).toBeNull()
  })

  it('un borrador roto o viejo no se ofrece ni rompe la tarjeta', async () => {
    guardar(localStorage, 'docente-1', 'correccion-1', { niveles: 'x', nota: 5 })
    render(<Correcciones inicial={[ensayo(1)]} />)
    await waitFor(() => expect(leer(localStorage, 'docente-1', 'correccion-1')).toBeNull())
    expect(screen.queryByRole('button', { name: B.recuperar })).toBeNull()
  })

  it('tras «Recuperarlos» el foco va al primer campo y tras «Descartar» a la región, nunca al body', async () => {
    guardar(localStorage, 'docente-1', 'correccion-1', guardado)
    const { unmount } = render(<Correcciones inicial={[ensayo(1)]} />)
    fireEvent.click(await screen.findByRole('button', { name: B.recuperar }))
    await waitFor(() => expect(document.activeElement).not.toBe(document.body))
    expect(document.activeElement?.tagName).toBe('INPUT')
    unmount()
    guardar(localStorage, 'docente-1', 'correccion-1', guardado)
    render(<Correcciones inicial={[ensayo(1)]} />)
    fireEvent.click(await screen.findByRole('button', { name: B.descartar }))
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('status', { name: B.etiqueta })))
  })

  it('escribir guarda el borrador; confirmar bien lo borra y confirmar mal lo deja', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => res({ error: 'x' }, 500)))
    render(<Correcciones inicial={[ensayo(1)]} />)
    fireEvent.click(screen.getByLabelText(T.niveles.logrado))
    fireEvent.change(screen.getByLabelText(T.nota), { target: { value: '7' } })
    await waitFor(() => expect(leer<{ nota: string }>(localStorage, 'docente-1', 'correccion-1')?.valor.nota).toBe('7'), { timeout: 2000 })

    await act(async () => void fireEvent.click(screen.getByRole('button', { name: T.confirmar })))
    expect(leer(localStorage, 'docente-1', 'correccion-1')).not.toBeNull() // falló: queda

    vi.stubGlobal('fetch', vi.fn(async () => res({ ok: true, nota: 7 })))
    await act(async () => void fireEvent.click(screen.getByRole('button', { name: T.confirmar })))
    expect(leer(localStorage, 'docente-1', 'correccion-1')).toBeNull()
  })

  it('descartar borra el borrador', async () => {
    guardar(localStorage, 'docente-1', 'correccion-1', guardado)
    render(<Correcciones inicial={[ensayo(1)]} />)
    fireEvent.click(await screen.findByRole('button', { name: B.descartar }))
    expect(leer(localStorage, 'docente-1', 'correccion-1')).toBeNull()
  })
})
