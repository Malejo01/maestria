/**
 * BZ3 · La vista de la docente sobre su curso: la parte pura (sin base). Decisión: docs/decisiones/bz0-institucional-2.md (§8 y revisión).
 *
 * Qué entra: SOLO quien comparte con ESTA docente (el SQL ya filtra por consentimiento y versión; acá se vuelve a exigir con
 * `consentimientoDelCursoVigente`). Qué sale por alumno: nombre, cuántas prácticas, el tramo de actividad (nunca la fecha) y el
 * nivel por tema (bien, regular o flojo). Nunca respuestas, preguntas, notas, ni cuántos entraron o no comparten.
 *
 * El nivel por tema se calcula igual que en la materia del propio alumno (`estadoPorTema` + `nivelDelTema`): lo que la docente ve es
 * lo que el alumno ve de sí.
 */
import { estadoPorTema, type ResultadoDeTema } from '@/lib/autodidacta'
import { nivelDelTema } from '@/lib/autodidacta-progreso'
import { tituloDeUnidad } from '@/lib/nombre-de-unidad'
import { sinTildesYEspacios } from '@/lib/texto-comparable'
import { consentimientoDelCursoVigente, entraEnElTema, MAX_TEMAS_PARA_REFORZAR, seMuestranTemasParaReforzar, temaConSuficientesAlumnos, type TramoDeActividad } from '@/lib/cursos-institucion'

export type NivelVisible = 'bien' | 'regular' | 'flojo'

export interface AlumnoDelCursoCrudo {
  materiaId: number
  nombre: string | null
  practicas: number
  diagnosticos?: number
  simulacros?: number
  tramo: TramoDeActividad
  /** Los `por_tema` de todos sus resultados, ya aplanados. */
  porTema: readonly ResultadoDeTema[]
  compartir: boolean
  compartidoEn: string | null
  retiradoEn: string | null
  version: string | null
}

/** Una unidad del programa, en su orden, con los nombres de sus temas (sale de `p.temario`, que ya se lee). */
export interface UnidadDelCurso {
  nombre: string
  temas: string[]
}

export interface TemaDelAlumno {
  tema: string
  nivel: NivelVisible
  /** «Unidad 2: Ecuaciones». */
  unidad: string
  /** Posición de la unidad en el programa (desde 1): agrupa aunque dos unidades se llamen igual. */
  unidadOrden: number
}

/** CG4 · Un tema a reforzar en el curso, con la unidad donde está (la primera, si el nombre se repite). */
export interface TemaParaReforzar {
  tema: string
  unidad: string
  unidadOrden: number
}

/** CJ3 · Una unidad del programa para «El curso por unidad»: solo su posición y su título (ningún dato de alumnos). */
export interface UnidadDeLaVista {
  orden: number
  /** «Unidad 2: Ecuaciones». */
  titulo: string
}

export interface AlumnoDelCurso {
  materiaId: number
  nombre: string
  practicas: number
  tramo: TramoDeActividad
  bien: number
  regular: number
  flojos: number
  /** Solo los temas con nivel (los «sin datos» no se listan). */
  temas: TemaDelAlumno[]
  /** L55 (C671) · Cuántos temas del programa quedaron sin datos; solo viene si hay alguno. */
  sinDatos?: number
  /** L55 (C672) · No hizo ninguna práctica pero sí esto («otro»: diagnóstico y simulacro). */
  soloHizo?: 'diagnostico' | 'simulacro' | 'otro'
}

