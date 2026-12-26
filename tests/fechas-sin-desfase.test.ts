/**
 * LS476 · Fechas y horas sin desfase entre el servidor (UTC) y el navegador (Argentina, UTC-3).
 *
 * Formatear una fecha ya lo exigen `fechas-en-un-solo-lugar` (LS441) y `zona-horaria` (LS350). Acá se cierra el resto:
 *  1. «Qué día es»: nada lee el día, la hora o el mes con los métodos de zona LOCAL (`getDate`, `getHours`, `setHours`, `toDateString`…),
 *     que en el servidor dan UTC y en el navegador la zona de quien mira. Las partes UTC con un instante ya corrido o `lib/fecha-ar` sí.
 *  2. SQL: `CURRENT_DATE` y `::date` sobre un `timestamptz` toman el día UTC; el día se calcula con `AT TIME ZONE 'America/Argentina/Buenos_Aires'`.
 *  3. La lógica de «hoy», «vencida» y «faltan N días» se prueba con el servidor en UTC y a las 23:00 de Argentina (02:00Z del día siguiente).
 */
import { describe, expect, it } from 'vitest'
import ts from 'typescript'
import { readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import { leerFuente, veredictos } from './lib/fuente'

const RAIZ = join(__dirname, '..')
const LOCALES = new Set(['getFullYear', 'getMonth', 'getDate', 'getDay', 'getHours', 'getMinutes', 'setFullYear', 'setMonth', 'setDate', 'setHours', 'setMinutes', 'toDateString', 'toTimeString', 'getTimezoneOffset'])

/** CK4 · Filtro previo: sin el nombre de algún método local en el texto no hay nada que mirar y no se arma el AST. */
const PISTAS = new RegExp([...LOCALES].join('|'))
const yaBien = veredictos('fechas-locales', __filename)

function archivos(dir: string, salida: string[] = []): string[] {
  for (const nombre of readdirSync(dir)) {
    if (nombre === 'node_modules' || nombre.startsWith('.')) continue
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) archivos(ruta, salida)
    else if (/\.tsx?$/.test(nombre) && !/\.(test|spec)\.tsx?$/.test(nombre)) salida.push(ruta)
  }
  return salida
}

/** «método:línea» de cada método de fecha de zona local. */
export function usosDeZonaLocal(texto: string): string[] {
  const fuente = ts.createSourceFile('x.ts', texto, ts.ScriptTarget.Latest, true)
  const usos: string[] = []
  const visitar = (n: ts.Node) => {
    if (ts.isCallExpression(n) && ts.isPropertyAccessExpression(n.expression) && LOCALES.has(n.expression.name.text)) {
      usos.push(`${n.expression.name.text}:${fuente.getLineAndCharacterOfPosition(n.getStart(fuente)).line + 1}`)
    }
    ts.forEachChild(n, visitar)
  }
  visitar(fuente)
  return usos
}

/** Líneas de SQL que toman el día de un instante sin pasar por la zona de Argentina. */
export function sqlConDiaUtc(texto: string): string[] {
  return texto.split('\n').flatMap((linea, i) => {
    const n = i + 1
    if (/\bCURRENT_DATE\b|\bCURRENT_TIMESTAMP\s*::\s*date/i.test(linea)) return [`CURRENT_DATE:${n}`]
    if (/\b(created_at|completed_at|started_at|joined_at|updated_at|creada_el|creado_el)\s*(\)\s*)?::\s*date\b/i.test(linea) && !/AT TIME ZONE/i.test(linea)) return [`instante::date:${n}`]
    if (/DATE_TRUNC\(\s*'(day|month|week)'\s*,\s*(?!ahora\.local)[a-z_.]+\s*\)/i.test(linea)) return [`date_trunc sin zona:${n}`]
    return []
  })
}

/** Revisados a mano, con el motivo. Un archivo que ya no tiene el uso hace fallar el test: se saca de acá. */
const EXCEPCIONES_LOCALES: Record<string, string> = {
  'lib/fecha-de-columna.ts': 'columna DATE de Postgres: pg-types la arma con `new Date(a, m, d)` (medianoche LOCAL del proceso), por eso se leen las partes locales; ver su doc (LS361)',
  'components/share-quiz-dialog.tsx': 'EQB15.2b · `aValorLocal` es la inversa de `aFecha`: un `datetime-local` está por definición en la hora del navegador, y `new Date(valor)` lo lee así; precargar el campo con partes UTC o de AR lo correría si el navegador no está en AR',
}
const EXCEPCIONES_SQL: Record<string, string> = {
  'lib/diagnostic-report-server.ts': 'reporte histórico de un diagnóstico de fecha fija (DIAGNOSTIC_DATE de agosto): no es «hoy»; si se vuelve a usar, pasar a AT TIME ZONE (LS476, propuesta en el informe)',
}

