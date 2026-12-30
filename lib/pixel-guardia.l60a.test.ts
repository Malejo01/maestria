import { describe, expect, it } from 'vitest'
import { linkParaEmpezar } from '@/lib/profes'
import { pixelPermitido } from '@/lib/pixel-guardia'

const enIngreso = (query: string) => pixelPermitido({ pagina: 'sign-in', sesion: 'ninguna', params: new URLSearchParams(query) })

describe('L60-1 (C16) · el ingreso de un alumno no lleva píxel, aunque la URL diga que viene de un anuncio', () => {
  it.each(['%2Faula%2FABC234', '%2Fi%2Fies%2Fanalisis', '%2Fpreparar%2Fies', '%2Fautodidacta', '%2Fpracticar', 'https%3A%2F%2Fotro.test%2Fteacher', '%2Fteachers'])('con callbackUrl=%s', (vuelta) => {
    expect(enIngreso(`origen=meta&callbackUrl=${vuelta}`)).toBe(false)
  })

  it('con rol=alumno', () => {
    expect(enIngreso('origen=profes&rol=alumno')).toBe(false)
    expect(enIngreso('utm_source=instagram&rol=Alumno')).toBe(false)
  })

  it('el link de /profes y el del anuncio siguen cargándolo', () => {
    expect(enIngreso(linkParaEmpezar(null).split('?')[1])).toBe(true)
    expect(enIngreso(linkParaEmpezar(new URLSearchParams('origen=meta&utm_content=a1-x')).split('?')[1])).toBe(true)
    expect(enIngreso('origen=profes')).toBe(true)
  })
})
