/**
 * L11-3 · GUARDIA. Desde el puente hacia Armar, `teacher_programs.programa_compartido_id` ya no está solo en materias de alumna: hay
 * materias de la docente (`personal = FALSE`) con ese id. Toda consulta de `app/` o `lib/` que lea esa columna de `teacher_programs`
 * tiene que filtrar `personal = TRUE`, o estar en la lista de abajo (con su motivo).
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const RAIZ = path.resolve(__dirname, '..')

/** `funcion: '*'` es el archivo entero (solo para los de Armar, que leen materias de la docente). */
const PERMITIDAS: { archivo: string; funcion: string; motivo: string }[] = [
  { archivo: 'lib/programas-compartidos-banco-armar-server.ts', funcion: '*', motivo: 'Armar: lee la materia de la docente' },
  { archivo: 'lib/materia-del-programa-server.ts', funcion: 'materiaDocenteDelPrograma', motivo: 'el puente: crea con personal = FALSE' },
  { archivo: 'lib/materia-del-programa-server.ts', funcion: 'materiaDeLaDocenteDe', motivo: 'el puente: busca la de personal = FALSE' },
  { archivo: 'lib/programas-compartidos-banco-server.ts', funcion: 'materiaParaElBanco', motivo: 'solo la llama la práctica, con una materia que accesoParaGenerar ya dio por personal' },
  { archivo: 'app/api/teacher/onboarding/grupo/route.ts', funcion: 'esDeUnCursoDelInstituto', motivo: 'L28-a (C447): la materia de la docente (personal = FALSE) que sale de un curso del instituto' },
  { archivo: 'lib/plan-del-curso-server.ts', funcion: 'cursosSinPlan', motivo: 'L40-c (H4): las materias de la docente (personal = FALSE) que salen de sus cursos del instituto' },
  { archivo: 'lib/cierre-de-curso-en-el-plan-server.ts', funcion: 'alCerrarElCurso', motivo: 'L48-8 (J5): los grupos de la materia de la docente (personal = FALSE) del curso que va a cerrar' },
  { archivo: 'lib/contenido-de-la-materia-server.ts', funcion: 'contenidoDeLaMateria', motivo: 'L51 (C617): de la materia de la docente (la consulta anula el id si es personal), para decir que el curso queda al borrarla' },
  { archivo: 'lib/portal-institucion-server.ts', funcion: 'pedidasYaPublicadas', motivo: 'pregunta si ya tiene ESE programa, de cualquier forma' },
]

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nombre) => {
    if (nombre === 'node_modules' || nombre === '.next') return []
    const ruta = path.join(dir, nombre)
    if (statSync(ruta).isDirectory()) return archivos(ruta)
    return /\.tsx?$/.test(nombre) && !/\.test\.tsx?$/.test(nombre) && !nombre.endsWith('.d.ts') ? [ruta] : []
  })
}

/** `personal = TRUE` sobre `calificador.` (o sin calificar, con `''`), en sus dos formas. */
function filtra(sql: string, calificador: string): boolean {
  const columna = calificador ? `\\b${calificador}\\.personal` : `(?<![.'\\w])personal`
  const deJsonb = `to_jsonb\\(${calificador || 'teacher_programs'}\\)\\s*->>\\s*'personal'\\)::boolean,\\s*false\\)\\s*=\\s*true`
  return new RegExp(`${columna}\\s*=\\s*TRUE\\b|${deJsonb}`, 'i').test(sql)
}

/**
 * ¿La sentencia lee la columna DE `teacher_programs` (no la de `cursos_institucion`) sin filtrar `personal` sobre ESA lectura?
 * Cada alias que la lee necesita su `alias.personal = TRUE`; un `personal` sin calificar solo le sirve si `teacher_programs`
 * aparece una sola vez. LÍMITE: es texto, no un parser de SQL. No distingue subconsultas entre lecturas sin calificar (o por el
 * nombre de la tabla), ni un filtro puesto bajo un `OR`.
 */
