// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { PaginaDelGrupo, type GrupoDeLaPagina } from './pagina-del-grupo'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/teacher/grupos/4',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('@/components/sistema/como-funciona', () => ({ ComoFunciona: () => null }))
vi.mock('./reportes-del-grupo', () => ({ ReportesDelGrupo: () => null }))
// El plan ya leído: así la fila del link está en el primer render, como si se sembrara desde el servidor.
const plan = vi.hoisted(() => ({ modalidad: 'curso' }))
vi.mock('@/components/docente/use-plan-docente', () => ({
  usePlanDocente: () => ({ datos: { plan: { modalidad: plan.modalidad }, renovar: null }, cargado: true }),
}))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const grupo: GrupoDeLaPagina = { id: 4, nombre: 'Física de Prueba', codigo: 'ABC123', estado: 'open', materiaId: 1, materia: 'Física', nivel: null, grado: null }

describe.each(['curso', 'particular'])('EQB22.2 · el link de la página del grupo (%s) no depende de window al hidratar', (modalidad) => {
  const elemento = () => {
    plan.modalidad = modalidad
    return <PaginaDelGrupo grupo={grupo} pestana="alumnos" nuevo={false} />
  }

  it('mismo HTML con y sin window, y la fila del link queda oculta sin el dominio', () => {
    const conWindow = renderToString(elemento())
    const origen = window.location.origin
    vi.stubGlobal('window', undefined)
    expect(renderToString(elemento())).toBe(conWindow)
    vi.unstubAllGlobals()
    expect(conWindow).not.toContain(origen)
    const caja = document.createElement('div')
    caja.innerHTML = conWindow
    expect(caja.querySelector('code')!.closest('.invisible')).toBeTruthy()
  })

  it('ya montado, lleva el dominio y se ve', async () => {
    // L59 (K9): se ve recién cuando se sabe que el grupo no es de un curso; el resto de las lecturas queda colgado.
    vi.stubGlobal('fetch', vi.fn((url: string) => (url === '/api/teacher/grupos-del-curso' ? Promise.resolve(new Response('{"codigos":[]}')) : new Promise<Response>(() => {}))))
    render(elemento())
    const link = screen.getByText(`${window.location.origin}/aula/ABC123`)
    await waitFor(() => expect(link.closest('.invisible')).toBeNull())
  })
})
