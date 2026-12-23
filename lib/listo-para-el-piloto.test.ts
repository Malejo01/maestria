import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { esSoloLectura } from './lectura-del-piloto'
import {
  CONSULTA_ENTORNO, CONSULTA_MIGRACIONES, consultaDeInstitutos, estadoGeneral, institutoDeLaFila, migracionesDeLasFilas, revisar,
  type FilaDeInstituto, type FilasDelPiloto,
} from './listo-para-el-piloto'

const instituto = (p: Partial<FilaDeInstituto> = {}): FilaDeInstituto => ({
  id: 3, portalActivo: true, programas: 2, publicados: 2, publicadosSuperior: 1, docentes: 2, invitacionesVigentes: 1, invitacionesVencidas: 0,
  cursosAbiertos: 1, cursosConLinkVigente: 1, cursosSobreProgramaQueNoCumple: 0, ...p,
})
const filas = (p: Partial<FilasDelPiloto> = {}): FilasDelPiloto => ({
  entorno: { marca: 'staging', origenCoincide: true },
  migraciones: { '074': true, '075': true, '076': true, '077': true, '078': true, '079': true },
  institutos: [instituto()],
  ...p,
})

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
    expect(hay).toEqual({ '074': true, '075': false, '076': true, '077': false, '078': false, '079': false })
  })

  it('los conteos que llegan como texto se vuelven números', () => {
    expect(institutoDeLaFila({ id: '5', portal_activo: true, programas: '3', publicados: '2', publicados_superior: '1', docentes: '4' })).toMatchObject({ id: 5, portalActivo: true, programas: 3, publicadosSuperior: 1, docentes: 4, cursosAbiertos: 0 })
  })
})

describe('CZ3a · las consultas son de solo lectura y sin datos de personas', () => {
  const todas = [CONSULTA_ENTORNO, CONSULTA_MIGRACIONES, consultaDeInstitutos(true), consultaDeInstitutos(false)]
  it('todas pasan esSoloLectura, y una mutación pegada no', () => {
    for (const c of todas) {
      expect(esSoloLectura(c)).toBe(true)
      expect(esSoloLectura(`${c}; DELETE FROM users`)).toBe(false)
    }
  })

  it('la de institutos no pide nombres, mails, slugs ni tokens', () => {
    const final = consultaDeInstitutos(true).split('FROM instituciones i')[0].toLowerCase()
    for (const prohibido of ['i.nombre', 'i.slug', 'email', 'name', 'token_hash,', 'user_id', 'c.nombre', 'descripcion', 'carrera']) {
      expect(final).not.toContain(prohibido)
    }
  })

  it('cuenta los publicados de nivel Superior mirando el nivel', () => {
    expect(consultaDeInstitutos(true)).toMatch(/estado = 'publicado' AND p\.nivel = 'Superior'\)::int AS publicados_superior/)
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

describe('E11 · la coordinación que tiene cursos cuenta como docente', () => {
  const linea = (con076: boolean) => consultaDeInstitutos(con076).split('\n').find((l) => l.includes('AS docentes'))!
  it('con la 076: no baja de cuántas personas tienen un curso abierto en ese instituto', () => {
    expect(linea(true)).toMatch(/^\s*GREATEST\(.*m\.rol = 'docente'\), \(SELECT COUNT\(DISTINCT c\.docente_id\) FROM cursos_institucion c WHERE c\.institucion_id = i\.id AND c\.cerrado_el IS NULL\)\)::int AS docentes,/)
  })
  it('sin la 076 no se nombra la tabla', () => {
    expect(linea(false)).toContain("m.rol = 'docente'")
    expect(linea(false)).not.toContain('cursos_institucion')
  })
})
