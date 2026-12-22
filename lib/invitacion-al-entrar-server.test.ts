import { beforeEach, describe, expect, it, vi } from 'vitest'

const { sqlMock, consultas, estado } = vi.hoisted(() => {
  const consultas: string[] = []
  const estado = { falta027: false, falta028: false, con051: false, falla051Consulta: false, falla051Traspaso: false, con052: false, falla052Traspaso: false }

  async function ejecutar(texto: string): Promise<unknown[]> {
    // AD3a: la pregunta de la 052 (la tabla Y la marca). Va antes que la de la 051, que también mira information_schema.
    if (texto.includes('to_regclass')) return [estado.con052 ? { tabla: 'classroom_assignment_alumnos', marca: true } : { tabla: null, marca: false }]
    if (texto.includes('INSERT INTO classroom_assignment_alumnos') && estado.falla052Traspaso) {
      throw Object.assign(new Error('relation "classroom_assignment_alumnos" does not exist'), { code: '42P01' })
    }
    if (texto.includes('information_schema.columns')) {
      if (estado.falla051Consulta) throw Object.assign(new Error('relation does not exist'), { code: '42P01' })
      return estado.con051 ? [{ '?column?': 1 }] : []
    }
    if (texto.includes('UPDATE classroom_members m') && estado.falla051Traspaso) {
      throw Object.assign(new Error('column "preparacion" does not exist'), { code: '42703' })
    }
    if (texto.includes('FROM classroom_invitations i JOIN classrooms c')) {
      return [{ id: 5, nombre: 'Sofía Ayarde', contexto: 'Rinde en diciembre', teacher_id: 'docente' }]
    }
    if (texto.includes('SELECT id, nombre FROM classroom_invitations')) {
      return [
        { id: 5, nombre: 'Sofía Ayarde' },
        { id: 6, nombre: 'Tomás Villa' },
      ]
    }
    if (texto.includes('SELECT display_name FROM classroom_members')) return [{ display_name: 'villa tomas' }]
    if (texto.includes('UPDATE fichas_alumno') && estado.falta027) {
      throw Object.assign(new Error('relation "fichas_alumno" does not exist'), { code: '42P01' })
    }
    if (texto.includes('SELECT solo_user_id') && estado.falta028) {
      throw Object.assign(new Error('column "solo_user_id" does not exist'), { code: '42703' })
    }
    return []
  }

  // Como el driver: la consulta no corre hasta que se la espera, o hasta que
  // entra en una transacción, que corre todas o ninguna.
  const sqlMock = Object.assign(
    vi.fn((strings: TemplateStringsArray) => {
      const texto = strings.join('?')
      return {
        texto,
        then(ok: (v: unknown) => unknown, mal: (e: unknown) => unknown) {
          consultas.push(texto)
          return ejecutar(texto).then(ok, mal)
        },
      }
    }),
    {
      transaction: async (lista: { texto: string }[]) => {
        const resultados = []
        for (const consulta of lista) resultados.push(await ejecutar(consulta.texto))
        consultas.push(...lista.map((c) => c.texto))
        return resultados
      },
    },
  )
  return { sqlMock, consultas, estado }
})
vi.mock('@/lib/db', () => ({ sql: sqlMock }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { invitacionPorNombre, pendientesDelGrupo, usarInvitacion } from './invitacion-al-entrar-server'
import { olvidarLa051 } from './preparacion-server'
import { olvidarLa052 } from './destinatarios-server'
import { olvidarDestinatarioDisponible } from './destinatario-server'

beforeEach(() => {
  consultas.length = 0
  olvidarDestinatarioDisponible()
  estado.falta027 = false
  estado.falta028 = false
  estado.con051 = false
  estado.falla051Consulta = false
  estado.falla051Traspaso = false
  estado.con052 = false
  estado.falla052Traspaso = false
  olvidarLa051()
  olvidarLa052()
})

describe('K5 · la invitación se usa al entrar', () => {
  it('pendientes: las que todavía no tienen un miembro con ese nombre', async () => {
    expect(await pendientesDelGrupo(1)).toEqual([{ id: 5, nombre: 'Sofía Ayarde' }])
  })

  it('un nombre escrito corresponde a una invitación sólo si hay exactamente una igual', () => {
    const pendientes = [
      { id: 5, nombre: 'Sofía Ayarde' },
      { id: 7, nombre: 'Juan Pérez' },
      { id: 8, nombre: 'juan perez' },
    ]
    expect(invitacionPorNombre(pendientes, 'ayarde sofia')?.id).toBe(5)
    expect(invitacionPorNombre(pendientes, 'Juan Pérez')).toBeNull()
    expect(invitacionPorNombre(pendientes, '')).toBeNull()
  })

  it('pasa la ficha y los impresos al alumno, le pone el nombre y borra la invitación al final', async () => {
    expect(await usarInvitacion({ classroomId: 1, invitacionId: 5, userId: 'guest_x' })).toBe(true)
    const escrituras = consultas.filter((c) => /UPDATE|DELETE/.test(c))
    expect(escrituras[0]).toContain('UPDATE fichas_alumno SET user_id')
    expect(escrituras[1]).toContain('UPDATE diagnostico_resultados_impresos')
    expect(escrituras.at(-2)).toContain('UPDATE classroom_members')
    expect(escrituras.at(-1)).toContain('DELETE FROM classroom_invitations')
  })

  it('sin la 027 no toca nada: la invitación queda y la fusión al leer sigue como antes', async () => {
    estado.falta027 = true
    expect(await usarInvitacion({ classroomId: 1, invitacionId: 5, userId: 'guest_x' })).toBe(false)
    expect(consultas.some((c) => c.includes('DELETE FROM classroom_invitations'))).toBe(false)
    expect(consultas.some((c) => c.includes('UPDATE classroom_members'))).toBe(false)
  })
})

describe('L0 · el "Soy yo" pasa lo individual al alumno', () => {
  it('las asignaciones y los diagnósticos de la invitación pasan a solo_user_id, antes de borrarla', async () => {
    expect(await usarInvitacion({ classroomId: 1, invitacionId: 5, userId: 'guest_x' })).toBe(true)
    const escrituras = consultas.filter((c) => /UPDATE|DELETE/.test(c))
    const asignaciones = escrituras.findIndex((c) => c.includes('UPDATE classroom_assignments SET solo_user_id'))
    const diagnosticos = escrituras.findIndex((c) => c.includes('UPDATE diagnosticos SET user_id'))
    const borrado = escrituras.findIndex((c) => c.includes('DELETE FROM classroom_invitations'))
    expect(asignaciones).toBeGreaterThan(-1)
    expect(escrituras[asignaciones]).toContain('solo_invitacion_id = NULL')
    expect(escrituras[asignaciones]).toContain('WHERE solo_invitacion_id = ?')
    expect(diagnosticos).toBeGreaterThan(-1)
    expect(asignaciones).toBeLessThan(borrado)
    expect(diagnosticos).toBeLessThan(borrado)
  })

  it('todo va en la misma transacción que la ficha', async () => {
    const transaccion = vi.spyOn(sqlMock, 'transaction')
    await usarInvitacion({ classroomId: 1, invitacionId: 5, userId: 'guest_x' })
    const textos = transaccion.mock.calls[0][0].map((c) => c.texto)
    expect(textos[0]).toContain('UPDATE fichas_alumno')
    expect(textos.some((t) => t.includes('UPDATE classroom_assignments'))).toBe(true)
    expect(textos.at(-1)).toContain('DELETE FROM classroom_invitations')
    transaccion.mockRestore()
  })

  it('sin la 028 la invitación se usa igual, sin tocar asignaciones', async () => {
    estado.falta028 = true
    expect(await usarInvitacion({ classroomId: 1, invitacionId: 5, userId: 'guest_x' })).toBe(true)
    expect(consultas.some((c) => c.includes('UPDATE classroom_assignments'))).toBe(false)
    expect(consultas.some((c) => c.includes('DELETE FROM classroom_invitations'))).toBe(true)
  })
})

describe('AE1 · qué prepara pasa a la membresía al usar la invitación', () => {
  async function textosDeLaTransaccion(): Promise<string[]> {
    const transaccion = vi.spyOn(sqlMock, 'transaction')
    const resultado = await usarInvitacion({ classroomId: 1, invitacionId: 5, userId: 'guest_x' })
    const textos = transaccion.mock.calls[0][0].map((c: { texto: string }) => c.texto)
    transaccion.mockRestore()
    expect(resultado).toBe(true)
    return textos
  }

  it('con la 051, el traspaso va en la misma transacción, después del miembro y antes del DELETE', async () => {
    estado.con051 = true
    const textos = await textosDeLaTransaccion()
    const traspaso = textos.findIndex((t) => t.includes('i.preparacion'))
    const miembro = textos.findIndex((t) => t.includes('UPDATE classroom_members\n'))
    const borrado = textos.findIndex((t) => t.includes('DELETE FROM classroom_invitations'))
    expect(traspaso).toBeGreaterThan(-1)
    expect(traspaso).toBeLessThan(borrado)
    expect(borrado).toBe(textos.length - 1)
    expect(miembro).toBeGreaterThan(-1)
    expect(miembro).toBeLessThan(traspaso)
  })

  it('sin la 051 (la consulta dice que no), la transacción es la de hoy', async () => {
    const textos = await textosDeLaTransaccion()
    expect(textos.some((t) => t.includes('preparacion'))).toBe(false)
    expect(textos[0]).toContain('UPDATE fichas_alumno')
    expect(textos.at(-1)).toContain('DELETE FROM classroom_invitations')
  })

  it('sin la 051 la transacción es idéntica a la de con 051 menos el traspaso', async () => {
    const sinNada = await textosDeLaTransaccion()
    olvidarLa051()
    estado.con051 = true
    const con = await textosDeLaTransaccion()
    expect(con.filter((t) => !t.includes('i.preparacion'))).toEqual(sinNada)
  })

  it('el traspaso va en bloque: los tres campos juntos, solo si el miembro no tiene ni preparacion ni fecha_examen', async () => {
    estado.con051 = true
    const textos = await textosDeLaTransaccion()
    const traspaso = textos.find((t) => t.includes('i.preparacion')) ?? ''
    expect(traspaso).toMatch(/m\.preparacion\s+IS\s+NULL/i)
    expect(traspaso).toMatch(/m\.fecha_examen\s+IS\s+NULL/i)
    expect(traspaso).toContain('i.preparacion_otro')
    expect(traspaso).toContain('i.fecha_examen')
    // Ya no se pisa campo por campo: un COALESCE por campo mezclaría datos de dos orígenes.
    expect(traspaso).not.toContain('COALESCE(m.preparacion')
  })

  it('si la consulta de columnas falla, el error se propaga y no se usa la invitación', async () => {
    estado.falla051Consulta = true
    await expect(usarInvitacion({ classroomId: 1, invitacionId: 5, userId: 'guest_x' })).rejects.toMatchObject({ code: '42P01' })
    expect(consultas.some((c) => c.includes('DELETE FROM classroom_invitations'))).toBe(false)
  })

  it('si la columna falta justo en la transacción (42703): olvida la 051 y reintenta sin el traspaso', async () => {
    estado.con051 = true
    estado.falla051Traspaso = true
    const transaccion = vi.spyOn(sqlMock, 'transaction')
    expect(await usarInvitacion({ classroomId: 1, invitacionId: 5, userId: 'guest_x' })).toBe(true)
    const intentos = transaccion.mock.calls.map((c) => c[0].map((q: { texto: string }) => q.texto))
    transaccion.mockRestore()
    expect(intentos).toHaveLength(2)
    expect(intentos[0].some((t: string) => t.includes('i.preparacion'))).toBe(true)
    expect(intentos[1].some((t: string) => t.includes('i.preparacion'))).toBe(false)
    expect(intentos[1].at(-1)).toContain('DELETE FROM classroom_invitations')
    // olvidó lo confirmado: la próxima vez vuelve a preguntar.
    const antes = consultas.filter((c) => c.includes('information_schema.columns')).length
    estado.falla051Traspaso = false
    await usarInvitacion({ classroomId: 1, invitacionId: 5, userId: 'guest_x' })
    expect(consultas.filter((c) => c.includes('information_schema.columns')).length).toBeGreaterThan(antes)
  })
})

describe('AD3a · su lugar en las tareas para varios pasa al alumno al usar la invitación', () => {
  const esTraspasoDeLista = (t: string) => t.includes('INSERT INTO classroom_assignment_alumnos')
  async function transacciones(): Promise<string[][]> {
    const transaccion = vi.spyOn(sqlMock, 'transaction')
    expect(await usarInvitacion({ classroomId: 1, invitacionId: 5, userId: 'guest_x' })).toBe(true)
    const intentos = transaccion.mock.calls.map((c) => c[0].map((q: { texto: string }) => q.texto))
    transaccion.mockRestore()
    return intentos
  }

  it('con la 052, la transacción incluye el traspaso de la lista, antes del DELETE (que borraría la lista en cascada)', async () => {
    estado.con052 = true
    const [textos] = await transacciones()
    const traspaso = textos.findIndex(esTraspasoDeLista)
    const borrado = textos.findIndex((t) => t.includes('DELETE FROM classroom_invitations'))
    expect(traspaso).toBeGreaterThan(-1)
    expect(traspaso).toBeLessThan(borrado)
    expect(borrado).toBe(textos.length - 1)
    expect(textos[traspaso]).toContain('WHERE invitation_id =')
  })

  it('sin la 052, la transacción no la incluye y es la de siempre', async () => {
    const [textos] = await transacciones()
    expect(textos.some(esTraspasoDeLista)).toBe(false)
    expect(textos[0]).toContain('UPDATE fichas_alumno')
    expect(textos.at(-1)).toContain('DELETE FROM classroom_invitations')
  })

  it('sin la 052 la transacción es idéntica a la de con 052 menos el traspaso', async () => {
    const [sinNada] = await transacciones()
    olvidarLa052()
    estado.con052 = true
    const [con] = await transacciones()
    expect(con.filter((t) => !esTraspasoDeLista(t))).toEqual(sinNada)
  })

  it('convive con el traspaso de la 051: las dos van, la de la 051 primero, y el DELETE al final', async () => {
    estado.con051 = true
    estado.con052 = true
    const [textos] = await transacciones()
    const miembro = textos.findIndex((t) => t.includes('UPDATE classroom_members' + String.fromCharCode(10)))
    const preparacion = textos.findIndex((t) => t.includes('i.preparacion'))
    const lista = textos.findIndex(esTraspasoDeLista)
    const borrado = textos.findIndex((t) => t.includes('DELETE FROM classroom_invitations'))
    expect(miembro).toBeGreaterThan(-1)
    expect(preparacion).toBeGreaterThan(miembro)
    expect(lista).toBeGreaterThan(preparacion)
    expect(borrado).toBe(textos.length - 1)
    expect(borrado).toBeGreaterThan(lista)
  })

  const conPreparacion = (t: string) => t.includes('i.preparacion')

  it('42P01 al traspasar la lista, con 051 y 052: reintenta por pasos (todo, solo la lista, ninguno) y olvida las dos', async () => {
    estado.con051 = true
    estado.con052 = true
    estado.falla052Traspaso = true
    const intentos = await transacciones()
    expect(intentos).toHaveLength(3)
    // 1.º: todo
    expect(intentos[0].some(esTraspasoDeLista)).toBe(true)
    expect(intentos[0].some(conPreparacion)).toBe(true)
    // 2.º: sin la 051, CON la lista (que vuelve a fallar acá porque el simulador la hace fallar siempre)
    expect(intentos[1].some(esTraspasoDeLista)).toBe(true)
    expect(intentos[1].some(conPreparacion)).toBe(false)
    // 3.º: ninguno
    expect(intentos[2].some(esTraspasoDeLista)).toBe(false)
    expect(intentos[2].some(conPreparacion)).toBe(false)
    expect(intentos[2].at(-1)).toContain('DELETE FROM classroom_invitations')
    // olvidó lo confirmado: la próxima vez vuelve a preguntar por las dos.
    const preguntas052 = () => consultas.filter((c) => c.includes('to_regclass')).length
    const preguntas051 = () => consultas.filter((c) => c.includes('information_schema.columns') && !c.includes('to_regclass')).length
    const [antes052, antes051] = [preguntas052(), preguntas051()]
    estado.falla052Traspaso = false
    await usarInvitacion({ classroomId: 1, invitacionId: 5, userId: 'guest_x' })
    expect(preguntas052()).toBeGreaterThan(antes052)
    expect(preguntas051()).toBeGreaterThan(antes051)
  })

  it('un fallo de la 051 sola NO pierde el traspaso de la lista: el 2.º intento la lleva (el DELETE se llevaría en cascada al alumno de la lista)', async () => {
    estado.con052 = true
    estado.falla051Traspaso = true
    estado.con051 = true
    const intentos = await transacciones()
    expect(intentos).toHaveLength(2)
    expect(intentos[0].some(conPreparacion)).toBe(true)
    expect(intentos[0].some(esTraspasoDeLista)).toBe(true)
    expect(intentos[1].some(conPreparacion)).toBe(false)
    expect(intentos[1].some(esTraspasoDeLista)).toBe(true)
    expect(intentos[1].at(-1)).toContain('DELETE FROM classroom_invitations')
  })

  it('tras fallar el intento completo olvida lo confirmado de la 051 (y, por prudencia, también de la 052: no sabe cuál de las dos faltó)', async () => {
    estado.con052 = true
    estado.falla051Traspaso = true
    estado.con051 = true
    await transacciones()
    const preguntas052 = () => consultas.filter((c) => c.includes('to_regclass')).length
    const preguntas051 = () => consultas.filter((c) => c.includes('information_schema.columns') && !c.includes('to_regclass')).length
    const [antes052, antes051] = [preguntas052(), preguntas051()]
    estado.falla051Traspaso = false
    await usarInvitacion({ classroomId: 1, invitacionId: 5, userId: 'guest_x' })
    expect(preguntas051()).toBeGreaterThan(antes051)
    // Comportamiento actual: el primer intento lleva las dos y ante 42P01/42703 olvida las dos.
    expect(preguntas052()).toBeGreaterThan(antes052)
  })

  it('solo la 052 (sin 051) y la lista falla: un único reintento, sin ningún traspaso', async () => {
    estado.con052 = true
    estado.falla052Traspaso = true
    const intentos = await transacciones()
    expect(intentos).toHaveLength(2)
    expect(intentos[0].some(esTraspasoDeLista)).toBe(true)
    expect(intentos[1].some(esTraspasoDeLista)).toBe(false)
  })

  it('solo la 051 (sin 052) y falla: un único reintento sin la preparación', async () => {
    estado.con051 = true
    estado.falla051Traspaso = true
    const intentos = await transacciones()
    expect(intentos).toHaveLength(2)
    expect(intentos[1].some(conPreparacion)).toBe(false)
  })

  it('el reintento que vuelve a fallar con 42P01 (falta la 027) devuelve false sin lanzar', async () => {
    estado.con052 = true
    estado.falta027 = true
    const transaccion = vi.spyOn(sqlMock, 'transaction')
    expect(await usarInvitacion({ classroomId: 1, invitacionId: 5, userId: 'guest_x' })).toBe(false)
    transaccion.mockRestore()
  })

  it('un error que no es de «falta algo» sube y no reintenta', async () => {
    estado.con052 = true
    const original = sqlMock.transaction
    const falla = vi.fn(async () => {
      throw Object.assign(new Error('deadlock'), { code: '40P01' })
    })
    ;(sqlMock as { transaction: unknown }).transaction = falla
    await expect(usarInvitacion({ classroomId: 1, invitacionId: 5, userId: 'guest_x' })).rejects.toMatchObject({ code: '40P01' })
    expect(falla).toHaveBeenCalledTimes(1)
    ;(sqlMock as { transaction: unknown }).transaction = original
  })
})
