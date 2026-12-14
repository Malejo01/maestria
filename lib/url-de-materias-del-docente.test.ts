import { describe, expect, it } from 'vitest'
import { urlDeMateriasDelDocente } from './url-de-materias-del-docente'

describe('BM2l · urlDeMateriasDelDocente', () => {
  it('sin filtros es siempre la misma URL (la del panel y la del caparazón se juntan)', () => {
    expect(urlDeMateriasDelDocente()).toBe(urlDeMateriasDelDocente({ name: '', level: '' }))
  })
  it('con filtros arma la query', () => {
    expect(urlDeMateriasDelDocente({ name: 'Física', level: 'Secundario' })).toBe('/api/teacher/programs?name=F%C3%ADsica&level=Secundario')
  })
})
