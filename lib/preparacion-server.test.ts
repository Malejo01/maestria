import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, llamadas, estado, valoresDe } = vi.hoisted(() => {
  const llamadas: string[] = []
  const valoresDe: unknown[][] = []
  const estado = { con051: false, falla: false, filas: [] as unknown[] }
  const sqlMock = vi.fn(async (strings: TemplateStringsArray, ...valores: unknown[]) => {
    const texto = strings.join('?')
    llamadas.push(texto)
    valoresDe.push(valores)
    if (texto.includes('UPDATE classroom_members m')) return estado.filas
    if (texto.includes('information_schema.columns')) {
      if (estado.falla) throw Object.assign(new Error('conexión caída'), { code: '08006' })
      return estado.con051 ? [{ x: 1 }] : []
    }
    return []
  })
  return { sqlMock, llamadas, estado, valoresDe }
})
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { guardarPreparacion, insertarInvitacion, mismoNombreEnElCurso, olvidarLa051, tieneLa051 } from './preparacion-server'

const consultasDeColumnas = () => llamadas.filter((l) => l.includes('information_schema.columns'))

beforeEach(() => {
  llamadas.length = 0
  valoresDe.length = 0
  estado.con051 = false
  estado.falla = false
  estado.filas = []
  olvidarLa051()
})

describe('tieneLa051 (AE1)', () => {
  it('sin la columna: false; con ella: true', async () => {
    expect(await tieneLa051()).toBe(false)
    estado.con051 = true
    expect(await tieneLa051()).toBe(true)
  })

  it('filtra por el esquema actual', async () => {
    await tieneLa051()
    expect(consultasDeColumnas()[0]).toContain('current_schema()')
  })

  it('recuerda solo el sí: un no se vuelve a preguntar', async () => {
    await tieneLa051()
    await tieneLa051()
    expect(consultasDeColumnas()).toHaveLength(2)
    estado.con051 = true
    await tieneLa051()
    await tieneLa051()
    expect(consultasDeColumnas()).toHaveLength(3)
  })

  it('si la consulta falla, el error se propaga (no devuelve false)', async () => {
    estado.falla = true
    await expect(tieneLa051()).rejects.toThrow('conexión caída')
  })

  it('un fallo no se cachea: la vez siguiente vuelve a preguntar y responde bien', async () => {
    estado.falla = true
    await expect(tieneLa051()).rejects.toThrow()
    estado.falla = false
    estado.con051 = true
    expect(await tieneLa051()).toBe(true)
  })
})

describe('guardarPreparacion (AE4) · por grupo', () => {
  const mesa = { tipo: 'mesa' as const, otro: '', fecha: '2026-12-12' }
  const update = () => llamadas.findIndex((l) => l.includes('UPDATE classroom_members m'))

  it('sin la 051: false y no escribe', async () => {
    estado.con051 = false
    expect(await guardarPreparacion('docente', 'ana', mesa, 9)).toBe(false)
    expect(update()).toBe(-1)
  })

  it('actualiza SOLO la membresía de ese grupo: filtra por docente, grupo, alumno y activo', async () => {
    estado.con051 = true
    estado.filas = [{ id: 1 }]
    expect(await guardarPreparacion('docente', 'ana', mesa, 9)).toBe(true)
    const i = update()
    expect(llamadas[i]).toContain('c.teacher_id =')
    expect(llamadas[i]).toContain('c.id =')
    expect(llamadas[i]).toContain("m.status = 'active'")
    // El grupo y el docente viajan como parámetros: dos grupos con fechas distintas no se pisan.
    expect(valoresDe[i]).toEqual(expect.arrayContaining(['docente', 9, 'ana', 'mesa', '2026-12-12']))
  })

  it('dos grupos con fechas distintas: cada guardado lleva su propio classroomId y su fecha', async () => {
    estado.con051 = true
    estado.filas = [{ id: 1 }]
    await guardarPreparacion('docente', 'ana', mesa, 9)
    await guardarPreparacion('docente', 'ana', { tipo: 'ingreso', otro: '', fecha: '2027-02-01' }, 10)
    const updates = llamadas.map((l, i) => [l, i] as const).filter(([l]) => l.includes('UPDATE classroom_members m'))
    expect(updates).toHaveLength(2)
    expect(valoresDe[updates[0][1]]).toEqual(expect.arrayContaining([9, '2026-12-12']))
    expect(valoresDe[updates[0][1]]).not.toContain(10)
    expect(valoresDe[updates[1][1]]).toEqual(expect.arrayContaining([10, '2027-02-01']))
    expect(valoresDe[updates[1][1]]).not.toContain(9)
  })

  it('grupo ajeno o alumno que no está en él (ninguna fila): false', async () => {
    estado.con051 = true
    estado.filas = []
    expect(await guardarPreparacion('docente', 'ana', mesa, 77)).toBe(false)
  })

  it('«otro» guarda su texto; cualquier otro tipo guarda null en preparacion_otro', async () => {
    estado.con051 = true
    estado.filas = [{ id: 1 }]
    await guardarPreparacion('docente', 'ana', { tipo: 'otro', otro: 'Recuperatorio', fecha: null }, 9)
    await guardarPreparacion('docente', 'ana', { tipo: 'mesa', otro: 'sobra', fecha: null }, 9)
    const idx = llamadas.map((l, i) => [l, i] as const).filter(([l]) => l.includes('UPDATE classroom_members m')).map(([, i]) => i)
    expect(valoresDe[idx[0]]).toContain('Recuperatorio')
    expect(valoresDe[idx[1]]).not.toContain('sobra')
  })

  it('si falla la detección de la 051, el error sube', async () => {
    estado.falla = true
    await expect(guardarPreparacion('docente', 'ana', mesa, 9)).rejects.toThrow('conexión caída')
  })
})

