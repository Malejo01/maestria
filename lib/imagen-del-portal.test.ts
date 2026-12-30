import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'

/** ux66 (L62) · La vista previa del link de `/i/<slug>` le habla al alumno. */
const m = vi.hoisted(() => ({ nombreDelPortal: vi.fn() }))
vi.mock('@/lib/portal-institucion-server', () => ({ nombreDelPortal: m.nombreDelPortal }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { textosDeLaImagenDelPortal } from './imagen-del-portal'
import { PORTAL_VUELTA } from './textos'

// Con espacio duro entre «Sin» y «cuenta.»: la imagen no corta ahí.
const bajada = 'Preguntas del programa de tu materia, con explicación. Sin\u00a0cuenta.'
beforeEach(() => {
  m.nombreDelPortal.mockReset()
})

describe('la imagen del portal', () => {
  it('con el instituto: «Practicá con {nombre}»', async () => {
    m.nombreDelPortal.mockResolvedValue('Instituto Demo')
    expect(await textosDeLaImagenDelPortal('instituto-demo')).toEqual({ titular: 'Practicá con Instituto Demo', bajada })
    expect(m.nombreDelPortal).toHaveBeenCalledWith('instituto-demo')
  })

  it('slug que no existe o lectura caída: el genérico', async () => {
    m.nombreDelPortal.mockResolvedValue(null)
    expect(await textosDeLaImagenDelPortal('nada')).toEqual({ titular: 'Practicá con tu instituto', bajada })
    m.nombreDelPortal.mockRejectedValue(new Error('caída'))
    expect((await textosDeLaImagenDelPortal('nada')).titular).toBe('Practicá con tu instituto')
  })

  it('el link de un curso no promete «Sin cuenta»', async () => {
    m.nombreDelPortal.mockResolvedValue('Instituto Demo')
    const { bajada: delCurso } = await textosDeLaImagenDelPortal('instituto-demo', PORTAL_VUELTA.ogBajadaDelCurso)
    expect(delCurso).not.toMatch(/sin.cuenta/i)
    expect(delCurso).toContain('Google')
    const ruta = readFileSync('app/(portal)/i/[slug]/imagen-del-curso/route.tsx', 'utf8')
    expect(ruta).toContain('PORTAL_VUELTA.ogBajadaDelCurso')
    // Ni el token ni el nombre del curso entran en la imagen.
    expect(ruta).not.toMatch(/params.*token/)
  })

  it('las dos rutas de imagen usan estos textos', () => {
    for (const f of ['opengraph-image', 'twitter-image']) {
      const src = readFileSync(`app/(portal)/i/[slug]/${f}.tsx`, 'utf8')
      expect(src).toContain('textosDeLaImagenDelPortal')
      expect(src).toContain('width: 1200, height: 630')
    }
  })
})