describe('LS476 · el día no sale de la zona del proceso', () => {
  it('detecta los métodos locales y deja pasar los UTC', () => {
    expect(usosDeZonaLocal('const a = d.getHours() + d.getDate()')).toEqual(['getHours:1', 'getDate:1'])
    expect(usosDeZonaLocal('d.setHours(0, 0, 0, 0); d.toDateString()')).toEqual(['setHours:1', 'toDateString:1'])
    expect(usosDeZonaLocal('d.getUTCDate(); d.getTime(); d.setUTCDate(1)')).toEqual([])
  })

  it('el filtro previo no esconde nada: todo lo que detecta el AST tiene una pista en el texto', () => {
    for (const metodo of LOCALES) {
      const malo = `const a = d.${metodo}()`
      expect(usosDeZonaLocal(malo), malo).not.toEqual([])
      expect(PISTAS.test(malo), malo).toBe(true)
    }
  })

  it('fuera de las excepciones, ningún archivo usa getDate, getHours, setHours… de zona local', () => {
    const encontrados: Record<string, string[]> = {}
    for (const carpeta of ['app', 'components', 'lib', 'hooks']) {
      for (const ruta of archivos(join(RAIZ, carpeta))) {
        const rel = relative(RAIZ, ruta).replace(/\\/g, '/')
        const firma = yaBien.medir(rel) // antes de leer
        if (yaBien.pasoYa(rel, firma)) continue
        const texto = leerFuente(ruta)
        const usos = PISTAS.test(texto) ? usosDeZonaLocal(texto) : []
        if (usos.length > 0) encontrados[rel] = usos
        else yaBien.anotar(rel, firma)
      }
    }
    const sueltos = Object.keys(encontrados).filter((r) => !(r in EXCEPCIONES_LOCALES))
    expect(sueltos.map((r) => `${r}: ${encontrados[r].join(', ')}`)).toEqual([])
    expect(Object.keys(EXCEPCIONES_LOCALES).filter((r) => !(r in encontrados)), 'excepción que ya no hace falta').toEqual([])
  })
})

describe('LS476 · SQL: el día es el de Argentina', () => {
  it('detecta CURRENT_DATE, ::date sobre un instante y DATE_TRUNC sin zona', () => {
    expect(sqlConDiaUtc('WHERE x = CURRENT_DATE')).toEqual(['CURRENT_DATE:1'])
    expect(sqlConDiaUtc('WHERE at.completed_at::date = $1::date')).toEqual(['instante::date:1'])
    expect(sqlConDiaUtc("SELECT DATE_TRUNC('day', created_at)")).toEqual(['date_trunc sin zona:1'])
    expect(sqlConDiaUtc("(created_at AT TIME ZONE 'America/Argentina/Buenos_Aires')::date")).toEqual([])
    expect(sqlConDiaUtc("date_trunc('day', NOW() AT TIME ZONE 'America/Argentina/Buenos_Aires')")).toEqual([])
  })

  it('ninguna consulta toma el día UTC (salvo las excepciones con motivo)', () => {
    const encontrados: Record<string, string[]> = {}
    for (const carpeta of ['app', 'lib']) {
      for (const ruta of archivos(join(RAIZ, carpeta))) {
        const rel = relative(RAIZ, ruta).replace(/\\/g, '/')
        const usos = sqlConDiaUtc(leerFuente(ruta))
        if (usos.length > 0) encontrados[rel] = usos
      }
    }
    expect(Object.keys(encontrados).filter((r) => !(r in EXCEPCIONES_SQL)).map((r) => `${r}: ${encontrados[r].join(', ')}`)).toEqual([])
    expect(Object.keys(EXCEPCIONES_SQL).filter((r) => !(r in encontrados)), 'excepción que ya no hace falta').toEqual([])
  })
})
