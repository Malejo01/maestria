import { describe, expect, it } from 'vitest'
import { ADMIN, OPINIONES_ADMIN } from './textos'

describe('BR14b · el admin no usa el nombre del botón del alumno', () => {
  it('«Opiniones» habla de «los alumnos que se preparan por su cuenta», no de «Me preparo solo»', () => {
    expect(OPINIONES_ADMIN.detalle).toContain('los alumnos que se preparan por su cuenta')
    expect(ADMIN.tarjetas.opiniones).toContain('los alumnos que se preparan por su cuenta')
    for (const t of [OPINIONES_ADMIN.detalle, ADMIN.tarjetas.opiniones]) expect(t).not.toMatch(/Me preparo solo/)
  })
})
