import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const sqlMock = vi.fn()
vi.mock('@/lib/db', () => ({ sql: (...args: unknown[]) => sqlMock(...args) }))

import {
  crearInvitacion,
  institucionesDisponibles,
  miInstitucion,
  olvidarLa066,
  crearInstitucion,
  MAXIMO_DE_INVITACIONES_VIGENTES,
  unirseConInvitacion,
  puedeSumarseComoDocente,
  rolDeLaCuenta,
  vistaDeCoordinacion,
} from './instituciones-server'
import { hashDelToken, nuevoTokenDeInvitacion } from './instituciones'

/** Responde según el texto de la consulta (el tagged template llega como strings + valores). */
function responder(respuestas: { vigentes?: number; tabla?: string | null; miembro?: { id: number; nombre: string; rol: string } | null; cursos?: unknown[]; temas?: unknown[]; temasPorCurso?: unknown[]; sumado?: { nombre: string }[] }) {
  sqlMock.mockImplementation(async (strings: TemplateStringsArray) => {
    const texto = strings.join('?')
    if (texto.includes('to_regclass')) return [{ tabla: respuestas.tabla === undefined ? 'instituciones' : respuestas.tabla }]
    if (texto.includes('FROM miembros_institucion m') && texto.includes('JOIN instituciones i')) return respuestas.miembro ? [respuestas.miembro] : []
    if (texto.includes('FROM classrooms c')) return respuestas.cursos ?? []
    if (texto.includes('GROUP BY c.id, ra.topic_name')) return respuestas.temasPorCurso ?? []
    if (texto.includes('FROM quiz_attempts q') && texto.includes('GROUP BY')) return respuestas.temas ?? []
    if (texto.includes('WITH gastada')) return respuestas.sumado ?? []
    if (texto.includes('FROM invitaciones_institucion') && texto.includes('COUNT(*)')) return [{ n: respuestas.vigentes ?? 0 }]
    return []
  })
}

beforeEach(() => {
  sqlMock.mockReset()
  olvidarLa066()
  delete process.env.MAESTRIA_INSTITUCIONES
})
afterEach(() => {
  delete process.env.MAESTRIA_INSTITUCIONES
})

describe('las dos válvulas', () => {
  it('sin la variable no se hace ni una consulta', async () => {
    responder({ miembro: { id: 1, nombre: 'X', rol: 'coordinacion' } })
    expect(await institucionesDisponibles()).toBe(false)
    expect(await miInstitucion('u1')).toBeNull()
    expect(await vistaDeCoordinacion('u1')).toBeNull()
    expect(await crearInvitacion('u1')).toBeNull()
    expect(await unirseConInvitacion('u1', nuevoTokenDeInvitacion())).toEqual({ ok: false, motivo: 'apagado' })
    expect(sqlMock).not.toHaveBeenCalled()
  })

  it('con la variable pero sin la migración 066, tampoco hay institución', async () => {
    process.env.MAESTRIA_INSTITUCIONES = '1'
    responder({ tabla: null, miembro: { id: 1, nombre: 'X', rol: 'coordinacion' } })
    expect(await miInstitucion('u1')).toBeNull()
    expect(await vistaDeCoordinacion('u1')).toBeNull()
  })
})