describe('EQD5.1 (2) · el alta no duplica', () => {
  it('bajo un candado por curso, inserta solo si no apareció otra con ese nombre', async () => {
    const transaction = vi.fn(async (_consultas: unknown[]) => [[], [{ id: 8 }]])
    Object.assign(sqlMock, { transaction })
    expect(await insertarInvitacion(5, 'Juan Prueba', '', null, [3])).toBe(8)
    expect(transaction).toHaveBeenCalledTimes(1)
    const insercion = llamadas.findIndex((l) => l.includes('WHERE NOT EXISTS'))
    expect(valoresDe[insercion]).toContainEqual([3])
    // El candado va primero en la transacción (se arma después, así que se mira por lo que se le pasó).
    const enOrden = transaction.mock.calls[0][0]
    expect(enOrden).toHaveLength(2)
    expect(llamadas.some((l) => l.includes('pg_advisory_xact_lock'))).toBe(true)
  })

  it('dentro del candado compara como JS: sin tildes, mayúsculas ni orden de las palabras', async () => {
    Object.assign(sqlMock, { transaction: vi.fn(async () => [[], [{ id: 8 }]]) })
    await insertarInvitacion(5, 'Juan Pérez', '', null, [])
    const insercion = llamadas.find((l) => l.includes('WHERE NOT EXISTS'))!
    expect(insercion).toContain('normalize(lower(nombre), NFD)')
    expect(insercion).toContain('ORDER BY palabra')
    expect(insercion).not.toContain('lower(btrim(nombre))')
  })

  it('si otra llegó antes, null', async () => {
    Object.assign(sqlMock, { transaction: vi.fn(async () => [[], []]) })
    expect(await insertarInvitacion(5, 'Juan Prueba', '', null, [])).toBeNull()
  })

  it('el mismo nombre se reconoce como en «Importar una lista»: sin tildes, mayúsculas ni orden', async () => {
    sqlMock.mockImplementationOnce(async () => [{ id: 3, nombre: 'PÉREZ juan' }, { id: 4, nombre: 'Ana' }])
    sqlMock.mockImplementationOnce(async () => [{ display_name: 'Otra Persona' }])
    expect(await mismoNombreEnElCurso('docente', 5, 'Juan Pérez')).toEqual({ invitaciones: [3], esMiembro: false })
    sqlMock.mockImplementationOnce(async () => [])
    sqlMock.mockImplementationOnce(async () => [{ display_name: 'Juan Perez' }])
    expect(await mismoNombreEnElCurso('docente', 5, 'Juan Pérez')).toEqual({ invitaciones: [], esMiembro: true })
  })
})
