// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

/** AD3 · El panel de «Mandar la práctica por nivel»: qué se ve y cuándo, sobre un servidor simulado. */
vi.mock('@/components/docente/reparto/aprobar-practica', () => ({
  AprobarPractica: ({ unidad }: { unidad: string }) => <button type="button">{`Revisá y aprobá la práctica de ${unidad}`}</button>,
}))

import { MandarPractica } from './mandar-practica'
import { REPARTO } from '@/lib/textos'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'

const alumno = (userId: string, nombre: string, clave: string) => ({ userId, nombre, temasFlojos: [{ id: `${clave}-t1`, nombre: 'Fracciones' }] })
const practica = (clave: string, unidad: string, alumnos: ReturnType<typeof alumno>[]) => ({
  clave,
  unidadId: clave,
  unidad,
  temas: [{ id: `${clave}-t1`, nombre: 'Fracciones', alumnos: alumnos.length }],
  alumnos,
})
const PROPUESTA = {
  practicas: [practica('u1', 'Unidad 1', [alumno('ana', 'Ana', 'u1'), alumno('beto', 'Beto', 'u1')]), practica('u2', 'Unidad 2', [alumno('beto', 'Beto', 'u2')])],
  sinPractica: [{ userId: 'carla', nombre: 'Carla' }],
  noRindieron: [{ userId: 'dani', nombre: 'Dani' }],
}
const practicaGuardada = (id: number, estado: string, extra: Record<string, unknown> = {}) => ({
  id,
  unidadId: `u${id}`,
  titulo: `Unidad ${id}`,
  plan: {},
  userIds: ['ana', 'beto'],
  teacherQuizId: estado === 'sin_generar' ? null : 50 + id,
  assignmentId: estado === 'mandada' ? 70 + id : null,
  asignadaEl: estado === 'mandada' ? new Date().toISOString() : null,
  estado,
  puedeDeshacer: estado === 'mandada',
  ...extra,
})
const repartoEnPie = (practicas: ReturnType<typeof practicaGuardada>[]) => ({
  id: 41,
  classroomId: 3,
  diagnosticoId: 12,
  creadoEl: new Date().toISOString(),
  deshechoEl: null,
  practicas,
})

let vista: Record<string, unknown>

