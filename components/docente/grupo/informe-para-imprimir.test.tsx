// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { INFORME_IMPRESO, MIS_ALUMNOS, PAGINA_DEL_GRUPO } from '@/lib/textos'
import { InformeParaImprimir } from './informe-para-imprimir'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/teacher/grupos/4/imprimir',
  useSearchParams: () => new URLSearchParams(),
}))
const informe = vi.hoisted(() => ({ students: [] as unknown[], invitados: [] as { id: number; nombre: string }[], assignments: [] as unknown[], topics: [] as unknown[] }))
vi.mock('./use-informe-del-grupo', () => ({
  useInformeDelGrupo: () => ({
    informe: { ...informe, summary: { studentCount: 0, groupAverage: null, tareasEntregadas: 0 } },
    error: null,
    leer: vi.fn(),
  }),
}))

/** EQB20.1 · El informe dice «curso», «la materia» o «grupo» según la modalidad; el nombre puesto por el docente no se toca. */
describe('EQB20.1 · vocabulario del informe para imprimir', () => {
  afterEach(cleanup)

  it.each([
    [null, 'Volver al grupo', 'Informe del grupo Grupo A', 'Temas flojos del grupo'],
    ['curso', 'Volver al curso', 'Informe del curso Grupo A', 'Temas flojos del curso'],
    ['particular', 'Volver a la materia', 'Informe de la materia Grupo A', 'Temas flojos de la materia'],
  ] as const)('%s', (modalidad, volver, titulo, temas) => {
    render(<InformeParaImprimir grupoId={4} nombre="Grupo A" materia="Matemática" modalidad={modalidad} />)
    expect(screen.getByRole('link', { name: volver })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 1, name: titulo })).toBeTruthy()
    expect(screen.getByRole('heading', { level: 2, name: temas })).toBeTruthy()
  })
})

/** EQB6.1 (H01) · Las tablas que se desplazan a los costados se alcanzan con teclado (axe: scrollable-region-focusable). */
describe('EQB6.1 · tablas del informe para imprimir', () => {
  const fuente = readFileSync(join(__dirname, 'informe-para-imprimir.tsx'), 'utf8')
  it('el contenedor con overflow-x-auto es una región con nombre, enfocable y con foco visible', () => {
    const div = fuente.match(/<div\s[^>]*overflow-x-auto[\s\S]*?>/)![0]
    expect(div).toContain('role="region"')
    expect(div).toContain('tabIndex={0}')
    expect(div).toContain('aria-label={T.tablaDesplazable(etiqueta)}')
    expect(div).toContain('focus-visible:outline-foco')
  })
  it('el nombre sale de lib/textos.ts', () => {
    expect(INFORME_IMPRESO.tablaDesplazable('Notas')).toBe('Notas (se desplaza a los costados)')
  })
})

describe('EQB27.3b · invitados en el informe para imprimir', () => {
  afterEach(() => {
    cleanup()
    informe.invitados = []
    informe.assignments = []
  })

  it('los lista con «Todavía no entró» y los cuenta en el encabezado y en las tareas', () => {
    informe.invitados = [{ id: 1, nombre: 'Ana Prueba' }, { id: 2, nombre: 'Bruno Prueba' }]
    informe.assignments = [{ id: 10, title: 'Tarea 1', submittedCount: 0 }]
    render(<InformeParaImprimir grupoId={4} nombre="3.º A" materia="Matemática" modalidad="curso" />)
    const fila = screen.getByRole('rowheader', { name: 'Ana Prueba' }).closest('tr')!
    expect(fila.textContent).toBe(`Ana Prueba${MIS_ALUMNOS.todaviaNoEntro}`)
    expect(screen.queryByText(INFORME_IMPRESO.sinAlumnos)).toBeNull()
    expect(screen.getByText(/2 alumnos · nota de tareas/)).toBeTruthy()
    expect(screen.getByRole('cell', { name: INFORME_IMPRESO.hicieron(0, 2) })).toBeTruthy()
  })
})

