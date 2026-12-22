// @vitest-environment jsdom
/** P3-18 · «Qué cambió» llega en el primer HTML: no aparece después de montar ni empuja lo que ya está pintado. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { StrictMode } from 'react'
import { renderToString } from 'react-dom/server'
import { hydrateRoot } from 'react-dom/client'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

vi.mock('@/components/quiz-borrador', () => ({ BorradorDePractica: () => null }))
vi.mock('@/components/autodidacta/borrador-del-trabajo-practico', () => ({ BorradorDelTrabajoPractico: () => null }))
vi.mock('next/navigation', () => ({ useParams: () => ({ id: '57' }), useRouter: () => ({ push: vi.fn() }) }))
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { role: 'ALUMNO' } } }) }))
vi.mock('@/lib/pedir-json', () => ({ pedirJson: vi.fn(async () => ({ error: 'x' })) }))
vi.mock('@/lib/store', () => ({ useAppStore: () => ({ startQuiz: vi.fn(), setActiveView: vi.fn() }) }))
vi.mock('@/components/alumno/repasar-hoy', () => ({ RepasarHoy: () => null }))
vi.mock('@/components/alumno/cambiar-fecha-del-examen', () => ({ CambiarFechaDelExamen: () => null }))
vi.mock('@/components/alumno/pase-con-codigo', () => ({ PaseConCodigo: () => null }))
vi.mock('@/components/autodidacta/compartir-con-profe', () => ({ CompartirConProfe: () => null }))
vi.mock('@/components/autodidacta/compartir-con-el-docente', () => ({ LUGAR_DE_LA_TARJETA_DEL_CURSO: 'lugar', CompartirConElDocente: () => null }))
vi.mock('@/components/autodidacta/encuesta', () => ({ Encuesta: () => null }))
vi.mock('@/components/autodidacta/trabajo-practico', () => ({ TrabajoPractico: () => null }))
// Solo para llegar a los dos caminos que dejan la foto: empezar una práctica y empezar un trabajo práctico.
vi.mock('@/components/autodidacta/practicar-a-medida', () => ({
  PracticarAMedida: (p: { onEmpezar: (t: { id: string; name: string }[], n: number) => void; alTrabajoPractico: (t: { name: string }[], tipo: string) => void }) => (
    <>
      <button onClick={() => p.onEmpezar([{ id: 't1', name: 'Fracciones' }], 5)}>practica</button>
      <button onClick={() => p.alTrabajoPractico([{ name: 'Fracciones' }], 'variado')}>tp</button>
    </>
  ),
}))

import MateriaAutodidactaPage from './page'
import { MateriaInicialProvider } from '@/components/autodidacta/materia-inicial'
import { AUTODIDACTA_PROGRESO as P } from '@/lib/textos'
import { borrarFotoDeCookie, escribirFotoEnCookie } from '@/lib/autodidacta-progreso'

const materia = {
  id: 57,
  nombre: 'Didáctica de la Matemática',
  fechaExamen: null,
  unidades: [{ id: 'u1', name: 'Unidad 1', topics: [{ id: 't1', name: 'Fracciones' }] }],
  area: null,
  nivel: 'Superior',
  hizoDiagnostico: true,
  resultados: 1,
  practicas: 1,
  estados: [{ tema: 'Fracciones', estado: 'sabido', correctas: 8, total: 8 }],
  plan: [],
  acceso: { pase: null, quedan: { diagnostico: 2, practica: 2, simulacro: 0 } },
  precioPase: 6000,
}
const cambios = [{ tema: 'Fracciones', de: 'flojo' as const, a: 'bien' as const, mejoro: true }]
const CLAVE = 'maestria-autodidacta-foto-57'
const guardar = () => window.sessionStorage.setItem(CLAVE, JSON.stringify({ niveles: { Fracciones: 'flojo' }, resultados: 0 }))
const arbol = (c: typeof cambios) => (
  <MateriaInicialProvider materia={materia as never} cambios={c}>
    <MateriaAutodidactaPage />
  </MateriaInicialProvider>
)
const linea = P.cambioSube('Fracciones', P.niveles.flojo, P.niveles.bien)

const hayCookie = () => document.cookie.includes('maestria_foto_57=')

beforeEach(() => {
  window.sessionStorage.clear()
  // La página de la materia, como en el navegador.
  window.history.replaceState(null, '', '/autodidacta/57')
  borrarFotoDeCookie(document, 57)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('/autodidacta/[id] · P3-18', () => {
  it('el HTML del servidor ya trae el bloque', () => {
    const html = renderToString(arbol([...cambios]))
    expect(html).toContain(P.queCambioTitulo)
    expect(html).toContain('Fracciones')
  })

  it('hidrata sin diferencias, el bloque no se va al montar, y consume la foto y la cookie', async () => {
    guardar()
    escribirFotoEnCookie(document, 57, { niveles: { Fracciones: 'flojo' }, resultados: 0 })
    expect(hayCookie()).toBe(true)
    const c = [...cambios]
    const caja = document.createElement('div')
    caja.innerHTML = renderToString(arbol(c))
    document.body.appendChild(caja)
    const antes = caja.querySelector('[data-que-cambio]')!.innerHTML
    const errores = vi.fn()
    const raiz = await act(async () => hydrateRoot(caja, <StrictMode>{arbol(c)}</StrictMode>, { onRecoverableError: errores }))
    expect(errores).not.toHaveBeenCalled()
    expect(caja.querySelector('[data-que-cambio]')!.innerHTML).toBe(antes)
    expect(caja.textContent).toContain(linea)
    expect(window.sessionStorage.getItem(CLAVE)).toBeNull()
    expect(hayCookie()).toBe(false)
    act(() => raiz.unmount())
    caja.remove()
  })

  it('volver a montar la misma lectura (atrás del navegador) no repite el aviso', async () => {
    guardar()
    const c = [...cambios]
    const primero = render(arbol(c))
    expect(await screen.findByText(P.queCambioTitulo)).toBeTruthy()
    primero.unmount()
    render(arbol(c))
    expect(screen.queryByText(P.queCambioTitulo)).toBeNull()
  })

  it('sin foto en esta pestaña (otra pestaña, PWA, navegador reabierto) el bloque del servidor se queda', async () => {
    const c = [...cambios]
    await act(async () => {
      render(<StrictMode>{arbol(c)}</StrictMode>)
    })
    expect(screen.getByText(linea)).toBeTruthy()
  })

  it('empezar una práctica deja la cookie', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ questions: [{ id: 1 }] }) })
    vi.stubGlobal('fetch', fetchMock)
    render(arbol([...cambios]))
    expect(hayCookie()).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'practica' }))
    await waitFor(() => expect(hayCookie()).toBe(true))
  })

  it('empezar un trabajo práctico deja la cookie', () => {
    render(arbol([...cambios]))
    expect(hayCookie()).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'tp' }))
    expect(hayCookie()).toBe(true)
  })
})
