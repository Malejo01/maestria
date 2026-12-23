// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { EditarTemas } from './editar-temas'
import { AUTODIDACTA } from '@/lib/textos'
import type { ProgramUnit } from '@/lib/types'
import type { TemaQuitado } from '@/lib/temas-de-la-materia'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const t = (id: string, name: string) => ({ id, name, origin: 'custom' as const })
const unidades: ProgramUnit[] = [
  { id: 'u1', name: 'Unidad 1', topics: [t('a', 'El concepto de cultura'), t('basura', 'Instituto Ficticio de Prueba')] },
  { id: 'u2', name: 'Unidad 2', topics: [t('c', 'Familia y parentesco')] },
]
const quitado: TemaQuitado = { tema: t('d', 'Ritual de paso'), unidad: { id: 'u2', name: 'Unidad 2' }, posUnidad: 1, posTema: 1 }

const abrir = (props: Partial<React.ComponentProps<typeof EditarTemas>> = {}) => {
  render(<EditarTemas id={7} unidades={unidades} quitados={[quitado]} alGuardar={() => {}} {...props} />)
  fireEvent.click(screen.getByRole('button', { name: AUTODIDACTA.editarTemas.boton }))
}

describe('CH1 · EditarTemas', () => {
  it('abre la lista con lo de hoy marcado y lo quitado desmarcado y con la marca «Quitado»', () => {
    abrir()
    expect(screen.getByRole('checkbox', { name: 'El concepto de cultura' })).toHaveProperty('checked', true)
    const q = screen.getByRole('checkbox', { name: /^Ritual de paso/ })
    expect(q).toHaveProperty('checked', false)
    expect(within(q.closest('label') as HTMLElement).getByText(AUTODIDACTA.editarTemas.quitado)).toBeTruthy()
    expect(screen.getByText(AUTODIDACTA.editarTemas.aviso)).toBeTruthy()
  })

  it('cada casilla tiene su fila de 44 px y un contador con role=status que se actualiza', () => {
    abrir()
    for (const c of screen.getAllByRole('checkbox')) expect((c.closest('label') as HTMLElement).className).toContain('min-h-11')
    expect(screen.getByText(AUTODIDACTA.editarTemas.quedan(2, 3)).getAttribute('role')).toBe('status')
    fireEvent.click(screen.getByRole('checkbox', { name: 'Instituto Ficticio de Prueba' }))
    expect(screen.getByText(AUTODIDACTA.editarTemas.quedan(2, 2))).toBeTruthy()
  })

  it('manda solo los ids marcados, en el orden del temario, y avisa', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ unidades: 2, temas: 2, quitados: 2 }), { status: 200, headers: { 'Content-Type': 'application/json' } }))
    vi.stubGlobal('fetch', fetchMock)
    const alGuardar = vi.fn()
    abrir({ alGuardar })
    fireEvent.click(screen.getByRole('checkbox', { name: 'Instituto Ficticio de Prueba' }))
    fireEvent.click(screen.getByRole('checkbox', { name: /^Ritual de paso/ }))
    fireEvent.click(screen.getByRole('button', { name: AUTODIDACTA.editarTemas.guardar }))
    await waitFor(() => expect(alGuardar).toHaveBeenCalled())
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe('/api/autodidacta/7')
    expect(init.method).toBe('PATCH')
    expect(JSON.parse(String(init.body))).toEqual({ temas: ['a', 'c', 'd'] })
    // Al guardar se cierra la lista (y con ella su contador): recién entonces queda un solo role=status.
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(AUTODIDACTA.editarTemas.guardado))
  })

  it('«Guardar» queda apagado y con el motivo si no hay temas marcados', () => {
    abrir({ quitados: [] })
    for (const nombre of ['El concepto de cultura', 'Instituto Ficticio de Prueba', 'Familia y parentesco']) fireEvent.click(screen.getByRole('checkbox', { name: nombre }))
    const guardar = screen.getByRole('button', { name: AUTODIDACTA.editarTemas.guardar }) as HTMLButtonElement
    expect(guardar.disabled).toBe(true)
    expect(guardar.getAttribute('aria-describedby')).toBeTruthy()
    expect(screen.getByText(AUTODIDACTA.editarTemas.sinTemas)).toBeTruthy()
  })

  it('un error del servidor sale en role="alert" y la lista queda abierta', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'Los temas cambiaron' }), { status: 409, headers: { 'Content-Type': 'application/json' } })))
    abrir()
    fireEvent.click(screen.getByRole('button', { name: AUTODIDACTA.editarTemas.guardar }))
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe('Los temas cambiaron'))
    expect(screen.getByRole('checkbox', { name: 'El concepto de cultura' })).toBeTruthy()
  })
})