beforeEach(() => {
  vista = { disponible: true, permitido: true, propuesta: PROPUESTA, quedan: 10, reparto: null }
  vi.stubGlobal(
    'fetch',
    vi.fn(async () => new Response(JSON.stringify(vista), { status: 200, headers: { 'Content-Type': 'application/json' } })),
  )
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const montar = () => render(<MandarPractica grupoId={3} diagnosticoId={12} />)
const boton = () => screen.findByRole('button', { name: REPARTO.botonCorto })

describe('MandarPractica · sin reparto en pie', () => {
  it('muestra el botón corto «Mandar la práctica por nivel»; las casillas esperan al clic', async () => {
    montar()
    expect(await boton()).toBeTruthy()
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
  })

  it('al abrirlo, una casilla por alumno y por unidad, y cuánto gasta', async () => {
    montar()
    fireEvent.click(await boton())
    expect(screen.getAllByRole('checkbox')).toHaveLength(3)
    expect(screen.getByRole('checkbox', { name: REPARTO.vista.destildar('Ana', 'Unidad 1') })).toBeTruthy()
    expect(screen.getByText(REPARTO.vista.resumen(2, 2))).toBeTruthy()
    expect(screen.getByText(REPARTO.cupo.gasta(2, 10))).toBeTruthy()
    expect(screen.getByRole('button', { name: REPARTO.confirmar(2) })).toBeTruthy()
  })

  it('dice quién no necesita práctica y quién no rindió', async () => {
    montar()
    fireEvent.click(await boton())
    expect(screen.getByText(REPARTO.vista.sinPractica('Carla'))).toBeTruthy()
    expect(screen.getByText(REPARTO.vista.noRindieron('Dani'))).toBeTruthy()
  })

  it('destildar a un alumno lo saca de todas las prácticas y cambia el resumen', async () => {
    montar()
    fireEvent.click(await boton())
    fireEvent.click(screen.getByRole('checkbox', { name: REPARTO.vista.destildar('Beto', 'Unidad 2') }))
    // Beto era toda la Unidad 2: queda una práctica para Ana.
    expect(screen.getByText(REPARTO.vista.resumen(1, 1))).toBeTruthy()
    expect(screen.getByRole('button', { name: REPARTO.confirmar(1) })).toBeTruthy()
  })

  it('CON TODOS DESTILDADOS las casillas siguen a la vista y «Armar» queda deshabilitado', async () => {
    montar()
    fireEvent.click(await boton())
    const anuncioAntes = document.querySelectorAll('[data-anuncio]')[2] as HTMLElement
    expect(anuncioAntes.textContent).toBe('')
    // Beto está en las dos unidades: destildarlo una vez lo saca de las dos.
    fireEvent.click(screen.getByRole('checkbox', { name: REPARTO.vista.destildar('Ana', 'Unidad 1') }))
    fireEvent.click(screen.getByRole('checkbox', { name: REPARTO.vista.destildar('Beto', 'Unidad 1') }))
    expect(screen.getAllByRole('checkbox')).toHaveLength(3)
    for (const caja of screen.getAllByRole('checkbox') as HTMLInputElement[]) expect(caja.checked).toBe(false)
    expect(screen.getAllByText(REPARTO.vista.ninguna).length).toBeGreaterThan(0)
    // LS124c · El aviso se anuncia en una región que ya estaba montada; el visible no se lee dos veces.
    const anuncio = document.querySelectorAll('[data-anuncio]')[2] as HTMLElement
    expect(anuncio).toBe(anuncioAntes)
    expect(anuncio.textContent).toBe(REPARTO.vista.ninguna)
    expect(screen.getAllByText(REPARTO.vista.ninguna).filter((n) => n !== anuncio).every((n) => n.getAttribute('aria-hidden') === 'true')).toBe(true)
    const armar = screen.getByRole('button', { name: REPARTO.confirmar(1) }) as HTMLButtonElement
    expect(armar.disabled).toBe(true)
    // Y se puede volver a tildar.
    fireEvent.click(screen.getAllByRole('checkbox')[0])
    expect((screen.getByRole('button', { name: REPARTO.confirmar(1) }) as HTMLButtonElement).disabled).toBe(false)
  })

  it('si no entran todas en el plan: lo avisa y no deja armar a medias', async () => {
    vista = { ...vista, quedan: 1 }
    montar()
    fireEvent.click(await boton())
    expect(screen.getByRole('alert').textContent).toBe(REPARTO.cupo.noEntran(2, 1))
    expect((screen.getByRole('button', { name: REPARTO.confirmar(2) }) as HTMLButtonElement).disabled).toBe(true)
  })

  it('con el plan Aula (permitido false): explica que es del plan Particular y no ofrece armar', async () => {
    vista = { ...vista, permitido: false }
    montar()
    fireEvent.click(await boton())
    expect(screen.getByText(REPARTO.soloParticular)).toBeTruthy()
    expect(screen.queryByRole('button', { name: REPARTO.confirmar(2) })).toBeNull()
  })

  it('nadie flojo y sin reparto: no pinta nada (un botón que no hace nada sobra)', async () => {
    vista = { ...vista, propuesta: { practicas: [], sinPractica: [], noRindieron: [] } }
    const { container } = montar()
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled())
    // Se vacían las promesas pendientes: se afirma que NO se dibuja nada y no hay evento que esperar (la lectura ya terminó o está por terminar).
    await vaciarPromesas()
    expect(container.textContent).toBe('')
  })

  it('sin la 052/053 (disponible false): no pinta nada', async () => {
    vista = { disponible: false }
    const { container } = montar()
    await waitFor(() => expect(globalThis.fetch).toHaveBeenCalled())
    // Se vacían las promesas pendientes: se afirma que NO se dibuja nada y no hay evento que esperar (la lectura ya terminó o está por terminar).
    await vaciarPromesas()
    expect(container.textContent).toBe('')
  })
})

describe('MandarPractica · con un reparto en pie', () => {
  it('se ve SIN tocar nada: título, cuántas faltan aprobar y cada práctica', async () => {
    vista = { ...vista, reparto: repartoEnPie([practicaGuardada(1, 'por_aprobar'), practicaGuardada(2, 'por_aprobar')]) }
    montar()
    expect(await screen.findByRole('region', { name: REPARTO.revisar.titulo })).toBeTruthy()
    expect(screen.getByText(REPARTO.revisar.enPie(2, 2))).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Revisá y aprobá la práctica de Unidad 1' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Revisá y aprobá la práctica de Unidad 2' })).toBeTruthy()
  })

  it('mientras haya uno, el botón «Mandar la práctica por nivel» NO aparece y no hay casillas', async () => {
    vista = { ...vista, reparto: repartoEnPie([practicaGuardada(1, 'por_aprobar')]) }
    montar()
    await screen.findByRole('region', { name: REPARTO.revisar.titulo })
    expect(screen.queryByRole('button', { name: REPARTO.botonCorto })).toBeNull()
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
  })

  it('todo mandado: «2 prácticas mandadas.» y la opción de deshacer', async () => {
    vista = { ...vista, reparto: repartoEnPie([practicaGuardada(1, 'mandada'), practicaGuardada(2, 'mandada')]) }
    montar()
    expect(await screen.findByText(REPARTO.revisar.enPie(2, 0))).toBeTruthy()
    expect(screen.getAllByText(/^Mandada a 2 alumnos/)).toHaveLength(2)
    expect(screen.getByRole('button', { name: REPARTO.deshacer.boton })).toBeTruthy()
  })

  it('pasadas las 24 h y todo mandado: no ofrece deshacer', async () => {
    vista = { ...vista, reparto: repartoEnPie([practicaGuardada(1, 'mandada', { puedeDeshacer: false })]) }
    montar()
    await screen.findByRole('region', { name: REPARTO.revisar.titulo })
    expect(screen.queryByRole('button', { name: REPARTO.deshacer.boton })).toBeNull()
  })

  it('una práctica sin generar dice cómo seguir y ofrece «Armar las que faltan»', async () => {
    vista = { ...vista, reparto: repartoEnPie([practicaGuardada(1, 'sin_generar'), practicaGuardada(2, 'por_aprobar')]) }
    montar()
    expect(await screen.findByText(new RegExp(`^${REPARTO.revisar.sinGenerar.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`))).toBeTruthy()
    expect(screen.getByRole('button', { name: REPARTO.revisar.generarFaltantes })).toBeTruthy()
  })

  it('«Deshacer» pide confirmación antes de hacer nada', async () => {
    vista = { ...vista, reparto: repartoEnPie([practicaGuardada(1, 'mandada')]) }
    montar()
    fireEvent.click(await screen.findByRole('button', { name: REPARTO.deshacer.boton }))
    expect(screen.getByText(REPARTO.deshacer.confirmar)).toBeTruthy()
    expect(screen.getByRole('button', { name: REPARTO.deshacer.confirmarBoton })).toBeTruthy()
    const llamadas = (globalThis.fetch as ReturnType<typeof vi.fn>).mock.calls.filter(([url]) => String(url).includes('/deshacer'))
    expect(llamadas).toHaveLength(0)
  })
})