describe('permisos', () => {
  beforeEach(() => {
    process.env.MAESTRIA_INSTITUCIONES = '1'
  })

  it('un docente común no recibe la coordinación ni puede invitar', async () => {
    responder({ miembro: { id: 1, nombre: 'Instituto Ejemplo', rol: 'docente' } })
    expect(await vistaDeCoordinacion('docente-1')).toBeNull()
    expect(await crearInvitacion('docente-1')).toBeNull()
    const consultas = sqlMock.mock.calls.map((c) => (c[0] as TemplateStringsArray).join('?'))
    expect(consultas.some((t) => t.includes('FROM classrooms'))).toBe(false)
    expect(consultas.some((t) => t.includes('INSERT INTO invitaciones_institucion'))).toBe(false)
  })

  it('quien no integra ninguna institución tampoco', async () => {
    responder({ miembro: null })
    expect(await vistaDeCoordinacion('suelto')).toBeNull()
  })

  it('la coordinación sí: recibe cursos con el umbral aplicado', async () => {
    responder({
      miembro: { id: 7, nombre: 'Instituto Ejemplo', rol: 'coordinacion' },
      cursos: [
        { id: 1, curso: '4to A', materia: 'Matemática', docente: 'Docente Uno', alumnos: '28', tareas: '3', entregas: '60', alumnos_con_entrega: '22' },
        { id: 2, curso: '5to B', materia: 'Física', docente: 'Docente Dos', alumnos: '3', tareas: '1', entregas: '2', alumnos_con_entrega: '2' },
      ],
      temas: [
        { tema: 'Funciones', alumnos: '20', respuestas: '100', correctas: '40' },
        { tema: 'Vectores', alumnos: '3', respuestas: '10', correctas: '1' },
      ],
    })
    const vista = await vistaDeCoordinacion('coord-1')
    expect(vista?.institucion).toEqual({ id: 7, nombre: 'Instituto Ejemplo' })
    // BJ8: el curso chico sale en rango (no oculto) y no arrastra al grande, que sigue exacto.
    expect(vista?.cursos[0].alumnos).toBe(28)
    expect(vista?.cursos[1].enRango.alumnos).toEqual({ desde: 0, hasta: 9 })
    expect(vista?.cursos[1].alumnos).toBeNull()
    expect(vista?.cursos[1].entregas).toBeNull()
    expect(vista?.temasFlojos.map((t) => t.tema)).toEqual(['Funciones'])
  })

  it('la invitación guarda el hash y devuelve el token una sola vez', async () => {
    responder({ miembro: { id: 7, nombre: 'Instituto Ejemplo', rol: 'coordinacion' } })
    const inv = (await crearInvitacion('coord-1', new Date('2026-12-07T12:00:00Z'))) as { token: string }
    expect(inv.token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    const insercion = sqlMock.mock.calls.find((c) => (c[0] as TemplateStringsArray).join('?').includes('INSERT INTO invitaciones_institucion'))
    expect(insercion).toBeTruthy()
    const valores = insercion!.slice(1)
    expect(valores).toContain(hashDelToken(inv.token))
    expect(valores).not.toContain(inv.token)
  })

  it('unirse: token con mala forma ni llega a la base; token bueno suma; token gastado no', async () => {
    responder({ miembro: null, sumado: [{ nombre: 'Instituto Ejemplo' }] })
    const antes = sqlMock.mock.calls.length
    expect(await unirseConInvitacion('d1', 'basura')).toEqual({ ok: false, motivo: 'invalido' })
    expect(sqlMock.mock.calls.length).toBe(antes + 1) // solo la consulta de la válvula
    expect(await unirseConInvitacion('d1', nuevoTokenDeInvitacion())).toEqual({ ok: true, institucion: 'Instituto Ejemplo' })
    responder({ miembro: null, sumado: [] })
    expect(await unirseConInvitacion('d1', nuevoTokenDeInvitacion())).toEqual({ ok: false, motivo: 'invalido' })
    responder({ miembro: { id: 9, nombre: 'Otra', rol: 'docente' }, sumado: [] })
    expect(await unirseConInvitacion('d1', nuevoTokenDeInvitacion())).toEqual({ ok: false, motivo: 'ya_integra' })
  })
})

describe('CW2 · sumarse con rol NULL, DOCENTE o ALUMNO', () => {
  beforeEach(() => {
    process.env.MAESTRIA_INSTITUCIONES = '1'
  })

  const sentenciaDeUnirse = () => {
    const llamada = sqlMock.mock.calls.find((c) => (c[0] as TemplateStringsArray).join('?').includes('WITH gastada'))
    return { texto: (llamada?.[0] as TemplateStringsArray).join('?'), valores: llamada!.slice(1) as unknown[] }
  }

  it('rol NULL: se suma y la MISMA sentencia completa el rol (una sola consulta, sin pasar por otra)', async () => {
    responder({ miembro: null, sumado: [{ nombre: 'Instituto Ejemplo' }] })
    expect(await unirseConInvitacion('stg-cw2-nuevo', nuevoTokenDeInvitacion())).toEqual({ ok: true, institucion: 'Instituto Ejemplo' })
    const { texto } = sentenciaDeUnirse()
    expect(texto).toMatch(/UPDATE users SET role = 'DOCENTE', is_onboarded = TRUE\s+WHERE id = \? AND role IS NULL AND EXISTS \(SELECT 1 FROM sumado\)/)
    const escrituras = sqlMock.mock.calls.filter((c) => /UPDATE|INSERT/.test((c[0] as TemplateStringsArray).join('?')))
    expect(escrituras).toHaveLength(1)
  })

  it('rol DOCENTE: se suma sin tocar el rol (el UPDATE solo alcanza a role IS NULL)', async () => {
    responder({ miembro: null, sumado: [{ nombre: 'Instituto Ejemplo' }] })
    expect(await unirseConInvitacion('d1', nuevoTokenDeInvitacion())).toMatchObject({ ok: true })
    const { texto } = sentenciaDeUnirse()
    expect(texto).toContain("(role = 'DOCENTE' OR role IS NULL)")
    expect(texto).toContain('is_guest = false')
    expect(texto).not.toMatch(/SET role = 'ALUMNO'/)
    expect(texto.match(/UPDATE users SET role = 'DOCENTE'[^)]*role IS NULL/)).not.toBeNull()
  })

  it('rol ALUMNO: el token no se gasta (la condición está DENTRO de gastada) y devuelve invalido', async () => {
    responder({ miembro: null, sumado: [] })
    expect(await unirseConInvitacion('stg-cw2-alumno', nuevoTokenDeInvitacion())).toEqual({ ok: false, motivo: 'invalido' })
    const { texto } = sentenciaDeUnirse()
    const gastada = texto.slice(texto.indexOf('WITH gastada'), texto.indexOf('sumado AS'))
    expect(gastada).toContain("EXISTS (SELECT 1 FROM users WHERE id = ? AND is_guest = false AND (role = 'DOCENTE' OR role IS NULL))")
  })

  /** Nada se suma; la cuenta tiene ese rol y la invitación está vigente o no. */
  const noSumado = (role: string | null, vigente: boolean) =>
    sqlMock.mockImplementation(async (strings: TemplateStringsArray) => {
      const texto = strings.join('?')
      if (texto.includes('to_regclass')) return [{ tabla: 'instituciones' }]
      if (texto.includes('SELECT role FROM users')) return [{ role }]
      if (texto.includes('FROM invitaciones_institucion v')) return vigente ? [{ nombre: 'Instituto Ejemplo' }] : []
      return []
    })

  it('L10-2 · cuenta de alumno con la invitación vigente: motivo propio, sin otra escritura', async () => {
    noSumado('ALUMNO', true)
    expect(await unirseConInvitacion('stg-l10-alumno', nuevoTokenDeInvitacion())).toEqual({ ok: false, motivo: 'cuenta_de_alumno' })
    const escrituras = sqlMock.mock.calls.filter((c) => /UPDATE|INSERT/.test((c[0] as TemplateStringsArray).join('?')))
    expect(escrituras).toHaveLength(1) // la sentencia de aceptar, que no toca a una alumna
  })

  it('L10-2 · cuenta de alumno con el link malo: invalido (cambiar de vista no lo arregla)', async () => {
    noSumado('ALUMNO', false)
    expect(await unirseConInvitacion('stg-l10-alumno', nuevoTokenDeInvitacion())).toEqual({ ok: false, motivo: 'invalido' })
  })

  it('L10-2 · una docente con el link malo sigue en invalido', async () => {
    noSumado('DOCENTE', false)
    expect(await unirseConInvitacion('d1', nuevoTokenDeInvitacion())).toEqual({ ok: false, motivo: 'invalido' })
  })

  it('puedeSumarseComoDocente: DOCENTE y NULL sí; invitado (role NULL), ALUMNO y cuenta inexistente no', async () => {
    for (const [fila, esperado] of [[{ role: 'DOCENTE', is_guest: false }, true], [{ role: null, is_guest: false }, true], [{ role: null, is_guest: true }, false], [{ role: 'ALUMNO', is_guest: false }, false], [undefined, false]] as const) {
      sqlMock.mockReset()
      sqlMock.mockImplementation(async () => (fila ? [fila] : []))
      expect(await puedeSumarseComoDocente('u')).toBe(esperado)
    }
  })

  it('rolDeLaCuenta (CX2): el rol de la base; sin fila o sin rol, null; solo cuentas (is_guest = false)', async () => {
    sqlMock.mockReset()
    sqlMock.mockImplementation(async () => [{ role: 'ALUMNO' }])
    expect(await rolDeLaCuenta('u')).toBe('ALUMNO')
    expect(sqlMock.mock.calls[0][0].join('?')).toContain('is_guest = false')
    sqlMock.mockImplementation(async () => [{ role: null }])
    expect(await rolDeLaCuenta('u')).toBeNull()
    sqlMock.mockImplementation(async () => [])
    expect(await rolDeLaCuenta('u')).toBeNull()
  })
})

