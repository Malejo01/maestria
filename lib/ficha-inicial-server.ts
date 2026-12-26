/**
 * BD4 · Todo lo que la ficha del alumno necesita para dibujarse COMPLETA en el primer
 * pintado. Antes el navegador pedía cuatro cosas después de montar (la ficha, la
 * pedagógica, el diagnóstico, a dónde mandar la tarea) y cada una que llegaba corría a
 * lo de abajo. Cada lectura es independiente: si una falla queda `undefined` y el
 * componente la pide como siempre (la ficha sigue andando).
 */

import { leerFichaAlumno, type FichaAlumno } from '@/lib/alumnos-docente-server'
import { leerEstadoDelDiagnostico } from '@/lib/diagnostico-estado-server'
import { leerFicha, leerPreparacionDe, type FichaLeida } from '@/lib/fichas-server'
import { leerGruposParaMandar, leerTareasParaMandar, type GruposParaMandar, type TareaParaMandar } from '@/lib/mandar-a-alumno-server'
import { tieneLa075 } from '@/lib/links-personales-server'
import { captureRouteFailure } from '@/lib/observability'

export interface FichaInicial {
  ficha: FichaAlumno
  hayLa051: boolean
  grupos: NonNullable<Awaited<ReturnType<typeof leerPreparacionDe>>>['grupos']
  /** El momento de la lectura, para «hace 2 días» igual en el servidor y en el navegador. */
  ahora: string
  pedagogica?: FichaLeida
  diagnostico?: NonNullable<Awaited<ReturnType<typeof leerEstadoDelDiagnostico>>>
  mandar?: GruposParaMandar & { tareas: TareaParaMandar[] }
  /** BS0b1 · Si se puede «Copiar link para…»: solo un alumno invitado, con un grupo propio y con la migración 075. */
  linkPersonal?: { classroomId: number } | null
}

async function opcional<T>(operacion: string, leer: () => Promise<T>): Promise<T | undefined> {
  try {
    return await leer()
  } catch (error) {
    captureRouteFailure(error, { endpoint: 'ficha-inicial', operation: operacion })
    return undefined
  }
}

/**
 * null si el alumno no es de este docente (la página deja que el componente muestre el error de siempre).
 *
 * Asume que `teacher` ya es un docente verificado (`getTeacherViewer()`, que relee el rol de la base):
 * no comprueba el rol. Que el alumno sea suyo sí lo comprueba `leerFichaAlumno`, que devuelve null si no.
 */
export async function leerFichaInicial(teacher: { id: string; email: string | null }, userId: string): Promise<FichaInicial | null> {
  // EQB7.2: las lecturas de abajo no dependen de la ficha (solo del docente y del alumno), así que salen junto con ella.
  // Si el alumno no es de este docente, la ficha da null y lo leído se descarta (cada lectura ya filtra por docente).
  const [ficha, preparacion, pedagogica, diagnostico, mandar] = await Promise.all([
    leerFichaAlumno(teacher.id, userId),
    opcional('preparacion', () => leerPreparacionDe(teacher.id, { userId })),
    opcional('pedagogica', () => leerFicha(teacher.id, { userId })),
    opcional('diagnostico', () => leerEstadoDelDiagnostico(teacher.id, { userId })),
    opcional('mandar', async () => {
      const [grupos, tareas] = await Promise.all([leerGruposParaMandar(teacher, { userId }), leerTareasParaMandar(teacher.id)])
      return { ...grupos, tareas }
    }),
  ])
  if (!ficha) return null
  // Esta sí depende de la ficha (si es invitado y de qué grupo).
  // EQC8.4: el link va en el «Recordarle» de la tarea pendiente, así que es del grupo de esa tarea.
  const grupoDelLink = ficha.tareaPendiente?.classroomId ?? ficha.grupoParaMarcar
  const linkPersonal = await opcional('link-personal', async () => (ficha.sinCuenta && grupoDelLink !== null && (await tieneLa075()) ? { classroomId: grupoDelLink } : null))

  return {
    ficha,
    hayLa051: preparacion?.hayLa051 ?? false,
    grupos: preparacion?.grupos ?? [],
    ahora: new Date().toISOString(),
    pedagogica: pedagogica ?? undefined,
    diagnostico: diagnostico ?? undefined,
    mandar,
    linkPersonal: linkPersonal ?? null,
  }
}
