/**
 * L68-3 · Quién puede cambiar una nota (para L64-9, que la reenvía a Moodle cada vez que cambia).
 *
 * Busca en el código toda sentencia que escriba en `quiz_attempts` o `quiz_answers`, o que borre algo de lo que ellas cuelgan
 * (FK con CASCADE o SET NULL), y la compara con la tabla de docs/lti/notas-que-cambian.md: mismo archivo, misma escritura y misma
 * cantidad. No hay lista de excepciones: un escritor nuevo, uno de más en un archivo ya anotado o una fila que sobra la ponen roja,
 * y la única forma de arreglarla es clasificarlo en el documento, con su motivo.
 *
 * Se leen las cadenas del código (con el árbol de TypeScript), así que los comentarios no cuentan. Quedan afuera las semillas y el QA
 * que solo corren contra staging (`scripts/qa/`, `scripts/*staging*`). No ve SQL armado sumando pedazos de texto; el nombre de tabla
 * interpolado sí lo ve (figura como `?`).
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import ts from 'typescript'
import { describe, expect, it } from 'vitest'

const RAIZ = process.cwd()
const DOCUMENTO = 'docs/lti/notas-que-cambian.md'
const CARPETAS = ['app', 'components', 'hooks', 'lib', 'scripts']
const SUELTOS = ['proxy.ts']
const SOLO_STAGING = /^scripts\/(qa\/|(.*\/)?[^/]*staging[^/]*$)/
const EFECTOS = ['cambia la nota', 'cambia de dueño', 'no le importa a Moodle']

/** Escribir en el intento o en sus respuestas; `?` es un nombre de tabla que se arma al ejecutar. */
const ESCRIBE = /\b(INSERT\s+INTO|UPDATE|DELETE\s+FROM|MERGE\s+INTO|TRUNCATE(?:\s+TABLE)?)\s+(?:ONLY\s+)?(?:public\.)?"?(quiz_attempts\b|quiz_answers\b|\?)/gi
/** Borrar lo que, por las FK, se lleva intentos o los desvincula. */
const ARRASTRA = /\b(DELETE\s+FROM)\s+(?:ONLY\s+)?(?:public\.)?"?(users|classrooms|classroom_assignments|teacher_quizzes|teacher_programs)\b/gi

/** Los textos de un archivo: en TypeScript, cada cadena y cada plantilla (con `?` en cada `${…}`); en SQL, todo sin comentarios. */
function textos(archivo: string, fuente: string): string[] {
  if (archivo.endsWith('.sql')) return [fuente.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/--.*$/gm, ' ')]
  const hallados: string[] = []
  const recorrer = (nodo: ts.Node) => {
    if (ts.isStringLiteral(nodo) || ts.isNoSubstitutionTemplateLiteral(nodo)) hallados.push(nodo.text)
    else if (ts.isTemplateExpression(nodo)) hallados.push(nodo.head.text + nodo.templateSpans.map((s) => `?${s.literal.text}`).join(''))
    ts.forEachChild(nodo, recorrer)
  }
  recorrer(ts.createSourceFile(archivo, fuente, ts.ScriptTarget.Latest, true))
  return hallados
}

/** Cada escritura de un archivo como «VERBO tabla», con cuántas veces aparece. */
function escrituras(archivo: string, fuente: string): Map<string, number> {
  const cuenta = new Map<string, number>()
  for (const texto of textos(archivo, fuente)) {
    for (const regla of [ESCRIBE, ARRASTRA]) {
      for (const [, verbo, tabla] of texto.matchAll(regla)) {
        const clave = `${verbo.toUpperCase().replace(/\s+/g, ' ')} ${tabla.toLowerCase()}`
        cuenta.set(clave, (cuenta.get(clave) ?? 0) + 1)
      }
    }
  }
  return cuenta
}

const comoLineas = (archivo: string, cuenta: Map<string, number>) => [...cuenta].map(([escritura, veces]) => `${archivo} · ${escritura} · ${veces}`)

function archivos(carpeta: string): string[] {
  return readdirSync(join(RAIZ, carpeta), { withFileTypes: true }).flatMap((e) => {
    const ruta = `${carpeta}/${e.name}`
    if (e.isDirectory()) return e.name === 'node_modules' || e.name === 'backups' ? [] : archivos(ruta)
    return /\.(ts|tsx|mjs|sql)$/.test(e.name) && !/\.test\./.test(e.name) ? [ruta] : []
  })
}

const enElCodigo = () =>
  [...CARPETAS.flatMap(archivos), ...SUELTOS]
    .filter((a) => !SOLO_STAGING.test(a))
    .flatMap((a) => comoLineas(a, escrituras(a, readFileSync(join(RAIZ, a), 'utf8'))))
    .sort()

const filas = () =>
  readFileSync(join(RAIZ, DOCUMENTO), 'utf8')
    .split(/\r?\n/)
    .filter((l) => l.startsWith('| `'))
    .map((l) => {
      const [archivo, escritura, veces, efecto, motivo] = l.split('|').slice(1, -1).map((c) => c.trim().replace(/`/g, ''))
      return { archivo, escritura, veces, efecto, motivo }
    })

describe('L68-3 · quién cambia una nota', () => {
  it('lo que escribe el código es exactamente lo anotado en el documento', () => {
    const anotado = filas().map((f) => `${f.archivo} · ${f.escritura} · ${f.veces}`).sort()
    expect(enElCodigo(), `un escritor nuevo (o uno que ya no está) se clasifica en ${DOCUMENTO}`).toEqual(anotado)
  })

  it('cada escritor dice qué le pasa a la nota y por qué', () => {
    expect(filas().length).toBeGreaterThan(0)
    for (const f of filas()) {
      expect(EFECTOS, `${f.archivo} · ${f.escritura}`).toContain(f.efecto)
      expect(f.motivo?.length ?? 0, `${f.archivo} · ${f.escritura}: falta el motivo`).toBeGreaterThan(20)
    }
  })

  it('ve un escritor nuevo, con la sentencia partida en líneas o con la tabla interpolada', () => {
    const nuevo = `
      await sql\`
        UPDATE
          quiz_attempts SET score = \${nota}\`
      await sql\`insert into public.quiz_answers (id) values (\${id})\`
      await cliente.query(\`DELETE FROM \${tabla} WHERE id = 1\`)
      await sql\`DELETE FROM users WHERE id = \${id}\`
    `
    expect(comoLineas('lib/nuevo.ts', escrituras('lib/nuevo.ts', nuevo))).toEqual([
      'lib/nuevo.ts · UPDATE quiz_attempts · 1',
      'lib/nuevo.ts · INSERT INTO quiz_answers · 1',
      'lib/nuevo.ts · DELETE FROM ? · 1',
      'lib/nuevo.ts · DELETE FROM users · 1',
    ])
  })

  it('no cuenta comentarios, lecturas ni el `FOR UPDATE`', () => {
    const limpio = `
      // UPDATE quiz_attempts SET score = 10
      /* DELETE FROM quiz_answers */
      await sql\`SELECT id FROM quiz_attempts WHERE id = 1 FOR UPDATE\`
    `
    expect(escrituras('lib/leer.ts', limpio).size).toBe(0)
    expect(escrituras('scripts/x.sql', '-- UPDATE quiz_attempts SET score = 1\n/* DELETE FROM users */').size).toBe(0)
  })
})
