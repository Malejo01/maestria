import { beforeEach, describe, expect, it, vi } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const sqlMock = vi.fn()
vi.mock('@/lib/db', () => ({ sql: (...args: unknown[]) => sqlMock(...args) }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))
const cerrarCursos = vi.fn()
vi.mock('@/lib/cursos-institucion-server', () => ({ cerrarCursosDeLosProgramas: (...a: unknown[]) => cerrarCursos(...a) }))

import {
  asignarProgramas,
  datosDeInstitucionValidos,
  materiaDelUsuarioEsDeUnInstitutoActivo,
  leerPortal,
  materiasDelViewerEnElPortal,
  olvidarLa074,
  pedidasYaPublicadas,
  portalDeLaMateria,
  portalDelPrograma,
  portalDisponible,
  programaDelPortal,
} from '@/lib/portal-institucion-server'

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

  it('BZ2 · lo que desasigna o cambia de instituto cierra los cursos que ya no cumplen (y si eso falla, la asignación ya está hecha)', async () => {
    cerrarCursos.mockReset()
    sqlMock.mockResolvedValueOnce([{ id: 2, institucion_id: 4 }, { id: 9, institucion_id: null }])
    expect(await asignarProgramas(4, [2])).toBe(1)
    expect(cerrarCursos).toHaveBeenCalledWith([2, 9])
    cerrarCursos.mockRejectedValueOnce(new Error('boom'))
    sqlMock.mockResolvedValueOnce([{ id: 2, institucion_id: 4 }])
    expect(await asignarProgramas(4, [2])).toBe(1)
  })

  it('nada en el archivo lee alumnos ni usa SELECT *', () => {
    const fuente = readFileSync(join(process.cwd(), 'lib/portal-institucion-server.ts'), 'utf8')
    expect(fuente).not.toMatch(/SELECT \*/)
    expect(fuente).not.toMatch(/quiz_attempts|autodidacta_resultados|\bemail\b/)
  })
})

describe('BY5 · materiasDelViewerEnElPortal', () => {
  it('filtra por usuario y por instituto, con tope de 3, y devuelve id y nombre', async () => {
    sqlMock.mockResolvedValueOnce([{ id: 9, subject_name: 'Álgebra', unidades: 3, temas: 11 }])
    expect(await materiasDelViewerEnElPortal('u1', 4)).toEqual([{ id: 9, nombre: 'Álgebra', unidades: 3, temas: 11 }])
    const texto = textoDe(sqlMock.mock.calls[0])
    expect(texto).toContain('t.user_id = ')
    expect(texto).toContain('p.institucion_id = ')
    expect(texto).toContain('LIMIT')
    expect(texto).toContain('t.units')
    expect(sqlMock.mock.calls[0].slice(1)).toEqual(['u1', 4, 3])
  })
  it('sin la migración devuelve []', async () => {
    sqlMock.mockRejectedValueOnce({ code: '42703' })
    expect(await materiasDelViewerEnElPortal('u1', 4)).toEqual([])
  })
  it('otro error se propaga; datos inválidos no consultan', async () => {
    sqlMock.mockRejectedValueOnce(new Error('boom'))
    await expect(materiasDelViewerEnElPortal('u1', 4)).rejects.toThrow('boom')
    sqlMock.mockClear()
    expect(await materiasDelViewerEnElPortal('', 4)).toEqual([])
    expect(await materiasDelViewerEnElPortal('u1', 0)).toEqual([])
    expect(sqlMock).not.toHaveBeenCalled()
  })
})

