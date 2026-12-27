// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
vi.mock('next-auth/react', () => ({ useSession: () => ({ data: { user: { id: 'docente-1', role: 'DOCENTE' } }, status: 'authenticated' }) }))
import { Correcciones } from '@/components/docente/correcciones'
import { AvisoSesionVencida } from '@/components/sistema/aviso-sesion-vencida'
import { EntregaEnElEquipo } from '@/components/alumno/entrega-en-el-equipo'
import { claveDePendiente } from '@/lib/guardado-pendiente'
import { OPCIONES_KATEX } from '@/lib/katex-opciones'
import { partirFormulas } from '@/lib/partir-formulas'
import { EVENTO_SESION_VENCIDA } from '@/lib/sesion-vencida'
import { ENSAYO, SESION_VENCIDA as T } from '@/lib/textos'
import type { EnsayoParaCorregir } from '@/lib/correcciones-server'
import { leerFuente as fuente } from '../tests/lib/fuente'

afterEach(() => {
  cleanup()
  window.localStorage.clear()
  delete document.documentElement.dataset.invitadoSinGrupo
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

const ensayo = (id: number, extra: Partial<EnsayoParaCorregir> = {}) =>
  ({ respuestaId: id, alumno: `Alumna ${id}`, grupoId: 1, tareaId: 1, grupo: '3° A', tarea: 'Límites', consigna: 'Explicá', respuesta: 'Texto', guia: null, rubrica: [{ criterio: 'Claridad' }], sugerencia: null, ...extra }) as unknown as EnsayoParaCorregir
const larga = 'Sale $100 y la otra $200, ver la Sección 2.1 y $x^2$. '.repeat(10)

describe('EQD5.2 revisión · la consigna', () => {
  it('el recorte vale: los span de adentro van en línea (jsdom no mide el alto: lo mide QA)', () => {
    const { container } = render(<Correcciones inicial={[ensayo(1, { consigna: larga })]} />)
    const recorte = container.querySelector('header summary .line-clamp-3')!
    expect(recorte.className).toContain('[&>span]:!inline')
    expect(recorte.getAttribute('aria-hidden')).toBe('true')
    expect(container.querySelector('header summary')!.textContent).toContain(ENSAYO.correcciones.verConsigna)
  })

  it('un precio no es una fórmula y el número de sección no cambia', () => {
    const { container } = render(<Correcciones inicial={[ensayo(1, { consigna: larga, guia: 'Sale $100 y la otra $200, Sección 2.1' })]} />)
    expect(container.querySelector('header')!.textContent).toContain('Sale $100 y la otra $200, ver la Sección 2.1')
    expect(container.querySelector('header')!.textContent).toContain('Sale $100 y la otra $200, Sección 2.1')
  })

  it('el selector de tarea dice el grupo cuando el nombre se repite', () => {
    render(<Correcciones inicial={[ensayo(1), ensayo(2, { grupoId: 2, grupo: '3° B', tareaId: 2 })]} />)
    const opciones = [...screen.getByRole('combobox', { name: ENSAYO.correcciones.filtro.tarea }).querySelectorAll('option')].map((o) => o.textContent)
    expect(opciones).toEqual([ENSAYO.correcciones.filtro.todas, 'Límites · 3° A', 'Límites · 3° B'])
  })
})

describe('EQD5.2 revisión · fórmulas', () => {
  it('lo que escribe cualquiera tiene un tamaño máximo', () => {
    expect((OPCIONES_KATEX as { maxSize?: number }).maxSize).toBe(20)
  })
  it.each(['U$S 100 - U$S 20', 'AR$ 5+x$', 'x$y$'])('pegado a una letra no abre: %j', (t) => {
    expect(partirFormulas(t).some((p) => p.formula)).toBe(false)
  })
  it.each(['$f(x)$', '$|x|$'])('una función o un módulo sí son fórmula: %j', (t) => {
    expect(partirFormulas(t).some((p) => p.formula)).toBe(true)
  })
  it('una fórmula dentro de un summary no toma foco', () => {
    expect(fuente('components/latex-renderer.tsx')).toContain("'button, a, label, summary,")
  })
})

const AYER = new Date(Date.now() - 86_400_000).toISOString()
const pendiente = (id: string, cierraEl?: string) =>
  window.localStorage.setItem(claveDePendiente('v1', id), JSON.stringify({ clientAttemptId: id, cuerpo: { assignmentId: 3 }, creadoEl: new Date().toISOString(), sinSesion: true, ...(cierraEl ? { cierra: true, cierraEl } : {}) }))

describe('EQD5.2 revisión · sesión vencida', () => {
  it('en resultados la frase de la tarea cerrada no sale dos veces', () => {
    expect(fuente('components/results-screen.tsx')).toContain('estado={yaCerroSinSesion ? undefined : estadoDeGuardado}')
  })

  it('con entregas mezcladas no promete mandar todas', () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'sesion_vencida' }), { status: 401 })))
    pendiente('a', AYER)
    pendiente('b')
    render(<EntregaEnElEquipo viewerId="v1" sinLista alMandarse={() => {}} />)
    expect(document.querySelector('[data-entrega-guardada]')!.textContent).toBe(T.entregasMezcladas(1))
  })

  const abrir = () => act(() => void window.dispatchEvent(new Event(EVENTO_SESION_VENCIDA)))

  it('al cerrar la franja el foco va al contenido', () => {
    const main = document.body.appendChild(document.createElement('main'))
    main.id = 'contenido'
    main.tabIndex = -1
    render(<AvisoSesionVencida esInvitado />)
    abrir()
    fireEvent.click(screen.getByRole('button', { name: T.cerrar }))
    expect(document.activeElement).toBe(main)
  })

  it('la invitada sin grupo (la del portal) tampoco lee «docente» fuera de «Me preparo solo»', () => {
    document.documentElement.dataset.invitadoSinGrupo = ''
    render(<AvisoSesionVencida esInvitado />)
    abrir()
    expect(screen.getByRole('alert').textContent).toContain(T.detalleInvitadoDelPortal)
  })
})
