import { describe, expect, it } from 'vitest'
import { pixelPermitido } from '@/lib/pixel-guardia'
import { linkParaPrepararse } from '@/lib/alumnos'

/** L61-2 (C16): /alumnos es para quien se prepara solo, que puede ser menor. Ni la página ni el ingreso que sigue cargan el píxel. */
const DE_ANUNCIO = 'origen=meta&utm_source=instagram&ref=AD-prueba'

describe('L61-2 · sin píxel en /alumnos', () => {
  it.each(['ninguna', 'docente', 'alumno', 'invitado'] as const)('sesión %s, aunque venga de un anuncio', (sesion) => {
    expect(pixelPermitido({ pagina: 'alumnos', sesion, params: new URLSearchParams(DE_ANUNCIO) })).toBe(false)
  })
  it('tampoco el ingreso al que lleva su botón', () => {
    const params = new URLSearchParams(linkParaPrepararse(new URLSearchParams(DE_ANUNCIO)).split('?')[1])
    expect(pixelPermitido({ pagina: 'sign-in', sesion: 'ninguna', params })).toBe(false)
  })
})
