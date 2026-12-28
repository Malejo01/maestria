/**
 * CG3 · Los supuestos del corte 3 («las 15 preguntas», decisión C36 de la tanda CG) que ningún guardián cubre.
 * La tabla de 15 filas, con el test de cada una, está en docs/diseno/instituciones.md («Corte 3 (CG): supuestos vigentes»).
 *
 * Lo que ya cubren otros y NO se repite acá:
 *  - `tests/vista-del-curso-guardian.test.ts`: qué lee y qué nunca lee la vista de la docente (preg. 4, 5, 7).
 *  - `tests/consentimiento-de-curso-guardian.test.ts`: el consentimiento hacia la docente y hacia el admin no se mezclan.
 *  - `tests/union-de-invitados-guardian.test.ts` y `tests/privacidad-datos.test.ts`: borrado, claim y unión de invitados.
 *  - `lib/instituciones-rutas.test.ts`: válvula, 404, alta solo del admin (preg. 3).
 *  - `lib/instituciones-supresion.test.ts`, `lib/instituciones.test.ts`: umbral de 5 y supresión de la coordinación (preg. 8).
 *
 * Estos tests leen el código fuente (como los guardianes) salvo los de la llave de la pregunta 9, que usan `sql` simulado.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs'
import path from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const sqlMock = vi.fn()
vi.mock('@/lib/db', () => ({ sql: (...args: unknown[]) => sqlMock(...args) }))

import {
  armarVistaDeCoordinacion,
  DIAS_DE_UNA_INVITACION,
  TEMAS_POR_CURSO_EN_LA_COORDINACION,
  UMBRAL_DE_ALUMNOS,
  venceElDe,
} from '@/lib/instituciones'
import { MIN_ALUMNOS_QUE_COMPARTEN, MIN_RESPUESTAS_POR_TEMA } from '@/lib/cursos-institucion'
import { olvidarLa066, vistaDeCoordinacion } from '@/lib/instituciones-server'

const RAIZ = path.resolve(__dirname, '..')
const leer = (ruta: string) => readFileSync(path.join(RAIZ, ruta), 'utf8').replace(/\r\n/g, '\n')

/** Todos los archivos de una carpeta (recursivo), sin tests. */
function archivos(carpeta: string): string[] {
  const dir = path.join(RAIZ, carpeta)
  const salida: string[] = []
  const ir = (d: string) => {
    for (const nombre of readdirSync(d)) {
      const ruta = path.join(d, nombre)
      if (statSync(ruta).isDirectory()) ir(ruta)
      else if (/\.(ts|tsx)$/.test(nombre) && !/\.(test|spec)\.tsx?$/.test(nombre)) salida.push(path.relative(RAIZ, ruta).replace(/\\/g, '/'))
    }
  }
  ir(dir)
  return salida
}

/** Los archivos de cursos, portal e instituciones (lib, rutas, páginas y componentes). */
function archivosInstitucionales(): string[] {
  const deLib = readdirSync(path.join(RAIZ, 'lib'))
    .filter((n) => /^(cursos-institucion|cerrar-cursos|instituciones|portal-|valvulas-institucion|vista-del-curso)/.test(n) && /\.ts$/.test(n) && !/\.test\./.test(n))
    .map((n) => `lib/${n}`)
  return [
    ...deLib,
    ...archivos('app/api/teacher/institucion'),
    ...archivos('app/api/i'),
    ...archivos('app/(portal)'),
    ...archivos('app/api/autodidacta/[id]/curso'),
    ...archivos('app/(app)/teacher/institucion'),
    ...archivos('components/institucion'),
  ]
}

