/**
 * BZ1 · GUARDIÁN de los dos sentidos del consentimiento (docs/decisiones/bz0-institucional-2.md, revisión 1).
 *
 * `teacher_programs.compartir_con_profe` tiene un destinatario que sale de `curso_id`: NULL es el admin (BR3), un curso es la
 * docente de ese curso. Para que un «sí» no cambie de destinatario sin que el alumno lo sepa, el código tiene que cumplir:
 *
 *  (a) TODA asignación a `compartir_con_profe` que no sea literalmente `FALSE` cuenta como «prende» (`TRUE`, `(TRUE)`, `NOT x`,
 *      `CASE`, `COALESCE`, `EXCLUDED.x`, `(SELECT ...)`, `${...}`), y entonces el WHERE exige `curso_id IS NULL`. Todo INSERT que
 *      nombre `compartir_con_profe` y `curso_id`, o que copie filas de `teacher_programs` con un SELECT, se marca.
 *  (b) Toda asignación a `curso_id` (`NULL`, `DEFAULT`, `${...}`, lo que sea) lleva `compartir_con_profe = FALSE` en el mismo SET.
 *
 * Las ÚNICAS excepciones son tres marcadores SQL explícitos dentro de la sentencia, con lista blanca exacta (abajo):
 *  - `curso-destinatario`: el consentimiento hacia la docente del curso (BZ2, `cambiarConsentimientoDelCurso`). La sentencia tiene
 *    que contener `curso_id = <curso>`. Hoy hay una (BZ2).
 *  - `sin-076`: la variante de antes de la 076, que no puede nombrar una columna que todavía no existe. Hoy hay una.
 *  - `solo-cuenta-curso`: CQ2 (D4), el tope de materias de «Me preparo solo» cuenta las materias sin curso (`p.curso_id IS NULL`) dentro
 *    de un `(SELECT COUNT(*) ...)` de lectura, en el mismo INSERT que crea la materia. `curso_id` puede aparecer SOLO ahí: ni en la lista
 *    de columnas, ni en un SET, ni en VALUES/SELECT. El guardián quita los conteos y exige que no quede ningún `curso_id`; con lo que queda
 *    siguen valiendo (a) y (b) tal cual (si la sentencia asigna `compartir_con_profe`, rige la regla (a)). Hoy hay dos.
 * Agregar otra es una decisión explícita: cambiar la lista blanca en este archivo.
 *
 * Lee todo `lib/`, `app/` y `scripts/` (sin los tests): plantillas `sql\`...\``, `sql.query(...)` y cualquier string con un UPDATE o un INSERT.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const RAIZ = path.resolve(__dirname, '..')

/** Lista blanca exacta: archivo + función + cantidad de sentencias con cada marcador. */
const LISTA_BLANCA = {
  'sin-076': [{ archivo: 'lib/progreso-compartido-server.ts', funcion: 'cambiarConsentimiento', cantidad: 1 }],
  'curso-destinatario': [{ archivo: 'lib/cursos-institucion-server.ts', funcion: 'cambiarConsentimientoDelCurso', cantidad: 1 }] as { archivo: string; funcion: string; cantidad: number }[],
  'solo-cuenta-curso': [
    { archivo: 'lib/autodidacta-server.ts', funcion: 'crearMateriaPersonal', cantidad: 1 },
    { archivo: 'lib/materia-del-programa-server.ts', funcion: 'crearMateriaDelPrograma', cantidad: 1 },
  ] as { archivo: string; funcion: string; cantidad: number }[],
}

const MARCADORES = {
  'sin-076': /\/\*\s*sin-076\b[\s\S]*?\*\//,
  'curso-destinatario': /\/\*\s*curso-destinatario\s*\*\//,
  'solo-cuenta-curso': /\/\*\s*solo-cuenta-curso\s*\*\//,
}

