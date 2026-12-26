import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createHash } from 'node:crypto'

/**
 * BS0b · Permisos, token y «no se pierde nada» de los links personales y de unir dos entradas del mismo alumno.
 * La base es un doble: cada consulta queda registrada con su texto y sus valores, y las lecturas contestan lo que se arma por prueba.
 */
interface Consulta { texto: string; valores: unknown[] }
const { registro, lecturas, transacciones } = vi.hoisted(() => ({
  registro: [] as { texto: string; valores: unknown[] }[],
  lecturas: [] as { cuando: RegExp; filas: unknown[] }[],
  transacciones: [] as { texto: string; valores: unknown[] }[][],
}))

vi.mock('@/lib/db', () => {
  const sql = Object.assign(
    (partes: TemplateStringsArray, ...valores: unknown[]) => {
      const consulta = { texto: partes.join('?').replace(/\s+/g, ' ').trim(), valores }
      registro.push(consulta)
      const hallada = lecturas.find((l) => l.cuando.test(consulta.texto))
      return Object.assign(Promise.resolve(hallada ? hallada.filas : []), consulta)
    },
    { transaction: async (consultas: Consulta[]) => { transacciones.push(consultas.map((c) => ({ texto: c.texto, valores: c.valores }))); return consultas.map(() => []) } },
  )
  return { sql }
})
vi.mock('@/lib/destinatarios-server', () => ({ tieneLa052: async () => true }))
vi.mock('@/lib/destinatario-server', () => ({ destinatarioDisponible: async () => true }))
vi.mock('@/lib/observability', () => ({ captureRouteFailure: vi.fn() }))

import { olvidarLa080 } from './programas-compartidos-banco-server'
import { olvidarLa082 } from './resultados-de-examen-server'
import { canjearLinkPersonal, crearLinkPersonal, descartarDuplicado, duplicadosDeLaDocente, hayInvitadoConEseNombre, olvidarLa075, revocarLinksPersonales, unirMiembros } from './links-personales-server'

const con075 = () => lecturas.push({ cuando: /to_regclass\('links_personales'\)/, filas: [{ links: 'links_personales', descartados: 'duplicados_descartados' }] })
const lee = (cuando: RegExp, filas: unknown[]) => lecturas.push({ cuando, filas })
const TOKEN = 'a'.repeat(43)

beforeEach(() => {
  registro.length = 0
  lecturas.length = 0
  transacciones.length = 0
  olvidarLa075()
  olvidarLa080()
  olvidarLa082()
})

describe('BS0b · la válvula: sin la 075 todo funciona como hoy', () => {
  it('no crea, no canjea, no lista y no une', async () => {
    expect(await crearLinkPersonal('doc', 1, 'guest_a')).toEqual({ ok: false, motivo: 'apagado' })
    expect(await revocarLinksPersonales('doc', 1, 'guest_a')).toBeNull()
    expect(await canjearLinkPersonal(TOKEN)).toBeNull()
    expect(await duplicadosDeLaDocente('doc')).toEqual([])
    expect(await hayInvitadoConEseNombre(1, 'Ana')).toBe(false)
    expect(await unirMiembros('doc', 1, 1, 2)).toBe('apagado')
    expect(await descartarDuplicado('doc', 1, 1, 2)).toBe('apagado')
    expect(transacciones).toEqual([])
    expect(registro.some((c) => /INSERT|UPDATE|DELETE/.test(c.texto))).toBe(false)
  })
})

