import { describe, expect, it } from 'vitest'
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'
import * as textos from '@/lib/textos'

/**
 * Guardia de LS457: lo que la docente guarda, borra, importa, abre o revisa se
 * llama «tarea», no «cuestionario». Mira todos los textos de `lib/textos.ts` y
 * los textos escritos a mano en los componentes de la docente, y falla si
 * aparece «cuestionario» fuera de las excepciones de abajo.
 *
 * Las excepciones son las de LS430: **generar** (el botón, el paso, la revisión
 * mientras se arma y la cuota de generación) y los **diagnósticos** siguen
 * diciendo «cuestionario», porque así se llaman en pantalla. También quedan los
 * textos que ve el alumno y los de la API (que cubre LS430).
 */
const RAIZ = process.cwd()

/** Rutas de `lib/textos.ts` (o el principio de una ruta) que siguen diciendo «cuestionario», con el motivo. */
export const EXCEPCIONES_DE_TEXTOS: Record<string, string> = {
  'CUESTIONARIO_A_PANTALLA.etiqueta': 'Nombre accesible (aria-label) de la capa a pantalla completa donde el alumno resuelve; la docente solo la ve en vista previa.',
  'PORTAL_MATERIA.rehacerCuestionario': 'Botón de results-screen del invitado del portal (alumno): rehace el cuestionario que acaba de resolver.',
  'PANTALLA_DE_RESULTADOS.excelente.subtitulo': 'Lo ve el alumno al terminar.',
  'PANTALLA_DE_RESULTADOS.noSeArmoElNuevo': 'Lo ve el alumno al pedir otro desde los resultados.',
  'DIALOGO_DE_ENFOQUE.titulo': 'El título por defecto del diálogo de enfoque: la docente abre el suyo con su título.',
  // Generar
  // EQB9.4b: lo que se comparte con el alumno vuelve a «cuestionario»; la docente tiene su clave `…Docente` / `generarLaTarea`.
  'TEXTOS_SUELTOS.generarCuestionario': 'Lo ve el alumno en la práctica libre (subject-content); la docente ve generarLaTarea.',
  'MODO_Y_CANTIDAD': 'El enfoque que ve el alumno en la práctica libre (quiz-mode-dialog); la docente ve grupoDeModosDocente.',
  'ELEGIR_TEMAS_DE_LA_MATERIA.titulo': 'Lo ve el alumno en la práctica libre; la docente ve tituloDocente.',
  'REVISAR_CUESTIONARIO.sinTemas': 'Lo ve el alumno en la práctica libre; la docente ve sinTemasDocente.',
  'TEXTOS_SUELTOS.preparandoTuCuestionario': 'Pantalla de carga mientras se genera (loading-screen), también del lado del alumno.',
  'TEXTOS_SUELTOS.reintentarCuestionario': 'Botón de results-screen: es la pantalla del alumno al terminar de resolver.',
  'PLAN.limite.tituloCuestionarios': 'Es la cuota de generación: «Generaste 3 de 10 cuestionarios».',
  'PLAN.limite.detalleCuestionarios': 'Es la cuota de generación.',
  'PLAN.vencimiento.noPuede': '«Generar cuestionarios»: la acción que se corta con el plan vencido.',
  'PRECIOS.aulaCursoDetalle': 'La cuota mensual de generación («60 cuestionarios por mes»).',
  'DISTINTIVO_DEL_PLAN': 'Cuota de generación del plan.',
  'REPARTO': 'Cuota de generación: cada práctica gasta un cuestionario generado.',
  'AREA_DE_LA_MATERIA.modoMixto': 'Es una opción del generador: el modo del cuestionario que se genera.',
  'PROGRAMA_PENDIENTE.bloqueo.generar': 'Es el aviso al generar sin programa.',
  'ERRORES.armarCuestionario': 'El error de generar.',
  'REVISAR_CUESTIONARIO.titulo': 'Es la pantalla «Revisá y aprobá»: la revisión mientras se genera.',
  'REVISAR_CUESTIONARIO.tituloParcial': 'La misma pantalla, cuando llegaron solo algunas preguntas.',
  'AVISOS_EN_VIVO.loteCaido': 'Un tramo de la generación no salió.',
  'GENERACION_FALLO': 'Es el error de generar.',
  'TOPES_DOCENTE_TEXTOS.preguntas': 'El tope se muestra al generar y al guardar; LS448 toca esta misma línea: se decide al integrar.',
  'MAILS_DOCENTE': 'Cita lo que dice la pantalla de generar («Revisá y aprobá»).',
  'ELEGIR_NIVEL_Y_MATERIA.generarElCuestionario': 'El botón de generar.',
  'ELEGIR_NIVEL_Y_MATERIA.tipoDeCuestionario': 'Es una opción del generador.',
  'ELEGIR_NIVEL_Y_MATERIA.parametros': 'Son las opciones del generador.',
  'ELEGIR_NIVEL_Y_MATERIA.configurarCuestionario': 'Es el paso de generar.',
  // Diagnósticos
  DIAGNOSTICO: 'LS430: los diagnósticos siguen diciendo «cuestionario».',
  // Lo que ve el alumno o no es de la docente
  ATAJOS: 'Atajos del alumno al resolver.',
  AVISOS_ALUMNO: 'Avisos del alumno.',
  RACHA: 'Lo ve el alumno.',
  MI_PROGRESO: 'Mi progreso: es del alumno, y cuenta también la práctica, que no es una tarea.',
  CUESTIONARIO_EMPEZADO: 'Lo ve el alumno al retomar.',
  CUESTIONARIO_ACCESIBLE: 'Resolver un cuestionario (alumno y vista previa).',
  CARGANDO: 'Abrir el cuestionario para resolverlo: lo ven alumnos y la docente en vista previa.',
  PISTA: 'Pistas al resolver (alumno).',
  'EXPLICACION_Y_REVANCHA.volverAlCuestionario': 'Lo ve el alumno mientras resuelve.',
  'PANTALLA_DE_RESULTADOS.revanchaDeTodo': 'Lo ve el alumno al terminar.',
  'FICHA_DEL_ALUMNO_EN_EL_GRUPO.cuestionariosResueltos': 'Los intentos del alumno incluyen la práctica, que no es una tarea.',
  'FICHA_DEL_ALUMNO_EN_EL_GRUPO.cuestionario': 'Es la columna de ese mismo listado de intentos.',
  AUTODIDACTA: 'Materia personal del alumno.',
  'REGIONES.intentosDelAlumno': 'Son los intentos del alumno en la ficha; incluyen la práctica, que no es una tarea.',
  ERRORES_API: 'Los errores de la API los cubre LS430.',
}

