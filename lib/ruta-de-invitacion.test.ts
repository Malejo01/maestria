import { describe, expect, it } from 'vitest'
import { esLinkDeInvitacionDeInstituto } from './ruta-de-invitacion'

describe('CW2 · esLinkDeInvitacionDeInstituto', () => {
  it('acepta sólo /teacher/institucion/unirse/<token>', () => {
    expect(esLinkDeInvitacionDeInstituto('/teacher/institucion/unirse/abc_DEF-123')).toBe(true)
    expect(esLinkDeInvitacionDeInstituto('/teacher/institucion/unirse/abc/')).toBe(true)
  })
  it('no abre ninguna otra ruta', () => {
    for (const r of [
      '/teacher',
      '/teacher/institucion',
      '/teacher/institucion/unirse',
      '/teacher/institucion/unirse/',
      '/teacher/institucion/unirse/abc/extra',
      '/teacher/institucion/cursos',
      '/teacher/institucion/unirse/../cursos',
      '/teacher/institucion/unirse/%2e%2e/cursos',
      '/api/teacher/institucion/unirse',
      '/teacher/grupos/unirse/abc',
      '/',
    ]) expect(esLinkDeInvitacionDeInstituto(r), r).toBe(false)
  })
})
