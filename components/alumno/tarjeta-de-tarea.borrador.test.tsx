// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen } from '@testing-library/react'
import { renderToString } from 'react-dom/server'
import { TarjetaDeTarea } from './tarjeta-de-tarea'
import { claveDeBorrador, type Borrador } from '@/lib/borrador-cuestionario'
import { useAppStore } from '@/lib/store'
import { vaciarPromesas } from '@/tests/ayudas/vaciar-promesas'

/** EQC1.5 · La tarjeta sabe de lo empezado y no tiene botones muertos. Datos ficticios. */
const quien = vi.hoisted(() => ({ id: 'alumna-de-prueba' as string | null }))
vi.mock('@/lib/viewer-cliente', () => ({
  obtenerViewerId: () => Promise.resolve(quien.id),
  viewerIdConocido: () => quien.id,
}))

beforeEach(() => {
  quien.id = 'alumna-de-prueba'
  window.localStorage.clear()
})
afterEach(cleanup)

type Tarea = Parameters<typeof TarjetaDeTarea>[0]['assignment']
const tarea = (extra: Partial<Tarea> = {}): Tarea => ({
  title: 'Fracciones',
  questionCount: 3,
  state: 'disponible',
  dueAt: null,
  opensAt: null,
  attemptsUsed: 0,
  maxAttempts: 2,
  bestScore: null,
  ...extra,
})

function borrador(extra: Partial<Borrador> = {}): Borrador {
  return {
    version: 1,
    id: 'tarea-12',
    ordenDePreguntas: ['a', 'b', 'c'],
    huellas: ['1', '2', '3'],
    config: {} as Borrador['config'],
    answers: [{ questionId: 'a' } as Borrador['answers'][number]],
    currentIndex: 1,
    startedAt: null,
    venceEl: null,
    actualizadoEl: new Date().toISOString(),
    ...extra,
  }
}

const guardar = (b: Borrador | string, viewer = 'alumna-de-prueba') =>
  window.localStorage.setItem(claveDeBorrador(viewer, 'tarea-12'), typeof b === 'string' ? b : JSON.stringify(b))

const tarjeta = (a: Tarea) => (
  <ul>
    <TarjetaDeTarea assignment={a} asignacionId={12} materia="Matemática" docente="Irina" principal abriendo={false} alEmpezar={() => {}} />
  </ul>
)

async function dibujar(a: Tarea = tarea()) {
  const r = render(tarjeta(a))
  await act(async () => {
    await vaciarPromesas()
  })
  return r
}

const sinSeguir = () => {
  expect(screen.queryByRole('button', { name: /^Seguir la tarea: / })).toBeNull()
  expect(document.body.textContent).not.toMatch(/respondida/)
}

describe('EQC1.5 · una tarea empezada en este dispositivo', () => {
  it('dice «Seguir la tarea» y cuántas respondió', async () => {
    guardar(borrador())
    await dibujar()
    expect(screen.getByRole('button', { name: /^Seguir la tarea: / })).toBeTruthy()
    expect(screen.getByText(/1 de 3 respondidas/)).toBeTruthy()
  })

  it('sin límite de intentos, no dice «sin empezar»', async () => {
    guardar(borrador())
    await dibujar(tarea({ maxAttempts: null }))
    expect(screen.getByText(/1 de 3 respondidas/)).toBeTruthy()
    expect(document.body.textContent).not.toContain('sin empezar')
  })

  it('un diagnóstico empezado dice «Seguir el diagnóstico»', async () => {
    guardar(borrador())
    await dibujar(tarea({ tipo: 'diagnostico' }))
    expect(screen.getByRole('button', { name: 'Seguir el diagnóstico' })).toBeTruthy()
  })

  it('el de otra persona en el mismo aparato no se muestra', async () => {
    guardar(borrador(), 'otra-persona')
    await dibujar()
    sinSeguir()
  })

  it('sin saber quién mira, no se muestra', async () => {
    guardar(borrador())
    quien.id = null
    await dibujar()
    sinSeguir()
  })

  it.each([
    ['de hace más de 7 días', borrador({ actualizadoEl: new Date(Date.now() - 8 * 86_400_000).toISOString() })],
    ['de una tarea que venció', borrador({ venceEl: new Date(Date.now() - 1000).toISOString() })],
    ['sin respuestas', borrador({ answers: [] })],
    ['de otra cantidad de preguntas', borrador({ ordenDePreguntas: ['a', 'b'], huellas: ['1', '2'] })],
    ['ilegible', '{no es json'],
  ])('uno %s no se muestra', async (_caso, b) => {
    guardar(b as Borrador | string)
    await dibujar()
    sinSeguir()
  })

  it.each(['programada', 'vencida', 'cerrada', 'sin_intentos'] as const)('con la tarea %s no se muestra', async (state) => {
    guardar(borrador())
    await dibujar(tarea({ state, dueAt: '2026-11-29T15:00:00.000Z' }))
    sinSeguir()
  })

  it('al salir del cuestionario sin recargar, la tarjeta se pone al día', async () => {
    await dibujar()
    sinSeguir()
    guardar(borrador())
    act(() => useAppStore.getState().setActiveView('quiz'))
    act(() => useAppStore.getState().setActiveView('dashboard'))
    expect(screen.getByRole('button', { name: /^Seguir la tarea: / })).toBeTruthy()
  })

  it('en el servidor no lee el borrador (sin diferencias de hidratación)', () => {
    guardar(borrador())
    const html = renderToString(tarjeta(tarea()))
    expect(html).toContain('Empezar tarea')
    expect(html).not.toContain('respondida')
  })
})

