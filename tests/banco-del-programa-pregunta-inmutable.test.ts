/**
 * L69-7 · La columna `pregunta` del banco del programa no se reescribe nunca: `lib/programas-compartidos-banco-stock.ts` guarda ese
 * JSON en memoria por id. Cambiar una pregunta es retirarla y sumar otra (id nuevo); el estado sí cambia y se lee siempre.
 */
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = path.resolve(__dirname, '..')
const AFUERA = new Set(['node_modules', '.next', '.claude', '.git', 'public', 'docs', 'design-reference'])
const TABLA = 'banco_programa_preguntas'

const MOTIVO = `«pregunta» de ${TABLA} no se puede reescribir: el servidor guarda ese JSON en memoria por id (lib/programas-compartidos-banco-stock.ts) y seguiría sirviendo el viejo. Retirá la fila y sumá una nueva.`

/** ¿Este código reescribe la columna `pregunta` (o vuelve a usar ids) del banco del programa? */
export function reescribeLaPregunta(codigo: string): boolean {
  const sentencias = codigo.split(/[`;]/)
  return sentencias.some((s) => {
    if (!s.includes(TABLA)) return false
    if (/TRUNCATE[\s\S]*RESTART\s+IDENTITY/i.test(s)) return true
    const cambia = /\b(UPDATE\s+(ONLY\s+)?banco_programa_preguntas|DO\s+UPDATE)\b[\s\S]*?\bSET\b([\s\S]*)/i.exec(s)
    if (!cambia) return false
    const asignaciones = cambia[3].split(/\bWHERE\b|\bFROM\b|\bRETURNING\b/i)[0]
    return /(^|,)\s*(\w+\.)?"?pregunta"?\s*=/i.test(asignaciones)
  })
}

function fuentes(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const ruta = path.join(dir, e.name)
    if (e.isDirectory()) return AFUERA.has(e.name) ? [] : fuentes(ruta)
    return /\.(ts|tsx|mts|cts|mjs|cjs|js|sql)$/.test(e.name) && !/\.test\./.test(e.name) ? [ruta] : []
  })
}

describe('el JSON de las preguntas del banco del programa es inmutable', () => {
  it('nada en el repo lo reescribe', () => {
    const archivos = fuentes(RAIZ)
    expect(archivos.length).toBeGreaterThan(200)
    const quienes = archivos.filter((a) => reescribeLaPregunta(readFileSync(a, 'utf8'))).map((a) => path.relative(RAIZ, a).replaceAll('\\', '/'))
    expect(quienes, MOTIVO).toEqual([])
  })

  it.each([
    `UPDATE banco_programa_preguntas SET pregunta = $1 WHERE id = 2`,
    `UPDATE banco_programa_preguntas AS b\n SET estado = 'activa', pregunta = r.p FROM x AS r WHERE b.id = r.id`,
    `INSERT INTO banco_programa_preguntas (id, pregunta) VALUES (1, '{}') ON CONFLICT (id) DO UPDATE SET pregunta = EXCLUDED.pregunta`,
    `TRUNCATE banco_programa_preguntas RESTART IDENTITY`,
  ])('la guardia ve: %s', (sql) => {
    expect(reescribeLaPregunta(sql)).toBe(true)
  })

  it.each([
    `UPDATE banco_programa_preguntas SET estado = 'retirada', retirada_motivo = 'x' WHERE pregunta = '{}'`,
    `UPDATE banco_guardadas SET pregunta = $1`,
    `INSERT INTO banco_programa_preguntas (pregunta) VALUES ('{}') ON CONFLICT (programa_id, huella) DO NOTHING`,
  ])('y deja pasar: %s', (sql) => {
    expect(reescribeLaPregunta(sql)).toBe(false)
  })
})
