import { describe, expect, it } from 'vitest'
import { ESTILO_DEL_AVISO } from './tipos'

describe('DD5 · el ícono de la sugerencia del curso', () => {
  it('es el de la sugerencia (Lightbulb), no el de repaso (RotateCcw)', () => {
    expect(ESTILO_DEL_AVISO.sugerenciaDelCurso.icono).toBe('sugerencia')
    expect(ESTILO_DEL_AVISO.repasoDelDia.icono).toBe('repaso')
  })
})
