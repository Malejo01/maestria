import { describe, expect, it } from 'vitest'
import { COMPARTIR_TAREA, detalleSinAlumnosAlMandar } from './textos'

describe('EQB27.3 · mandar a un curso sin alumnos', () => {
  it('en curso habla del curso', () => {
    expect(detalleSinAlumnosAlMandar('curso')).toBe('Este curso todavía no tiene alumnos. Te damos un link para que entren con su nombre.')
  })
  it('particular y sin modalidad, como hoy', () => {
    expect(detalleSinAlumnosAlMandar('particular')).toBe(COMPARTIR_TAREA.mandar.detalleSinAlumnos)
    expect(detalleSinAlumnosAlMandar(null)).toBe(COMPARTIR_TAREA.mandar.detalleSinAlumnos)
  })
})
