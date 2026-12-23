/** EQB36.1 · El seed no se queda callado cuando lo invocan y no siembra. */
import { describe, expect, it, vi } from 'vitest'
import { arranqueDelSeed } from '../scripts/seed-staging-eqb'

const RUTA = 'C:\\repo\\scripts\\seed-staging-eqb'

describe('EQB36.1 · arranqueDelSeed', () => {
  it('con el nombre exacto y sin VITEST, siembra', () => {
    expect(arranqueDelSeed(`${RUTA}.ts`, undefined)).toEqual({ sembrar: true })
  })

  it.each([RUTA, `${RUTA}.js`])('invocado como %s avisa que no sembró', (argv1) => {
    expect(arranqueDelSeed(argv1, undefined)).toMatchObject({ sembrar: false, aviso: expect.stringContaining('seed-staging-eqb.ts') })
  })

  it('con VITEST en el entorno avisa', () => {
    expect(arranqueDelSeed(`${RUTA}.ts`, 'true')).toMatchObject({ sembrar: false, aviso: expect.stringContaining('VITEST') })
  })

  it.each(['/repo/node_modules/vitest/vitest.mjs', '/repo/tests/seed-staging-eqb.test.ts', undefined])('importado (argv[1] = %s): ni siembra ni avisa', (argv1) => {
    expect(arranqueDelSeed(argv1, 'true')).toEqual({ sembrar: false })
  })

  it('importarlo no imprime nada', async () => {
    const error = vi.spyOn(console, 'error')
    vi.resetModules()
    await import('../scripts/seed-staging-eqb')
    expect(error).not.toHaveBeenCalled()
    error.mockRestore()
  })
})