describe('MandarPractica · LS118 · el resultado se anuncia en una región que ya estaba', () => {
  it('las regiones vivas existen antes del mensaje y el texto de «deshacer» entra en el mismo nodo', async () => {
    vista = { ...vista, reparto: repartoEnPie([practicaGuardada(1, 'mandada')]) }
    vi.stubGlobal(
      'fetch',
      vi.fn(async (url: string) =>
        new Response(JSON.stringify(String(url).includes('/deshacer') ? { retiradas: 1, cerradas: 0, descartadas: 0, fueraDePlazo: 0 } : vista), { status: 200 }),
      ),
    )
    montar()
    fireEvent.click(await screen.findByRole('button', { name: REPARTO.deshacer.boton }))
    const regiones = document.querySelectorAll('[data-anuncio]')
    expect(regiones).toHaveLength(3)
    const region = regiones[1] as HTMLElement
    expect(region.textContent).toBe('')
    fireEvent.click(screen.getByRole('button', { name: REPARTO.deshacer.confirmarBoton }))
    await waitFor(() => expect(region.textContent).toBe(REPARTO.deshacer.hecho(1, 0, 0, 0)))
    expect(document.querySelectorAll('[data-anuncio]')[1]).toBe(region)
  })
})

describe('MandarPractica · LS371 · doble envío', () => {
  it('un doble clic en «Sí, deshacer» manda un solo POST', async () => {
    vista = { ...vista, reparto: repartoEnPie([practicaGuardada(1, 'mandada')]) }
    const f = vi.fn(async (url: string) =>
      new Response(JSON.stringify(String(url).includes('/deshacer') ? { retiradas: 1, cerradas: 0, descartadas: 0, fueraDePlazo: 0 } : vista), { status: 200 }),
    )
    vi.stubGlobal('fetch', f)
    montar()
    fireEvent.click(await screen.findByRole('button', { name: REPARTO.deshacer.boton }))
    const si = screen.getByRole('button', { name: REPARTO.deshacer.confirmarBoton })
    fireEvent.click(si)
    fireEvent.click(si)
    await waitFor(() => expect(screen.getAllByText(REPARTO.deshacer.hecho(1, 0, 0, 0)).length).toBeGreaterThan(0))
    expect(f.mock.calls.filter(([url]) => String(url).includes('/deshacer'))).toHaveLength(1)
  })
})
