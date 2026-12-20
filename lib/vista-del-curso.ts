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
import { consentimientoDelCursoVigente, entraEnElTema, MAX_TEMAS_PARA_REFORZAR, seMuestranTemasParaReforzar, temaConSuficientesAlumnos, type TramoDeActividad } from '@/lib/cursos-institucion'

export type NivelVisible = 'bien' | 'regular' | 'flojo'

export interface AlumnoDelCursoCrudo {
  materiaId: number
  nombre: string | null
  practicas: number
  tramo: TramoDeActividad
  /** Los `por_tema` de todos sus resultados, ya aplanados. */
  porTema: readonly ResultadoDeTema[]
  compartir: boolean
  compartidoEn: string | null
  retiradoEn: string | null
  version: string | null
}

export interface TemaDelAlumno {
  tema: string
  nivel: NivelVisible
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
}

export interface VistaDelCurso {
  cursoId: number
  curso: string
  programa: string
  /** «N comparten». Es lo único que se cuenta: ni cuántos entraron ni cuántos no comparten. */
  comparten: number
  alumnos: AlumnoDelCurso[]
  /** Solo viene con 5 o más que comparten y al menos un tema que cumpla el umbral. Si no, la clave no existe. */
  temasParaReforzar?: string[]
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

/**
 * «Temas para reforzar en el curso»: con 5 o más que comparten. Un tema cuenta a los alumnos con 3 o más respuestas en él
 * (`total`, cada consigna del TP vale 2) y solo se evalúa si son 5 o más; es «para reforzar» si menos de la mitad de ellos está
 * en «bien». Hasta 5 nombres, los más flojos primero; sin cantidades ni porcentajes. Devuelve null si no hay nada que mostrar.
 */
export function temasParaReforzar(temario: readonly string[], alumnos: readonly Pick<AlumnoDelCursoCrudo, 'porTema'>[]): string[] | null {
  if (!seMuestranTemasParaReforzar(alumnos.length)) return null
  const candidatos: { tema: string; parteBien: number }[] = []
  for (const tema of temario) {
    let enElTema = 0
    let bien = 0
    for (const a of alumnos) {
      const e = estadoPorTema([tema], [{ por_tema: a.porTema }])[0]
      if (!entraEnElTema(e.total)) continue
      enElTema++
      if (nivelDelTema(e) === 'bien') bien++
    }
    if (!temaConSuficientesAlumnos(enElTema)) continue
    if (bien * 2 < enElTema) candidatos.push({ tema, parteBien: bien / enElTema })
  }
  if (candidatos.length === 0) return null
  return candidatos
    .sort((x, y) => x.parteBien - y.parteBien || x.tema.localeCompare(y.tema, 'es'))
    .slice(0, MAX_TEMAS_PARA_REFORZAR)
    .map((c) => c.tema)
}

/** Arma la vista. Descarta a quien no tenga el consentimiento vigente sobre la versión actual del texto (defensa además del SQL). */
export function armarVistaDelCurso(curso: { id: number; nombre: string; programa: string }, temario: readonly string[], crudos: readonly AlumnoDelCursoCrudo[]): VistaDelCurso {
  const quienes = crudos.filter((a) => consentimientoDelCursoVigente({ compartir: a.compartir, compartidoEn: a.compartidoEn, retiradoEn: a.retiradoEn, version: a.version }))
  const alumnos = quienes
    .map((a): AlumnoDelCurso => {
      const temas: TemaDelAlumno[] = []
      for (const e of estadoPorTema(temario, [{ por_tema: a.porTema }])) {
        const nivel = nivelDelTema(e)
        if (nivel !== 'sin_datos') temas.push({ tema: e.tema, nivel })
      }
      const cuenta = (n: NivelVisible) => temas.filter((t) => t.nivel === n).length
      return { materiaId: a.materiaId, nombre: a.nombre?.trim() ?? '', practicas: a.practicas, tramo: a.tramo, bien: cuenta('bien'), regular: cuenta('regular'), flojos: cuenta('flojo'), temas }
    })
    .sort((x, y) => x.nombre.localeCompare(y.nombre, 'es') || x.materiaId - y.materiaId)
  const reforzar = temasParaReforzar(temario, quienes)
  const vista: VistaDelCurso = { cursoId: curso.id, curso: curso.nombre, programa: curso.programa, comparten: alumnos.length, alumnos }
  if (reforzar) vista.temasParaReforzar = reforzar
  return vista
}