describe('conflictos: un docente integra una sola institución', () => {
  beforeEach(() => {
    process.env.MAESTRIA_INSTITUCIONES = '1'
  })

  it('crear la institución de quien ya integra otra: ya_integra, sin insertar', async () => {
    responder({ miembro: { id: 9, nombre: 'Otra', rol: 'docente' } })
    expect(await crearInstitucion('Nueva', 'd1', 'admin')).toEqual({ ok: false, motivo: 'ya_integra' })
    const consultas = sqlMock.mock.calls.map((c) => (c[0] as TemplateStringsArray).join('?'))
    expect(consultas.some((t) => t.includes('INSERT INTO instituciones'))).toBe(false)
  })

  it('crear con una carrera (23505 del índice único): ya_integra, no una falla', async () => {
    sqlMock.mockImplementation(async (strings: TemplateStringsArray) => {
      const texto = strings.join('?')
      if (texto.includes('to_regclass')) return [{ tabla: 'instituciones' }]
      if (texto.includes('JOIN instituciones i')) return []
      throw Object.assign(new Error('duplicate key'), { code: '23505' })
    })
    expect(await crearInstitucion('Nueva', 'd1', 'admin')).toEqual({ ok: false, motivo: 'ya_integra' })
  })

  it('aceptar con otro token del mismo docente a la vez (23505): ya_integra', async () => {
    sqlMock.mockImplementation(async (strings: TemplateStringsArray) => {
      const texto = strings.join('?')
      if (texto.includes('to_regclass')) return [{ tabla: 'instituciones' }]
      throw Object.assign(new Error('duplicate key'), { code: '23505' })
    })
    expect(await unirseConInvitacion('d1', nuevoTokenDeInvitacion())).toEqual({ ok: false, motivo: 'ya_integra' })
  })

  it('un error de la base que no es un duplicado sí se propaga', async () => {
    sqlMock.mockImplementation(async (strings: TemplateStringsArray) => {
      if (strings.join('?').includes('to_regclass')) return [{ tabla: 'instituciones' }]
      throw new Error('se cayó')
    })
    await expect(unirseConInvitacion('d1', nuevoTokenDeInvitacion())).rejects.toThrow('se cayó')
  })

  it('tope de invitaciones vigentes por institución', async () => {
    responder({ miembro: { id: 7, nombre: 'Instituto Ejemplo', rol: 'coordinacion' }, vigentes: MAXIMO_DE_INVITACIONES_VIGENTES })
    expect(await crearInvitacion('coord-1')).toBe('tope')
    const consultas = sqlMock.mock.calls.map((c) => (c[0] as TemplateStringsArray).join('?'))
    expect(consultas.some((t) => t.includes('INSERT INTO invitaciones_institucion'))).toBe(false)
    responder({ miembro: { id: 7, nombre: 'Instituto Ejemplo', rol: 'coordinacion' }, vigentes: MAXIMO_DE_INVITACIONES_VIGENTES - 1 })
    expect(await crearInvitacion('coord-1')).toMatchObject({ token: expect.any(String) })
  })
})