/** Textos escritos a mano en componentes de la docente: archivo → lo que se deja y por qué. */
export const EXCEPCIONES_DE_COMPONENTES: Record<string, { fragmento: string; motivo: string }[]> = {
  // LS496 y LS503 movieron los que había a lib/textos.ts: sus excepciones están arriba.
}

const ARCHIVOS_DE_LA_DOCENTE = ['components/teacher-quiz-review.tsx', 'components/classroom-student-dialog.tsx']
const CARPETAS_DE_LA_DOCENTE = ['components/docente']

function archivos(dir: string, salida: string[] = []): string[] {
  if (!existsSync(dir)) return salida
  for (const n of readdirSync(dir)) {
    const p = join(dir, n)
    if (statSync(p).isDirectory()) archivos(p, salida)
    else if (/\.tsx?$/.test(n) && !/\.test\.tsx?$/.test(n)) salida.push(p)
  }
  return salida
}

function recorrer(v: unknown, ruta: string, hallazgos: { ruta: string; texto: string }[], vistos = new Set<unknown>()) {
  if (typeof v === 'string') {
    if (/cuestionario/i.test(v)) hallazgos.push({ ruta, texto: v })
    return
  }
  if (typeof v === 'function') {
    for (const args of [[2, 2, 2], ['x', 2, 2], [2, 'x', 'y'], ['x', 'y', 'z'], [null, 2, 2]]) {
      try {
        const r = (v as (...a: unknown[]) => unknown)(...args)
        if (typeof r === 'string' && /cuestionario/i.test(r)) {
          hallazgos.push({ ruta, texto: r })
          return
        }
      } catch {
        // Argumentos que no admite: prueba con otros.
      }
    }
    return
  }
  if (!v || typeof v !== 'object' || vistos.has(v)) return
  vistos.add(v)
  for (const [k, x] of Object.entries(v as Record<string, unknown>)) recorrer(x, ruta ? `${ruta}.${k}` : k, hallazgos, vistos)
}

const cubierta = (ruta: string) => Object.keys(EXCEPCIONES_DE_TEXTOS).some((e) => ruta === e || ruta.startsWith(`${e}.`))