/** Las plantillas sql`...` de un texto, con la función que las contiene. */
function consultas(texto: string): { funcion: string; sql: string }[] {
  const salida: { funcion: string; sql: string }[] = []
  for (const m of texto.matchAll(/sql`([\s\S]*?)`/g)) {
    const funciones = [...texto.slice(0, m.index).matchAll(/function\s+(\w+)\s*\(/g)]
    salida.push({ funcion: funciones.at(-1)?.[1] ?? '(fuera de una función)', sql: m[1] })
  }
  return salida
}

describe('preguntas 8 y 2 · los números', () => {
  it('umbrales: 5 alumnos en la coordinación, 5 que comparten y 3 respuestas por tema en los cursos', () => {
    expect(UMBRAL_DE_ALUMNOS).toBe(5)
    expect(MIN_ALUMNOS_QUE_COMPARTEN).toBe(5)
    expect(MIN_RESPUESTAS_POR_TEMA).toBe(3)
  })

  it('la invitación de un docente vence a los 7 días y se gasta una sola vez', () => {
    expect(DIAS_DE_UNA_INVITACION).toBe(7)
    const ahora = new Date('2026-12-20T12:00:00Z')
    expect(venceElDe(ahora).toISOString()).toBe('2026-12-27T12:00:00.000Z')
    const fuente = leer('lib/instituciones-server.ts')
    const unirse = fuente.slice(fuente.indexOf('export async function unirseConInvitacion('), fuente.indexOf('export async function vistaDeCoordinacion('))
    expect(unirse).toMatch(/usada_el IS NULL\s+AND vence_el > NOW\(\)/)
    expect(unirse).toMatch(/SET usada_el = NOW\(\)/)
  })

  it('nada por dominio de mail: ni la invitación ni el alta miran el dominio del correo', () => {
    const fuente = leer('lib/instituciones-server.ts')
    expect(fuente).not.toMatch(/dominio|domain|split\('@'\)|LIKE '%@/i)
  })
})

describe('pregunta 10 · un docente, una institución', () => {
  it('la 066 tiene el índice único sobre el usuario', () => {
    expect(leer('scripts/066-instituciones.sql')).toMatch(
      /CREATE UNIQUE INDEX IF NOT EXISTS idx_miembros_institucion_un_docente_una_institucion ON miembros_institucion\(user_id\)/,
    )
  })

  it('sumarse a una institución exige no integrar ninguna, en la misma sentencia', () => {
    expect(leer('lib/instituciones-server.ts')).toMatch(/AND NOT EXISTS \(SELECT 1 FROM miembros_institucion WHERE user_id = \$\{userId\}\)/)
  })

  it('CW2 · sumarse exige cuenta (no invitado, `is_guest = false`) con rol DOCENTE o sin rol, y solo completa el rol cuando era NULL, en la misma sentencia', () => {
    const fuente = leer('lib/instituciones-server.ts')
    const unirse = fuente.slice(fuente.indexOf('export async function unirseConInvitacion('), fuente.indexOf('export async function vistaDeCoordinacion('))
    const gastada = unirse.slice(unirse.indexOf('WITH gastada'), unirse.indexOf('sumado AS'))
    expect(gastada).toMatch(/EXISTS \(SELECT 1 FROM users WHERE id = \$\{userId\} AND is_guest = false AND \(role = 'DOCENTE' OR role IS NULL\)\)/)
    expect(fuente).toMatch(/SELECT role, is_guest FROM users WHERE id = \$\{userId\}/)
    expect(unirse).toMatch(/UPDATE users SET role = 'DOCENTE', is_onboarded = TRUE\s+WHERE id = \$\{userId\} AND role IS NULL/)
    expect(unirse).not.toMatch(/role = 'ALUMNO'/)
  })
})

describe('pregunta 7 · un curso tiene un solo docente y no hay nada compartido entre docentes', () => {
  it('la 076 guarda una sola columna docente_id y ninguna tabla de docentes por curso', () => {
    const sql = leer('scripts/076-cursos-institucion.sql')
    expect([...sql.matchAll(/\n\s+docente\w*\s/g)]).toHaveLength(1)
    expect(sql).not.toMatch(/CREATE TABLE IF NOT EXISTS (docentes_|catedra|equipo)/i)
  })
})

describe('pregunta 4 · se asume que hay menores', () => {
  const FUENTE = leer('lib/cursos-institucion-server.ts')
  const SUPERIOR = "p.nivel = 'Superior'"

  /** Funciones que tocan `cursos_institucion` sin exigir Superior en su propia consulta, cada una con su motivo. */
  const SIN_SUPERIOR: Record<string, string> = {
    cerrarCurso: 'cerrar: protege al alumno',
    cursosCerradosDeLaDocente: 'L37-a (C510) · solo nombre, programa y fecha de cursos propios ya cerrados; ningún dato de alumnas',
    cursosAbiertosPorPrograma: 'L37-a (C509) · solo cuenta cursos abiertos, para avisar al admin antes de cerrarlos',
    cerrarCursosDelDocente: 'cerrar',
    cerrarCursosDeInstitucion: 'cerrar',
    quitarDocente: 'quitar: cierra los cursos de la docente',
    quitarAlumno: 'actúa sobre un curso de la docente que ya pasó por la vista; no devuelve datos',
    sumarse: 'el curso ya vino de cursoDelLink (Superior); estas consultas solo verifican que sigue abierto',
    crearCurso: 'la segunda consulta solo cuenta cursos abiertos para el tope; el INSERT sí exige Superior',
    cursoAnteriorDe: 'devuelve solo el nombre de un curso propio de la alumna',
    materiaEnElCurso: 'devuelve el id de una materia propia',
    cambiarConsentimientoDelCurso: 'escribe el consentimiento propio; lo que se lee de él pasa por leerVistaDelCurso (Superior)',
    leerConsentimiento: 'lo que dice el consentimiento de la alumna a ella misma',
    sugerenciaParaLaMateria: 'CI3 · lee la materia propia de la alumna y el texto que puso la docente; la sugerencia no es un dato de alumnas y no lee a nadie más',
  }

  it('toda consulta sobre cursos_institucion exige nivel Superior, salvo cerrar, quitar y la lista cerrada de abajo', () => {
    const archivos = ['lib/cursos-institucion-server.ts', 'lib/cerrar-cursos-server.ts', 'lib/instituciones-server.ts', 'lib/progreso-compartido-server.ts']
    const sinSuperior = new Set<string>()
    const conSuperior = new Set<string>()
    for (const a of archivos) {
      for (const q of consultas(leer(a))) {
        if (!q.sql.includes('cursos_institucion')) continue
        if (q.sql.includes(SUPERIOR)) conSuperior.add(q.funcion)
        else sinSuperior.add(q.funcion)
      }
    }
    // Lo que no exige Superior es exactamente la lista de arriba: una función nueva que lea cursos sin pedirlo rompe acá.
    const permitidas = new Set(Object.keys(SIN_SUPERIOR))
    const sobran = [...sinSuperior].filter((f) => !permitidas.has(f) && f !== 'leerConsentimiento')
    expect(sobran).toEqual([])
    // Las puertas que dan o crean datos del curso sí lo exigen.
    for (const f of ['cursosDeLaDocente', 'crearCurso', 'renovarLink', 'cursoDelLink', 'leerVistaDelCurso', 'cerrarCursosDeLosProgramas']) {
      expect(conSuperior.has(f), `${f} tiene que exigir ${SUPERIOR}`).toBe(true)
    }
  })

  it('sumarse solo para cuentas: el invitado se corta antes y la sentencia vuelve a exigir is_guest = FALSE', () => {
    const desde = FUENTE.indexOf('export async function sumarse(')
    const cuerpo = FUENTE.slice(desde, FUENTE.indexOf('\n}\n', desde))
    expect(cuerpo).toMatch(/if \(esInvitado\) return \{ ok: false, motivo: 'invitado' \}/)
    expect(cuerpo).toMatch(/u\.is_guest = FALSE/)
  })

  it('mayor_de_18_el no habilita nada: ningún archivo de cursos, portal o instituciones lo nombra', () => {
    for (const a of archivosInstitucionales()) expect(leer(a), a).not.toMatch(/mayor_de_18/)
  })
})

describe('preguntas 1, 13 y 14 · sin planes, sin mails', () => {
  it('ningún archivo de cursos, portal o instituciones importa lib/email ni habla con un servicio de mail', () => {
    const lista = archivosInstitucionales()
    expect(lista.length).toBeGreaterThan(20)
    for (const a of lista) expect(leer(a), a).not.toMatch(/lib\/email|enviarMail|nodemailer|resend/i)
  })

  it('ninguno toca planes, pagos ni cupos: nadie paga nada nuevo', () => {
    for (const a of archivosInstitucionales()) {
      expect(leer(a), a).not.toMatch(/from '@\/lib\/(planes|pagos|mercadopago|plan-del-panel)/)
    }
  })
})

describe('pregunta 5 · la coordinación no lee los cursos del instituto', () => {
  it('lib/instituciones-server.ts nombra cursos_institucion y la columna curso_id solo dentro de quitarDocente', () => {
    const fuente = leer('lib/instituciones-server.ts')
    const sinComentarios = fuente.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    const desde = sinComentarios.indexOf('export async function quitarDocente(')
    const hasta = sinComentarios.indexOf('\n}\n', desde)
    expect(desde).toBeGreaterThan(-1)
    const afuera = sinComentarios.slice(0, desde) + sinComentarios.slice(hasta)
    expect(afuera).not.toMatch(/cursos_institucion/)
    // `curso_id` solo como el alias del id de la AULA en los temas por curso (classrooms), nunca la columna de teacher_programs.
    const restos = afuera.split('\n').filter((l) => /\bcurso_id\b/.test(l) && !/AS curso_id|f\.curso_id|curso_id: string/.test(l))
    expect(restos).toEqual([])
    expect(sinComentarios.slice(desde, hasta)).toMatch(/cursos_institucion/)
  })

  it('la coordinación (página y tabla) no importa nada de cursos-institucion', () => {
    for (const a of ['components/institucion/tabla-de-cursos.tsx', 'lib/instituciones.ts']) {
      expect(leer(a), a).not.toMatch(/cursos-institucion|vista-del-curso/)
    }
    // C515 (L37) · Única excepción de la página: saber si QUIEN MIRA tiene cursos propios, para enlazarlos. Nunca los de otra persona.
    const pagina = leer('app/(app)/teacher/institucion/page.tsx')
    const permitido = "import { cursosDeLaDocente, cursosDisponibles } from '@/lib/cursos-institucion-server'"
    expect(pagina).toContain(permitido)
    expect(pagina.replace(permitido, '')).not.toMatch(/cursos-institucion|vista-del-curso/)
    expect(pagina.match(/cursosDeLaDocente\([^)]*\)/g)).toEqual(['cursosDeLaDocente(docenteId)'])
    expect(pagina.match(/tieneCursosPropios\([^)]*\)/g)).toEqual(['tieneCursosPropios(docenteId: string)', 'tieneCursosPropios(viewer.id)'])
  })
})

describe('pregunta 9 · la coordinación no ve temas flojos por curso (TEMAS_POR_CURSO_EN_LA_COORDINACION)', () => {
  const cursoCrudo = (id: number, alumnos: number) => ({
    id, curso: `C${id}`, materia: 'M', docente: 'D', alumnos, tareas: 1, entregas: 9, alumnosConEntrega: Math.min(alumnos, 9),
  })
  const flojo = { cursoId: 1, tema: 'Funciones', alumnos: 9, respuestas: 40, correctas: 10 }

  beforeEach(() => {
    sqlMock.mockReset()
    olvidarLa066()
    process.env.MAESTRIA_INSTITUCIONES = '1'
  })

  it('la llave está en false (el supuesto del corte 3)', () => {
    expect(TEMAS_POR_CURSO_EN_LA_COORDINACION).toBe(false)
  })

  it('con la llave en false, ningún curso trae temasFlojos (ni exactos ni en rango), aunque haya datos', () => {
    const vista = armarVistaDeCoordinacion({ id: 1, nombre: 'X' }, [cursoCrudo(1, 28), cursoCrudo(2, 3)], [], [flojo], false)
    for (const c of vista.cursos) {
      expect(c.temasFlojos).toBeNull()
      expect(c.enRango.temasFlojos).toBeUndefined()
    }
    expect(JSON.stringify(vista)).not.toContain('Funciones')
  })

  it('el valor por defecto es el de la constante', () => {
    const porDefecto = armarVistaDeCoordinacion({ id: 1, nombre: 'X' }, [cursoCrudo(1, 28)], [], [flojo])
    expect(porDefecto.cursos[0].temasFlojos).toBeNull()
  })

  it('con la llave en true, todo queda como hoy: cantidad y nombres, y rango en el curso chico', () => {
    const vista = armarVistaDeCoordinacion({ id: 1, nombre: 'X' }, [cursoCrudo(1, 28), cursoCrudo(2, 3)], [], [flojo], true)
    expect(vista.cursos[0].temasFlojos).toEqual({ cantidad: 1, nombres: [{ tema: 'Funciones', alumnos: 9, aciertos: 25 }] })
    expect(vista.cursos[1].enRango.temasFlojos).toEqual({ desde: 0, hasta: 9, conTope: true })
  })

  function simular() {
    sqlMock.mockImplementation(async (strings: TemplateStringsArray) => {
      const t = strings.join('?')
      if (t.includes('to_regclass')) return [{ tabla: 'instituciones' }]
      if (t.includes('JOIN instituciones i ON i.id = m.institucion_id')) return [{ id: 7, nombre: 'X', rol: 'coordinacion' }]
      if (t.includes('FROM classrooms c')) return [{ id: 1, curso: 'C1', materia: 'M', docente: 'D', alumnos: '24', tareas: '1', entregas: '9', alumnos_con_entrega: '9' }]
      return []
    })
  }
  const textos = () => sqlMock.mock.calls.map((c) => (c[0] as TemplateStringsArray).join('?'))

  it('con la llave en false, la consulta de temas por curso no se ejecuta; la de la institución sí', async () => {
    simular()
    const vista = await vistaDeCoordinacion('coord', false)
    expect(vista?.cursos).toHaveLength(1)
    expect(textos().some((t) => t.includes('GROUP BY c.id, ra.topic_name'))).toBe(false)
    expect(textos().some((t) => t.includes('GROUP BY ra.topic_name'))).toBe(true)
  })

  it('sin pasar nada, usa la constante (false): tampoco se ejecuta', async () => {
    simular()
    await vistaDeCoordinacion('coord')
    expect(textos().some((t) => t.includes('GROUP BY c.id, ra.topic_name'))).toBe(false)
  })

  it('con la llave en true, la consulta se ejecuta como hoy', async () => {
    simular()
    await vistaDeCoordinacion('coord', true)
    expect(textos().some((t) => t.includes('GROUP BY c.id, ra.topic_name'))).toBe(true)
  })

  it('la supresión de alumnos y entregas sigue igual con la llave apagada: el curso chico sale en rango y no arrastra al grande', () => {
    const vista = armarVistaDeCoordinacion({ id: 1, nombre: 'X' }, [cursoCrudo(1, 30), cursoCrudo(2, 3)], [], [], false)
    expect(vista.cursos[0].alumnos).toBe(30)
    expect(vista.cursos[1].alumnos).toBeNull()
    expect(vista.cursos[1].enRango.alumnos).toEqual({ desde: 0, hasta: 9 })
    expect(vista.totales.alumnos).toBe(30)
  })
})

// ── Corte 7 (L13.2) · guardias de ausencia (docs/diseno/instituciones.md) ──────────────────────────────────────────────────

describe('C346 · la docente no recibe aviso de que alguien empezó a compartir', () => {
  it('ningún lib/avisos-docente*.ts nombra cursos_institucion, compartido_en ni curso_id', () => {
    const lista = readdirSync(path.join(RAIZ, 'lib'))
      .filter((n) => /^avisos-docente.*\.ts$/.test(n) && !/\.test\./.test(n))
      .map((n) => `lib/${n}`)
    expect(lista).toEqual(expect.arrayContaining(['lib/avisos-docente.ts', 'lib/avisos-docente-server.ts']))
    for (const a of lista) expect(leer(a), a).not.toMatch(/cursos_institucion|compartido_en|curso_id/)
  })
})

describe('C343 · el conteo y el tramo de actividad son solo de prácticas', () => {
  const FUENTE = leer('lib/cursos-institucion-server.ts')

  /** Desde el conteo de prácticas hasta `AS tramo`, con los espacios colapsados. */
  function actividad(funcion: string): string {
    const desde = FUENTE.indexOf(`export async function ${funcion}(`)
    expect(desde, funcion).toBeGreaterThan(-1)
    const cuerpo = FUENTE.slice(desde, FUENTE.indexOf('\n}\n', desde))
    return (cuerpo.match(/COUNT\(r\.id\)[\s\S]*?AS tramo,/)?.[0] ?? '').replace(/\s+/g, ' ')
  }

  const ULTIMA = "MAX(r.creado_el) FILTER (WHERE r.tipo = 'practica')"
  const ESPERADO =
    "COUNT(r.id) FILTER (WHERE r.tipo = 'practica')::int AS practicas, " +
    `CASE WHEN ${ULTIMA} IS NULL THEN 'sin_actividad' ` +
    `WHEN ${ULTIMA} > NOW() - INTERVAL '7 days' THEN 'esta_semana' ` +
    `WHEN ${ULTIMA} > NOW() - INTERVAL '14 days' THEN '1_2_semanas' ` +
    "ELSE 'mas_de_2' END AS tramo,"

  it('leerVistaDelCurso y leerComoTeVeTuDocente lo calculan igual, filtrando por práctica', () => {
    expect(actividad('leerVistaDelCurso')).toBe(ESPERADO)
    expect(actividad('leerComoTeVeTuDocente')).toBe(ESPERADO)
  })
})

describe('C344 · del seguimiento del curso no sale ninguna URL con una alumna', () => {
  /** `?alumno=`, `&alumno=`, una cadena que empieza con `alumno=` o el parámetro puesto a mano. `data-alumno=` no cuenta. */
  const URL_CON_ALUMNO = /[?&'"`]alumno=|\.(set|append)\(\s*['"`]alumno['"`]|(query:|URLSearchParams\()\s*\{[^}]*\balumno\b/

  it('ni components/institucion ni lib/armar-desde-el-curso.ts llevan `alumno=` en un href o una URL', () => {
    // El `href` de «Armar una tarea con estos temas» se arma en lib.
    const lista = [...archivos('components/institucion'), 'lib/armar-desde-el-curso.ts']
    expect(lista).toContain('components/institucion/seguimiento/armar-con-temas.tsx')
    // Sin comentarios: el de lib/armar-desde-el-curso.ts nombra `alumno=` para decir que no viaja.
    const codigo = (a: string) => leer(a).replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/.*$/gm, '')
    for (const a of lista) expect(codigo(a), a).not.toMatch(URL_CON_ALUMNO)
  })
})

describe('pregunta 5 · la excepción de L40-d (H5): totales de los cursos con link, detrás de una variable', () => {
  const RUTA = 'lib/instituciones-totales-link-server.ts'

  it('sin la variable no consulta nada, exige Superior, solo cuenta a quien aceptó el texto que lo avisa y no selecciona personas', () => {
    const fuente = leer(RUTA)
    expect(fuente).toMatch(/if \(!totalesDeLinkActivos\(\) \|\| [^\n]*\) return null/)
    const [q, ...otras] = consultas(fuente)
    expect(otras).toEqual([])
    expect(q.sql).toContain("p.nivel = 'Superior'")
    expect(q.sql).toContain('t.consentimiento_version = ${CONSENTIMIENTO_CURSO_VERSION_TOTALES}')
    expect(q.sql.slice(0, q.sql.indexOf('FROM ('))).not.toMatch(/user_id|name|email|nombre|\bc\.id\b/)
  })

  it('es la única lectura sobre los cursos que importa la página de la coordinación', () => {
    const pagina = leer('app/(app)/teacher/institucion/page.tsx')
    expect(pagina).toMatch(/if \(!totalesDeLinkActivos\(\)\) return null/)
    expect(pagina.match(/totalesDeLink\(userId\)/g)).toHaveLength(1)
  })
})