describe('EQB33.2 · temas y tareas programadas en el papel', () => {
  afterEach(() => {
    cleanup()
    informe.topics = []
    informe.assignments = []
  })

  it('sin temas debajo del umbral dice «Ningún tema flojo»; la programada dice cuándo abre', () => {
    informe.topics = [{ topicName: 'Fracciones', accuracy: 0.9, studentCount: 3 }]
    informe.assignments = [{ id: 1, title: 'Tarea futura', submittedCount: 0, opensAt: '2099-12-25T12:00:00-03:00' }]
    render(<InformeParaImprimir grupoId={4} nombre="3.º A" materia="Matemática" modalidad="curso" />)
    expect(screen.getByText('Ningún tema flojo.')).toBeTruthy()
    expect(screen.getByText('Temas con menos de 60 % de aciertos.')).toBeTruthy()
    expect(screen.queryByText('Fracciones')).toBeNull()
    expect(screen.getByRole('cell', { name: 'Abre el 25/12' })).toBeTruthy()
  })

  it('EQB33.2b · sin respuestas todavía no afirma que no hay temas flojos', () => {
    render(<InformeParaImprimir grupoId={4} nombre="3.º A" materia="Matemática" modalidad="curso" />)
    expect(screen.getByText('Todavía no hay respuestas para ver los temas.')).toBeTruthy()
    expect(screen.queryByText('Ningún tema flojo.')).toBeNull()
  })
})

describe('EQB34.1 · las tareas sueltas en la hoja de la particular', () => {
  afterEach(() => {
    cleanup()
    informe.students = []
    informe.assignments = []
  })

  it.each([
    ['particular', true],
    ['curso', false],
  ] as const)('%s', (modalidad, dice) => {
    informe.students = [{ memberId: 1, userId: 'u1', displayName: 'Ana Prueba', isVerified: true, weakTopics: [], notasPorTarea: { '7': 9 } }]
    informe.assignments = [{ id: 7, title: 'Suelta', individual: true, submittedCount: 1 }]
    render(<InformeParaImprimir grupoId={4} nombre="Álgebra" materia="Matemática" modalidad={modalidad} />)
    expect(screen.queryByText(PAGINA_DEL_GRUPO.planilla.sueltas) !== null).toBe(dice)
  })
})

describe('EQB35.2 · la hoja no le habla a la docente: puede ir a la familia', () => {
  afterEach(() => {
    cleanup()
    informe.students = []
    informe.assignments = []
  })

  it.each(['particular', 'curso'] as const)('%s', (modalidad) => {
    informe.students = [{ memberId: 1, userId: 'u1', displayName: 'Ana Prueba', isVerified: true, weakTopics: [], notasPorTarea: { '7': 9 } }]
    informe.assignments = [{ id: 7, title: 'Suelta', individual: true, submittedCount: 1 }]
    const { container } = render(<InformeParaImprimir grupoId={4} nombre="Álgebra" materia="Matemática" modalidad={modalidad} />)
    expect(container.querySelector('article')!.textContent).not.toMatch(/mandaste|tenés|tocá|tus? alumnos?/i)
  })
})

describe('EQB36.2 · la tabla «Tareas» de la hoja suma las sueltas solo en la particular', () => {
  afterEach(() => {
    cleanup()
    informe.assignments = []
  })

  it.each(['particular', 'curso'] as const)('%s', (modalidad) => {
    informe.assignments = [{ id: 7, title: 'Tarea a Ana', submittedCount: 1, individual: true }]
    render(<InformeParaImprimir grupoId={4} nombre="3.º A" materia="Lengua" modalidad={modalidad} />)
    expect(screen.queryByRole('cell', { name: INFORME_IMPRESO.hicieron(1, 1) }) !== null).toBe(modalidad === 'particular')
  })
})

describe('EQB40.1 · la hoja marca la nota parcial', () => {
  afterEach(() => {
    cleanup()
    informe.students = []
    informe.assignments = []
  })

  it.each(['curso', 'particular'] as const)('%s: en el promedio y la mejor de la planilla', (modalidad) => {
    informe.students = [{ memberId: 1, userId: 'a', displayName: 'Ana', isVerified: true, joinedAt: '', attemptCount: 1, averageScore: 10, bestScore: 10, passedCount: 1, tareasHechas: 1, lastAttemptAt: null, weakTopics: [], porCorregirPorTarea: { '10': 2 } }]
    informe.assignments = [{ id: 10, title: 'Tarea 1', submittedCount: 1 }]
    render(<InformeParaImprimir grupoId={4} nombre="3.º A" materia="Matemática" modalidad={modalidad} />)
    const fila = screen.getByRole('rowheader', { name: 'Ana' }).closest('tr')!
    expect(fila.textContent!.match(/10,0 \(faltan 2 por corregir\)|10 \(faltan 2 por corregir\)/g)).toHaveLength(2)
  })
})
