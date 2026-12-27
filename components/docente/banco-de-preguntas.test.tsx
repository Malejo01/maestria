// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ListaDelBanco } from './banco-de-preguntas'
import { ENSAYO } from '@/lib/textos'

const T = ENSAYO.correcciones

function banco(question: string) {
  const pregunta = { type: 'multiple_choice', question, options: ['3', '8'], correctAnswer: 1, explanation: 'x' }
  const fila = { clave: '3:0', quizId: 3, indice: 0, cuestionario: 'TP', materiaId: 7, materia: 'Mate', unidad: null, tema: 'Pares', tipo: 'multiple_choice', valoracion: 'sin', creadoEl: '2026-12-01T00:00:00Z', pregunta }
  const cuerpo = { preguntas: [fila], total: 1, facetas: { materias: [{ id: 7, nombre: 'Mate' }], unidades: [], temas: ['Pares'], tipos: ['multiple_choice'] } }
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(cuerpo), { status: 200 })))
}

const consigna = () => document.querySelector('[data-consigna]') as HTMLElement
const montar = async (ui: React.ReactElement) => {
  render(ui)
  await screen.findByText('De «TP»')
}

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('la consigna del Banco (C442)', () => {
  const larga = 'Leé el texto.\n' + 'a'.repeat(280)

  it('respeta los saltos de línea y, corta, se ve entera y sin botón', async () => {
    banco('Uno\nDos')
    await montar(<ListaDelBanco />)
    expect(consigna().className).toContain('whitespace-pre-line')
    expect(consigna().className).not.toContain('line-clamp')
    expect(screen.queryByRole('button', { name: T.verConsigna })).toBeNull()
  })

  it.each([
    ['280 caracteres', 'a'.repeat(280), false],
    ['281 caracteres', 'a'.repeat(281), true],
    ['5 renglones', Array(5).fill('a').join('\n'), false],
    ['6 renglones', Array(6).fill('a').join('\n'), true],
  ])('con %s, recortada: %s', async (_caso, texto, recorta) => {
    banco(texto)
    await montar(<ListaDelBanco />)
    expect(consigna().classList.contains('line-clamp-4')).toBe(recorta)
    expect(screen.queryByRole('button', { name: T.verConsigna }) !== null).toBe(recorta)
  })

  it('«Ver la consigna entera» va fuera del label, despliega y pliega sin tildar la pregunta', async () => {
    banco(larga)
    const onElegir = vi.fn()
    await montar(<ListaDelBanco elegidas={new Map()} onElegir={onElegir} />)
    const boton = screen.getByRole('button', { name: T.verConsigna })
    expect(boton.closest('label')).toBeNull()
    // Un botón nativo se abre con Enter y con espacio; sin `tabIndex` negativo se llega con Tab.
    expect(boton.tagName).toBe('BUTTON')
    expect(boton.getAttribute('type')).toBe('button')
    expect(boton.getAttribute('tabindex')).toBeNull()
    expect(boton.getAttribute('aria-expanded')).toBe('false')
    expect(boton.getAttribute('aria-controls')).toBe(consigna().id)
    fireEvent.click(boton)
    expect(consigna().className).not.toContain('line-clamp')
    expect(boton.textContent).toBe(T.plegarConsigna)
    expect(boton.getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(boton)
    expect(consigna().classList.contains('line-clamp-4')).toBe(true)
    expect(onElegir).not.toHaveBeenCalled()
  })
})