describe('DB1 · pedidasYaPublicadas', () => {
  it('filtra por instituto, publicado y slug; compara el hash o el id; excluye lo que ya tiene; tope de 3', async () => {
    sqlMock.mockResolvedValueOnce([{ slug: 'algebra-2' }, { slug: 'fisica-1' }])
    expect(await pedidasYaPublicadas('guest_1', 4)).toEqual(['algebra-2', 'fisica-1'])
    const texto = textoDe(sqlMock.mock.calls[0])
    expect(texto).toContain('p.institucion_id = ')
    expect(texto).toContain("p.estado = 'publicado'")
    expect(texto).toContain('p.slug IS NOT NULL')
    expect(texto).toContain('md5(')
    expect(texto).toContain("->> 'invitadoHash'")
    expect(texto).toContain("->> 'invitadoId'")
    expect(texto).toMatch(/NOT EXISTS \(SELECT 1 FROM teacher_programs t WHERE t\.user_id = \? AND t\.programa_compartido_id = p\.id\)/)
    expect(texto).toContain('LIMIT')
    expect(texto).toContain('DESC')
    expect(sqlMock.mock.calls[0].slice(1)).toContain(3)
    expect(sqlMock.mock.calls[0].slice(1)).toContain('guest_1')
  })
  it('nunca nombra el contacto ni el nombre de la marca', async () => {
    sqlMock.mockResolvedValueOnce([])
    await pedidasYaPublicadas('guest_1', 4)
    const texto = textoDe(sqlMock.mock.calls[0])
    expect(texto).not.toContain("'email'")
    expect(texto).not.toContain("'nombre'")
  })
  it('sin la migración devuelve []; otro error se propaga; datos inválidos no consultan', async () => {
    sqlMock.mockRejectedValueOnce({ code: '42703' })
    expect(await pedidasYaPublicadas('guest_1', 4)).toEqual([])
    sqlMock.mockRejectedValueOnce(new Error('boom'))
    await expect(pedidasYaPublicadas('guest_1', 4)).rejects.toThrow('boom')
    sqlMock.mockClear()
    expect(await pedidasYaPublicadas('', 4)).toEqual([])
    expect(await pedidasYaPublicadas('guest_1', 0)).toEqual([])
    expect(sqlMock).not.toHaveBeenCalled()
  })
})

describe('COM4a · institutoDeLaMateria', () => {
  it('con un id inválido no consulta, y sin la 074 es null', async () => {
    const { institutoDeLaMateria } = await import('@/lib/portal-institucion-server')
    expect(await institutoDeLaMateria(0)).toBeNull()
    expect(await institutoDeLaMateria(1.5)).toBeNull()
    expect(sqlMock).not.toHaveBeenCalled()
    sqlMock.mockResolvedValueOnce([])
    expect(await institutoDeLaMateria(7)).toBeNull()
  })

  it('con la 074 devuelve el instituto, sin pedir la llave global del portal; una columna que falta (42703) es null', async () => {
    const { institutoDeLaMateria } = await import('@/lib/portal-institucion-server')
    sqlMock.mockResolvedValueOnce([{ hay: 1 }]).mockResolvedValueOnce([{ id: 3, slug: 'instituto-demo', nombre: 'Instituto Demo' }])
    expect(await institutoDeLaMateria(7)).toEqual({ id: 3, slug: 'instituto-demo', nombre: 'Instituto Demo' })
    sqlMock.mockRejectedValueOnce(Object.assign(new Error('column "portal_activo" does not exist'), { code: '42703' }))
    expect(await institutoDeLaMateria(8)).toBeNull()
  })
})