/** Frases visibles de un componente con «cuestionario»: entre comillas con un espacio o con mayúscula, o texto suelto de JSX. */
export function frasesDeComponente(fuente: string): { linea: number; texto: string }[] {
  const salida: { linea: number; texto: string }[] = []
  fuente.replace(/\r/g, '').split('\n').forEach((l, i) => {
    const t = l.trim()
    if (/^(\/\/|\*|\/\*|\{\/\*)/.test(t) || /^import\b/.test(t)) return
    const re = /(["'`])((?:(?!\1)[^\\\n]|\\.)*)\1|(?<=[\w"'})\]/])>([^<>\n]+)(?=<|$)/g
    for (let m = re.exec(l); m; m = re.exec(l)) {
      const s = m[2] ?? (m[3] ?? '').replace(/\{[^{}]*\}/g, ' ')
      if (/cuestionario/i.test(s) && (/\s/.test(s) || /^[A-ZÁÉÍÓÚ]/.test(s))) salida.push({ linea: i + 1, texto: s })
    }
    if (!/[<>{}=:;()]/.test(t) && /cuestionario/i.test(t) && /\s/.test(t)) salida.push({ linea: i + 1, texto: t })
  })
  return salida
}

describe('LS457 · tarea y cuestionario en lo que ve la docente', () => {
  it('lib/textos.ts: «cuestionario» solo donde hay excepción', () => {
    const hallazgos: { ruta: string; texto: string }[] = []
    recorrer(textos, '', hallazgos)
    const sueltos = hallazgos.filter((h) => !cubierta(h.ruta)).map((h) => `${h.ruta}: «${h.texto.slice(0, 80)}»`)
    expect(sueltos, `Decí «tarea», o anotá la excepción con su motivo en EXCEPCIONES_DE_TEXTOS:\n${sueltos.join('\n')}`).toEqual([])
  })

  it('los componentes de la docente: «cuestionario» solo donde hay excepción', () => {
    const sueltos: string[] = []
    const lista = [...CARPETAS_DE_LA_DOCENTE.flatMap((c) => archivos(join(RAIZ, c))), ...ARCHIVOS_DE_LA_DOCENTE.map((a) => join(RAIZ, a))]
    for (const f of lista) {
      const rel = relative(RAIZ, f).replace(/\\/g, '/')
      const permitidas = EXCEPCIONES_DE_COMPONENTES[rel] ?? []
      for (const { linea, texto } of frasesDeComponente(readFileSync(f, 'utf8'))) {
        if (!permitidas.some((p) => texto.includes(p.fragmento))) sueltos.push(`${rel}:${linea} «${texto.slice(0, 80)}»`)
      }
    }
    expect(sueltos, `Decí «tarea», o anotá la excepción en EXCEPCIONES_DE_COMPONENTES:\n${sueltos.join('\n')}`).toEqual([])
  })

  it('EQB9.4 · Armar y Materias dicen «tarea»', () => {
    expect(textos.MIS_MATERIAS.crearCuestionario).toBe('Crear tarea')
    expect(textos.TEXTOS_SUELTOS.generarLaTarea).toBe('Generar la tarea')
    expect(textos.MODO_Y_CANTIDAD.grupoDeModosDocente).toBe('Enfoque de la tarea')
    expect(textos.ELEGIR_TEMAS_DE_LA_MATERIA.tituloDocente).toBe('Elegir temas para la tarea')
    expect(textos.REVISAR_CUESTIONARIO.sinTemasDocente).not.toMatch(/cuestionario/i)
    expect(textos.MIS_MATERIAS_ARMAR.elegiUnaDeTusMaterias).toMatch(/la tarea/)
    expect(textos.REVISAR_CUESTIONARIO.armandoTodo).not.toMatch(/cuestionario/i)
  })

  it('cada excepción de textos existe y dice por qué', () => {
    const rutas: string[] = []
    const juntar = (v: unknown, ruta: string, vistos = new Set<unknown>()) => {
      rutas.push(ruta)
      if (!v || typeof v !== 'object' || vistos.has(v)) return
      vistos.add(v)
      for (const [k, x] of Object.entries(v as Record<string, unknown>)) juntar(x, ruta ? `${ruta}.${k}` : k, vistos)
    }
    juntar(textos, '')
    for (const [ruta, motivo] of Object.entries(EXCEPCIONES_DE_TEXTOS)) {
      expect(rutas.includes(ruta), `${ruta} ya no existe en textos.ts: sacala de la lista`).toBe(true)
      expect(motivo.length, ruta).toBeGreaterThan(15)
    }
  })

  it('cada excepción de componente sigue haciendo falta y dice por qué', () => {
    for (const [rel, lista] of Object.entries(EXCEPCIONES_DE_COMPONENTES)) {
      const frases = frasesDeComponente(readFileSync(join(RAIZ, rel), 'utf8'))
      for (const e of lista) {
        expect(frases.some((f) => f.texto.includes(e.fragmento)), `${rel}: «${e.fragmento}» ya no aparece`).toBe(true)
        expect(e.motivo.length, rel).toBeGreaterThan(15)
      }
    }
  })

  it('el detector de componentes ve las frases y no los identificadores', () => {
    const f = frasesDeComponente("toast({ title: 'Cuestionario guardado' })\nconst a = teacherSection === 'cuestionarios'\n// Cuestionario en un comentario\n<p>Este cuestionario ya fue rendido</p>")
    expect(f.map((x) => x.texto)).toEqual(['Cuestionario guardado', 'Este cuestionario ya fue rendido'])
  })
})