export interface VistaDelCurso {
  /** E11 · Quien mira es la coordinación y docente de este curso: la nota de privacidad es otra. */
  coordina?: true
  /** L40-d (H5) · Con la variable prendida: la coordinación ve totales (cambia la nota de privacidad). */
  coordinacionVeTotales?: true
  cursoId: number
  curso: string
  programa: string
  /** «N comparten». Es lo único que se cuenta: ni cuántos entraron ni cuántos no comparten. */
  comparten: number
  alumnos: AlumnoDelCurso[]
  /** CJ3 · Las unidades del programa, en su orden: solo los nombres. Los conteos los hace el cliente con las filas que la docente ya ve. */
  unidades: UnidadDeLaVista[]
  /** Solo viene con 5 o más que comparten y al menos un tema que cumpla el umbral. Si no, la clave no existe. */
  temasParaReforzar?: TemaParaReforzar[]
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0)

/** Los `por_tema` de la base (un array por resultado) a una lista plana y válida. */
export function aplanarPorTema(crudo: unknown): ResultadoDeTema[] {
  if (!Array.isArray(crudo)) return []
  const salida: ResultadoDeTema[] = []
  for (const item of crudo.flat(2)) {
    if (item && typeof item === 'object' && typeof (item as { tema?: unknown }).tema === 'string') {
      const o = item as { tema: string; correctas?: unknown; total?: unknown }
      salida.push({ tema: o.tema, correctas: num(o.correctas), total: num(o.total) })
    }
  }
  return salida
}

/** `p.temario` crudo (unidades con `name` y `topics[].name`) a unidades con sus temas. Conserva el orden y la posición de cada unidad. */
export function unidadesDelTemario(crudo: unknown): UnidadDelCurso[] {
  if (!Array.isArray(crudo)) return []
  return (crudo as { name?: unknown; topics?: { name?: unknown }[] }[]).map((u) => ({
    nombre: typeof u?.name === 'string' ? u.name : '',
    temas: (Array.isArray(u?.topics) ? u.topics : []).map((t) => (typeof t?.name === 'string' ? t.name : '')).filter(Boolean),
  }))
}

/**
 * «Temas para reforzar en el curso»: con 5 o más que comparten. Un tema cuenta a los alumnos con 3 o más respuestas en él
 * (`total`, cada consigna del TP vale 2) y solo se evalúa si son 5 o más; es «para reforzar» si menos de la mitad de ellos está
 * en «bien». Hasta 5 temas, los más flojos primero, cada uno con su unidad; sin cantidades ni porcentajes. Devuelve null si no hay
 * nada que mostrar. Un nombre repetido en dos unidades cuenta una sola vez (los resultados se guardan por nombre), con la primera.
 */
export function temasParaReforzar(unidades: readonly UnidadDelCurso[], alumnos: readonly Pick<AlumnoDelCursoCrudo, 'porTema'>[]): TemaParaReforzar[] | null {
  if (!seMuestranTemasParaReforzar(alumnos.length)) return null
  const candidatos: (TemaParaReforzar & { parteBien: number })[] = []
  const vistos = new Set<string>()
  unidades.forEach((u, i) => {
    for (const tema of u.temas) {
      if (vistos.has(tema)) continue
      vistos.add(tema)
      let enElTema = 0
      let bien = 0
      for (const a of alumnos) {
        const e = estadoPorTema([tema], [{ por_tema: a.porTema }])[0]
        if (!entraEnElTema(e.total)) continue
        enElTema++
        if (nivelDelTema(e) === 'bien') bien++
      }
      if (!temaConSuficientesAlumnos(enElTema)) continue
      if (bien * 2 < enElTema) candidatos.push({ tema, unidad: tituloDeUnidad(i + 1, u.nombre), unidadOrden: i + 1, parteBien: bien / enElTema })
    }
  })
  if (candidatos.length === 0) return null
  return candidatos
    .sort((x, y) => x.parteBien - y.parteBien || x.tema.localeCompare(y.tema, 'es'))
    .slice(0, MAX_TEMAS_PARA_REFORZAR)
    .map(({ tema, unidad, unidadOrden }) => ({ tema, unidad, unidadOrden }))
}

/**
 * CG4 · Lo que la docente ve de UN alumno (y lo que CG5 le va a mostrar a la alumna de sí misma): sus temas con nivel, en el orden
 * del programa y con su unidad. Un tema repetido en dos unidades aparece en las dos, con el mismo nivel (el dato es por nombre).
 */