describe('COM3 · materiaDelUsuarioEsDeUnInstitutoActivo', () => {
  it('true si la materia es de ESE usuario y su programa es de un instituto con el portal activo (filtra por user_id y personal)', async () => {
    sqlMock.mockResolvedValueOnce([{ id: 4 }])
    expect(await materiaDelUsuarioEsDeUnInstitutoActivo('u1', 57)).toBe(true)
    const q = textoDe(sqlMock.mock.calls[0])
    expect(q).toMatch(/t\.user_id = \?/)
    expect(q).toMatch(/t\.personal = TRUE/)
    expect(q).toMatch(/portal_activo = TRUE/)
    expect(sqlMock.mock.calls[0].slice(1)).toEqual([57, 'u1'])
  })

  it('false si no hay fila (materia propia, de otro usuario, o instituto sin portal activo)', async () => {
    sqlMock.mockResolvedValueOnce([])
    expect(await materiaDelUsuarioEsDeUnInstitutoActivo('u1', 57)).toBe(false)
  })

  it('no depende de la variable global del portal (el descuento no mira esa llave)', async () => {
    delete process.env.MAESTRIA_PORTAL_INSTITUCION
    sqlMock.mockResolvedValueOnce([{ id: 4 }])
    expect(await materiaDelUsuarioEsDeUnInstitutoActivo('u1', 57)).toBe(true)
  })

  it('un id inválido o sin usuario no consulta', async () => {
    expect(await materiaDelUsuarioEsDeUnInstitutoActivo('', 57)).toBe(false)
    expect(await materiaDelUsuarioEsDeUnInstitutoActivo('u1', 0)).toBe(false)
    expect(await materiaDelUsuarioEsDeUnInstitutoActivo('u1', 1.5)).toBe(false)
    expect(sqlMock).not.toHaveBeenCalled()
  })

  it('sin la 074 (tabla o columna que falta) es false y no lanza', async () => {
    sqlMock.mockRejectedValueOnce(Object.assign(new Error('x'), { code: '42703' }))
    expect(await materiaDelUsuarioEsDeUnInstitutoActivo('u1', 57)).toBe(false)
  })

  it('un error de la base que no es de migración se relanza', async () => {
    sqlMock.mockRejectedValueOnce(new Error('timeout'))
    await expect(materiaDelUsuarioEsDeUnInstitutoActivo('u1', 57)).rejects.toThrow('timeout')
  })
})

describe('L19-d · en qué portal está un programa (admin)', () => {
  it('sin la 074 es null y no hace el JOIN', async () => {
    sqlMock.mockResolvedValueOnce([])
    expect(await portalDelPrograma(7)).toBeNull()
    expect(sqlMock).toHaveBeenCalledTimes(1)
  })

  it('con un 42703 en el JOIN es null en vez de lanzar', async () => {
    sqlMock.mockResolvedValueOnce([{ hay: 1 }]).mockRejectedValueOnce(Object.assign(new Error('x'), { code: '42703' }))
    expect(await portalDelPrograma(7)).toBeNull()
  })

  it('otro error se propaga', async () => {
    sqlMock.mockResolvedValueOnce([{ hay: 1 }]).mockRejectedValueOnce(new Error('se cayó la base'))
    await expect(portalDelPrograma(7)).rejects.toThrow('se cayó la base')
  })

  it('filtra por el id del programa y no necesita la variable global', async () => {
    sqlMock.mockResolvedValueOnce([{ hay: 1 }]).mockResolvedValueOnce([{ institucion_id: 4, nombre: 'Instituto Demo', portal_activo: true }])
    expect(await portalDelPrograma(7)).toEqual({ instituto: { id: 4, nombre: 'Instituto Demo', portalActivo: true } })
    expect(textoDe(sqlMock.mock.calls[1])).toContain('JOIN instituciones')
    expect(textoDe(sqlMock.mock.calls[1])).toContain('WHERE p.id = ?')
    expect(sqlMock.mock.calls[1][1]).toBe(7)
  })

  it('un programa sin instituto se distingue de no haber podido leer', async () => {
    sqlMock.mockResolvedValueOnce([{ hay: 1 }]).mockResolvedValueOnce([{ institucion_id: null, nombre: null, portal_activo: null }])
    expect(await portalDelPrograma(7)).toEqual({ instituto: null })
  })

  it('un programa que no existe o un id inválido es null', async () => {
    expect(await portalDelPrograma(0)).toBeNull()
    expect(sqlMock).not.toHaveBeenCalled()
    sqlMock.mockResolvedValueOnce([{ hay: 1 }]).mockResolvedValueOnce([])
    expect(await portalDelPrograma(99)).toBeNull()
  })
})