describe('la válvula recuerda por 10 segundos que la base falló', () => {
  it('no vuelve a consultar enseguida, y sí después', async () => {
    process.env.MAESTRIA_INSTITUCIONES = '1'
    sqlMock.mockRejectedValue(new Error('base caída'))
    const t0 = 1_000_000
    const { tieneLa066 } = await import('./instituciones-server')
    expect(await tieneLa066(t0)).toBe(false)
    expect(await tieneLa066(t0 + 5_000)).toBe(false)
    expect(sqlMock).toHaveBeenCalledTimes(1)
    expect(await tieneLa066(t0 + 11_000)).toBe(false)
    expect(sqlMock).toHaveBeenCalledTimes(2)
  })
})

describe('la resta: un curso oculto no aporta a ningún agregado', () => {
  beforeEach(() => {
    process.env.MAESTRIA_INSTITUCIONES = '1'
  })

  it('la consulta de temas recibe solo los cursos con 5 alumnos o más', async () => {
    responder({
      miembro: { id: 7, nombre: 'Instituto Ejemplo', rol: 'coordinacion' },
      cursos: [
        { id: 1, curso: '4to A', materia: 'M', docente: 'D', alumnos: '24', tareas: '1', entregas: '20', alumnos_con_entrega: '20' },
        { id: 2, curso: '4to B', materia: 'M', docente: 'D', alumnos: '12', tareas: '1', entregas: '10', alumnos_con_entrega: '10' },
        { id: 3, curso: '3ro C', materia: 'M', docente: 'D', alumnos: '3', tareas: '1', entregas: '3', alumnos_con_entrega: '3' },
      ],
      temas: [],
    })
    await vistaDeCoordinacion('coord-1')
    const consulta = sqlMock.mock.calls.find((c) => (c[0] as TemplateStringsArray).join('?').includes('GROUP BY ra.topic_name'))
    expect(consulta).toBeTruthy()
    // Los valores de la consulta: el id de la institución y la lista de ids visibles; el curso 3 (3 alumnos) no está.
    const ids = consulta!.slice(1).find((v) => Array.isArray(v)) as number[]
    expect(ids).toEqual([1, 2])
    expect(ids).not.toContain(3)
  })

  it('si ningún curso es visible no se pide ningún tema', async () => {
    responder({
      miembro: { id: 7, nombre: 'Instituto Ejemplo', rol: 'coordinacion' },
      cursos: [{ id: 3, curso: '3ro C', materia: 'M', docente: 'D', alumnos: '3', tareas: '1', entregas: '3', alumnos_con_entrega: '3' }],
    })
    const vista = await vistaDeCoordinacion('coord-1')
    expect(vista?.temasFlojos).toEqual([])
    expect(vista?.cursosConPocosAlumnos).toBe(1)
    const consultas = sqlMock.mock.calls.map((c) => (c[0] as TemplateStringsArray).join('?'))
    expect(consultas.some((t) => t.includes('GROUP BY ra.topic_name'))).toBe(false)
  })
})

