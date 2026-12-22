// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { INFORME_IMPRESO } from '@/lib/textos'
import { InformeParaImprimir } from './informe-para-imprimir'

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => '/teacher/grupos/4/imprimir',
  useSearchParams: () => new URLSearchParams(),
}))
vi.mock('./use-informe-del-grupo', () => ({
  useInformeDelGrupo: () => ({
    informe: { students: [], topics: [], assignments: [], summary: { studentCount: 0, groupAverage: null, tareasEntregadas: 0 } },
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