function leeSinFiltrar(sql: string): boolean {
  if (!/\bteacher_programs\b/.test(sql) || !/\bprograma_compartido_id\b/.test(sql) || /information_schema/i.test(sql)) return false
  const alias = [...sql.matchAll(/\bteacher_programs\s+(?:AS\s+)?([a-z_]\w*)/gi)]
    .map((x) => x[1])
    .filter((a) => !/^(where|set|on|join|left|inner|order|group|limit)$/i.test(a))
  const unaSolaVez = [...sql.matchAll(/\b(?:FROM|JOIN|UPDATE|INTO)\s+teacher_programs\b/gi)].length === 1
  const lee = (a: string) => new RegExp(`\\b${a}\\.programa_compartido_id\\b|to_jsonb\\(${a}\\)\\s*->>\\s*'programa_compartido_id'`).test(sql)
  if (alias.some((a) => lee(a) && !filtra(sql, a) && !(unaSolaVez && filtra(sql, '')))) return true
  // Por el nombre de la tabla o sin calificar (esto último es de `teacher_programs` si no hay otra tabla que también la tenga).
  const sinAlias = lee('teacher_programs') || (!/\bcursos_institucion\b/.test(sql) && /(?<![.'\w])programa_compartido_id\b/.test(sql))
  return sinAlias && !filtra(sql, '') && !filtra(sql, 'teacher_programs')
}

/** Las sentencias de un archivo que leen la columna sin filtrar `personal`, con la función que las contiene. */
export function sinFiltro(archivo: string, codigo: string): { archivo: string; funcion: string; texto: string }[] {
  const fuente = ts.createSourceFile(archivo, codigo, ts.ScriptTarget.Latest, true)
  const salida: { archivo: string; funcion: string; texto: string }[] = []
  const visitar = (nodo: ts.Node, funcion: string) => {
    const dentro = (ts.isFunctionDeclaration(nodo) || ts.isMethodDeclaration(nodo)) && nodo.name ? nodo.name.getText() : funcion
    if (ts.isTemplateExpression(nodo) || ts.isNoSubstitutionTemplateLiteral(nodo) || ts.isStringLiteral(nodo)) {
      const texto = nodo.getText().replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--[^\n]*/g, ' ')
      if (/\b(SELECT|UPDATE|DELETE|INSERT)\b/.test(texto) && leeSinFiltrar(texto)) salida.push({ archivo, funcion: dentro, texto })
      return
    }
    ts.forEachChild(nodo, (hijo) => visitar(hijo, dentro))
  }
  visitar(fuente, '')
  return salida
}

const permitida = (s: { archivo: string; funcion: string }) => PERMITIDAS.some((p) => p.archivo === s.archivo && (p.funcion === '*' || p.funcion === s.funcion))

describe('guardia: programa_compartido_id de teacher_programs', () => {
  const halladas = ['app', 'lib']
    .flatMap((d) => archivos(path.join(RAIZ, d)))
    .flatMap((ruta) => sinFiltro(path.relative(RAIZ, ruta).replace(/\\/g, '/'), readFileSync(ruta, 'utf8')))

  it('ninguna consulta la lee sin personal = TRUE fuera de la lista', () => {
    expect(halladas.filter((s) => !permitida(s)).map((s) => `${s.archivo} · ${s.funcion}`)).toEqual([])
  })

  it('la lista no tiene entradas viejas (salvo las de archivo entero)', () => {
    expect(PERMITIDAS.filter((p) => p.funcion !== '*' && !halladas.some((s) => s.archivo === p.archivo && s.funcion === p.funcion))).toEqual([])
  })

  it('el filtro tiene que estar sobre el mismo alias que lee la columna', () => {
    const malas = [
      'sql`SELECT t.programa_compartido_id FROM teacher_programs t WHERE EXISTS (SELECT 1 FROM teacher_programs e WHERE e.personal = TRUE)`',
      'sql`SELECT t.programa_compartido_id FROM teacher_programs t WHERE EXISTS (SELECT 1 FROM teacher_programs WHERE personal = TRUE)`',
    ]
    for (const c of malas) expect(sinFiltro('x.ts', `function f() { return ${c} }`)).toHaveLength(1)
    expect(sinFiltro('x.ts', 'const q = sql`SELECT t.programa_compartido_id FROM teacher_programs t WHERE t.personal = TRUE`')).toEqual([])
  })

  it('detecta una consulta sin el filtro, con alias, sin alias y con to_jsonb', () => {
    const casos = [
      'sql`SELECT id FROM teacher_programs WHERE programa_compartido_id = ${x}`',
      'sql`SELECT t.id FROM teacher_programs t JOIN programas_compartidos p ON p.id = t.programa_compartido_id`',
      "sql`SELECT to_jsonb(teacher_programs) ->> 'programa_compartido_id' FROM teacher_programs`",
    ]
    for (const c of casos) expect(sinFiltro('x.ts', `function f(x) { return ${c} }`)).toHaveLength(1)
    expect(sinFiltro('x.ts', 'const q = sql`SELECT id FROM teacher_programs WHERE personal = TRUE AND programa_compartido_id = 1`')).toEqual([])
    expect(sinFiltro('x.ts', 'const q = sql`SELECT c.programa_compartido_id FROM cursos_institucion c JOIN teacher_programs t ON t.curso_id = c.id`')).toEqual([])
  })
})
