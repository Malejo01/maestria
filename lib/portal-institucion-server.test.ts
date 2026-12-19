import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const sqlMock = vi.fn()
vi.mock('@/lib/db', () => ({ sql: (...args: unknown[]) => sqlMock(...args) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

const {
  asignarProgramas,
  datosDeInstitucionValidos,
  leerPortal,
  olvidarLa074,
  portalDeLaMateria,
  portalDisponible,
  programaDelPortal,
} = await import('@/lib/portal-institucion-server')

const textoDe = (call: unknown[]) => (call[0] as TemplateStringsArray).join('?')

beforeEach(() => {
  sqlMock.mockReset()
  olvidarLa074()
  delete process.env.MAESTRIA_PORTAL_INSTITUCION
})

describe('BV1 · portal del instituto (base)', () => {
  it('sin la variable global no consulta nada y todo es null', async () => {
    expect(await portalDisponible()).toBe(false)
    expect(await leerPortal('instituto-demo')).toBeNull()
    expect(await portalDeLaMateria(7)).toBeNull()
    expect(sqlMock).not.toHaveBeenCalled()
  })

  it('con la variable pero sin la 074 es null', async () => {
    process.env.MAESTRIA_PORTAL_INSTITUCION = '1'
    sqlMock.mockResolvedValueOnce([])
    expect(await leerPortal('instituto-demo')).toBeNull()
    expect(sqlMock).toHaveBeenCalledTimes(1)
  })

  it('un slug inválido no consulta', async () => {
    process.env.MAESTRIA_PORTAL_INSTITUCION = '1'
    expect(await leerPortal('../x')).toBeNull()
    expect(sqlMock).not.toHaveBeenCalled()
  })

  it('lee el instituto con portal_activo y agrupa sus programas publicados', async () => {
    process.env.MAESTRIA_PORTAL_INSTITUCION = '1'
    sqlMock
      .mockResolvedValueOnce([{ hay: 1 }])
      .mockResolvedValueOnce([{ id: 4, slug: 'instituto-demo', nombre: 'Instituto Demo', descripcion: 'Ficticio', carreras: ['Carrera B'] }])
      .mockResolvedValueOnce([
        { slug: 'progaaa', nombre: 'Matemática I', carrera: 'Carrera A', anio: 1, unidades: 3, temas: 10 },
        { slug: 'progbbb', nombre: 'Sociología', carrera: 'Carrera B', anio: 2, unidades: 2, temas: 6 },
      ])
    const portal = await leerPortal('instituto-demo')
    expect(portal?.nombre).toBe('Instituto Demo')
    expect(portal?.materias).toBe(2)
    expect(portal?.carreras.map((c) => c.nombre)).toEqual(['Carrera B', 'Carrera A'])
    expect(textoDe(sqlMock.mock.calls[1])).toContain('portal_activo = TRUE')
    expect(textoDe(sqlMock.mock.calls[2])).toContain("estado = 'publicado'")
    expect(textoDe(sqlMock.mock.calls[2])).toContain('institucion_id = ')
  })

  it('un instituto apagado o inexistente es null', async () => {
    process.env.MAESTRIA_PORTAL_INSTITUCION = '1'
    sqlMock.mockResolvedValueOnce([{ hay: 1 }]).mockResolvedValueOnce([])
    expect(await leerPortal('instituto-demo')).toBeNull()
  })

  it('programaDelPortal exige el programa asignado a ESE instituto', async () => {
    process.env.MAESTRIA_PORTAL_INSTITUCION = '1'
    sqlMock
      .mockResolvedValueOnce([{ hay: 1 }])
      .mockResolvedValueOnce([{ id: 4, slug: 'instituto-demo', nombre: 'Instituto Demo', descripcion: '', carreras: [] }])
      .mockResolvedValueOnce([])
    expect(await programaDelPortal('instituto-demo', 'progotro')).toBeNull()
    expect(textoDe(sqlMock.mock.calls[2])).toContain('institucion_id = ')
  })

  it('portalDeLaMateria devuelve null sin la 074 (42703) en vez de lanzar', async () => {
    process.env.MAESTRIA_PORTAL_INSTITUCION = '1'
    sqlMock.mockResolvedValueOnce([{ hay: 1 }]).mockRejectedValueOnce(Object.assign(new Error('x'), { code: '42703' }))
    expect(await portalDeLaMateria(9)).toBeNull()
  })

  it('portalDeLaMateria con un id inválido no consulta', async () => {
    process.env.MAESTRIA_PORTAL_INSTITUCION = '1'
    expect(await portalDeLaMateria(0)).toBeNull()
    expect(await portalDeLaMateria(1.5)).toBeNull()
    expect(sqlMock).not.toHaveBeenCalled()
  })

  it('valida los datos del formulario del admin', () => {
    expect(datosDeInstitucionValidos({ nombre: ' Instituto  Demo ', slug: 'instituto-demo', descripcion: ' Hola ', carreras: ['A', 'a', 'B'] })).toEqual({
      nombre: 'Instituto Demo',
      slug: 'instituto-demo',
      descripcion: 'Hola',
      carreras: ['A', 'B'],
    })
    expect(datosDeInstitucionValidos({ nombre: '', slug: 'instituto-demo' })).toBeNull()
    expect(datosDeInstitucionValidos({ nombre: 'X', slug: 'Mal Slug' })).toBeNull()
    expect(datosDeInstitucionValidos(null)).toBeNull()
  })

  it('asignar desasigna lo que no viene y filtra ids basura', async () => {
    sqlMock.mockResolvedValueOnce([{ id: 2, institucion_id: 4 }, { id: 3, institucion_id: 4 }, { id: 9, institucion_id: null }])
    expect(await asignarProgramas(4, [2, 3, 3, -1, 1.5, 9_999_999_999])).toBe(2)
    expect(sqlMock).toHaveBeenCalledTimes(1)
    expect(sqlMock.mock.calls[0][1]).toEqual([2, 3])
  })

  it('nada en el archivo lee alumnos ni usa SELECT *', () => {
    const fuente = readFileSync(join(process.cwd(), 'lib/portal-institucion-server.ts'), 'utf8')
    expect(fuente).not.toMatch(/SELECT \*/)
    expect(fuente).not.toMatch(/quiz_attempts|autodidacta_resultados|\bemail\b/)
  })
})