describe('BS0b1 · crear el link', () => {
  it('solo para un invitado activo de un grupo de la docente: otro caso es «no_encontrado» y no escribe', async () => {
    con075() // el miembro no aparece (otra docente, alumno con Google, quitado)
    expect(await crearLinkPersonal('otra-docente', 1, 'guest_a')).toEqual({ ok: false, motivo: 'no_encontrado' })
    expect(registro.some((c) => /INSERT INTO links_personales/.test(c.texto))).toBe(false)
    const lectura = registro.find((c) => /FROM classroom_members m JOIN classrooms c/.test(c.texto))!
    expect(lectura.texto).toContain('c.teacher_id =')
    expect(lectura.texto).toContain("m.status = 'active'")
    expect(lectura.texto).toContain('u.is_guest = TRUE AND u.claimed_by_user_id IS NULL')
  })

  it('la base guarda solo el hash del token (nunca el token) y vence en 30 días', async () => {
    con075()
    lee(/SELECT m\.id FROM classroom_members m/, [{ id: 7 }])
    const ahora = new Date('2026-12-21T10:00:00Z')
    const r = await crearLinkPersonal('doc', 1, 'guest_a', ahora)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(r.venceEl.toISOString()).toBe('2027-01-20T10:00:00.000Z')
    const alta = registro.find((c) => /INSERT INTO links_personales/.test(c.texto))!
    expect(alta.valores).toContain(createHash('sha256').update(r.token).digest('hex'))
    expect(alta.valores).not.toContain(r.token)
    // deja lugar: revoca los vigentes que pasan de 4 (con el nuevo, 5)
    const revoca = registro.find((c) => /UPDATE links_personales SET revocado_el/.test(c.texto))!
    expect(revoca.valores).toContain(4)
  })

  it('revocar de una docente ajena: null', async () => {
    con075()
    expect(await revocarLinksPersonales('otra', 1, 'guest_a')).toBeNull()
  })

  it('EQC8.4 · apaga los links de todos sus grupos con esta docente, y solo con esta', async () => {
    con075()
    lee(/^SELECT m.id FROM classroom_members m JOIN/, [{ id: 7 }])
    lee(/^UPDATE links_personales/, [{ id: 1 }, { id: 2 }])
    expect(await revocarLinksPersonales('doc', 1, 'guest_a')).toBe(2)
    const revoca = registro.find((c) => /^UPDATE links_personales/.test(c.texto))!
    expect(revoca.texto).not.toMatch(/member_id = \?/)
    expect(revoca.texto).toContain('m.user_id = ? AND c.teacher_id = ?')
    expect(revoca.valores).toEqual(['guest_a', 'doc'])
  })
})

describe('BS0b1 · canjear el link', () => {
  it('un token que no tiene la forma no llega a la base', async () => {
    con075()
    expect(await canjearLinkPersonal('corto')).toBeNull()
    expect(await canjearLinkPersonal(undefined)).toBeNull()
    expect(registro.some((c) => /links_personales l/.test(c.texto))).toBe(false)
  })

  it('desconocido, vencido, revocado, de un miembro quitado o de un alumno con cuenta: la base no devuelve fila y es null', async () => {
    con075()
    expect(await canjearLinkPersonal(TOKEN)).toBeNull()
    const q = registro.find((c) => /links_personales l/.test(c.texto))!
    // las cinco razones están en la consulta, no en la memoria
    expect(q.texto).toContain('l.revocado_el IS NULL AND l.vence_el > NOW()')
    expect(q.texto).toContain("m.status = 'active'")
    expect(q.texto).toContain("c.status <> 'closed'")
    expect(q.texto).toContain('u.is_guest = TRUE AND u.claimed_by_user_id IS NULL')
    expect(q.valores).toContain(createHash('sha256').update(TOKEN).digest('hex'))
  })

  it('un token vigente devuelve el MISMO invitado (su id y su grupo)', async () => {
    con075()
    lee(/links_personales l/, [{ user_id: 'guest_viejo', classroom_id: 4 }])
    expect(await canjearLinkPersonal(TOKEN)).toEqual({ guestId: 'guest_viejo', classroomId: 4 })
  })
})

describe('BS0b2 · el mismo nombre', () => {
  it('detecta el nombre repetido sin importar tildes ni mayúsculas', async () => {
    con075()
    lee(/SELECT m\.display_name/, [{ display_name: 'María Pérez' }])
    expect(await hayInvitadoConEseNombre(1, 'maria  perez')).toBe(true)
    expect(await hayInvitadoConEseNombre(1, 'Otra')).toBe(false)
  })

  it('los pares «entró de nuevo» salen del más antiguo contra el nuevo, menos los descartados', async () => {
    con075()
    lee(/SELECT m\.id, m\.classroom_id/, [
      { id: 1, classroom_id: 4, display_name: 'Ana', grupo: 'G1' },
      { id: 2, classroom_id: 4, display_name: 'ana', grupo: 'G1' },
      { id: 3, classroom_id: 4, display_name: 'ANA', grupo: 'G1' },
    ])
    lee(/FROM duplicados_descartados/, [{ miembro_viejo: 1, miembro_nuevo: 3 }])
    const r = await duplicadosDeLaDocente('doc')
    expect(r.map((d) => [d.viejo.memberId, d.nuevo.memberId])).toEqual([[1, 2]])
  })

  it('«Son dos personas» solo la dueña; de otra docente no escribe', async () => {
    con075()
    expect(await descartarDuplicado('otra', 4, 1, 2)).toBe('no_encontrado')
    expect(registro.some((c) => /INSERT INTO duplicados_descartados/.test(c.texto))).toBe(false)
    lecturas.length = 0
    con075()
    lee(/SELECT m\.id, m\.user_id/, [{ id: 1, user_id: 'guest_v' }, { id: 2, user_id: 'guest_n' }])
    expect(await descartarDuplicado('doc', 4, 1, 2)).toBe('ok')
    expect(registro.some((c) => /INSERT INTO duplicados_descartados/.test(c.texto))).toBe(true)
  })
})

