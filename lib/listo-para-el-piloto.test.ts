import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { esSoloLectura } from './lectura-del-piloto'
import {
  CONSULTA_ENTORNO, CONSULTA_MIGRACIONES, consultaDeInstitutos, estadoGeneral, institutoDeLaFila, MIGRACIONES, migracionesDeLasFilas, QUE_CREA, revisar,
  type FilaDeInstituto, type FilasDelPiloto,
} from './listo-para-el-piloto'

const instituto = (p: Partial<FilaDeInstituto> = {}): FilaDeInstituto => ({
  id: 3, portalActivo: true, programas: 2, publicados: 2, publicadosSuperior: 1, docentes: 2, invitacionesVigentes: 1, invitacionesVencidas: 0,
  cursosAbiertos: 1, cursosConLinkVigente: 1, cursosSobreProgramaQueNoCumple: 0, publicadosConBanco: 2, ...p,
})
const filas = (p: Partial<FilasDelPiloto> = {}): FilasDelPiloto => ({
  entorno: { marca: 'staging', origenCoincide: true },
  migraciones: { '074': true, '075': true, '076': true, '077': true, '078': true, '079': true, '080': true, '081': true, '082': true, '083': true },
  institutos: [instituto()],
  ...p,
})

/** L8-3 · `true` si `user_id` aparece en otro lado que no sea, dentro de un EXISTS (...), comparado con otra columna. */
function userIdFueraDeLugar(consulta: string): boolean {
  let resto = consulta
  const bloques: string[] = []
  for (let desde = resto.search(/\bEXISTS\s*\(/i); desde >= 0; desde = resto.search(/\bEXISTS\s*\(/i)) {
    let fin = resto.indexOf('(', desde)
    for (let nivel = 0; fin < resto.length; fin++) {
      if (resto[fin] === '(') nivel++
      else if (resto[fin] === ')' && --nivel === 0) break
    }
    bloques.push(resto.slice(desde, fin + 1))
    resto = `${resto.slice(0, desde)} TRUE ${resto.slice(fin + 1)}`
  }
  const columna = String.raw`[a-z_]+\.[a-z_]+`
  const comparacion = new RegExp(String.raw`\b(WHERE|AND)\s+(${columna} = [a-z_]+\.user_id|[a-z_]+\.user_id = ${columna})(?![\w.])`, 'gi')
  return [resto, ...bloques.map((b) => b.replace(comparacion, '$1 TRUE'))].some((t) => /user_id/i.test(t))
}

describe('CZ3a · revisar', () => {
  it('un instituto con portal, 2 docentes y solo programas de Secundario: falta, con «0 programas que sirvan para cursos»', () => {
    // Mutación anotada: contar `publicados` en vez de `publicadosSuperior` pone en rojo este caso.
    const items = revisar(filas({ institutos: [instituto({ programas: 3, publicados: 3, publicadosSuperior: 0, cursosAbiertos: 0, cursosConLinkVigente: 0 })] }))
    const falta = items.filter((i) => i.estado === 'falta')
    expect(falta).toHaveLength(1)
    expect(falta[0].que).toBe('instituto 3')
    expect(falta[0].detalle).toContain('0 programas que sirvan para cursos')
    expect(estadoGeneral(items)).toBe('falta')
  })

  it('con el portal apagado, no es una falta', () => {
    const items = revisar(filas({ institutos: [instituto({ portalActivo: false, publicadosSuperior: 0 })] }))
    expect(items.some((i) => i.estado === 'falta')).toBe(false)
  })

  it('un curso abierto sobre un programa archivado: aviso', () => {
    const items = revisar(filas({ institutos: [instituto({ cursosSobreProgramaQueNoCumple: 1 })] }))
    expect(items.filter((i) => i.estado !== 'listo').map((i) => [i.que, i.estado])).toEqual([['instituto 3', 'aviso']])
    expect(estadoGeneral(items)).toBe('aviso')
  })

  it('invitaciones vencidas sin ninguna vigente: aviso; con una vigente, no', () => {
    expect(revisar(filas({ institutos: [instituto({ invitacionesVencidas: 2, invitacionesVigentes: 0 })] })).some((i) => i.estado === 'aviso')).toBe(true)
    expect(revisar(filas({ institutos: [instituto({ invitacionesVencidas: 2, invitacionesVigentes: 1 })] })).every((i) => i.estado === 'listo')).toBe(true)
  })

  it('sin la 076: falta. Sin cada una de la 074 a la 078: falta. Sin la 079: aviso', () => {
    for (const m of ['074', '075', '076', '077', '078'] as const) {
      const items = revisar(filas({ migraciones: { ...filas().migraciones, [m]: false } }))
      expect(items.find((i) => i.que === `migración ${m}`)?.estado).toBe('falta')
      expect(estadoGeneral(items)).toBe('falta')
    }
    const sin079 = revisar(filas({ migraciones: { ...filas().migraciones, '079': false } }))
    expect(sin079.find((i) => i.que === 'migración 079')?.estado).toBe('aviso')
    expect(estadoGeneral(sin079)).toBe('aviso')
  })

  it('todo en orden: solo «listo»', () => {
    const items = revisar(filas())
    expect(items.length).toBeGreaterThan(0)
    expect(items.every((i) => i.estado === 'listo')).toBe(true)
    expect(estadoGeneral(items)).toBe('listo')
  })

  it('un clon de producción sin marcar o sin marcador: aviso', () => {
    expect(revisar(filas({ entorno: { marca: 'production', origenCoincide: false } }))[0].estado).toBe('aviso')
    expect(revisar(filas({ entorno: { marca: null, origenCoincide: null } }))[0].estado).toBe('aviso')
  })

  it('sin institutos con slug: aviso', () => {
    expect(revisar(filas({ institutos: [] })).some((i) => i.que === 'institutos' && i.estado === 'aviso')).toBe(true)
  })

  it('la salida no trae nombres: solo el id del instituto y números', () => {
    const texto = JSON.stringify(revisar(filas()))
    expect(texto).not.toMatch(/@|https?:/)
  })
})

describe('CZ3a · de las filas crudas a las del informe', () => {
  it('las migraciones salen de las columnas que existen', () => {
    const hay = migracionesDeLasFilas([
      { table_name: 'instituciones', column_name: 'slug' },
      { table_name: 'cursos_institucion', column_name: 'id' },
    ])
    expect(hay).toEqual({ '074': true, '075': false, '076': true, '077': false, '078': false, '079': false, '080': false, '081': false, '082': false, '083': false })
  })

  it('los conteos que llegan como texto se vuelven números', () => {
    expect(institutoDeLaFila({ id: '5', portal_activo: true, programas: '3', publicados: '2', publicados_superior: '1', docentes: '4' })).toMatchObject({ id: 5, portalActivo: true, programas: 3, publicadosSuperior: 1, docentes: 4, cursosAbiertos: 0 })
  })
})

describe('CZ3a · las consultas son de solo lectura y sin datos de personas', () => {
  const todas = [
    CONSULTA_ENTORNO, CONSULTA_MIGRACIONES,
    consultaDeInstitutos(true, true), consultaDeInstitutos(true, false), consultaDeInstitutos(false, true), consultaDeInstitutos(false, false),
  ]
  it('todas pasan esSoloLectura, y una mutación pegada no', () => {
    for (const c of todas) {
      expect(esSoloLectura(c)).toBe(true)
      expect(esSoloLectura(`${c}; DELETE FROM users`)).toBe(false)
    }
  })

  it('la de institutos no pide nombres, mails, slugs ni tokens', () => {
    const final = consultaDeInstitutos(true, true).split('FROM instituciones i')[0].toLowerCase()
    for (const prohibido of ['i.nombre', 'i.slug', 'email', 'name', 'token_hash,', 'c.nombre', 'descripcion', 'carrera', 'tema_nombre']) {
      expect(final).not.toContain(prohibido)
    }
  })

  it('user_id solo aparece dentro de un EXISTS, comparado con otra columna: nunca en la salida', () => {
    for (const c of todas) expect(userIdFueraDeLugar(c)).toBe(false)
  })

  it('la guardia de user_id atrapa a quien lo ponga en la salida', () => {
    const existe = 'EXISTS (SELECT 1 FROM cursos_institucion c WHERE c.docente_id = m.user_id)'
    expect(userIdFueraDeLugar(`SELECT i.id FROM miembros_institucion m WHERE ${existe}`)).toBe(false)
    for (const mala of [
      `SELECT m.user_id FROM miembros_institucion m WHERE ${existe}`,
      `SELECT COUNT(DISTINCT m.user_id) FROM miembros_institucion m`,
      `SELECT COUNT(*) FROM miembros_institucion m GROUP BY m.user_id`,
      `SELECT EXISTS (SELECT m.user_id FROM miembros_institucion m) AS x`,
      `SELECT 1 WHERE EXISTS (SELECT 1 FROM miembros_institucion m WHERE m.user_id = $1)`,
      `SELECT 1 WHERE EXISTS (SELECT 1 FROM miembros_institucion m WHERE m.user_id = 'abc')`,
      `SELECT 1 WHERE EXISTS (SELECT 1 FROM miembros_institucion m GROUP BY m.user_id)`,
    ]) {
      expect(userIdFueraDeLugar(mala), mala).toBe(true)
    }
  })

  it('cuenta los publicados de nivel Superior mirando el nivel', () => {
    expect(consultaDeInstitutos(true, true)).toMatch(/estado = 'publicado' AND p\.nivel = 'Superior'\)::int AS publicados_superior/)
  })
})

describe('CZ3a · el script', () => {
  const script = readFileSync(join(__dirname, '..', 'scripts', 'qa', 'listo-para-el-piloto.ts'), 'utf8')

  it('usa resolveDbTarget (pide el id del proyecto en producción) y la transacción READ ONLY', () => {
    expect(script).toContain("from '../lib/db-target'")
    expect(script).toContain('resolveDbTarget(')
    expect(script).toContain('readOnly: true')
  })

  it('revisa cada consulta con esSoloLectura antes de conectarse', () => {
    expect(script).toContain('esSoloLectura')
    expect(script.indexOf('esSoloLectura(')).toBeLessThan(script.indexOf('resolveDbTarget('))
  })

  it('no escribe: ninguna sentencia de escritura ni consulta suelta fuera de una transacción de solo lectura', () => {
    const sinComentarios = script.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ')
    expect(sinComentarios).not.toMatch(/\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE)\b/)
    expect(sinComentarios).not.toMatch(/target\.sql`|target\.sql\(/)
    expect(sinComentarios).not.toMatch(/writeFile|appendFile/)
  })

  it('no imprime el host ni el marcador de origen', () => {
    expect(script).not.toMatch(/console\.(log|error)\([^)]*(target\.host|origin_host|target\.url)/)
  })
})

describe('E11 y L8-3 · la línea de docentes', () => {
  const linea = (con076: boolean) => consultaDeInstitutos(con076, false).split('\n').find((l) => l.includes('AS docentes'))!

  it('con la 076: miembros docente más la coordinación con un curso abierto (2 docentes sin curso y la coordinación con uno son 3)', () => {
    // Un solo COUNT sobre los miembros con las dos ramas unidas por OR: las docentes entran tengan o no curso, y la coordinación solo con curso.
    expect(linea(true).trim()).toBe(
      "(SELECT COUNT(*) FROM miembros_institucion m WHERE m.institucion_id = i.id AND (m.rol = 'docente' OR (m.rol = 'coordinacion' "
      + 'AND EXISTS (SELECT 1 FROM cursos_institucion c WHERE c.institucion_id = i.id AND c.docente_id = m.user_id AND c.cerrado_el IS NULL))))::int AS docentes,',
    )
    expect(linea(true)).not.toContain('GREATEST')
  })

  it('sin la 076 no se nombra la tabla', () => {
    expect(linea(false)).toContain("m.rol = 'docente'")
    expect(linea(false)).not.toContain('cursos_institucion')
  })
})

describe('L8-3 · las migraciones 080 a 083', () => {
  it('la lista y lo que crea cada una llegan a la 083', () => {
    expect(MIGRACIONES.slice(-4)).toEqual(['080', '081', '082', '083'])
    expect(Object.keys(QUE_CREA).sort()).toEqual([...MIGRACIONES])
  })

  const columnas = [
    ['banco_programa_preguntas', 'id'], ['banco_programa_servidas', 'pregunta_id'], ['banco_programa_lotes', 'id'],
    ['instituciones', 'calendario'], ['pases_del_instituto', 'id'], ['resultados_de_examen', 'id'], ['avisos_de_pedido', 'id'],
  ].map(([table_name, column_name]) => ({ table_name, column_name }))

  it('cada tabla y columna que se mira está pedida en la consulta', () => {
    for (const c of columnas) {
      expect(CONSULTA_MIGRACIONES).toContain(`'${c.table_name}'`)
      expect(CONSULTA_MIGRACIONES).toContain(`'${c.column_name}'`)
    }
  })

  it('salen de las tablas y columnas que existen; a medias no cuenta', () => {
    expect(migracionesDeLasFilas(columnas)).toMatchObject({ '080': true, '081': true, '082': true, '083': true })
    const sin = (tabla: string) => migracionesDeLasFilas(columnas.filter((c) => c.table_name !== tabla))
    for (const t of ['banco_programa_preguntas', 'banco_programa_servidas', 'banco_programa_lotes']) expect(sin(t)['080']).toBe(false)
    for (const t of ['instituciones', 'pases_del_instituto']) expect(sin(t)['081']).toBe(false)
    expect(sin('resultados_de_examen')['082']).toBe(false)
    expect(sin('avisos_de_pedido')['083']).toBe(false)
  })

  it('sin cada una: aviso, porque la app anda como antes', () => {
    for (const m of ['080', '081', '082', '083'] as const) {
      const items = revisar(filas({ migraciones: { ...filas().migraciones, [m]: false } }))
      expect(items.find((i) => i.que === `migración ${m}`)?.estado).toBe('aviso')
      expect(items.some((i) => i.que === 'migraciones 080 a 083')).toBe(false)
      expect(estadoGeneral(items)).toBe('aviso')
    }
    expect(revisar(filas()).find((i) => i.que === 'migraciones 080 a 083')?.estado).toBe('listo')
  })
})

describe('L8-3 · el banco del programa', () => {
  it('cuenta los publicados con preguntas activas; sin la 080 sale 0 y no se nombra la tabla', () => {
    expect(consultaDeInstitutos(true, true)).toMatch(
      /p\.estado = 'publicado'\s+AND EXISTS \(SELECT 1 FROM banco_programa_preguntas b WHERE b\.programa_id = p\.id AND b\.estado = 'activa'\)\)::int AS publicados_con_banco/,
    )
    expect(consultaDeInstitutos(true, false)).toContain('0 AS publicados_con_banco')
    expect(consultaDeInstitutos(true, false)).not.toContain('banco_programa')
    expect(institutoDeLaFila({ publicados_con_banco: '2' }).publicadosConBanco).toBe(2)
  })

  it('si falta armar alguno: aviso, con dónde se toca', () => {
    const items = revisar(filas({ institutos: [instituto({ publicados: 2, publicadosConBanco: 1 })] }))
    const banco = items.find((i) => i.que === 'banco del instituto 3')!
    expect(banco.estado).toBe('aviso')
    expect(banco.detalle).toContain('1 de 2')
    expect(banco.detalle).toContain('«Armar banco» en /admin/programas/<programa>')
    expect(banco.detalle).toContain('MAESTRIA_BANCO_DEL_PROGRAMA')
    // El renglón del instituto sigue estando.
    expect(items.find((i) => i.que === 'instituto 3')?.estado).toBe('listo')
  })

  it('con todos armados: listo. Sin publicados o sin la 080: no hay renglón del banco', () => {
    expect(revisar(filas()).find((i) => i.que === 'banco del instituto 3')?.estado).toBe('listo')
    const hayBanco = (p: Partial<FilasDelPiloto>) => revisar(filas(p)).some((i) => i.que.startsWith('banco'))
    expect(hayBanco({ institutos: [instituto({ publicados: 0, publicadosSuperior: 0, publicadosConBanco: 0 })] })).toBe(false)
    expect(hayBanco({ migraciones: { ...filas().migraciones, '080': false } })).toBe(false)
  })
})

describe('L8-3 · el script entero con la base simulada', () => {
  it('lee todo en READ ONLY, pasa las migraciones a la consulta e imprime solo conteos', async () => {
    const corridas: { consulta: string; readOnly: unknown }[] = []
    const transaction = async (armar: (txn: { query: (c: string) => string }) => string[], opciones: { readOnly?: boolean }) =>
      armar({ query: (c) => c }).map((consulta) => {
        corridas.push({ consulta, readOnly: opciones.readOnly })
        if (consulta === CONSULTA_ENTORNO) return [{ environment: 'staging', origin_host: null }]
        if (consulta === CONSULTA_MIGRACIONES) {
          return [['instituciones', 'slug'], ['cursos_institucion', 'id'], ['banco_programa_preguntas', 'id'], ['banco_programa_servidas', 'pregunta_id'], ['banco_programa_lotes', 'id']]
            .map(([table_name, column_name]) => ({ table_name, column_name }))
        }
        return [{ id: 7, portal_activo: true, programas: 2, publicados: 2, publicados_superior: 2, docentes: 3, publicados_con_banco: 1 }]
      })
    vi.doMock('../scripts/lib/db-target', () => ({
      normalizeNeonHost: (h: string) => h,
      resolveDbTarget: async () => ({ environment: 'staging', host: 'host-simulado', sql: { transaction } }),
    }))
    const salida = vi.spyOn(console, 'log').mockImplementation(() => {})
    const argv = process.argv
    process.argv = [...argv, '--json']
    try {
      await import('../scripts/qa/listo-para-el-piloto')
      await vi.waitFor(() => expect(salida).toHaveBeenCalled())
      const json = JSON.parse(String(salida.mock.calls[0][0])) as { items: { que: string; detalle: string }[] }
      expect(corridas.map((c) => c.readOnly)).toEqual([true, true, true])
      expect(corridas[2].consulta).toBe(consultaDeInstitutos(true, true))
      expect(json.items.find((i) => i.que === 'instituto 7')?.detalle).toContain('3 docentes')
      expect(json.items.find((i) => i.que === 'banco del instituto 7')?.detalle).toContain('1 de 2')
      expect(String(salida.mock.calls[0][0])).not.toMatch(/user_id|host-simulado|@/)
    } finally {
      process.argv = argv
      salida.mockRestore()
      vi.doUnmock('../scripts/lib/db-target')
    }
  })
})