function archivos(dir: string): string[] {
  const salida: string[] = []
  for (const nombre of readdirSync(dir)) {
    if (nombre === 'node_modules' || nombre === '.next') continue
    const ruta = path.join(dir, nombre)
    if (statSync(ruta).isDirectory()) salida.push(...archivos(ruta))
    else if (/\.(ts|tsx|mts|mjs|js)$/.test(nombre) && !/\.test\.[tj]sx?$/.test(nombre) && !/\.d\.ts$/.test(nombre)) salida.push(ruta)
  }
  return salida
}

export interface Sentencia {
  archivo: string
  /** La función más cercana por encima: solo para informar y para la lista blanca (nunca para eximir). */
  funcion: string
  texto: string
}

/** Todo string del archivo (plantilla, comillas simples o dobles) que parezca una sentencia que escribe. */
export function sentenciasDe(archivo: string, codigo: string): Sentencia[] {
  const salida: Sentencia[] = []
  const candidatos = [...codigo.matchAll(/`((?:[^`\\]|\\.)*)`/g), ...codigo.matchAll(/'((?:[^'\\\n]|\\.)*)'/g), ...codigo.matchAll(/"((?:[^"\\\n]|\\.)*)"/g)]
  for (const m of candidatos) {
    const texto = m[1]
    if (!/\b(UPDATE|INSERT)\b/i.test(texto) || !/\b(compartir_con_profe|curso_id)\b/i.test(texto)) continue
    const antes = codigo.slice(0, m.index ?? 0)
    const funciones = [...antes.matchAll(/(?:function\s+(\w+)|(?:const|let)\s+(\w+)\s*=\s*(?:async\s*)?(?:function\b|\())/g)]
    const ultima = funciones.at(-1)
    salida.push({ archivo, funcion: ultima?.[1] ?? ultima?.[2] ?? '', texto })
  }
  return salida
}

const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ')

/** Parte `a, b, c` por las comas de primer nivel (fuera de paréntesis y de `${...}`). */
export function partirPorComas(t: string): string[] {
  const salida: string[] = []
  let nivel = 0
  let actual = ''
  for (let i = 0; i < t.length; i += 1) {
    const c = t[i]
    if (c === '$' && t[i + 1] === '{') {
      const fin = t.indexOf('}', i)
      actual += t.slice(i, fin + 1)
      i = fin
      continue
    }
    if (c === '(') nivel += 1
    if (c === ')') nivel -= 1
    if (c === ',' && nivel === 0) {
      salida.push(actual)
      actual = ''
    } else actual += c
  }
  if (actual.trim()) salida.push(actual)
  return salida
}

/** El índice de la primera palabra clave (WHERE/RETURNING/FROM) en el primer nivel, o -1. */
function finDelSet(t: string): number {
  let nivel = 0
  for (let i = 0; i < t.length; i += 1) {
    if (t[i] === '(') nivel += 1
    else if (t[i] === ')') nivel -= 1
    else if (nivel === 0 && /^(WHERE|RETURNING|FROM)\b/i.test(t.slice(i)) && (i === 0 || /\W/.test(t[i - 1]))) return i
  }
  return -1
}

export interface Asignacion {
  columna: string
  valor: string
}

/** Todas las asignaciones de cada `SET` de la sentencia (UPDATE y ON CONFLICT DO UPDATE) y lo que queda después de ese SET. */
export function sets(texto: string): { asignaciones: Asignacion[]; resto: string }[] {
  const t = sinComentarios(texto)
  const salida: { asignaciones: Asignacion[]; resto: string }[] = []
  for (const m of t.matchAll(/\bSET\b/gi)) {
    const desde = (m.index ?? 0) + m[0].length
    const cola = t.slice(desde)
    const fin = finDelSet(cola)
    const clausula = fin === -1 ? cola : cola.slice(0, fin)
    const asignaciones: Asignacion[] = []
    for (const parte of partirPorComas(clausula)) {
      const a = /^\s*(?:\w+\.)?(\w+)\s*=\s*([\s\S]*?)\s*$/.exec(parte)
      if (a) asignaciones.push({ columna: a[1].toLowerCase(), valor: a[2] })
    }
    salida.push({ asignaciones, resto: fin === -1 ? '' : cola.slice(fin) })
  }
  return salida
}

/** Un `FROM teacher_programs` (o un `*`) fuera de paréntesis en un INSERT: copia filas, con su curso y su consentimiento. */
function copiaFilasDeMaterias(t: string): boolean {
  if (!/\bINSERT\s+INTO\s+teacher_programs\b/i.test(t)) return false
  let nivel = 0
  let plano = ''
  for (const c of t) {
    if (c === '(') nivel += 1
    else if (c === ')') nivel -= 1
    else if (nivel === 0) plano += c
  }
  const sinListaDeColumnas = /\bINSERT\s+INTO\s+teacher_programs\s+(SELECT|VALUES)\b/i.test(t)
  return sinListaDeColumnas || /\bFROM\s+teacher_programs\b/i.test(plano) || /\bSELECT\s+(\w+\.)?\*/i.test(t)
}

/** Quita cada `(SELECT COUNT(*) ...)` (con sus paréntesis balanceados) del texto, que ya viene sin comentarios. */
export function quitarConteos(t: string): { resto: string; conteos: string[] } {
  const conteos: string[] = []
  let resto = ''
  let i = 0
  const inicio = /\(\s*SELECT\s+COUNT\(\*\)/gi
  while (i < t.length) {
    inicio.lastIndex = i
    const m = inicio.exec(t)
    if (!m) break
    let nivel = 0
    let fin = m.index
    for (; fin < t.length; fin += 1) {
      if (t[fin] === '(') nivel += 1
      else if (t[fin] === ')') {
        nivel -= 1
        if (nivel === 0) break
      }
    }
    resto += t.slice(i, m.index) + ' 0 '
    conteos.push(t.slice(m.index, fin + 1))
    i = fin + 1
  }
  return { resto: resto + t.slice(i), conteos }
}

export function tieneMarcador(texto: string, marcador: keyof typeof MARCADORES): boolean {
  return MARCADORES[marcador].test(texto)
}

export function violaciones(sentencias: Sentencia[]): string[] {
  const salida: string[] = []
  const resumen = (s: Sentencia) => `${s.archivo} (${s.funcion || 'sin función'}): ${s.texto.replace(/\s+/g, ' ').trim().slice(0, 150)}`
  for (const s of sentencias) {
    let t = sinComentarios(s.texto)
    let textoDeSets = s.texto
    if (tieneMarcador(s.texto, 'solo-cuenta-curso')) {
      const { resto, conteos } = quitarConteos(t)
      if (!conteos.some((c) => /\bcurso_id\b/i.test(c))) salida.push(`(marca) ${resumen(s)}: solo-cuenta-curso sin curso_id dentro de un (SELECT COUNT(*) ...)`)
      if (/\bcurso_id\b/i.test(resto)) salida.push(`(marca) ${resumen(s)}: solo-cuenta-curso con curso_id fuera de un conteo de lectura (columnas, SET o VALUES)`)
      t = resto
      textoDeSets = resto
    }
    const deLaDocente = tieneMarcador(s.texto, 'curso-destinatario')
    if (deLaDocente && !/\bcurso_id\s*=\s*/i.test(t)) salida.push(`(marca) ${resumen(s)}: curso-destinatario sin curso_id = <curso>`)
    const sinLa076 = tieneMarcador(s.texto, 'sin-076')

    for (const { asignaciones, resto } of sets(textoDeSets)) {
      // (a) toda asignación que no sea literalmente FALSE prende
      for (const a of asignaciones.filter((x) => x.columna === 'compartir_con_profe')) {
        if (/^FALSE$/i.test(a.valor)) continue
        if (deLaDocente || sinLa076) continue
        if (!/\bcurso_id\s+IS\s+NULL\b/i.test(resto)) salida.push(`(a) ${resumen(s)}: asigna compartir_con_profe = ${a.valor} sin curso_id IS NULL en el WHERE`)
      }
      // (b) toda asignación a curso_id apaga el consentimiento
      if (asignaciones.some((x) => x.columna === 'curso_id') && !deLaDocente) {
        const apaga = asignaciones.some((x) => x.columna === 'compartir_con_profe' && /^FALSE$/i.test(x.valor))
        if (!apaga) salida.push(`(b) ${resumen(s)}: asigna curso_id sin compartir_con_profe = FALSE`)
      }
    }

    // INSERT: el consentimiento y el curso juntos, o filas copiadas
    if (/\bINSERT\b/i.test(t) && !deLaDocente) {
      if (/\bcompartir_con_profe\b/i.test(t) && /\bcurso_id\b/i.test(t)) salida.push(`(a) ${resumen(s)}: INSERT que nombra compartir_con_profe y curso_id`)
      else if (copiaFilasDeMaterias(t)) salida.push(`(a) ${resumen(s)}: INSERT que copia filas de teacher_programs (trae curso_id y el consentimiento)`)
      else if (/\bINSERT\b[\s\S]*\bcurso_id\b/i.test(t)) salida.push(`(b) ${resumen(s)}: INSERT que fija curso_id`)
    }
  }
  return salida
}

/** Los marcadores de verdad en el código: archivo, función y cantidad. */
export function marcadoresEnUso(sentencias: Sentencia[], marcador: keyof typeof MARCADORES) {
  const cuenta = new Map<string, { archivo: string; funcion: string; cantidad: number }>()
  for (const s of sentencias.filter((x) => tieneMarcador(x.texto, marcador))) {
    const clave = `${s.archivo}|${s.funcion}`
    const previo = cuenta.get(clave) ?? { archivo: s.archivo, funcion: s.funcion, cantidad: 0 }
    previo.cantidad += 1
    cuenta.set(clave, previo)
  }
  return [...cuenta.values()].sort((a, b) => (a.archivo + a.funcion).localeCompare(b.archivo + b.funcion))
}

const fuentes = ['lib', 'app', 'scripts'].flatMap((d) => archivos(path.join(RAIZ, d)))
const codigos = fuentes.map((f) => ({ archivo: path.relative(RAIZ, f).replace(/\\/g, '/'), codigo: readFileSync(f, 'utf8') }))
const todas: Sentencia[] = codigos.flatMap((c) => sentenciasDe(c.archivo, c.codigo))

describe('BZ1 · el consentimiento hacia el admin y hacia la docente del curso no se mezclan', () => {
  it('el guardián ve el código que escribe el consentimiento (no pasa por vacío)', () => {
    const conCompartir = todas.filter((s) => /compartir_con_profe/.test(s.texto))
    expect(conCompartir.some((s) => s.archivo === 'lib/progreso-compartido-server.ts')).toBe(true)
    expect(conCompartir.some((s) => s.archivo === 'lib/materia-del-programa-server.ts')).toBe(true)
    expect(todas.filter((s) => sets(s.texto).some((x) => x.asignaciones.some((a) => a.columna === 'curso_id'))).length).toBeGreaterThanOrEqual(4)
    expect(codigos.some((c) => c.archivo.startsWith('app/') && c.archivo.endsWith('route.ts'))).toBe(true)
    expect(codigos.some((c) => c.archivo.startsWith('scripts/'))).toBe(true)
  })

  it('(a) y (b): ninguna sentencia del código mezcla los dos destinatarios', () => {
    expect(violaciones(todas)).toEqual([])
  })

  it('A3 · lista blanca exacta de /* sin-076 */ (archivo + función + cantidad)', () => {
    expect(marcadoresEnUso(todas, 'sin-076')).toEqual(LISTA_BLANCA['sin-076'])
  })

  it('A3 · lista blanca exacta de /* curso-destinatario */: una sola (BZ2)', () => {
    expect(marcadoresEnUso(todas, 'curso-destinatario')).toEqual(LISTA_BLANCA['curso-destinatario'])
    // y ni un marcador suelto en un archivo (fuera de una sentencia)
    const sueltos = codigos.filter((c) => MARCADORES['curso-destinatario'].test(c.codigo)).map((c) => c.archivo)
    expect(sueltos).toEqual(LISTA_BLANCA['curso-destinatario'].map((x) => x.archivo))
  })

  it('A3 · lista blanca exacta de /* solo-cuenta-curso */ (archivo + función + cantidad)', () => {
    expect(marcadoresEnUso(todas, 'solo-cuenta-curso')).toEqual(LISTA_BLANCA['solo-cuenta-curso'])
    const sueltos = codigos.filter((c) => MARCADORES['solo-cuenta-curso'].test(c.codigo)).map((c) => c.archivo)
    expect(sueltos).toEqual(LISTA_BLANCA['solo-cuenta-curso'].map((x) => x.archivo))
  })

  describe('el guardián detecta cada evasión', () => {
    const una = (texto: string) => violaciones([{ archivo: 'x.ts', funcion: 'f', texto }])
    const prendeSin = (valor: string) => `UPDATE teacher_programs SET compartir_con_profe = ${valor} WHERE id = 1`

    it.each(['TRUE', '(TRUE)', 'NOT compartir_con_profe', 'CASE WHEN x THEN TRUE ELSE FALSE END', 'COALESCE(${x}, TRUE)', '(SELECT TRUE)', '${x}', 'true', "'t'::boolean"])(
      '(a) prende con %s sin curso_id IS NULL',
      (valor) => expect(una(prendeSin(valor))).toHaveLength(1),
    )
    it('(a) prende con EXCLUDED en un ON CONFLICT', () => {
      expect(una('INSERT INTO teacher_programs (user_id) VALUES (1) ON CONFLICT (id) DO UPDATE SET compartir_con_profe = EXCLUDED.compartir_con_profe')).toHaveLength(1)
    })
    it('(a) con alias, varias asignaciones y después de otras', () => {
      expect(una('UPDATE teacher_programs g SET status = 1, g.compartir_con_profe = ${x}, compartido_en = NOW() WHERE id = 1')).toHaveLength(1)
      expect(una('UPDATE teacher_programs SET compartido_en = CASE WHEN a THEN NOW() ELSE b END, compartir_con_profe = ${x} WHERE id = 1')).toHaveLength(1)
    })
    it('(a) con curso_id IS NULL en el WHERE, no', () => {
      expect(una(prendeSin('${x}') + ' AND curso_id IS NULL')).toEqual([])
    })
    it('(a) un curso_id IS NULL escrito en el SET (no en el WHERE) no alcanza', () => {
      expect(una('UPDATE teacher_programs SET compartir_con_profe = CASE WHEN curso_id IS NULL THEN TRUE ELSE FALSE END WHERE id = 1')).toHaveLength(1)
    })
    it('(a) apagar no es prender, y una condición en el WHERE no es una asignación', () => {
      expect(una(prendeSin('FALSE'))).toEqual([])
      expect(una('SELECT 1 FROM teacher_programs WHERE compartir_con_profe = TRUE')).toEqual([])
    })
    it('(a) INSERT que nombra los dos, en cualquier orden', () => {
      expect(una('INSERT INTO teacher_programs (user_id, compartir_con_profe, curso_id) SELECT 1, TRUE, 3')).toHaveLength(1)
      expect(una('INSERT INTO teacher_programs (curso_id, compartir_con_profe) VALUES (3, TRUE)')).toHaveLength(1)
    })
    it('(a) INSERT ... SELECT que copia filas de teacher_programs', () => {
      expect(una('INSERT INTO teacher_programs (user_id, compartir_con_profe) SELECT user_id, compartir_con_profe FROM teacher_programs WHERE id = 1')).toHaveLength(1)
      expect(una('INSERT INTO teacher_programs SELECT * FROM x')).toHaveLength(1)
    })
    it('un INSERT de una materia nueva (curso_id queda en NULL) no se marca', () => {
      expect(una('INSERT INTO teacher_programs (user_id, compartir_con_profe) SELECT ${u}, ${c} WHERE NOT EXISTS (SELECT 1 FROM teacher_programs WHERE id = 1)')).toEqual([])
    })
    it.each(['NULL', 'DEFAULT', '${x}', '3', 'curso_id'])('(b) asigna curso_id = %s sin apagar el consentimiento', (valor) => {
      expect(una(`UPDATE teacher_programs SET curso_id = ${valor} WHERE id = 1`)).toHaveLength(1)
    })
    it('(b) con otras columnas antes, o apagando con TRUE/CASE (no es FALSE literal)', () => {
      expect(una("UPDATE teacher_programs SET status = 'archived', curso_id = NULL WHERE id = 1")).toHaveLength(1)
      expect(una('UPDATE teacher_programs SET curso_id = NULL, compartir_con_profe = (FALSE) WHERE id = 1').length).toBeGreaterThan(0)
    })
    it('(b) con compartir_con_profe = FALSE, no', () => {
      expect(una('UPDATE teacher_programs SET curso_id = NULL, compartir_con_profe = FALSE, retirado_en = CASE WHEN compartir_con_profe THEN NOW() ELSE retirado_en END WHERE id = 1')).toEqual([])
      expect(una("UPDATE teacher_programs g SET status = 'archived', curso_id = NULL, compartir_con_profe = FALSE WHERE id = 1")).toEqual([])
    })
    it('(b) un INSERT que fija curso_id', () => {
      expect(una('INSERT INTO teacher_programs (user_id, curso_id) VALUES (1, 2)')).toHaveLength(1)
    })
    it('(b) un curso_id = NULL en el WHERE no cuenta', () => {
      expect(una('SELECT 1 FROM teacher_programs WHERE curso_id = NULL')).toEqual([])
    })
    it('el marcador curso-destinatario exime solo si la sentencia tiene curso_id = <curso>', () => {
      expect(una('UPDATE teacher_programs /* curso-destinatario */ SET compartir_con_profe = ${x} WHERE id = 1 AND curso_id = ${c}')).toEqual([])
      expect(una('UPDATE teacher_programs /* curso-destinatario */ SET compartir_con_profe = ${x} WHERE id = 1')).toHaveLength(1)
    })
    it('una función llamada cambiarConsentimientoDelCurso, sin marcador, no exime', () => {
      expect(violaciones([{ archivo: 'x.ts', funcion: 'cambiarConsentimientoDelCurso', texto: prendeSin('${x}') }])).toHaveLength(1)
    })
    it('el marcador sin-076 exime (a) pero está en la lista blanca', () => {
      expect(una('UPDATE teacher_programs /* sin-076: sin la columna */ SET compartir_con_profe = ${x} WHERE id = 1')).toEqual([])
    })
    const CUENTA = '(SELECT COUNT(*)::int FROM teacher_programs p WHERE p.user_id = ${u} AND p.curso_id IS NULL AND NOT EXISTS (SELECT 1 FROM x WHERE x.id = p.id)) < ${t}::int'
    const crea = (columnas: string, valores: string, cuenta = CUENTA) =>
      `INSERT INTO teacher_programs /* solo-cuenta-curso */ (${columnas}) SELECT ${valores} WHERE ${cuenta}`
    it('solo-cuenta-curso: curso_id solo dentro de un conteo de lectura no se marca', () => {
      expect(una(crea('user_id, subject_name', '${u}, ${n}'))).toEqual([])
    })
    it('solo-cuenta-curso: con compartir_con_profe en las columnas sigue sin marcarse (curso_id solo se lee)', () => {
      expect(una(crea('user_id, compartir_con_profe', '${u}, ${c}'))).toEqual([])
    })
    it('solo-cuenta-curso: una sentencia que asigna curso_id falla (lista de columnas, VALUES o SET)', () => {
      expect(una(crea('user_id, curso_id', '${u}, 3')).length).toBeGreaterThan(0)
      expect(una(`INSERT INTO teacher_programs /* solo-cuenta-curso */ (user_id) VALUES (\${u}) ON CONFLICT (id) DO UPDATE SET curso_id = 3 WHERE ${CUENTA}`).length).toBeGreaterThan(0)
      expect(una(`UPDATE teacher_programs /* solo-cuenta-curso */ SET curso_id = NULL, compartir_con_profe = FALSE WHERE id = 1 AND ${CUENTA}`).length).toBeGreaterThan(0)
      expect(una(crea('user_id', '${u}, curso_id')).length).toBeGreaterThan(0)
    })
    it('solo-cuenta-curso: sin curso_id dentro de un conteo, o con el conteo fuera de un SELECT COUNT(*), falla', () => {
      expect(una('INSERT INTO teacher_programs /* solo-cuenta-curso */ (user_id) SELECT ${u}').length).toBeGreaterThan(0)
      expect(una('INSERT INTO teacher_programs /* solo-cuenta-curso */ (user_id) SELECT ${u} WHERE EXISTS (SELECT 1 FROM teacher_programs WHERE curso_id IS NULL)').length).toBeGreaterThan(0)
    })
    it('solo-cuenta-curso: si además asigna compartir_con_profe sin curso_id IS NULL en el WHERE, rige la regla (a)', () => {
      const u = 'UPDATE teacher_programs /* solo-cuenta-curso */ SET compartir_con_profe = ${x} WHERE id = 1 AND (SELECT COUNT(*) FROM teacher_programs p WHERE p.curso_id IS NULL) < 5'
      expect(una(u)).toHaveLength(1)
    })
    it('solo-cuenta-curso: un marcador fuera de la lista blanca (otro archivo o función) no coincide', () => {
      const sentencias = [{ archivo: 'lib/otro.ts', funcion: 'g', texto: crea('user_id', '${u}') }]
      expect(marcadoresEnUso(sentencias, 'solo-cuenta-curso')).not.toEqual(LISTA_BLANCA['solo-cuenta-curso'])
      const dentro = [{ archivo: 'lib/autodidacta-server.ts', funcion: 'otraFuncion', texto: crea('user_id', '${u}') }]
      expect(marcadoresEnUso(dentro, 'solo-cuenta-curso')).not.toEqual(LISTA_BLANCA['solo-cuenta-curso'])
    })
    it('un comentario no esconde una asignación ni inventa un curso_id IS NULL', () => {
      expect(una('UPDATE teacher_programs SET compartir_con_profe = ${x} WHERE id = 1 /* curso_id IS NULL */')).toHaveLength(1)
      expect(una('UPDATE teacher_programs SET compartir_con_profe = ${x} WHERE id = 1 -- curso_id IS NULL')).toHaveLength(1)
    })
  })

  describe('el escaneo ve las formas de escribir una sentencia', () => {
    it('sql.query con string común y comillas dobles', () => {
      const a = sentenciasDe('x.ts', `await sql.query('UPDATE teacher_programs SET compartir_con_profe = TRUE WHERE id = 1')`)
      const b = sentenciasDe('x.ts', `await sql.query("UPDATE teacher_programs SET curso_id = NULL WHERE id = 1")`)
      const c = sentenciasDe('x.ts', 'await sql`UPDATE teacher_programs SET compartir_con_profe = ${x} WHERE id = 1`')
      expect([a, b, c].map((s) => violaciones(s).length)).toEqual([1, 1, 1])
    })
    it('una sentencia armada en una constante y usada después', () => {
      const s = sentenciasDe('x.ts', 'const Q = `UPDATE teacher_programs SET compartir_con_profe = TRUE WHERE id = $1`\nawait sql.query(Q, [1])')
      expect(violaciones(s)).toHaveLength(1)
    })
  })
})
