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

  it('autodidacta_resultados aparece en dos consultas de todo el archivo: la vista y «Así te ve tu docente» (CG5)', () => {
    const conResultados = plantillas(sinComentarios(FUENTE)).filter((t) => /autodidacta_resultados/.test(t))
    expect(conResultados.filter((t) => !/DELETE FROM teacher_programs/.test(t))).toHaveLength(2)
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

/**
 * CG5 · «Así te ve tu docente»: la misma fila que ve la docente, con las MISMAS prohibiciones que su vista. Una cosa menos que la
 * vista (no filtra por consentimiento: es la propia) y una más que la acota: solo la materia y el usuario de la sesión.
 */
describe('CG5 · el SQL de leerComoTeVeTuDocente', () => {
  const fuente = funcion('leerComoTeVeTuDocente')
  const consultas = plantillas(fuente)

  it('tiene sus dos consultas', () => {
    expect(consultas).toHaveLength(2)
  })

  it.each(PROHIBIDO)('nunca nombra %s', (patron) => {
    expect(fuente).not.toMatch(patron)
  })

  it('solo lee de las mismas tablas que la vista de la docente', () => {
    const tablas = (t: string) => [...new Set([...t.matchAll(/\b(?:FROM|JOIN)\s+([a-z_]+)/gi)].map((m) => m[1].toLowerCase()))].sort()
    expect(tablas(fuente)).toEqual(tablas(funcion('leerVistaDelCurso')))
  })

  it('de autodidacta_resultados solo toca tipo, por_tema y creado_el (más las llaves)', () => {
    const columnas = new Set([...fuente.matchAll(/\br\.([a-z_]+)/g)].map((m) => m[1]))
    expect([...columnas].sort()).toEqual(['creado_el', 'id', 'por_tema', 'program_id', 'tipo'])
  })

  it('el CASE del tramo es idéntico al de la vista de la docente y la fecha no sale', () => {
    const caso = (t: string) => (t.match(/CASE WHEN[\s\S]*?END AS tramo/) ?? [''])[0]
    expect(caso(fuente)).not.toBe('')
    expect(caso(fuente)).toBe(caso(funcion('leerVistaDelCurso')))
    expect(fuente).not.toMatch(/MAX\(r\.creado_el\)\s+AS\s/i)
  })

  it('ningún SELECT usa * ni hay FROM con coma', () => {
    for (const t of consultas) {
      expect(t.slice(t.indexOf('SELECT'), t.indexOf('FROM'))).not.toContain('*')
      expect(t).not.toMatch(/\bFROM\s+\w+(\s+(AS\s+)?\w+)?\s*,/i)
    }
  })

  it('cada alias solo usa columnas permitidas (las de la vista, sin las del consentimiento de otros)', () => {
    const PERMITIDAS: Record<string, string[]> = {
      u: ['id', 'is_guest', 'name'],
      t: ['compartido_en', 'compartir_con_profe', 'consentimiento_version', 'curso_id', 'id', 'personal', 'retirado_en', 'status', 'user_id'],
      c: ['cerrado_el', 'docente_id', 'id', 'institucion_id', 'programa_compartido_id'],
      m: ['institucion_id', 'rol', 'user_id'],
      p: ['estado', 'id', 'institucion_id', 'nivel', 'temario'],
      r: ['creado_el', 'id', 'por_tema', 'program_id', 'tipo'],
    }
    for (const t of consultas) {
      for (const m of t.matchAll(/\b([a-z])\.([a-z_]+)/g)) {
        expect(Object.keys(PERMITIDAS), `alias no previsto: ${m[1]}`).toContain(m[1])
        expect(PERMITIDAS[m[1]], `${m[1]}.${m[2]} no está permitida`).toContain(m[2])
      }
    }
  })

  it('solo la propia: la materia y la persona de la sesión, activa, personal, en un curso abierto con docente miembro y programa Superior publicado', () => {
    for (const t of consultas) {
      expect(t).toContain('t.id = ${materiaId}')
      expect(t).toContain('t.user_id = ${userId}')
      expect(t).toContain('t.personal = TRUE')
      expect(t).toContain("t.status = 'active'")
    }
    const primera = consultas[0]
    expect(primera).toContain('c.cerrado_el IS NULL')
    expect(primera).toContain("m.rol IN ('docente', 'coordinacion')")
    expect(primera).toContain("p.nivel = 'Superior'")
    expect(primera).toContain("p.estado = 'publicado'")
    expect(primera).toContain('p.institucion_id = c.institucion_id')
    expect(consultas[1]).toContain('u.is_guest = FALSE')
  })

  it('ni una palabra de otros alumnos: sin filtrar por curso ni por docente en la lectura de resultados', () => {
    expect(consultas[1]).not.toMatch(/c\.id|t\.curso_id = |docente_id/)
  })
})

/**
 * CI3 · La sugerencia de la docente va DE la docente AL curso: no sale ningún dato de alumnos. Lo escribe y lo lee quien la hace sin tocar
 * a ninguna alumna; la alumna lee solo la suya.
 */
describe('CI3 · la sugerencia del curso no toca datos de alumnos', () => {
  const tablasDe = (t: string) => [...new Set([...t.matchAll(/\b(?:FROM|JOIN|UPDATE)\s+([a-z_]+)/gi)].map((m) => m[1].toLowerCase()))].sort()

  it.each(['sugerirAlCurso', 'quitarSugerencia', 'leerParaSugerir'])('%s no lee teacher_programs, autodidacta_resultados ni users', (nombre) => {
    const f = funcion(nombre)
    const consultas = plantillas(f)
    expect(consultas.length).toBeGreaterThan(0)
    for (const t of consultas) {
      expect(t).not.toMatch(/teacher_programs|autodidacta_resultados|\busers\b/)
      for (const patron of PROHIBIDO) expect(t, String(patron)).not.toMatch(patron)
    }
    expect(tablasDe(consultas.join('\n')).every((x) => ['cursos_institucion', 'miembros_institucion', 'programas_compartidos'].includes(x))).toBe(true)
  })

  it('sugerirAlCurso y quitarSugerencia exigen que el curso sea de la docente y esté abierto, adentro del WHERE', () => {
    for (const nombre of ['sugerirAlCurso', 'quitarSugerencia', 'leerParaSugerir']) {
      for (const t of plantillas(funcion(nombre))) {
        expect(t, nombre).toContain('c.docente_id = ${docenteId}')
        expect(t, nombre).toContain('c.cerrado_el IS NULL')
      }
    }
  })

  it('sugerenciaParaLaMateria lee solo la materia de quien pregunta: ni otros alumnos, ni resultados, ni users, ni el consentimiento', () => {
    const f = funcion('sugerenciaParaLaMateria')
    const [consulta, ...resto] = plantillas(f)
    expect(resto).toEqual([])
    expect(tablasDe(consulta)).toEqual(['cursos_institucion', 'teacher_programs'])
    expect(consulta).toContain('t.id = ${materiaId}')
    expect(consulta).toContain('t.user_id = ${userId}')
    expect(consulta).toContain('t.personal = TRUE')
    expect(consulta).not.toMatch(/autodidacta_resultados|\busers\b|compartir_con_profe|consentimiento|retirado_en|compartido_en/)
    for (const patron of PROHIBIDO) expect(f, String(patron)).not.toMatch(patron)
    const columnas = new Set([...consulta.matchAll(/\b([a-z])\.([a-z_]+)/g)].map((m) => `${m[1]}.${m[2]}`))
    expect([...columnas].sort()).toEqual(['c.cerrado_el', 'c.docente_id', 'c.id', 'c.sugerencia', 'c.sugerida_el', 't.curso_id', 't.id', 't.personal', 't.status', 't.units', 't.user_id'])
  })

  it('el texto del consentimiento y su versión no cambian con CI3', async () => {
    const { CONSENTIMIENTO_CURSO_VERSION } = await import('@/lib/cursos-institucion')
    const { CURSOS_INSTITUTO } = await import('@/lib/textos')
    expect(CONSENTIMIENTO_CURSO_VERSION).toBe('curso-2026-12-v1')
    expect(CURSOS_INSTITUTO.consentimiento.texto('Ana', 'Análisis I')).toBe(
      'Tu docente Ana (Análisis I) va a ver tu nombre, cuántas prácticas hiciste, si practicaste esta semana, hace una o dos semanas o hace más, y en qué temas vas bien, regular o flojo. No ve tus respuestas, tus preguntas ni tus notas. La coordinación del instituto no ve nada.',
    )
  })

  it('el texto de la sugerencia no dice cuántas la ven ni quién la practicó', async () => {
    const { CURSOS_INSTITUTO } = await import('@/lib/textos')
    const texto = JSON.stringify(CURSOS_INSTITUTO.sugerencia.titulo('Ana', ['A', 'B'])) + CURSOS_INSTITUTO.sugerencia.nota + CURSOS_INSTITUTO.sugerencia.practicar
    expect(texto).not.toMatch(/\d+ (alumn|compa|personas)|ya (lo )?practic|practicaron/i)
  })
})

/**
 * CI8 · La tarjeta del curso se lee también en el servidor (layout de la materia): la función compartida no tiene SQL propio ni lee a otros
 * alumnos; solo junta las tres lecturas de siempre (cada una acotada a la materia y a la persona de la sesión, ya guardadas arriba).
 */
describe('CI8 · leerCursoDeLaMateria no lee a otros alumnos', () => {
  const fuente = readFileSync(path.resolve(__dirname, '../lib/curso-de-la-materia-server.ts'), 'utf8').replace(/\r\n/g, '\n')
  const codigo = sinComentarios(fuente)

  it('no tiene SQL ni importa la base', () => {
    expect(plantillas(codigo)).toEqual([])
    expect(codigo).not.toMatch(/@\/lib\/db|\bsql\b/)
  })

  it('solo usa las tres lecturas de la propia materia, con el id de la sesión', () => {
    expect(codigo).toMatch(/leerConsentimiento\(userId, materiaId\)/)
    expect(codigo).toMatch(/leerComoTeVeTuDocente\(userId, materiaId\)/)
    expect(codigo).toMatch(/sugerenciaParaLaMateria\(userId, materiaId\)/)
    expect(codigo).not.toMatch(/leerVistaDelCurso|leerParaSugerir|sugerirAlCurso|quitarSugerencia/)
  })

  it('no nombra nada de lo prohibido', () => {
    for (const patron of PROHIBIDO) expect(codigo, String(patron)).not.toMatch(patron)
  })
})

describe('CJ3 · «El curso por unidad» no lee nada nuevo', () => {
  const VISTA = readFileSync(path.resolve(__dirname, '../lib/vista-del-curso.ts'), 'utf8')

  it('lib/vista-del-curso.ts no importa la base ni nada del servidor: cuenta sobre las filas que la docente ya ve', () => {
    expect(VISTA).not.toMatch(/from '@\/lib\/db'/)
    expect(VISTA).not.toMatch(/-server'/)
    expect(VISTA).not.toMatch(/\bsql`/)
  })

  it('cursoPorUnidad recibe las filas de la vista (no ids ni consultas)', () => {
    expect(VISTA).toMatch(/export function cursoPorUnidad\(/)
  })
})
