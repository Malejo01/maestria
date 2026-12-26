// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'
import { FichaAlumno } from './ficha-alumno'
import type { FichaInicial } from '@/lib/ficha-inicial-server'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: () => {}, replace: () => {}, refresh: () => {} }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => '/teacher/alumnos/alu-1',
}))
vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => {})))
afterEach(cleanup)

const cuenta = (correctas: number, calificadas: number) => ({ correctas, calificadas })

function mostrar(tareas: [number, number], practica: [number, number], estado = 'flojo', diagnostico: [number, number] = [0, 0]) {
  const tema = {
    tema: 'Fracciones', estado,
    correctas: diagnostico[0] + tareas[0] + practica[0], calificadas: diagnostico[1] + tareas[1] + practica[1],
    fuentes: { diagnostico: cuenta(...diagnostico), tareas: cuenta(...tareas), practica: cuenta(...practica) },
  }
  const inicial = {
    ficha: {
      userId: 'alu-1', nombre: 'Alumna', contexto: '', sinCuenta: false, materias: [{ id: 31, nombre: 'Física' }],
      ultimaVez: '2026-12-07T10:00:00.000Z', temas: [tema], intentos: [], errores: [], grupoParaMarcar: 3, tareaPendiente: null,
      poblaciones: { tareas: { cantidad: 0, entregadas: 0, nota: null }, practica: { ejercicios: 0, aciertos: 0, mejora: null }, diagnosticos: { intentos: 0 } },
      temaQueMejoro: null,
    },
    hayLa051: false, grupos: [], ahora: '2026-12-08T10:00:00.000Z',
  } as unknown as FichaInicial
  render(<FichaAlumno userId="alu-1" inicial={inicial} />)
  return document.querySelector('[data-de-donde-sale]')
}

const visible = (el: Element | null) => el?.querySelector('[aria-hidden="true"]')?.textContent
const leido = (el: Element | null) => el?.querySelector('.sr-only')?.textContent

describe('EQC8.3 · bajo cada tema, de dónde sale', () => {
  it('con las dos fuentes, las dos cuentas; el lector de pantalla lee una frase', () => {
    const el = mostrar([1, 6], [8, 9])
    expect(visible(el)).toBe('Tareas 1 de 6 · Práctica 8 de 9')
    expect(leido(el)).toBe('De dónde sale: en tareas, 1 de 6 bien; en práctica, 8 de 9 bien.')
  })

  it('con una sola fuente sale solo esa', () => {
    expect(visible(mostrar([0, 0], [2, 6]))).toBe('Práctica 2 de 6')
    cleanup()
    expect(visible(mostrar([2, 6], [0, 0]))).toBe('Tareas 2 de 6')
  })
})

describe('EQC8.3 · el diagnóstico', () => {
  it('va primero y aparte de las tareas', () => {
    const el = mostrar([2, 3], [8, 9], 'flojo', [1, 6])
    expect(visible(el)).toBe('Diagnóstico 1 de 6 · Tareas 2 de 3 · Práctica 8 de 9')
    expect(leido(el)).toContain('en diagnóstico, 1 de 6 bien; en tareas, 2 de 3 bien')
  })

  it('quien sólo hizo el diagnóstico no lee «Tareas»', () => {
    expect(visible(mostrar([0, 0], [0, 0], 'flojo', [1, 6]))).toBe('Diagnóstico 1 de 6')
  })
})