export function armarAlumnoDelCurso(unidades: readonly UnidadDelCurso[], a: AlumnoDelCursoCrudo): AlumnoDelCurso {
  const temas: TemaDelAlumno[] = []
  unidades.forEach((u, i) => {
    for (const e of estadoPorTema(u.temas, [{ por_tema: a.porTema }])) {
      const nivel = nivelDelTema(e)
      if (nivel !== 'sin_datos') temas.push({ tema: e.tema, nivel, unidad: tituloDeUnidad(i + 1, u.nombre), unidadOrden: i + 1 })
    }
  })
  const cuenta = (n: NivelVisible) => temas.filter((t) => t.nivel === n).length
  const sinDatos = unidades.reduce((n, u) => n + u.temas.length, 0) - temas.length
  const soloHizo = a.practicas > 0 ? null : a.diagnosticos ? (a.simulacros ? 'otro' : 'diagnostico') : a.simulacros ? 'simulacro' : null
  return {
    materiaId: a.materiaId, nombre: a.nombre?.trim() ?? '', practicas: a.practicas, tramo: a.tramo, bien: cuenta('bien'), regular: cuenta('regular'), flojos: cuenta('flojo'), temas,
    ...(sinDatos > 0 ? { sinDatos } : {}),
    ...(soloHizo ? { soloHizo } : {}),
  }
}

/** CG4 · Los temas de UN alumno agrupados por unidad, en el orden del programa y sin las unidades vacías. Solo reagrupa. */
export function temasPorUnidad(temas: readonly TemaDelAlumno[]): { unidad: string; unidadOrden: number; temas: TemaDelAlumno[] }[] {
  const grupos = new Map<number, { unidad: string; unidadOrden: number; temas: TemaDelAlumno[] }>()
  for (const t of temas) {
    const g = grupos.get(t.unidadOrden) ?? { unidad: t.unidad, unidadOrden: t.unidadOrden, temas: [] }
    g.temas.push(t)
    grupos.set(t.unidadOrden, g)
  }
  return [...grupos.values()].sort((x, y) => x.unidadOrden - y.unidadOrden)
}

/** CJ3 · Una unidad con números: cuántos de quienes comparten la practicaron y cuántos tienen algún tema flojo en ella. */
export interface LineaDeUnidad {
  orden: number
  titulo: string
  practicaron: number
  conFlojo: number
}

export interface CursoPorUnidad {
  /** Las unidades con 5 o más que la practicaron, en el orden del programa. */
  lineas: LineaDeUnidad[]
  /** Los títulos de las que no llegan a 5 (sin números), en el orden del programa. */
  conPocos: string[]
}

/**
 * CJ3 · «El curso por unidad». Función pura sobre lo que la docente YA ve con nombre (las filas de quienes comparten): ni consulta
 * ni dato nuevo. «La practicaron» = al menos un tema con nivel en esa unidad; «flojo» = al menos un tema `flojo`. Con menos de 5 que
 * comparten no hay sección (null) y una unidad con menos de 5 que la practicaron no muestra números. Sin porcentajes ni «N de M».
 */
export function cursoPorUnidad(unidades: readonly UnidadDeLaVista[], alumnos: readonly Pick<AlumnoDelCurso, 'temas'>[]): CursoPorUnidad | null {
  if (!seMuestranTemasParaReforzar(alumnos.length)) return null
  const lineas: LineaDeUnidad[] = []
  const conPocos: string[] = []
  for (const u of unidades) {
    let practicaron = 0
    let conFlojo = 0
    for (const a of alumnos) {
      const enLaUnidad = a.temas.filter((t) => t.unidadOrden === u.orden)
      if (enLaUnidad.length === 0) continue
      practicaron++
      if (enLaUnidad.some((t) => t.nivel === 'flojo')) conFlojo++
    }
    if (temaConSuficientesAlumnos(practicaron)) lineas.push({ orden: u.orden, titulo: u.titulo, practicaron, conFlojo })
    else conPocos.push(u.titulo)
  }
  return { lineas, conPocos }
}