describe('EQC1.5 · sin botones muertos', () => {
  it('la programada no muestra intentos ni botón', async () => {
    await dibujar(tarea({ state: 'programada', opensAt: '2027-03-01T15:00:00.000Z' }))
    expect(screen.queryByRole('button')).toBeNull()
    expect(document.body.textContent).not.toMatch(/sin empezar|Te queda/)
    expect(screen.getByText(/Todavía no abre · desde el/)).toBeTruthy()
  })

  it('en un grupo cerrado no promete intentos; lo ya hecho se sigue leyendo', async () => {
    await dibujar(tarea({ state: 'cerrada', attemptsUsed: 0, maxAttempts: 2 }))
    expect(document.body.textContent).not.toMatch(/Te queda|sin empezar/)
    expect(screen.queryByRole('button')).toBeNull()
    cleanup()
    await dibujar(tarea({ state: 'cerrada', attemptsUsed: 1, maxAttempts: 2 }))
    expect(document.body.textContent).toContain('la hiciste 1 vez')
  })

  it('sin intentos, no hay botón apagado y se lee por qué', async () => {
    await dibujar(tarea({ state: 'sin_intentos', attemptsUsed: 2 }))
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText(/Usaste los 2 intentos/)).toBeTruthy()
  })

  it('un diagnóstico ya rendido lo sigue diciendo, como texto', async () => {
    await dibujar(tarea({ tipo: 'diagnostico', state: 'sin_intentos', attemptsUsed: 1, maxAttempts: 1 }))
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText('Ya lo rendiste')).toBeTruthy()
  })
})

describe('EQC12.2 · la docente cambió la tarea que estaba empezada', () => {
  const AVISO = 'Tu docente cambió esta tarea: empezás de nuevo.'
  const conOtraCantidad = () => borrador({ ordenDePreguntas: ['a', 'b', 'c', 'd'], huellas: ['1', '2', '3', '4'] })

  it('lo dice y el botón vuelve a «Empezar tarea»', async () => {
    guardar(conOtraCantidad())
    await dibujar()
    expect(screen.getByText(AVISO)).toBeTruthy()
    expect(screen.getByRole('button', { name: /^Empezar tarea: / })).toBeTruthy()
    sinSeguir()
  })

  it.each([
    ['sin haber respondido nada', borrador({ ordenDePreguntas: ['a', 'b'], huellas: ['1', '2'], answers: [] }), tarea()],
    ['con la tarea vencida', conOtraCantidad(), tarea({ state: 'vencida', dueAt: '2026-11-29T15:00:00.000Z' })],
    ['con la tarea cerrada', conOtraCantidad(), tarea({ state: 'cerrada' })],
    ['con un borrador viejo', { ...conOtraCantidad(), actualizadoEl: new Date(Date.now() - 8 * 86_400_000).toISOString() }, tarea()],
    ['si la cantidad es la misma', borrador(), tarea()],
  ])('no aparece %s', async (_caso, b, a) => {
    guardar(b)
    await dibujar(a)
    expect(screen.queryByText(AVISO)).toBeNull()
  })

  // EQC12.4 · Entregar borra el borrador: el que está es del intento en curso, sea el primero o el segundo.
  it('con el segundo intento empezado también avisa', async () => {
    guardar(conOtraCantidad())
    await dibujar(tarea({ attemptsUsed: 1, maxAttempts: 3 }))
    expect(screen.getByText(AVISO)).toBeTruthy()
    sinSeguir()
  })

  it('se va al empezar (el cuestionario descarta el borrador)', async () => {
    guardar(conOtraCantidad())
    await dibujar()
    window.localStorage.clear()
    act(() => useAppStore.getState().setActiveView('quiz'))
    act(() => useAppStore.getState().setActiveView('dashboard'))
    expect(screen.queryByText(AVISO)).toBeNull()
  })
})
