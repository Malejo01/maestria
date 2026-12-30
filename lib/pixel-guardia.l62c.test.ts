/** C16 · Alumnos e invitados no cargan el píxel en ninguna página, venga la URL como venga. */
import { describe, expect, it } from 'vitest'
import { pixelPermitido, sesionParaPixel, type PaginaConPixel, type SesionParaPixel } from './pixel-guardia'

const PAGINAS: PaginaConPixel[] = ['profes', 'sign-in', 'precios', 'alumnos', 'institutos', 'cursos']
const SESIONES: SesionParaPixel[] = ['ninguna', 'alumno', 'invitado', 'docente']
const META = 'utm_source=instagram&utm_medium=paid&utm_campaign=AD-x&utm_content=a1'
const URLS = ['', META, `origen=meta&ref=AD-x&${META}`, `origen=profes&${META}`, `para=profes&${META}`, `origen=profes&para=profes&rol=docente&callbackUrl=%2Fteacher&${META}`]
const permitido = (pagina: PaginaConPixel, sesion: SesionParaPixel, url: string) => pixelPermitido({ pagina, sesion, params: new URLSearchParams(url) })

describe('C16 · la función que decide', () => {
  it.each(['alumno', 'invitado'] as const)('con sesión de %s: nunca, en ninguna página ni con ninguna URL', (sesion) => {
    for (const pagina of PAGINAS) for (const url of URLS) expect(permitido(pagina, sesion, url), `${pagina}?${url}`).toBe(false)
  })

  it.each(['alumnos', 'institutos', 'cursos'] as const)('/%s: nunca, para nadie', (pagina) => {
    for (const sesion of SESIONES) for (const url of URLS) expect(permitido(pagina, sesion, url), `${sesion} ?${url}`).toBe(false)
  })

  it('el ingreso de alumno sin sesión, con las UTM de Meta: nunca', () => {
    for (const url of URLS) expect(permitido('sign-in', 'ninguna', `${url}&rol=alumno`.replace('rol=docente&', '')), url).toBe(false)
  })

  it('/profes con las UTM de Meta y sin sesión: sí', () => {
    expect(permitido('profes', 'ninguna', META)).toBe(true)
  })

  it('cualquier cuenta que no sea claramente de docente cuenta como alumno', () => {
    for (const role of ['ALUMNO', 'docente', '', null, undefined]) expect(sesionParaPixel({ role }), String(role)).toBe('alumno')
    expect(sesionParaPixel({ isGuest: true, role: 'DOCENTE' })).toBe('invitado')
  })
})
