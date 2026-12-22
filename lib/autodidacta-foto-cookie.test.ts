import { describe, expect, it } from 'vitest'
import { borrarFotoDeCookie, borrarFotosDeCookie, escribirFotoEnCookie, fotoDeCookie, nombreDeCookieDeFoto, type FotoGuardada } from './autodidacta-progreso'

/** P3-18 · La copia compacta de la foto, para que el servidor dibuje «Qué cambió» en el primer HTML. */
const foto: FotoGuardada = { niveles: { Fracciones: 'flojo', 'Números; y = enteros': 'bien', Decimales: 'sin_datos' }, resultados: 3 }
const escrita = (f: FotoGuardada) => {
  const doc = { cookie: '' }
  escribirFotoEnCookie(doc, 57, f)
  return doc.cookie
}
const valor = (cookie: string) => cookie.split(';')[0].split('=')[1]

describe('P3-18 · la foto en una cookie', () => {
  it('va y vuelve', () => {
    const cookie = escrita(foto)
    expect(cookie.startsWith(`${nombreDeCookieDeFoto(57)}=`)).toBe(true)
    expect(cookie).toContain('Path=/;')
    expect(cookie).not.toContain('Secure')
    expect(cookie).toContain('SameSite=Lax')
    expect(valor(cookie)).toMatch(/^[0-9a-z.]+$/)
    expect(fotoDeCookie(valor(cookie), foto.niveles)).toEqual({ niveles: foto.niveles, resultados: 3 })
  })

  it('entra cómoda con un programa largo', () => {
    const niveles = Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`Un tema con un nombre bastante largo ${i}`, 'regular' as const]))
    expect(escrita({ niveles, resultados: 40 }).length).toBeLessThan(500)
  })

  it('si los temas cambiaron o el valor no sirve, no hay foto', () => {
    const v = valor(escrita(foto))
    expect(fotoDeCookie(v, { Fracciones: 'bien' })).toBeNull()
    expect(fotoDeCookie(v, { Otro: 'bien', Fracciones: 'bien', Decimales: 'bien' })).toBeNull()
    for (const malo of [undefined, '', 'x', '3.abc.999', '-1.a.012', v.slice(0, -1)]) expect(fotoDeCookie(malo, foto.niveles)).toBeNull()
  })

  it('se borra con la misma ruta', () => {
    const doc = { cookie: '' }
    borrarFotoDeCookie(doc, 57)
    expect(doc.cookie).toBe(`${nombreDeCookieDeFoto(57)}=; Path=/; Max-Age=0; SameSite=Lax`)
  })

  it('con https va con Secure', () => {
    const doc = { cookie: '', location: { protocol: 'https:' } }
    escribirFotoEnCookie(doc, 57, foto)
    expect(doc.cookie).toMatch(/; Secure$/)
  })

  it('cerrar sesión: borra las de todas las materias y ninguna otra cookie', () => {
    const escritas: string[] = []
    const doc = {
      get cookie() {
        return 'maestria_cookies=si; maestria_foto_57=1.a.0; otra=maestria_foto_9; maestria_foto_8=1.a.0'
      },
      set cookie(v: string) {
        escritas.push(v.split(';')[0])
      },
    }
    borrarFotosDeCookie(doc)
    expect(escritas).toEqual(['maestria_foto_57=', 'maestria_foto_8='])
    expect(() => borrarFotosDeCookie(null)).not.toThrow()
  })

  it('sin document no rompe', () => {
    expect(() => escribirFotoEnCookie(null, 57, foto)).not.toThrow()
    expect(() => borrarFotoDeCookie(null, 57)).not.toThrow()
  })
})
