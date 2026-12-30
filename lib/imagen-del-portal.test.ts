import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'

/** ux66 (L62) · La vista previa del link de `/i/<slug>` le habla al alumno. */
const m = vi.hoisted(() => ({ leerPortal: vi.fn() }))
vi.mock('@/lib/portal-institucion-server', () => ({ leerPortal: m.leerPortal }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { textosDeLaImagenDelPortal } from './imagen-del-portal'

// Con espacio duro entre «Sin» y «cuenta.»: la imagen no corta ahí.
const bajada = 'Preguntas del programa de tu materia, con explicación. Sin\u00a0cuenta.'
beforeEach(() => {
  m.leerPortal.mockReset()
})

describe('la imagen del portal', () => {
  it('con el instituto: «Practicá con {nombre}»', async () => {
    m.leerPortal.mockResolvedValue({ nombre: 'Instituto Demo' })
    expect(await textosDeLaImagenDelPortal('instituto-demo')).toEqual({ titular: 'Practicá con Instituto Demo', bajada })
    expect(m.leerPortal).toHaveBeenCalledWith('instituto-demo')
  })

  it('slug que no existe o lectura caída: el genérico', async () => {
    m.leerPortal.mockResolvedValue(null)
    expect(await textosDeLaImagenDelPortal('nada')).toEqual({ titular: 'Practicá con tu instituto', bajada })
    m.leerPortal.mockRejectedValue(new Error('caída'))
    expect((await textosDeLaImagenDelPortal('nada')).titular).toBe('Practicá con tu instituto')
  })

  it('las dos rutas de imagen usan estos textos', () => {
    for (const f of ['opengraph-image', 'twitter-image']) {
      const src = readFileSync(`app/(portal)/i/[slug]/${f}.tsx`, 'utf8')
      expect(src).toContain('textosDeLaImagenDelPortal')
      expect(src).toContain('width: 1200, height: 630')
    }
  })
})