describe('la coordinación nunca pide personas ni respuestas', () => {
  const fuente = readFileSync(join(process.cwd(), 'lib', 'instituciones-server.ts'), 'utf8')
  // Solo el SQL de la vista de coordinación.
  // Nota 22 de B · Comparar con la dueña del curso (`m.user_id <> c.teacher_id`) es un filtro, no selecciona a nadie: se descuenta
  // antes de buscar lo prohibido. Lo que sí se selecciona sigue sin poder ser una persona.
  const sqlDeLaVista = fuente
    .slice(fuente.indexOf('export async function vistaDeCoordinacion'), fuente.indexOf('BG2 · Gestión de la institución'))
    .replace(/\b(m|q)\.user_id <> c\.teacher_id/g, 'sin_la_duenia')
    // EQE5.2 · Lo mismo con el filtro de las preguntas que no cuentan: no selecciona el payload.
    .replace(/ra\.answer_payload -> 'noCuenta' IS NULL/g, 'que_cuenta')

  it('el SQL no selecciona nombres, mails, ids de alumnos, respuestas ni textos de preguntas', () => {
    for (const prohibida of ['display_name', 'm.user_id', 'q.user_id,', 'email', 'selected_answer', 'correct_answer', 'question_text', 'answer_payload', 'explanation']) {
      expect(sqlDeLaVista, prohibida).not.toContain(prohibida)
    }
    // El único q.user_id que aparece es dentro de COUNT(DISTINCT ...).
    for (const uso of sqlDeLaVista.match(/q\.user_id/g) ?? []) expect(uso).toBeTruthy()
    expect(sqlDeLaVista.match(/COUNT\(DISTINCT q\.user_id\)/g)?.length).toBe(sqlDeLaVista.match(/q\.user_id/g)?.length)
  })
})