describe('BS0b2 · Unir: solo la dueña y sin perder nada', () => {
  const par = () => lee(/SELECT m\.id, m\.user_id/, [{ id: 1, user_id: 'guest_viejo' }, { id: 2, user_id: 'guest_nuevo' }])
  const tablasOpcionales = ['rachas_alumno', 'avisos_lectura', 'avisos_guardados', 'practicas_extra', 'respuestas_reveladas', 'progreso_en_vivo', 'pistas_en_tareas']

  it('permisos: otra docente, un alumno o un invitado (la base no devuelve el par) → no_encontrado y NINGUNA escritura', async () => {
    con075()
    expect(await unirMiembros('otra-docente', 4, 1, 2)).toBe('no_encontrado')
    expect(await unirMiembros('doc', 4, 1, 1)).toBe('no_encontrado') // consigo misma
    expect(transacciones).toEqual([])
    const q = registro.find((c) => /SELECT m\.id, m\.user_id/.test(c.texto))!
    expect(q.texto).toContain('c.teacher_id =')
  })

  it('una sola transacción que MUEVE cada tabla de la persona al viejo; lo único que se borra es lo ya repetido y la membresía nueva', async () => {
    con075()
    par()
    lee(/information_schema\.tables/, tablasOpcionales.map((table_name) => ({ table_name })))
    expect(await unirMiembros('doc', 4, 1, 2)).toBe('ok')
    expect(transacciones).toHaveLength(1)
    const t = transacciones[0]
    // todo lo de la persona nueva se re-apunta a la vieja
    const tablasMovidas = ['quiz_attempts', 'student_misconceptions', 'ai_usage_log', 'diagnostico_resultados_impresos', 'fichas_alumno', 'avisos_lectura', 'avisos_guardados', 'practicas_extra', 'respuestas_reveladas', 'progreso_en_vivo', 'pistas_en_tareas', 'classroom_assignment_alumnos', 'classroom_assignments', 'diagnosticos', 'classroom_members']
    for (const tabla of tablasMovidas) {
      const mueve = t.find((c) => new RegExp(`^UPDATE ${tabla}\\b`).test(c.texto))
      expect(mueve, `${tabla} se mueve`).toBeTruthy()
      expect(mueve!.valores[0]).toBe('guest_viejo')
      expect(mueve!.valores).toContain('guest_nuevo')
    }
    expect(t.some((c) => /^INSERT INTO rachas_alumno/.test(c.texto))).toBe(true)
    // lo único que se borra
    const borrados = t.filter((c) => /^DELETE/.test(c.texto)).map((c) => /DELETE FROM (\w+)/.exec(c.texto)![1]).sort()
    expect(borrados).toEqual(['classroom_assignment_alumnos', 'classroom_members'])
    // y la persona nueva queda unida (no se borra), así su cookie sigue funcionando
    const unida = t.find((c) => /^UPDATE users SET claimed_by_user_id/.test(c.texto))!
    expect(unida.valores).toEqual(['guest_viejo', 'guest_nuevo', 'guest_viejo'])
    // BS0b2 · la guarda va PRIMERA y toda sentencia de datos lleva el EXISTS sobre ella (si la guarda no pudo, nada se mueve)
    expect(t[0].texto).toMatch(/^UPDATE users SET claimed_by_user_id/)
    for (const c of t.slice(1)) expect(c.texto, c.texto).toContain('u.claimed_by_user_id = ?')
    // el borrado de tareas en lista va DESPUÉS de moverlas; el de membresías, después de moverlas
    const pos = (re: RegExp) => t.findIndex((c) => re.test(c.texto))
    expect(pos(/^UPDATE classroom_assignment_alumnos/)).toBeLessThan(pos(/^DELETE FROM classroom_assignment_alumnos/))
    expect(pos(/^UPDATE classroom_members/)).toBeLessThan(pos(/^DELETE FROM classroom_members/))
    // ninguna consulta toca a otra persona: todas hablan de las dos y nada más
    for (const c of t) for (const v of c.valores) expect(['guest_viejo', 'guest_nuevo']).toContain(v)
  })

  it('BS0b2 · con las columnas de la 073 pasan también las materias personales y sus resultados (archivando antes las repetidas)', async () => {
    con075()
    par()
    lee(/information_schema\.tables/, ['autodidacta_resultados', 'autodidacta_usos', 'opiniones_materia'].map((table_name) => ({ table_name })))
    lee(/information_schema\.columns/, [{ column_name: 'personal' }, { column_name: 'programa_compartido_id' }])
    await unirMiembros('doc', 4, 1, 2)
    const t = transacciones[0]
    const pos = (re: RegExp) => t.findIndex((c) => re.test(c.texto))
    expect(pos(/^UPDATE teacher_programs g SET status = 'archived'/)).toBeGreaterThan(-1)
    expect(pos(/^UPDATE teacher_programs g SET status = 'archived'/)).toBeLessThan(pos(/^UPDATE teacher_programs SET user_id/))
    for (const tabla of ['autodidacta_resultados', 'autodidacta_usos', 'opiniones_materia']) expect(pos(new RegExp(`^UPDATE ${tabla} SET user_id`)), tabla).toBeGreaterThan(-1)
  })

  it('BZ1 · con la columna curso_id (076) suelta el curso de la materia de la persona nueva ANTES de moverla, y archivar también lo suelta', async () => {
    con075()
    par()
    lee(/information_schema\.tables/, ['autodidacta_resultados'].map((table_name) => ({ table_name })))
    lee(/information_schema\.columns/, [{ column_name: 'personal' }, { column_name: 'programa_compartido_id' }, { column_name: 'curso_id' }])
    await unirMiembros('doc', 4, 1, 2)
    const t = transacciones[0]
    const pos = (re: RegExp) => t.findIndex((c) => re.test(c.texto))
    const suelta = pos(/^UPDATE teacher_programs SET curso_id = NULL, compartir_con_profe = FALSE/)
    expect(suelta).toBeGreaterThan(-1)
    expect(suelta).toBeLessThan(pos(/^UPDATE teacher_programs SET user_id/))
    // lleva el EXISTS de la guarda como toda sentencia de datos, y solo toca las que tienen curso
    expect(t[suelta].texto).toContain('u.claimed_by_user_id = ?')
    expect(t[suelta].texto).toContain('curso_id IS NOT NULL')
    expect(t[pos(/^UPDATE teacher_programs g SET status = 'archived'/)].texto).toMatch(/curso_id = NULL, compartir_con_profe = FALSE, retirado_en = CASE WHEN compartir_con_profe THEN NOW\(\) ELSE retirado_en END/)
    for (const c of t.slice(1)) expect(c.texto, c.texto).toContain('u.claimed_by_user_id = ?')
  })

  it('BZ1 · sin curso_id (sin la 076) la unión no nombra curso_id', async () => {
    con075()
    par()
    lee(/information_schema\.tables/, ['autodidacta_resultados'].map((table_name) => ({ table_name })))
    lee(/information_schema\.columns/, [{ column_name: 'personal' }, { column_name: 'programa_compartido_id' }])
    await unirMiembros('doc', 4, 1, 2)
    expect(transacciones[0].some((c) => /curso_id/.test(c.texto))).toBe(false)
  })

  it('BS0b2 · sin la 073 (sin `personal`) las tablas de la 072 y la 040/041 se mueven igual, y teacher_programs no se toca', async () => {
    con075()
    par()
    lee(/information_schema\.tables/, ['autodidacta_resultados', 'autodidacta_usos', 'opiniones_materia', 'informes_compartidos', 'feedback_reports', 'reparto_practicas'].map((table_name) => ({ table_name })))
    // information_schema.columns: vacío
    await unirMiembros('doc', 4, 1, 2)
    const t = transacciones[0]
    for (const tabla of ['autodidacta_resultados', 'autodidacta_usos', 'opiniones_materia', 'feedback_reports', 'reparto_practicas']) {
      expect(t.some((c) => new RegExp(`^UPDATE ${tabla} SET`).test(c.texto)), tabla).toBe(true)
    }
    expect(t.some((c) => /^UPDATE informes_compartidos SET alumno_id/.test(c.texto))).toBe(true)
    expect(t.some((c) => /teacher_programs/.test(c.texto))).toBe(false)
  })

  it('lo que ya tenía la persona vieja (la misma tarea, la misma clave de aviso, la ficha de la misma docente) no se pisa', async () => {
    con075()
    par()
    lee(/information_schema\.tables/, tablasOpcionales.map((table_name) => ({ table_name })))
    await unirMiembros('doc', 4, 1, 2)
    const t = transacciones[0]
    expect(t.find((c) => /^UPDATE classroom_assignment_alumnos/.test(c.texto))!.texto).toContain('NOT EXISTS')
    expect(t.find((c) => /^UPDATE avisos_guardados/.test(c.texto))!.texto).toContain('e.clave = g.clave')
    expect(t.find((c) => /^UPDATE fichas_alumno/.test(c.texto))!.texto).toContain('e.teacher_id = fichas_alumno.teacher_id')
    expect(t.find((c) => /^UPDATE classroom_members/.test(c.texto))!.texto).toContain('NOT EXISTS')
  })

  it('una branch sin las tablas nuevas (060, 063, 057...) une igual: esas tablas no se tocan', async () => {
    con075()
    par()
    lee(/information_schema\.tables/, [])
    expect(await unirMiembros('doc', 4, 1, 2)).toBe('ok')
    const t = transacciones[0]
    for (const tabla of tablasOpcionales) expect(t.some((c) => c.texto.includes(tabla)), tabla).toBe(false)
    expect(t.some((c) => /^UPDATE quiz_attempts/.test(c.texto))).toBe(true)
  })

  it('unir dos veces: la segunda no encuentra la membresía nueva (ya no existe) y no escribe nada', async () => {
    con075()
    par()
    lee(/information_schema\.tables/, [])
    expect(await unirMiembros('doc', 4, 1, 2)).toBe('ok')
    lecturas.length = 0
    con075() // ahora el par ya no existe
    expect(await unirMiembros('doc', 4, 1, 2)).toBe('no_encontrado')
    expect(transacciones).toHaveLength(1)
  })

  it('COM2e · con la 080, lo que le salió del banco pasa a la persona vieja (una sola fila si las dos la tenían) y se borra lo de la nueva, con la guarda', async () => {
    con075()
    par()
    lee(/to_regclass\('banco_programa_preguntas'\)/, [{ preguntas: 'a', servidas: 'b', lotes: 'c' }])
    lee(/information_schema\.tables/, [])
    await unirMiembros('doc', 4, 1, 2)
    const t = transacciones[0]
    const ins = t.findIndex((c) => /^INSERT INTO banco_programa_servidas/.test(c.texto))
    const del = t.findIndex((c) => /^DELETE FROM banco_programa_servidas/.test(c.texto))
    expect(ins).toBeGreaterThan(0)
    expect(del).toBeGreaterThan(ins)
    expect(t[ins].texto).toContain('ON CONFLICT (user_id, pregunta_id) DO NOTHING')
    expect(t[ins].texto).toContain('u.claimed_by_user_id = ?')
    expect(t[del].texto).toContain('u.claimed_by_user_id = ?')
    expect(t[ins].valores[0]).toBe('guest_viejo')
  })

  it('COM2e · sin la 080 la unión es la de hoy: no nombra el banco', async () => {
    con075()
    par()
    lee(/information_schema\.tables/, [])
    expect(await unirMiembros('doc', 4, 1, 2)).toBe('ok')
    expect(transacciones[0].some((c) => /banco_programa_servidas/.test(c.texto))).toBe(false)
  })
})

