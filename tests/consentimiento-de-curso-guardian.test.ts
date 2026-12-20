/**
 * BZ1 · GUARDIÁN de los dos sentidos del consentimiento (docs/decisiones/bz0-institucional-2.md, revisión 1).
 *
 * `teacher_programs.compartir_con_profe` tiene un destinatario que sale de `curso_id`: NULL es el admin (BR3), un curso es la
 * docente de ese curso. Para que un «sí» no cambie de destinatario sin que el alumno lo sepa, el código tiene que cumplir:
 *
 *  (a) Ninguna sentencia que PONGA `compartir_con_profe` en verdadero (`= TRUE` o `= ${valor}`, que puede serlo) corre sin
 *      `curso_id IS NULL`, salvo la de `cambiarConsentimientoDelCurso` (que exige `curso_id = <curso>`). La variante de antes de la 076
 *      (sin la columna) se marca con el comentario SQL `sin-076` y es la única otra excepción. Un INSERT que no nombra `curso_id`
 *      crea la fila con `curso_id` NULL: es BR3.
 *  (b) Toda sentencia que PONGA `curso_id = NULL` pone también `compartir_con_profe = FALSE` en la misma.
 *
 * Lee el código de `lib/` y `app/api/` (sin los tests).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = path.resolve(__dirname, '..')

/** Función que todavía no existe (BZ2): el consentimiento hacia la docente del curso. Su sentencia exige `curso_id = <curso>`. */
export const EXCEPCION_DEL_CURSO = 'cambiarConsentimientoDelCurso'

function archivos(dir: string): string[] {
  const salida: string[] = []
  for (const nombre of readdirSync(dir)) {
    const ruta = path.join(dir, nombre)
    if (statSync(ruta).isDirectory()) salida.push(...archivos(ruta))
    else if (/\.(ts|tsx)$/.test(nombre) && !/\.test\.tsx?$/.test(nombre)) salida.push(ruta)
  }
  return salida
}

export interface Sentencia {
  archivo: string
  /** La función (o método) más cercana por encima, para la excepción nombrada. */
  funcion: string
  texto: string
}

