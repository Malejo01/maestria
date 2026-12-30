/**
 * LS290 · Un invitado que crea su cuenta se lleva lo individual que tenía: las tareas para varios alumnos (052) también.
 * Si la fila de la lista quedara con el id del invitado, la tarea seguiría siendo «para varios» pero la cuenta nueva
 * ya no estaría en la lista y dejaría de verla.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const m = vi.hoisted(() => ({ sentencias: [] as string[], hay052: true, hay028: true, hay076: false, hay079: false, hay080: false, hay082: false, error076: false, faltan: [] as string[] }))
vi.mock('@/lib/db', () => {
  const texto = (strings: TemplateStringsArray) => strings.join('?').replace(/\s+/g, ' ').trim()
  const sql = Object.assign(
    async (strings: TemplateStringsArray) => {
      const t = texto(strings)
      m.sentencias.push(t)
      if (t.includes("table_name = 'autodidacta_resultados'")) return m.hay079 ? [{ hay: 1 }] : []
      if (t.includes("to_regclass('classroom_assignment_alumnos')")) return [{ tabla: m.hay052 ? 'classroom_assignment_alumnos' : null, marca: m.hay052 }]
      if (t.includes("to_regclass('resultados_de_examen')")) return m.hay082 ? [{ tabla: 'resultados_de_examen' }] : []
      if (t.includes("to_regclass('banco_programa_preguntas')")) return m.hay080 ? [{ preguntas: 'a', servidas: 'b', lotes: 'c' }] : []
      if (t.includes("to_regclass('cursos_institucion')") && m.error076) throw Object.assign(new Error('red'), { code: '08006' })
      if (t.includes("to_regclass('cursos_institucion')")) return [{ tabla: m.hay076 ? 'cursos_institucion' : null, columna: m.hay076 ? 1 : null }]
      if (m.faltan.includes('__romper__') && t.includes('UPDATE autodidacta_usos')) throw Object.assign(new Error('la base se cayó'), { code: '08006' })
      if (m.faltan.some((f) => f !== '__romper__' && t.includes(`UPDATE ${f}`))) throw Object.assign(new Error('no existe'), { code: '42P01' })
      if (t.includes('LIMIT 0') && !m.hay028) throw Object.assign(new Error('no existe'), { code: '42703' })
      return []
    },
    {
      transaction: async (consultas: Promise<unknown>[]) => Promise.all(consultas),
    },
  )
  return { sql }
})

// tieneLa052 recuerda el sí en el módulo: cada prueba lo carga de nuevo.
async function traspasarDeInvitadoACuenta(a: string, b: string) {
  vi.resetModules() // también olvida lo que recuerda tieneLa076
  return (await import('@/lib/destinatario-server')).traspasarDeInvitadoACuenta(a, b)
}

beforeEach(() => {
  m.sentencias = []
  m.hay052 = true
  m.hay028 = true
  m.hay076 = false
  m.hay079 = false
  m.hay080 = false
  m.hay082 = false
  m.error076 = false
  m.faltan = []
})

// El primer import en frío pasa de 15 s con la máquina cargada (EQB7.2b, como EQB5.1).
describe('LS290 · traspasarDeInvitadoACuenta', { timeout: 60_000 }, () => {
  it('con la 052, las listas de «tarea para varios» del invitado pasan a la cuenta y no queda fila con el invitado', async () => {
    await traspasarDeInvitadoACuenta('invitado-1', 'cuenta-1')
    const lista = m.sentencias.filter((s) => s.includes('classroom_assignment_alumnos') && !s.includes('to_regclass'))
    expect(lista.some((s) => /UPDATE classroom_assignment_alumnos/.test(s))).toBe(true)
    expect(lista.some((s) => /DELETE FROM classroom_assignment_alumnos WHERE user_id =/.test(s))).toBe(true)
  })

  it('sin la 052 no toca esa tabla', async () => {
    m.hay052 = false
    await traspasarDeInvitadoACuenta('invitado-1', 'cuenta-1')
    expect(m.sentencias.filter((s) => /classroom_assignment_alumnos/.test(s) && !s.includes('to_regclass'))).toEqual([])
  })

  it('sigue pasando las tareas y los diagnósticos individuales (028)', async () => {
    await traspasarDeInvitadoACuenta('invitado-1', 'cuenta-1')
    expect(m.sentencias.some((s) => /UPDATE classroom_assignments SET solo_user_id/.test(s))).toBe(true)
    expect(m.sentencias.some((s) => /UPDATE diagnosticos SET user_id/.test(s))).toBe(true)
  })

  it('sin la 028 igual pasa la lista de la 052', async () => {
    m.hay028 = false
    await traspasarDeInvitadoACuenta('invitado-1', 'cuenta-1')
    expect(m.sentencias.some((s) => /UPDATE classroom_assignment_alumnos/.test(s))).toBe(true)
    expect(m.sentencias.some((s) => /UPDATE classroom_assignments SET solo_user_id/.test(s))).toBe(false)
  })
})

describe('BV5 · traspasarDeInvitadoACuenta con las materias del portal', () => {
  const sinLaTabla = (tabla: string) => {
    m.faltan = [tabla]
  }

  it('primero archiva las materias que la cuenta ya tiene (índice único 073), después mueve las personales y lo que cuelga', async () => {
    await traspasarDeInvitadoACuenta('invitado-1', 'cuenta-1')
    const orden = m.sentencias.map((s, i) => ({ s, i }))
    const archiva = orden.find(({ s }) => /UPDATE teacher_programs g SET status = 'archived'/.test(s) && /programa_compartido_id = g\.programa_compartido_id/.test(s))
    const mueve = orden.find(({ s }) => /UPDATE teacher_programs SET user_id = \?,/.test(s) && /personal = TRUE/.test(s))
    expect(archiva).toBeTruthy()
    expect(mueve).toBeTruthy()
    expect(archiva!.i).toBeLessThan(mueve!.i)
    for (const tabla of ['autodidacta_resultados', 'autodidacta_usos', 'opiniones_materia']) {
      expect(m.sentencias.some((s) => new RegExp(`UPDATE ${tabla} SET user_id = \\?`).test(s))).toBe(true)
    }
  })

  it('solo mueve lo personal del invitado (nunca las materias de docente)', async () => {
    await traspasarDeInvitadoACuenta('invitado-1', 'cuenta-1')
    const mueve = m.sentencias.find((s) => /UPDATE teacher_programs SET user_id/.test(s))!
    expect(mueve).toMatch(/personal = TRUE/)
    expect(mueve).toMatch(/WHERE user_id = \?/)
  })

  it('sin las migraciones de las materias (tabla o columna que falta) no falla y sigue con lo demás', async () => {
    sinLaTabla('opiniones_materia')
    await expect(traspasarDeInvitadoACuenta('invitado-1', 'cuenta-1')).resolves.toBeUndefined()
    expect(m.sentencias.some((s) => /UPDATE diagnosticos SET user_id/.test(s))).toBe(true)
  })

  it('un error que no es de migración sí se propaga (el claim responde 500 y se puede reintentar)', async () => {
    m.faltan = ['__romper__']
    await expect(traspasarDeInvitadoACuenta('invitado-1', 'cuenta-1')).rejects.toThrow('la base se cayó')
  })
})

describe('BZ1 · el claim y los cursos (076)', () => {
  it('con la 076, las materias del invitado en un curso lo sueltan y apagan el consentimiento ANTES de moverse', async () => {
    m.hay076 = true
    await traspasarDeInvitadoACuenta('invitado-1', 'cuenta-1')
    const suelta = m.sentencias.findIndex((s) => /UPDATE teacher_programs SET curso_id = NULL, compartir_con_profe = FALSE/.test(s))
    const mueve = m.sentencias.findIndex((s) => /UPDATE teacher_programs SET user_id/.test(s))
    expect(suelta).toBeGreaterThan(-1)
    expect(suelta).toBeLessThan(mueve)
    expect(m.sentencias[suelta]).toContain('curso_id IS NOT NULL')
    // solo las que tienen curso: el consentimiento de BR3 del invitado sin curso no se toca
    expect(m.sentencias[suelta]).toContain('personal = TRUE')
  })
  it('con la 076, archivar una duplicada también suelta el curso', async () => {
    m.hay076 = true
    await traspasarDeInvitadoACuenta('invitado-1', 'cuenta-1')
    const archiva = m.sentencias.find((s) => /UPDATE teacher_programs g SET status = 'archived'/.test(s))!
    expect(archiva).toMatch(/curso_id = NULL, compartir_con_profe = FALSE, retirado_en = CASE WHEN compartir_con_profe THEN NOW\(\) ELSE retirado_en END/)
  })
  it('sin la 076, el claim es el de siempre: no nombra curso_id', async () => {
    await traspasarDeInvitadoACuenta('invitado-1', 'cuenta-1')
    expect(m.sentencias.some((s) => /curso_id/.test(s) && !s.includes('to_regclass'))).toBe(false)
    expect(m.sentencias.some((s) => /UPDATE teacher_programs g SET status = 'archived', updated_at/.test(s))).toBe(true)
  })
})

describe('BZ1 · A1 · si la válvula de la 076 no puede preguntar, el claim no cae a la rama sin guarda', () => {
  it('el traspaso falla (se puede reintentar) y no mueve ninguna materia', async () => {
    m.error076 = true
    await expect(traspasarDeInvitadoACuenta('invitado-1', 'cuenta-1')).rejects.toThrow()
    expect(m.sentencias.some((s) => /UPDATE teacher_programs/.test(s))).toBe(false)
  })
})

describe('CZ2 · con la 079, los resultados de la duplicada pasan a la materia de la cuenta antes de archivarla', () => {
  const juntar = () => m.sentencias.findIndex((s) => /^UPDATE autodidacta_resultados r SET program_id = e\.id, movido_de = g\.id/.test(s))
  const archiva = () => m.sentencias.findIndex((s) => /^UPDATE teacher_programs g SET status = 'archived'/.test(s))

  it('el UPDATE de los resultados sale ANTES del que archiva y anota movido_de', async () => {
    m.hay079 = true
    await traspasarDeInvitadoACuenta('invitado-1', 'cuenta-1')
    expect(juntar()).toBeGreaterThan(-1)
    expect(juntar()).toBeLessThan(archiva())
    expect(m.sentencias[juntar()]).toContain('movido_de = g.id')
  })
  it('filtra por la invitada, por el mismo programa compartido y por una materia activa y personal de la cuenta', async () => {
    m.hay079 = true
    await traspasarDeInvitadoACuenta('invitado-1', 'cuenta-1')
    const t = m.sentencias[juntar()]
    expect(t).toContain('r.user_id = ?')
    expect(t).toContain('g.user_id = ?')
    // C667: sin filtro de estado sobre la invitada (la unión archiva materias); la destino, la de la cuenta o, si no tiene, la suya.
    expect(t).toContain('g.personal = TRUE AND g.programa_compartido_id IS NOT NULL')
    expect(t).toContain("e.personal = TRUE AND e.status = 'active' AND e.programa_compartido_id = g.programa_compartido_id AND e.id <> g.id")
    expect(t).toContain('(e.user_id = ? OR (e.user_id = ? AND NOT EXISTS (')
  })
  it('el paso de los resultados no toca usos, trabajos prácticos ni opiniones; los de diagnóstico se mudan de materia en su propio paso (L54)', async () => {
    m.hay079 = true
    await traspasarDeInvitadoACuenta('invitado-1', 'cuenta-1')
    expect(m.sentencias[juntar()]).not.toMatch(/autodidacta_usos|trabajos_entregados|opiniones_materia|quiz_attempts/)
    for (const tabla of ['autodidacta_usos', 'trabajos_entregados', 'opiniones_materia']) {
      const t = m.sentencias.filter((s) => s.startsWith(`UPDATE ${tabla}`) && !s.startsWith('UPDATE autodidacta_usos u SET program_id'))
      const soloHoy = tabla === 'autodidacta_usos' ? " AND (tipo = 'diagnostico' OR creado_el >= ?::timestamptz)" : ''
      expect(t).toEqual([`UPDATE ${tabla} SET user_id = ? WHERE user_id = ?${soloHoy}`])
    }
  })
  it('con la 079, lo de siempre sigue: archiva y mueve las materias y los resultados por user_id', async () => {
    m.hay079 = true
    await traspasarDeInvitadoACuenta('invitado-1', 'cuenta-1')
    expect(archiva()).toBeGreaterThan(-1)
    expect(m.sentencias).toContain('UPDATE autodidacta_resultados SET user_id = ? WHERE user_id = ?')
  })
  it('sin la 079 no nombra movido_de y las sentencias de las materias son las de hoy, carácter por carácter', async () => {
    await traspasarDeInvitadoACuenta('invitado-1', 'cuenta-1')
    expect(m.sentencias.some((s) => s.includes('movido_de') && !s.includes('information_schema'))).toBe(false)
    expect(m.sentencias.filter((s) => /^UPDATE (teacher_programs|autodidacta_|trabajos_|opiniones_)/.test(s))).toEqual([
      'UPDATE autodidacta_usos u SET program_id = e.id FROM teacher_programs g, teacher_programs e WHERE u.user_id = ? AND (u.tipo = \'diagnostico\' OR u.creado_el >= ?::timestamptz) AND u.program_id = g.id AND g.user_id = ? AND g.personal = TRUE AND g.programa_compartido_id IS NOT NULL AND e.personal = TRUE AND e.status = \'active\' AND e.programa_compartido_id = g.programa_compartido_id AND e.id <> g.id AND (e.user_id = ? OR (e.user_id = ? AND NOT EXISTS ( SELECT 1 FROM teacher_programs y WHERE y.user_id = ? AND y.personal = TRUE AND y.status = \'active\' AND y.programa_compartido_id = g.programa_compartido_id ))) AND NOT EXISTS ( SELECT 1 FROM autodidacta_usos x WHERE x.user_id = e.user_id AND x.program_id = e.id AND x.tipo = u.tipo AND x.creado_el = u.creado_el )',
      "UPDATE teacher_programs g SET status = 'archived', updated_at = NOW() WHERE g.user_id = ? AND g.personal = TRUE AND g.status = 'active' AND g.programa_compartido_id IS NOT NULL AND EXISTS ( SELECT 1 FROM teacher_programs e WHERE e.user_id = ? AND e.personal = TRUE AND e.status = 'active' AND e.programa_compartido_id = g.programa_compartido_id )",
      'UPDATE teacher_programs SET user_id = ?, updated_at = NOW() WHERE user_id = ? AND personal = TRUE',
      'UPDATE autodidacta_resultados SET user_id = ? WHERE user_id = ?',
      "UPDATE autodidacta_usos SET user_id = ? WHERE user_id = ? AND (tipo = 'diagnostico' OR creado_el >= ?::timestamptz)",
      'UPDATE trabajos_entregados SET user_id = ? WHERE user_id = ?',
      'UPDATE opiniones_materia SET user_id = ? WHERE user_id = ?',
    ])
  })
})

describe('DC1 · consultasDelTraspasoDeInvitado', () => {
  const escriben = (sentencias: string[]) => sentencias.filter((s) => /^(UPDATE|DELETE|INSERT)/.test(s))

  const combinaciones = [false, true].flatMap((la076) =>
    [false, true].flatMap((la079) => [false, true].flatMap((la052) => [false, true].map((la028) => ({ la076, la079, la052, la028 })))),
  )

  it.each(combinaciones)('5 · arma las mismas sentencias que traspasarDeInvitadoACuenta, en el mismo orden y carácter por carácter (%o)', async (v) => {
    m.hay076 = v.la076
    m.hay079 = v.la079
    m.hay052 = v.la052
    m.hay028 = v.la028
    await traspasarDeInvitadoACuenta('invitado-1', 'cuenta-1')
    const deHoy = escriben(m.sentencias)

    m.sentencias = []
    vi.resetModules()
    const { consultasDelTraspasoDeInvitado } = await import('@/lib/destinatario-server')
    const armadas = consultasDelTraspasoDeInvitado('invitado-1', 'cuenta-1', v)
    await Promise.all(armadas)
    expect(armadas.length).toBe(deHoy.length)
    expect(escriben(m.sentencias)).toEqual(deHoy)
    expect(deHoy.length).toBeGreaterThan(0)
  })

  it('2 · con todas las migraciones, el orden es: soltar curso, movido_de, archivar, mover teacher_programs, lo demás de las materias, listas, individual', async () => {
    vi.resetModules()
    const { consultasDelTraspasoDeInvitado } = await import('@/lib/destinatario-server')
    m.sentencias = []
    await Promise.all(consultasDelTraspasoDeInvitado('invitado-1', 'cuenta-1', { la076: true, la079: true, la052: true, la028: true }))
    const orden = escriben(m.sentencias)
    const donde = (re: RegExp) => orden.findIndex((s) => re.test(s))
    const claves = [
      /UPDATE teacher_programs SET curso_id = NULL/,
      /UPDATE autodidacta_resultados r SET program_id = e\.id, movido_de/,
      /UPDATE autodidacta_usos u SET program_id/,
      /UPDATE teacher_programs g SET status = 'archived'/,
      /UPDATE teacher_programs SET user_id/,
      /UPDATE autodidacta_resultados SET user_id/,
      /UPDATE autodidacta_usos SET user_id/,
      /UPDATE trabajos_entregados/,
      /UPDATE opiniones_materia/,
      /UPDATE classroom_assignment_alumnos g/,
      /DELETE FROM classroom_assignment_alumnos/,
      /UPDATE classroom_assignments SET solo_user_id/,
      /UPDATE diagnosticos/,
    ]
    const posiciones = claves.map(donde)
    expect(posiciones.every((p) => p >= 0)).toBe(true)
    expect([...posiciones].sort((a, b) => a - b)).toEqual(posiciones)
  })

  it('no hace ninguna lectura: solo las sentencias que escriben', async () => {
    vi.resetModules()
    const { consultasDelTraspasoDeInvitado } = await import('@/lib/destinatario-server')
    m.sentencias = []
    await Promise.all(consultasDelTraspasoDeInvitado('invitado-1', 'cuenta-1', { la076: false, la079: false, la052: false, la028: false }))
    expect(m.sentencias.every((s) => /^UPDATE/.test(s))).toBe(true)
  })
})

describe('COM2e · con la 080, lo que le salió del banco del programa pasa a la cuenta', () => {
  const insert = () => m.sentencias.findIndex((s) => /^INSERT INTO banco_programa_servidas/.test(s))
  const borra = () => m.sentencias.findIndex((s) => /^DELETE FROM banco_programa_servidas/.test(s))

  it('1 · copia las servidas del invitado a la cuenta (ON CONFLICT DO NOTHING: una sola fila si las dos la tenían) y después borra las del invitado', async () => {
    m.hay080 = true
    await traspasarDeInvitadoACuenta('invitado-1', 'cuenta-1')
    expect(insert()).toBeGreaterThan(-1)
    expect(m.sentencias[insert()]).toContain('SELECT ?, pregunta_id, servida_el FROM banco_programa_servidas WHERE user_id = ?')
    expect(m.sentencias[insert()]).toContain('ON CONFLICT (user_id, pregunta_id) DO NOTHING')
    expect(borra()).toBeGreaterThan(insert())
    expect(m.sentencias[borra()]).toBe('DELETE FROM banco_programa_servidas WHERE user_id = ?')
  })

  it('1b · la versión en una sola transacción (consultasDelTraspasoDeInvitado) lleva las mismas dos sentencias, después de las listas y antes de lo individual', async () => {
    vi.resetModules()
    const { consultasDelTraspasoDeInvitado } = await import('@/lib/destinatario-server')
    m.sentencias = []
    const armadas = consultasDelTraspasoDeInvitado('invitado-1', 'cuenta-1', { la076: false, la079: false, la052: true, la028: true, la080: true })
    await Promise.all(armadas)
    const orden = m.sentencias.filter((s) => /^(UPDATE|DELETE|INSERT)/.test(s))
    const donde = (re: RegExp) => orden.findIndex((s) => re.test(s))
    expect(donde(/^DELETE FROM classroom_assignment_alumnos/)).toBeLessThan(donde(/^INSERT INTO banco_programa_servidas/))
    expect(donde(/^INSERT INTO banco_programa_servidas/)).toBeLessThan(donde(/^DELETE FROM banco_programa_servidas/))
    expect(donde(/^DELETE FROM banco_programa_servidas/)).toBeLessThan(donde(/^UPDATE classroom_assignments SET solo_user_id/))
  })

  it('2 · sin la 080 el traspaso es el de hoy: no nombra el banco y no lanza', async () => {
    await expect(traspasarDeInvitadoACuenta('invitado-1', 'cuenta-1')).resolves.toBeUndefined()
    expect(m.sentencias.some((s) => /banco_programa_servidas/.test(s) && !s.includes('to_regclass'))).toBe(false)
    vi.resetModules()
    const { consultasDelTraspasoDeInvitado } = await import('@/lib/destinatario-server')
    const armadas = consultasDelTraspasoDeInvitado('invitado-1', 'cuenta-1', { la076: true, la079: true, la052: true, la028: true })
    const conLaValvulaEnFalso = consultasDelTraspasoDeInvitado('invitado-1', 'cuenta-1', { la076: true, la079: true, la052: true, la028: true, la080: false })
    expect(conLaValvulaEnFalso.length).toBe(armadas.length)
    await Promise.all([...armadas, ...conLaValvulaEnFalso])
    expect(m.sentencias.some((s) => /banco_programa_servidas/.test(s) && !s.includes('to_regclass'))).toBe(false)
  })
})

describe('COM6a · con la 082, las respuestas de «¿Cómo te fue?» pasan a la cuenta', () => {
  const insert = () => m.sentencias.findIndex((s) => /^INSERT INTO resultados_de_examen/.test(s))
  const borra = () => m.sentencias.findIndex((s) => /^DELETE FROM resultados_de_examen/.test(s))

  it('6 · copia las respuestas del invitado a la cuenta (ON CONFLICT DO NOTHING) y después borra las del invitado', async () => {
    m.hay082 = true
    await traspasarDeInvitadoACuenta('invitado-1', 'cuenta-1')
    expect(insert()).toBeGreaterThan(-1)
    expect(m.sentencias[insert()]).toContain('FROM resultados_de_examen WHERE user_id = ?')
    expect(m.sentencias[insert()]).toContain('ON CONFLICT (user_id, materia_id, turno) DO NOTHING')
    expect(borra()).toBeGreaterThan(insert())
    expect(m.sentencias[borra()]).toBe('DELETE FROM resultados_de_examen WHERE user_id = ?')
  })

  it('6b · la versión en una sola transacción lleva las mismas dos sentencias, después de las materias', async () => {
    vi.resetModules()
    const { consultasDelTraspasoDeInvitado } = await import('@/lib/destinatario-server')
    m.sentencias = []
    await Promise.all(consultasDelTraspasoDeInvitado('invitado-1', 'cuenta-1', { la076: false, la079: false, la052: true, la028: true, la082: true }))
    const orden = m.sentencias.filter((s) => /^(UPDATE|DELETE|INSERT)/.test(s))
    const donde = (re: RegExp) => orden.findIndex((s) => re.test(s))
    expect(donde(/^UPDATE teacher_programs SET user_id/)).toBeLessThan(donde(/^INSERT INTO resultados_de_examen/))
    expect(donde(/^INSERT INTO resultados_de_examen/)).toBeLessThan(donde(/^DELETE FROM resultados_de_examen/))
  })

  it('7 · sin la 082 el traspaso es el de hoy: no nombra la tabla y no lanza', async () => {
    await expect(traspasarDeInvitadoACuenta('invitado-1', 'cuenta-1')).resolves.toBeUndefined()
    expect(m.sentencias.some((s) => /resultados_de_examen/.test(s) && !s.includes('to_regclass'))).toBe(false)
    vi.resetModules()
    const { consultasDelTraspasoDeInvitado } = await import('@/lib/destinatario-server')
    await Promise.all(consultasDelTraspasoDeInvitado('invitado-1', 'cuenta-1', { la076: true, la079: true, la052: true, la028: true, la082: false }))
    expect(m.sentencias.some((s) => /resultados_de_examen/.test(s) && !s.includes('to_regclass'))).toBe(false)
  })
})