export type CriterioDeOrdenDelCurso = 'nombre' | 'flojos' | 'actividad'

const RANGO_DE_TRAMO: Record<TramoDeActividad, number> = { sin_actividad: 0, mas_de_2: 1, '1_2_semanas': 2, esta_semana: 3 }
const porNombre = (x: Pick<AlumnoDelCurso, 'nombre' | 'materiaId'>, y: Pick<AlumnoDelCurso, 'nombre' | 'materiaId'>) => x.nombre.localeCompare(y.nombre, 'es') || x.materiaId - y.materiaId

/**
 * CM2 · Reordena las filas que la docente YA ve; no lee ni calcula nada nuevo. «nombre» es el orden del servidor; «flojos»: más temas
 * flojos primero y, a igualdad, menos actividad primero; «actividad»: de «Sin actividad» a «Esta semana». Siempre desempata por nombre.
 * Sin orden por prácticas, porcentajes ni puestos (C85). No muta la entrada.
 */
export function ordenarAlumnosDelCurso<T extends Pick<AlumnoDelCurso, 'nombre' | 'materiaId' | 'flojos' | 'tramo'>>(alumnos: readonly T[], criterio: CriterioDeOrdenDelCurso): T[] {
  return [...alumnos].sort((x, y) => {
    if (criterio === 'flojos') {
      const d = y.flojos - x.flojos || RANGO_DE_TRAMO[x.tramo] - RANGO_DE_TRAMO[y.tramo]
      if (d !== 0) return d
    } else if (criterio === 'actividad') {
      const d = RANGO_DE_TRAMO[x.tramo] - RANGO_DE_TRAMO[y.tramo]
      if (d !== 0) return d
    }
    return porNombre(x, y)
  })
}

/**
 * CN2 · Deja a quienes tienen el texto en el nombre, sin tildes ni mayúsculas y por parte del nombre. Mantiene el orden que recibe;
 * vacío o solo espacios devuelve todo. Filtra las filas que la docente YA ve: no lee ni calcula nada nuevo. No muta la entrada.
 */
export function filtrarAlumnosDelCurso<T extends Pick<AlumnoDelCurso, 'nombre'>>(alumnos: readonly T[], texto: string): T[] {
  const buscado = sinTildesYEspacios(texto)
  if (!buscado) return [...alumnos]
  return alumnos.filter((a) => sinTildesYEspacios(a.nombre).includes(buscado))
}

/** Arma la vista. Descarta a quien no tenga el consentimiento vigente sobre la versión actual del texto (defensa además del SQL). */
export function armarVistaDelCurso(curso: { id: number; nombre: string; programa: string }, unidades: readonly UnidadDelCurso[], crudos: readonly AlumnoDelCursoCrudo[], docenteCoordina = false): VistaDelCurso {
  const quienes = crudos.filter((a) => consentimientoDelCursoVigente({ compartir: a.compartir, compartidoEn: a.compartidoEn, retiradoEn: a.retiradoEn, version: a.version }, docenteCoordina))
  const alumnos = quienes
    .map((a) => armarAlumnoDelCurso(unidades, a))
    .sort(porNombre)
  const reforzar = temasParaReforzar(unidades, quienes)
  const vista: VistaDelCurso = {
    cursoId: curso.id,
    curso: curso.nombre,
    programa: curso.programa,
    comparten: alumnos.length,
    alumnos,
    unidades: unidades.map((u, i) => ({ orden: i + 1, titulo: tituloDeUnidad(i + 1, u.nombre) })),
  }
  if (reforzar) vista.temasParaReforzar = reforzar
  if (docenteCoordina) vista.coordina = true
  return vista
}
