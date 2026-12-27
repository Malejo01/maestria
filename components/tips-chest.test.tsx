// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, waitFor } from '@testing-library/react'
import { TipsChest } from './tips-chest'
import type { StudentTip } from '@/lib/types'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { MI_PROGRESO } from '@/lib/textos'

afterEach(cleanup)

describe('LS32 · el tip se ve formateado, sin asteriscos', () => {
  it('la **negrita** es <strong> y la fórmula la dibuja KaTeX', async () => {
    const tip = { id: 1, subject: 'Matemática', topicId: 'p', topicName: 'Potencias', misconceptionType: 'Error de signo', tip: '**¿La acción ya pasó?** Probá con $x^2$.' } as StudentTip
    const { container } = render(<TipsChest tips={[tip]} />)
    expect(container.querySelector('strong')?.textContent).toBe('¿La acción ya pasó?')
    expect(container.textContent).not.toContain('**')
    await waitFor(() => expect(container.querySelector('.katex')).not.toBeNull())
  })

  it('LS32b · una fórmula dentro de la negrita: <strong> con la fórmula adentro y sin asteriscos', async () => {
    const tip = { id: 2, subject: 'Matemática', topicId: 'p', topicName: 'Potencias', misconceptionType: 'Error de signo', tip: 'Recordá: **vale $x^2$** siempre.' } as StudentTip
    const { container } = render(<TipsChest tips={[tip]} />)
    await waitFor(() => expect(container.querySelector('strong .katex')).not.toBeNull())
    expect(container.querySelector('strong')?.textContent).toContain('vale')
    expect(container.textContent).not.toContain('**')
  })
})

describe('LS93 · «Mis tips» dentro del sistema de diseño', () => {
  const tip: StudentTip = { id: 7, subject: 'Matemática', topicId: 'p', topicName: 'Fracciones', misconceptionType: 'Suma de denominadores', tip: 'Sumá **numeradores** con el mismo denominador.' } as StudentTip

  it('los textos de la tarjeta salen de lib/textos.ts', () => {
    const { container } = render(<TipsChest tips={[tip]} />)
    expect(container.textContent).toContain(MI_PROGRESO.tips.tocarParaVer)
    expect(container.textContent).toContain(MI_PROGRESO.tips.tocarParaVolver)
    const fuente = readFileSync(join(__dirname, 'tips-chest.tsx'), 'utf8')
    expect(fuente).not.toMatch(/Tocá para|'General'/)
  })

  it('sin materia, la tarjeta dice «General» (del archivo de textos)', () => {
    const { container } = render(<TipsChest tips={[{ ...tip, subject: '' }]} />)
    expect(container.textContent).toContain(MI_PROGRESO.tips.materiaGeneral)
  })

  it('con `limit`, el título del bloque es un h2 (va bajo el h1 de la página), no un h3', () => {
    const { container } = render(<TipsChest tips={[tip]} limit={3} />)
    expect(container.querySelector('h3')).toBeNull()
    expect(container.querySelector('h2')?.textContent).toBe(MI_PROGRESO.tips.resumenTitulo)
  })

  it('las clases son tokens del sistema: sin roles de shadcn ni tamaños sueltos', () => {
    const fuente = readFileSync(join(__dirname, 'tips-chest.tsx'), 'utf8')
    expect(fuente).not.toMatch(/text-(foreground|muted-foreground)|text-\[\d|text-(xs|sm|lg)\b|dark:text-flojo/)
  })
})

describe('LS339 · el nombre del tema en la tarjeta no es un título', () => {
  it('la tarjeta es un botón (sus hijos no son títulos para el lector) y no abre un h4 que salte de nivel', () => {
    const tip: StudentTip = { id: 9, subject: 'Matemática', topicId: 'p', topicName: 'Fracciones', misconceptionType: 'x', tip: 'Sumá numeradores.' } as StudentTip
    const { container } = render(<TipsChest tips={[tip]} />)
    expect(container.querySelector('h1, h2, h3, h4, h5, h6')).toBeNull()
    expect(container.textContent).toContain('Fracciones')
  })
})

describe('LS89 · «Todavía no tenés tips»', () => {
  it('es un h2: en /history va bajo el h1 de la página, sin saltear un nivel (heading-order)', () => {
    const { container } = render(<TipsChest tips={[]} />)
    expect(container.querySelector('h3')).toBeNull()
    expect(container.querySelector('h2')?.textContent).toBe('Todavía no tenés consejos')
  })
})