/** Las plantillas `sql\`...\`` de un archivo, con la función que las contiene. */
export function sentenciasDe(archivo: string, codigo: string): Sentencia[] {
  const salida: Sentencia[] = []
  for (const m of codigo.matchAll(/\bsql\s*`((?:[^`\\]|\\.)*)`/g)) {
    const antes = codigo.slice(0, m.index ?? 0)
    const funciones = [...antes.matchAll(/(?:function\s+|const\s+)(\w+)\s*(?:=\s*(?:async\s*)?(?:\(|function)|\()/g)]
    salida.push({ archivo, funcion: funciones.at(-1)?.[1] ?? '', texto: m[1] })
  }
  return salida
}

/** Lo que va entre `SET` y `WHERE` de un UPDATE (o vacío si no es un UPDATE). */
export function asignacionesDelSet(texto: string): string {
  const t = texto.replace(/\/\*[\s\S]*?\*\//g, ' ')
  const u = /\bUPDATE\b[\s\S]*?\bSET\b([\s\S]*)/i.exec(t)
  if (!u) return ''
  const resto = u[1]
  const w = resto.search(/\bWHERE\b|\bRETURNING\b/i)
  return w === -1 ? resto : resto.slice(0, w)
}

/** (a) ¿La sentencia pone `compartir_con_profe` en algo que puede ser verdadero? */
export function ponCompartirEnVerdadero(texto: string): boolean {
  const set = asignacionesDelSet(texto)
  if (/\bcompartir_con_profe\s*=\s*(TRUE\b|\$\{)/i.test(set)) return true
  // INSERT: la columna va en la lista y el valor no es FALSE (el orden se revisa a ojo: cualquier INSERT que nombre curso_id y compartir se marca)
  return /\bINSERT\b[\s\S]*\bcompartir_con_profe\b[\s\S]*\bcurso_id\b/i.test(texto)
}

/** (b) ¿La sentencia pone `curso_id = NULL`? */
export function ponCursoEnNulo(texto: string): boolean {
  return /\bcurso_id\s*=\s*NULL\b/i.test(asignacionesDelSet(texto))
}

export function violaciones(sentencias: Sentencia[]): string[] {
  const salida: string[] = []
  for (const s of sentencias) {
    if (ponCompartirEnVerdadero(s.texto)) {
      const exceptuada = s.funcion === EXCEPCION_DEL_CURSO || /\/\*\s*sin-076\b/.test(s.texto)
      if (!exceptuada && !/\bcurso_id\s+IS\s+NULL\b/i.test(s.texto)) {
        salida.push(`(a) ${s.archivo} (${s.funcion || 'sin función'}): pone compartir_con_profe en verdadero sin curso_id IS NULL: ${s.texto.replace(/\s+/g, ' ').trim().slice(0, 140)}`)
      }
    }
    if (ponCursoEnNulo(s.texto) && !/\bcompartir_con_profe\s*=\s*FALSE\b/i.test(asignacionesDelSet(s.texto))) {
      salida.push(`(b) ${s.archivo} (${s.funcion || 'sin función'}): pone curso_id = NULL sin compartir_con_profe = FALSE: ${s.texto.replace(/\s+/g, ' ').trim().slice(0, 140)}`)
    }
  }
  return salida
}

const todas: Sentencia[] = [...archivos(path.join(RAIZ, 'lib')), ...archivos(path.join(RAIZ, 'app', 'api'))].flatMap((f) =>
  sentenciasDe(path.relative(RAIZ, f).replace(/\\/g, '/'), readFileSync(f, 'utf8')),
)

describe('BZ1 · el consentimiento hacia el admin y hacia la docente del curso no se mezclan', () => {
  it('el guardián ve el código que escribe el consentimiento (no pasa por vacío)', () => {
    const conCompartir = todas.filter((s) => /compartir_con_profe/.test(s.texto))
    expect(conCompartir.some((s) => s.archivo === 'lib/progreso-compartido-server.ts')).toBe(true)
    expect(conCompartir.some((s) => s.archivo === 'lib/materia-del-programa-server.ts')).toBe(true)
    expect(todas.filter((s) => ponCursoEnNulo(s.texto)).length).toBeGreaterThanOrEqual(4)
  })

  it('(a) ninguna sentencia pone compartir_con_profe en verdadero sin curso_id IS NULL', () => {
    expect(violaciones(todas).filter((v) => v.startsWith('(a)'))).toEqual([])
  })

  it('(b) toda sentencia que pone curso_id = NULL pone compartir_con_profe = FALSE', () => {
    expect(violaciones(todas).filter((v) => v.startsWith('(b)'))).toEqual([])
  })

  describe('el guardián detecta lo que tiene que detectar', () => {
    const una = (texto: string, funcion = 'f') => violaciones([{ archivo: 'x.ts', funcion, texto }])
    it('(a) un UPDATE que prende sin curso_id IS NULL', () => {
      expect(una('UPDATE teacher_programs SET compartir_con_profe = TRUE WHERE id = 1')).toHaveLength(1)
      expect(una('UPDATE teacher_programs SET compartir_con_profe = ${x}, compartido_en = NOW() WHERE id = 1')).toHaveLength(1)
    })
    it('(a) con curso_id IS NULL, con la marca sin-076 o en la función del curso, no', () => {
      expect(una('UPDATE teacher_programs SET compartir_con_profe = ${x} WHERE id = 1 AND curso_id IS NULL')).toEqual([])
      expect(una('UPDATE teacher_programs /* sin-076: sin la columna */ SET compartir_con_profe = ${x} WHERE id = 1')).toEqual([])
      expect(una('UPDATE teacher_programs SET compartir_con_profe = TRUE WHERE id = 1 AND curso_id = 3', EXCEPCION_DEL_CURSO)).toEqual([])
    })
    it('(a) apagar no es prender; la condición en el WHERE no es una asignación', () => {
      expect(una('UPDATE teacher_programs SET compartir_con_profe = FALSE WHERE id = 1')).toEqual([])
      expect(una('SELECT 1 FROM teacher_programs WHERE compartir_con_profe = TRUE')).toEqual([])
    })
    it('(a) un INSERT que mete compartir y curso_id', () => {
      expect(una('INSERT INTO teacher_programs (user_id, compartir_con_profe, curso_id) SELECT 1, TRUE, 3')).toHaveLength(1)
      expect(una('INSERT INTO teacher_programs (user_id, compartir_con_profe) SELECT 1, ${c}')).toEqual([])
    })
    it('(b) curso_id = NULL sin apagar el consentimiento', () => {
      expect(una('UPDATE teacher_programs SET curso_id = NULL WHERE id = 1')).toHaveLength(1)
      expect(una("UPDATE teacher_programs SET status = 'archived', curso_id = NULL WHERE id = 1")).toHaveLength(1)
      expect(una('UPDATE teacher_programs SET curso_id = NULL, compartir_con_profe = FALSE, retirado_en = NOW() WHERE id = 1')).toEqual([])
    })
    it('(b) un curso_id = NULL en el WHERE no cuenta', () => {
      expect(una('SELECT 1 FROM teacher_programs WHERE curso_id = NULL')).toEqual([])
    })
  })
})
