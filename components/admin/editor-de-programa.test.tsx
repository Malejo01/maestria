// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render } from '@testing-library/react'

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn(), replace: vi.fn(), push: vi.fn() }) }))
vi.mock('@/lib/auth-session', () => ({ getAdminViewer: async () => ({ email: 'admin@ejemplo.test', displayName: 'Admin' }) }))
vi.mock('@/lib/programas-compartidos-server', () => ({
  listarProgramas: async () => [
    { id: 1, slug: null, nombre: 'Un nombre de materia bastante largo para ver cómo se acomoda en el celular', carrera: 'Una carrera ficticia con nombre largo', anio: 2, nivel: 'Superior', estado: 'borrador', unidades: 4, temas: 20, creadoEl: '2026-12-11T10:00:00.000Z', actualizadoEl: '2026-12-11T10:00:00.000Z', publicadoEl: null },
  ],
}))

import { EditorDePrograma } from './editor-de-programa'
import ProgramasAdminPage from '@/app/admin/programas/page'

afterEach(cleanup)

const PROGRAMA = {
  id: 1,
  slug: 'abcdefg',
  estado: 'publicado' as const,
  nombre: 'Materia ficticia',
  carrera: 'Carrera ficticia',
  anio: 2,
  nivel: 'Superior',
  archivoNombre: 'programa-ficticio.pdf',
  version: '2026-12-11 10:00:00.123456+00',
  temario: [
    { id: 'u-1', name: 'Unidad uno con un nombre larguísimo para que ocupe varias líneas en una pantalla de 320', topics: [{ id: 'u-1-t-1', name: 'Un tema con un nombre larguísimo que en el celular no entra en una sola línea' }, { id: 'u-1-t-2', name: 'Otro' }] },
    { id: 'u-2', name: 'Unidad dos', topics: [{ id: 'u-2-t-1', name: 'Tema' }] },
  ],
}

/**
 * Clases que valen por debajo de `sm` (sin prefijo de breakpoint) y fuerzan un ancho: a 320 px desbordan.
 * `w-full`, `w-auto`, `min-w-0`, `max-w-full` y los `size-*` de los íconos están bien.
 */
function anchosFijosSinPrefijo(raiz: HTMLElement): string[] {
  const malos: string[] = []
  for (const el of Array.from(raiz.querySelectorAll('*'))) {
    if (el instanceof SVGElement) continue
    for (const clase of (el.getAttribute('class') ?? '').split(/\s+/).filter(Boolean)) {
      if (clase.includes(':')) continue // sm:, md:, hover:, disabled:…
      if (/^(w|min-w|basis)-(\d|\[|px$|screen)/.test(clase) && clase !== 'min-w-0') malos.push(`${el.tagName.toLowerCase()}.${clase}`)
      if (/^w-\d/.test(clase) && !/^w-(full|auto)$/.test(clase)) malos.push(`${el.tagName.toLowerCase()}.${clase}`)
    }
  }
  return malos
}

describe('BR1e · el editor y la lista a menos de sm: nada fuerza un ancho fijo', () => {
  it('el editor', () => {
    const { container } = render(<EditorDePrograma programa={PROGRAMA} base="https://ejemplo.test" />)
    expect(anchosFijosSinPrefijo(container)).toEqual([])
  })

  it('los campos de unidad y de tema ocupan toda la fila en celular (los botones pasan abajo)', () => {
    const { container } = render(<EditorDePrograma programa={PROGRAMA} base="https://ejemplo.test" />)
    const campos = Array.from(container.querySelectorAll<HTMLInputElement>('[data-unidad] input'))
    expect(campos.length).toBe(5) // 2 unidades + 3 temas
    for (const campo of campos) {
      expect(campo.className).toContain('flex-[1_1_100%]')
      expect(campo.className).toContain('sm:flex-[1_1_0%]')
      expect(campo.className).toContain('min-w-0')
    }
    // La fila puede envolver: sin eso los botones no bajan.
    for (const campo of campos) expect(campo.parentElement?.className).toContain('flex-wrap')
  })

  it('cada botón de acción mide al menos 44 px (size-11 o min-h-11)', () => {
    const { container } = render(<EditorDePrograma programa={PROGRAMA} base="https://ejemplo.test" />)
    for (const boton of Array.from(container.querySelectorAll('button'))) {
      expect(/(^|\s)(size-11|min-h-11)(\s|$)/.test(boton.className), boton.getAttribute('aria-label') ?? boton.textContent ?? '').toBe(true)
    }
  })

  it('la lista de programas', async () => {
    const { container } = render(await ProgramasAdminPage())
    expect(container.querySelector('[data-programa]')).not.toBeNull()
    expect(anchosFijosSinPrefijo(container)).toEqual([])
  })
})
