import { readdirSync, readFileSync, statSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

/**
 * LS241 · guardia de fuente para la compuerta «sin aprobar» (AC2).
 *
 * Una tarea que sigue en `pending_share` no le llega a ningún alumno. Esa regla no vive en
 * un solo lugar: cada camino que crea una fila en `classroom_assignments` tiene que frenar
 * por su cuenta. Este test busca, en `app/api/**` y `lib/**` (sin los tests), todo archivo
 * que inserte en `classroom_assignments` y exige que mire el estado del cuestionario. Si
 * alguien suma un INSERT nuevo sin compuerta, falla y dice cuál es.
 */

const RAIZ = path.resolve(__dirname, '..')

function archivos(dir: string): string[] {
  const salida: string[] = []
  for (const nombre of readdirSync(dir)) {
    const ruta = path.join(dir, nombre)
    if (statSync(ruta).isDirectory()) {
      salida.push(...archivos(ruta))
    } else if (/\.tsx?$/.test(nombre) && !/\.test\.tsx?$/.test(nombre)) {
      salida.push(ruta)
    }
  }
  return salida
}

const rel = (f: string) => path.relative(RAIZ, f).split(path.sep).join('/')

const INSERTA = /INSERT\s+INTO\s+classroom_assignments/i

/** La compuerta: el código compara el estado con `pending_share` o exige `saved`. */
const COMPUERTA = /(?:===|!==|==|!=)\s*'(?:pending_share|saved)'/

/**
 * Archivos que insertan sin compuerta, cada uno con su motivo. Solo se achica: una
 * excepción que ya no inserta, o que ahora sí tiene compuerta, también hace fallar el test.
 */
const EXCEPCIONES: Record<string, string> = {
  'lib/materia-de-ejemplo-server.ts':
    'La materia de ejemplo crea sus propios cuestionarios directo en `saved` (INSERT en teacher_quizzes con \'saved\'); no hay un cuestionario del docente que pueda estar sin aprobar.',
}

const insertan = [...archivos(path.join(RAIZ, 'app/api')), ...archivos(path.join(RAIZ, 'lib'))]
  .filter((f) => INSERTA.test(readFileSync(f, 'utf8')))
  .map(rel)
  .sort()

describe('compuerta «sin aprobar» (AC2) en cada INSERT de classroom_assignments', () => {
  it('encuentra los caminos conocidos (si no, el buscador está roto)', () => {
    expect(insertan).toEqual(
      expect.arrayContaining([
        'app/api/teacher/classrooms/[id]/assignments/route.ts',
        'lib/destinatarios-server.ts',
        'lib/diagnostico-server.ts',
      ]),
    )
  })

  it('todo archivo que inserta una tarea chequea pending_share o saved, o es una excepción con motivo', () => {
    const sinCompuerta = insertan.filter(
      (f) => !(f in EXCEPCIONES) && !COMPUERTA.test(readFileSync(path.join(RAIZ, f), 'utf8')),
    )
    expect(
      sinCompuerta,
      `Estos archivos insertan en classroom_assignments sin chequear el estado del cuestionario (una tarea \`pending_share\` no se manda, AC2): ${sinCompuerta.join(', ')}. ` +
        `Frená con \`status === 'pending_share'\` (o exigí \`status === 'saved'\`) antes del INSERT, o sumalo a EXCEPCIONES con su motivo.`,
    ).toEqual([])
  })

  it('las excepciones siguen siendo reales: insertan y no tienen compuerta', () => {
    for (const f of Object.keys(EXCEPCIONES)) {
      expect(insertan, `${f} ya no inserta en classroom_assignments: sacalo de EXCEPCIONES`).toContain(f)
      const fuente = readFileSync(path.join(RAIZ, f), 'utf8')
      expect(COMPUERTA.test(fuente), `${f} ahora tiene compuerta: sacalo de EXCEPCIONES`).toBe(false)
    }
  })

  it('las funciones de «aprobar y asignar» siguen exigiendo `saved` antes de asignar', () => {
    for (const f of ['lib/diagnostico-server.ts', 'lib/reparto-practica-server.ts']) {
      const fuente = readFileSync(path.join(RAIZ, f), 'utf8')
      expect(fuente, `${f} perdió su «!== 'saved'» → 'sin_aprobar'`).toMatch(/!==\s*'saved'\)\s*return\s*'sin_aprobar'/)
    }
  })

  it('el camino de destinatarios y el de la ruta responden con el motivo de «sin aprobar»', () => {
    expect(readFileSync(path.join(RAIZ, 'lib/destinatarios-server.ts'), 'utf8')).toMatch(
      /status\s*===\s*'pending_share'\)\s*return\s*\{\s*ok:\s*false,\s*motivo:\s*'sinAprobar'/,
    )
    expect(
      readFileSync(path.join(RAIZ, 'app/api/teacher/classrooms/[id]/assignments/route.ts'), 'utf8'),
    ).toMatch(/status\s*===\s*'pending_share'[\s\S]{0,200}status:\s*409/)
  })
})
