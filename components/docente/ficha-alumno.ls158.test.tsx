// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { FichaAlumno } from './ficha-alumno'
import { MIS_ALUMNOS } from '@/lib/textos'
import type { FichaInicial } from '@/lib/ficha-inicial-server'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/teacher/alumnos/alu-1',
}))
vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
afterEach(cleanup)

type Estado = 'flojo' | 'dominado' | 'sin_datos'
const tema = (nombre: string, correctas: number, calificadas: number, estado: Estado) => ({ tema: nombre, correctas, calificadas, estado })

function armar(temas: ReturnType<typeof tema>[], extra: Record<string, unknown> = {}) {
  return {
    ficha: {
      userId: 'alu-1', nombre: 'Alumna de Prueba', contexto: '', sinCuenta: false, materias: [{ id: 31, nombre: 'Física' }],
      ultimaVez: '2026-12-07T10:00:00.000Z', temas, intentos: [], errores: [], grupoParaMarcar: 3, tareaPendiente: null,
      poblaciones: { tareas: { cantidad: 0, entregadas: 0, nota: null }, practica: { ejercicios: 0, aciertos: 0, mejora: null }, diagnosticos: { intentos: 0 } },
      temaQueMejoro: null,
    },
    hayLa051: false, grupos: [], ahora: '2026-12-08T10:00:00.000Z', ...extra,
  } as unknown as FichaInicial
}

describe('LS158 · el encabezado dice qué prepara', () => {
  const conPreparacion = (grupos: unknown[]) =>
    armar([tema('Fuerza', 1, 6, 'flojo')], { hayLa051: true, grupos, pedagogica: { disponible: false, materias: [] } })

  it('con tipo y fecha: «Prepara: Mesa · 12/12»', () => {
    render(<FichaAlumno userId="alu-1" inicial={conPreparacion([{ classroomId: 1, materia: 'Física', preparacion: { tipo: 'mesa', otro: '', fecha: '2026-12-12' } }])} />)
    expect(document.querySelector('[data-prepara-del-alumno]')?.textContent).toMatch(/^Prepara: .*12\/12$/)
  })

  it('con varios grupos dice en cuál prepara cada uno', () => {
    render(
      <FichaAlumno
        userId="alu-1"
        inicial={conPreparacion([
          { classroomId: 1, materia: 'Física', preparacion: { tipo: 'mesa', otro: '', fecha: '2026-12-12' } },
          { classroomId: 2, materia: 'Química', preparacion: { tipo: 'ingreso', otro: '', fecha: null } },
        ])}
      />,
    )
    const textos = Array.from(document.querySelectorAll('[data-prepara-del-alumno]')).map((n) => n.textContent)
    expect(textos).toHaveLength(2)
    expect(textos[0]).toContain('Prepara en Física:')
    expect(textos[1]).toContain('Prepara en Química:')
  })

  it('sin dato no muestra nada (ni grupos vacíos)', () => {
    render(<FichaAlumno userId="alu-1" inicial={conPreparacion([{ classroomId: 1, materia: 'Física', preparacion: null }])} />)
    expect(document.querySelector('[data-prepara-del-alumno]')).toBeNull()
  })
})

describe('LS159 · los temas van plegados con su resumen', () => {
  const doce = [
    ...Array.from({ length: 3 }, (_, i) => tema(`Flojo ${i}`, 1, 6, 'flojo')),
    ...Array.from({ length: 5 }, (_, i) => tema(`Dominado ${i}`, 10, 10, 'dominado')),
    ...Array.from({ length: 4 }, (_, i) => tema(`Sin ${i}`, 0, 1, 'sin_datos')),
  ]

  it('el resumen se ve sin abrir y el botón controla la lista con aria-expanded', () => {
    render(<FichaAlumno userId="alu-1" inicial={armar(doce)} />)
    expect(screen.getByText('12 temas · 3 flojos · 5 dominados')).toBeTruthy()
    const lista = document.querySelector('[data-temas-de-la-ficha]') as HTMLElement
    expect(lista.className).toContain('max-sm:hidden')
    const boton = screen.getByRole('button', { name: 'Ver cómo le va en cada tema' })
    expect(boton.getAttribute('aria-expanded')).toBe('false')
    expect(boton.getAttribute('aria-controls')).toBe(lista.id)
    boton.focus()
    fireEvent.click(boton)
    expect(lista.className).not.toContain('max-sm:hidden')
    const abierto = screen.getByRole('button', { name: 'Ocultar los temas' })
    expect(abierto.getAttribute('aria-expanded')).toBe('true')
    expect(document.activeElement).toBe(abierto)
  })

  it('con pocos temas no se pliega', () => {
    render(<FichaAlumno userId="alu-1" inicial={armar(doce.slice(0, 3))} />)
    expect(screen.queryByRole('button', { name: 'Ver cómo le va en cada tema' })).toBeNull()
    expect((document.querySelector('[data-temas-de-la-ficha]') as HTMLElement).className).not.toContain('max-sm:hidden')
  })
})

describe('LS170 · el encabezado y la tarjeta dicen lo mismo', () => {
  it('con la última vez de una tarea y «Sin práctica todavía» en la tarjeta, el encabezado dice «actividad», no «práctica»', () => {
    render(<FichaAlumno userId="alu-1" inicial={armar([tema('Fuerza', 1, 6, 'flojo')])} />)
    const encabezado = document.querySelector('header')?.textContent ?? ''
    expect(encabezado).toContain('Última actividad:')
    expect(encabezado).not.toContain('Última práctica')
  })
})

describe('LS170b · ningún lugar del docente llama «práctica» a la última actividad', () => {
  it('la planilla de alumnos dice «Última actividad» y el orden por reciente, «última actividad»', () => {
    expect(MIS_ALUMNOS.planilla.ultima).toBe('Última actividad')
    expect(MIS_ALUMNOS.orden.completo.reciente).toContain('última actividad')
    expect(JSON.stringify(MIS_ALUMNOS)).not.toMatch(/última práctica|practicó por última vez/i)
  })
})
