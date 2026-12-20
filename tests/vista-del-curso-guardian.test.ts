/**
 * BZ3 · GUARDIÁN de la vista de la docente (docs/decisiones/bz0-institucional-2.md §8). El SQL de `leerVistaDelCurso` nunca lee las
 * respuestas del alumno, sus notas, la fecha del examen ni «cómo te fue»; ni la fecha exacta de la última práctica (el tramo se
 * calcula en el SQL y solo sale el tramo). Lee el código fuente de la función, no un mock.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const FUENTE = readFileSync(path.resolve(__dirname, '../lib/cursos-institucion-server.ts'), 'utf8').replace(/\r\n/g, '\n')

function funcion(nombre: string): string {
  const desde = FUENTE.indexOf(`export async function ${nombre}(`)
  expect(desde, `no encuentro ${nombre}`).toBeGreaterThan(-1)
  const hasta = FUENTE.indexOf('\n}\n', desde)
  return FUENTE.slice(desde, hasta + 3)
}

const PROHIBIDO = [/\bemail\b/i, /\bimage\b/i, /\bpassword\b/i, /quiz_answers/i, /quiz_attempts/i, /\bscore\b/i, /\bnota\b/i, /\bnotas\b/i, /como_?te_?fue/i, /fecha_examen/i, /selected_answer/i, /answer_payload/i, /\bultimo_?uso\b/i, /comentario/i, /feedback/i]

describe('BZ3 · el SQL de leerVistaDelCurso', () => {
  const sqlDeLaVista = funcion('leerVistaDelCurso')

  it.each(PROHIBIDO)('nunca nombra %s', (patron) => {
    expect(sqlDeLaVista).not.toMatch(patron)
  })

  it('solo lee de estas tablas', () => {
    const tablas = [...sqlDeLaVista.matchAll(/\b(?:FROM|JOIN)\s+([a-z_]+)/gi)].map((m) => m[1].toLowerCase())
    expect([...new Set(tablas)].sort()).toEqual(['autodidacta_resultados', 'cursos_institucion', 'miembros_institucion', 'programas_compartidos', 'teacher_programs', 'users'])
  })

  it('de autodidacta_resultados solo toca tipo, por_tema y creado_el (más las llaves)', () => {
    const columnas = new Set([...sqlDeLaVista.matchAll(/\br\.([a-z_]+)/g)].map((m) => m[1]))
    expect([...columnas].sort()).toEqual(['creado_el', 'id', 'por_tema', 'program_id', 'tipo'])
  })

  it('la fecha de la última práctica no sale: solo se la compara con NOW() adentro del SQL', () => {
    expect(sqlDeLaVista).not.toMatch(/MAX\(r\.creado_el\)\s+AS\s/i)
    expect(sqlDeLaVista).toMatch(/AS tramo/)
  })

  it('el consentimiento está en el WHERE, no se filtra después', () => {
    expect(sqlDeLaVista).toMatch(/WHERE[\s\S]*t\.compartir_con_profe = TRUE[\s\S]*GROUP BY/)
  })

  it('el guardián de verdad detecta lo que prohíbe', () => {
    expect('SELECT score FROM quiz_answers').toMatch(/quiz_answers/i)
    expect('SELECT t.fecha_examen').toMatch(PROHIBIDO.find((r) => r.source.includes('fecha_examen')) as RegExp)
    expect('SELECT u.email').toMatch(PROHIBIDO[0])
  })
})

/** Todas las plantillas sql`...` de un texto (sin los comentarios de JS). */
function plantillas(texto: string): string[] {
  return [...texto.matchAll(/sql`([\s\S]*?)`/g)].map((m) => m[1])
}
const sinComentarios = (t: string) => t.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')

describe('BZ3 · endurecido (A1)', () => {
  const vista = plantillas(funcion('leerVistaDelCurso'))
  const lectura = vista[1]

  it('la vista tiene sus dos consultas', () => {
    expect(vista).toHaveLength(2)
  })

  it('en TODO el archivo, cualquier sql que nombre autodidacta_resultados o teacher_programs evita lo prohibido', () => {
    const quienes = plantillas(sinComentarios(FUENTE)).filter((t) => /autodidacta_resultados|teacher_programs/.test(t))
    expect(quienes.length).toBeGreaterThan(3)
    for (const t of quienes) for (const patron of PROHIBIDO) expect(t, String(patron)).not.toMatch(patron)
  })

  it('autodidacta_resultados aparece en una sola consulta de todo el archivo (la vista)', () => {
    const conResultados = plantillas(sinComentarios(FUENTE)).filter((t) => /autodidacta_resultados/.test(t))
    expect(conResultados.filter((t) => !/DELETE FROM teacher_programs/.test(t))).toHaveLength(1)
  })

  it('ningún SELECT de la vista usa * (ni alias.*)', () => {
    for (const t of vista) {
      const lista = t.slice(t.indexOf('SELECT'), t.indexOf('FROM'))
      expect(lista).not.toContain('*')
    }
  })

  it('sin FROM con coma (un producto cartesiano esconde tablas)', () => {
    for (const t of vista) expect(t).not.toMatch(/\bFROM\s+\w+(\s+(AS\s+)?\w+)?\s*,/i)
  })

  it('cada alias solo usa las columnas permitidas', () => {
    const PERMITIDAS: Record<string, string[]> = {
      u: ['id', 'is_guest', 'name'],
      t: ['compartido_en', 'compartir_con_profe', 'consentimiento_version', 'curso_id', 'id', 'personal', 'retirado_en', 'status', 'user_id'],
      c: ['cerrado_el', 'docente_id', 'id', 'institucion_id', 'nombre', 'programa_compartido_id'],
      m: ['institucion_id', 'rol', 'user_id'],
      p: ['estado', 'id', 'institucion_id', 'nivel', 'nombre', 'temario'],
      r: ['creado_el', 'id', 'por_tema', 'program_id', 'tipo'],
    }
    const usadas: Record<string, Set<string>> = {}
    for (const t of vista) {
      for (const m of t.matchAll(/\b([a-z])\.([a-z_]+)/g)) (usadas[m[1]] ??= new Set()).add(m[2])
    }
    for (const [alias, columnas] of Object.entries(usadas)) {
      expect(Object.keys(PERMITIDAS), `alias no previsto: ${alias}`).toContain(alias)
      for (const c of columnas) expect(PERMITIDAS[alias], `${alias}.${c} no está permitida`).toContain(c)
    }
  })

  it('las tres condiciones del consentimiento están, cada una por separado', () => {
    expect(lectura).toContain('t.compartir_con_profe = TRUE')
    expect(lectura).toContain('(t.retirado_en IS NULL OR t.compartido_en > t.retirado_en)')
    expect(lectura).toMatch(/t\.consentimiento_version = \$\{CONSENTIMIENTO_CURSO_VERSION\}|t\.consentimiento_version =/)
    const donde = lectura.slice(lectura.indexOf('WHERE'), lectura.indexOf('GROUP BY'))
    for (const c of ['compartir_con_profe', 'retirado_en', 'consentimiento_version']) expect(donde, c).toContain(c)
  })

  it('el detector de columnas y de * funciona', () => {
    expect('SELECT t.*, u.name FROM x'.slice(0, 'SELECT t.*, u.name '.length)).toContain('*')
    expect('FROM a x, b y').toMatch(/\bFROM\s+\w+(\s+(AS\s+)?\w+)?\s*,/i)
  })
})
