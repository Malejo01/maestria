// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { CargaFallida } from '@/components/carga-fallida'
import { CARGA_FALLIDA } from '@/lib/textos'

afterEach(cleanup)

describe('CargaFallida', () => {
  it('dice qué no se pudo cargar, que no es que no haya nada y el detalle técnico', () => {
    render(<CargaFallida que="tus alumnos" detalle="500 · Internal" onReintentar={() => {}} />)
    expect(screen.getByText('No pudimos cargar tus alumnos.')).toBeTruthy()
    expect(screen.getByText(CARGA_FALLIDA.detalle)).toBeTruthy()
    expect(screen.getByText('500 · Internal')).toBeTruthy()
  })

  it('EQB9.4 · sin detalle técnico, un solo mensaje: título, «Tus datos están a salvo…» y Reintentar', () => {
    render(<CargaFallida que="tus materias" onReintentar={() => {}} />)
    expect(screen.getByText('No pudimos cargar tus materias.')).toBeTruthy()
    expect(screen.getByText('Tus datos están a salvo. Probá de nuevo en unos instantes.')).toBeTruthy()
    expect(screen.queryByText(CARGA_FALLIDA.detalle)).toBeNull()
  })

  it('EQJ3 · es el título de la pantalla solo si la ocupa entera', () => {
    const { rerender } = render(<CargaFallida que="la ficha" onReintentar={() => {}} />)
    expect(screen.queryByRole('heading')).toBeNull()
    rerender(<CargaFallida titular que="la ficha" onReintentar={() => {}} />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('No pudimos cargar la ficha.')
  })

  it('el botón «Reintentar» es type="button", de 44 px, y vuelve a pedir', () => {
    const onReintentar = vi.fn()
    render(<CargaFallida que="x" detalle="d" onReintentar={onReintentar} />)
    const boton = screen.getByRole('button', { name: 'Reintentar' })
    expect(boton.getAttribute('type')).toBe('button')
    expect(boton.className).toMatch(/\bmin-h-11\b/)
    fireEvent.click(boton)
    expect(onReintentar).toHaveBeenCalledTimes(1)
  })

  it('los textos salen de lib/textos.ts, no del componente', () => {
    const fuente = readFileSync(join(__dirname, 'carga-fallida.tsx'), 'utf8')
    expect(fuente).not.toMatch(/No pudimos|No es que no haya|['>]Reintentar['<]/)
  })

  it('los colores y tamaños salen de los tokens del sistema, no de los roles de shadcn ni de valores sueltos', () => {
    const fuente = readFileSync(join(__dirname, 'carga-fallida.tsx'), 'utf8')
    expect(fuente).not.toMatch(/text-(destructive|primary|foreground|muted-foreground)|text-\[\d|font-mono|\bw-\d|\bh-\d/)
  })
  it('EQB12.3 · compacta: sin el aire de pantalla entera (para diálogos y tarjetas)', () => {
    const { container, rerender } = render(<CargaFallida que="x" onReintentar={() => {}} />)
    expect((container.firstChild as HTMLElement).className).toContain('py-12')
    rerender(<CargaFallida compacta que="x" onReintentar={() => {}} />)
    const raiz = container.firstChild as HTMLElement
    expect(raiz.className).toContain('py-4')
    expect(raiz.className).not.toContain('py-12')
  })
})

describe('L44 · C570: el texto del bloque de error', () => {
  it('habla en criollo y el detalle técnico sigue a la vista', () => {
    render(<CargaFallida que="tus alumnos" detalle="500 · Internal" onReintentar={() => {}} />)
    expect(screen.getByText('No es que esté vacío: algo falló al cargar. Probá de nuevo en un rato; si sigue igual, avisanos.')).toBeTruthy()
    expect(screen.getByText('500 · Internal')).toBeTruthy()
  })
})