describe('COM6a · al unir, las respuestas de «¿Cómo te fue?» pasan a la persona vieja', () => {
  const par = () => lee(/SELECT m\.id, m\.user_id/, [{ id: 1, user_id: 'guest_viejo' }, { id: 2, user_id: 'guest_nuevo' }])
  it('con la 082: copia con ON CONFLICT DO NOTHING y borra lo de la nueva, las dos con la guarda', async () => {
    con075()
    par()
    lee(/to_regclass\('resultados_de_examen'\)/, [{ tabla: 'resultados_de_examen' }])
    lee(/information_schema\.tables/, [])
    await unirMiembros('doc', 4, 1, 2)
    const t = transacciones[0]
    const ins = t.findIndex((c) => /^INSERT INTO resultados_de_examen/.test(c.texto))
    const del = t.findIndex((c) => /^DELETE FROM resultados_de_examen/.test(c.texto))
    expect(ins).toBeGreaterThan(0)
    expect(del).toBeGreaterThan(ins)
    expect(t[ins].texto).toContain('ON CONFLICT (user_id, materia_id, turno) DO NOTHING')
    expect(t[ins].texto).toContain('u.claimed_by_user_id = ?')
    expect(t[del].texto).toContain('u.claimed_by_user_id = ?')
    expect(t[ins].valores[0]).toBe('guest_viejo')
  })

  it('sin la 082 la unión es la de hoy: no nombra la tabla', async () => {
    con075()
    par()
    lee(/information_schema\.tables/, [])
    expect(await unirMiembros('doc', 4, 1, 2)).toBe('ok')
    expect(transacciones[0].some((c) => /resultados_de_examen/.test(c.texto))).toBe(false)
  })
})
