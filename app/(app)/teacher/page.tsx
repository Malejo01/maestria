import type { Metadata } from 'next'
import { avisoDelFinDelPiloto, type AvisoDelFinDelPiloto } from '@/lib/aviso-piloto-instituto'
import { tituloDelPanel } from '@/lib/titulos'
import { PanelDelDocente, type LinkPorVencer } from '@/components/docente/panel-del-docente'
import type { PlanDelPanel } from '@/components/docente/use-plan-docente'
import { getTeacherViewer, getViewer } from '@/lib/auth-session'
import { sql } from '@/lib/db'
import { captureRouteFailure } from '@/lib/observability'
import { planDelPanel } from '@/lib/plan-del-panel-server'
import { cursosCerradosDeLaDocente, cursosDeLaDocente, cursosDisponibles, programasParaCurso, sugerenciasDeMisCursos } from '@/lib/cursos-institucion-server'
import { leerEstaSemana, type EstaSemana } from '@/lib/esta-semana-server'
import { seccionDocenteDeLaUrl } from '@/lib/navegacion'
import { estadoDelLinkDelCurso } from '@/lib/cursos-institucion'
import { miInstitucion } from '@/lib/instituciones-server'
import { puedeDarCursos, puedeVerLaCoordinacion } from '@/lib/instituciones'
import { leerTareasDelDocente } from '@/lib/tareas-del-docente-server'
import { inicioDelDocente } from '@/lib/navegacion-del-docente-server'
import { soloDaCursosDelInstituto } from '@/lib/plan-del-curso-server'

export const dynamic = 'force-dynamic'

/** BD11 · «Hoy», «Mis alumnos», «Mis cursos»… según la sección de la URL. Sin nombres de personas. */
export async function generateMetadata({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }): Promise<Metadata> {
  const q = await searchParams
  const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)
  return { title: tituloDelPanel(uno(q.seccion), uno(q.vista)) }
}

/** EQB7.1b · Lo más que se espera a una lectura del servidor (`Esta semana`, las tareas): pasado el tope el panel la pide desde el navegador, como antes. */
const TOPE_DE_LECTURA_MS = 4000

/**
 * Lee con tope y la deja como JSON plano (es lo que viaja a un componente del navegador). Pasarse del tope devuelve
 * `undefined` sin avisar a Sentry; un error sí se avisa (con su `operation`) y también devuelve `undefined`.
 */
async function conTope<T>(leer: () => Promise<T>, operation: string): Promise<T | undefined> {
  let reloj: ReturnType<typeof setTimeout> | undefined
  const tope = new Promise<undefined>((resolver) => {
    reloj = setTimeout(() => resolver(undefined), TOPE_DE_LECTURA_MS)
  })
  try {
    const datos = await Promise.race([leer(), tope])
    return datos === undefined ? undefined : (JSON.parse(JSON.stringify(datos)) as T)
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/teacher', operation })
    return undefined
  } finally {
    clearTimeout(reloj)
  }
}

/**
 * L37-d (C518) · Si no tiene materias propias, con el mismo criterio que la lista (`GET /api/teacher/programs`, de donde sale la cuenta
 * del panel): activas y sin la personal.
 */
async function sinMateriasPropias(docenteId: string): Promise<boolean> {
  const filas = (await sql`
    SELECT 1 FROM teacher_programs
    WHERE user_id = ${docenteId} AND status = 'active'
      AND COALESCE((to_jsonb(teacher_programs) ->> 'personal')::boolean, false) = false
    LIMIT 1
  `) as unknown[]
  return filas.length === 0
}

/**
 * El panel del docente. AQ1: el plan se lee acá, en el servidor, y la pantalla
 * llega con los avisos y los accesos de «Hoy» ya dibujados en el HTML. Antes la
 * página era toda del navegador: dibujaba un esqueleto, esperaba a bajar y
 * ejecutar el JavaScript y a que volviera `/api/teacher/plan`, y recién ahí
 * aparecía el contenido (LCP 5,7 s en un celular). Sin sesión de docente, el
 * panel pide el plan desde el navegador; si la lectura del plan falla, se usa
 * el mismo respaldo «exento» que ya tenía `GET /api/teacher/plan`.
 *
 * EQB7.1: en «Hoy», «Esta semana» se lee acá también (a la par del plan y de lo del instituto, con un tope de 4 s) y el panel
 * no la pide al montar; la sigue refrescando `/api/teacher/esta-semana`. Los demás datos
 * (materias, los primeros pasos) siguen llegando por consulta del navegador; la presentación y el estado están en
 * components/docente/panel-del-docente.tsx y use-panel-docente.ts.
 *
 * EQB9.1: con `?seccion=tareas` (sin `armar=1`) la primera página de «Mis tareas» (los filtros por defecto, la misma forma que
 * `GET /api/teacher/quizzes`) se lee acá también, con el mismo tope, y llega como `tareasIniciales`: la primera tarea sale en el HTML y el
 * panel no la pide al montar. El store no se toca en el servidor (es un singleton del proceso: lo compartirían todas las docentes).
 */
export default async function TeacherPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams
  const uno = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)
  const seccion = seccionDocenteDeLaUrl(uno(q.seccion), uno(q.vista), uno(q.agregar))
  const hoy = seccion === 'hoy'
  // Armar una tarea (`armar=1`) no muestra la lista de la misma consulta: no se adelanta.
  const tareas = seccion === 'tareas' && uno(q.armar) !== '1'
  let planInicial: PlanDelPanel | undefined
  let estaSemanaInicial: EstaSemana | undefined
  let tareasIniciales: unknown[] | undefined
  // EQB9.1b · La hora con la que se dibuja «Programada para…»: una sola, la del servidor, así el HTML y la hidratación dicen lo mismo.
  const ahoraDelServidor = new Date().toISOString()
  let cursosDelInstituto = false
  let coordinacion = false
  let coordinaSinMaterias = false
  let conCursoDelInstituto = false
  let soloCursosDelInstituto = false
  let armarPrimerCurso = false
  let conCursosCerrados = false
  let sinLineaDelPlan = false
  let sugerenciasVencidas: { cursoId: number; curso: string }[] = []
  let linksPorVencer: LinkPorVencer[] = []
  let avisoDelPiloto: AvisoDelFinDelPiloto | null = null
  let viewer: Awaited<ReturnType<typeof getViewer>> = null
  try {
    viewer = await getViewer()
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/teacher', operation: 'lectura-inicial' })
  }
  // EQB9.1b · El rol del viewer sale del JWT y puede estar viejo: antes de leer las tareas se confirma contra la base (`getTeacherViewer`, un SELECT, en el mismo Promise.all).
  const docente = viewer && !viewer.isGuest && viewer.role === 'DOCENTE' ? viewer : null
  if (docente) {
    // EQB7.1b · El plan, «Esta semana» y lo del instituto no dependen entre sí: corren juntos (cada uno con su propio manejo de fallas).
    const leerPlanYSemana = async (): Promise<{ plan?: PlanDelPanel; semana?: EstaSemana; tareas?: unknown[] }> => {
      try {
        const [plan, semana, tareasLeidas] = await Promise.all([planDelPanel(docente.id, docente.email).then((p) => p as PlanDelPanel), hoy ? conTope(async () => leerEstaSemana(docente.id, await inicioDelDocente(), { conCerradas: true }), 'esta-semana-inicial') : Promise.resolve(undefined), tareas ? conTope(async () => ((await getTeacherViewer()) ? leerTareasDelDocente(docente.id, { resumen: true, conMandadas: true }) : undefined), 'tareas-iniciales') : Promise.resolve(undefined)])
        return { plan, semana, tareas: tareasLeidas }
      } catch (error) {
        captureRouteFailure(error, { endpoint: '/teacher', operation: 'lectura-inicial' })
        return {}
      }
    }
    // BZ5: el acceso a «Cursos del instituto» es opcional: sin las llaves, sin la 076, sin ser docente de un instituto o si la lectura falla, no aparece.
    // C422: el acceso solo se dibuja en «Hoy» y cambiar de sección vuelve a pasar por acá: en las otras no se consulta nada.
    // C448: la coordinación depende solo del rol (como en Mi cuenta), no de que los cursos estén disponibles.
    const leerInstituto = async (): Promise<{ coordina: boolean; sinMaterias: boolean; cursos: boolean; conCurso: boolean; soloCursos: boolean; armar: boolean; vencidas: { cursoId: number; curso: string }[]; links: LinkPorVencer[] }> => {
      let coordina = false
      let sinMaterias: Promise<boolean | undefined> = Promise.resolve(false)
      let cursos = false
      let conCurso = false
      let soloCursos = false
      let armar = false
      let vencidas: { cursoId: number; curso: string }[] = []
      let links: LinkPorVencer[] = []
      const nada = async () => ({ coordina, sinMaterias: (await sinMaterias) === true, cursos, conCurso, soloCursos, armar, vencidas, links })
      if (!hoy) return nada()
      let rol: Parameters<typeof puedeDarCursos>[0] = null
      try {
        rol = (await miInstitucion(docente.id))?.rol
      } catch (error) {
        captureRouteFailure(error, { endpoint: '/teacher', operation: 'mi-institucion' })
        return nada()
      }
      coordina = puedeVerLaCoordinacion(rol)
      // C518: se lee acá para que el primer pintado ya empiece por la coordinación. Si falla, «Hoy» espera la cuenta del navegador.
      if (coordina) sinMaterias = conTope(async () => ((await getTeacherViewer()) ? sinMateriasPropias(docente.id) : false), 'coordinacion-sin-materias')
      try {
        if (!(await cursosDisponibles())) return nada()
        cursos = puedeDarCursos(rol) // E11: docente o coordinación que da clases
        // CR2: las sugerencias que vencieron en los últimos 7 días (con el nombre del curso). Si falla, queda el acceso de siempre.
        if (cursos) {
          const ahora = new Date()
          const leerVencidas = async () => {
            try {
              const desde = ahora.getTime() - 7 * 24 * 60 * 60 * 1000
              const estados = await sugerenciasDeMisCursos(docente.id, ahora)
              vencidas = [...estados.entries()]
                .filter(([, e]) => e.estado === 'vencida' && new Date(e.vencioEl).getTime() >= desde)
                .map(([cursoId, e]) => ({ cursoId, curso: e.curso }))
            } catch (error) {
              captureRouteFailure(error, { endpoint: '/teacher', operation: 'sugerencias-vencidas' })
            }
          }
          // L21-b: los links de sus cursos abiertos que están por vencer o vencieron hace poco. Solo el curso y su fecha: nada de alumnas.
          let cursosLeidos = false
          const leerLinks = async () => {
            try {
              const abiertos = await cursosDeLaDocente(docente.id)
              cursosLeidos = true
              conCurso = abiertos.length > 0 // C449: con un curso ya creado, la guía de primeros pasos va plegada.
              links = abiertos.flatMap((c) => {
                const estado = estadoDelLinkDelCurso(c, ahora)
                if ((estado !== 'vencePronto' && estado !== 'vencido') || !c.venceEl) return []
                return [{ cursoId: c.id, curso: c.nombre, estado, venceEl: c.venceEl }]
              })
            } catch (error) {
              captureRouteFailure(error, { endpoint: '/teacher', operation: 'links-por-vencer' })
            }
          }
          await Promise.all([leerVencidas(), leerLinks()])
          // L63 (ux75-1): la coordinación que no da clases (sin curso abierto ni materias propias) no ve el acceso de docente.
          if (coordina && cursosLeidos && !conCurso && (await sinMaterias) === true) cursos = false
          // L46 · C579: con un curso abierto y sin materias propias (la misma lectura de C518). La coordinación ya va por C512.
          // L55 · C670: sin curso abierto (nueva, o ya cerrados) y sin materias, lo suyo es armar el curso, no la materia de la particular.
          if (cursosLeidos && !coordina) {
            const sinNinguna = (await conTope(async () => ((await getTeacherViewer()) ? sinMateriasPropias(docente.id) : false), 'cursos-sin-materias')) === true
            soloCursos = conCurso && sinNinguna
            // Sin un programa publicado, el botón llevaría a una pantalla vacía y «Hoy» se quedaría sin «Crear materia».
            armar = !conCurso && sinNinguna && (await conTope(async () => (await programasParaCurso(docente.id)).length > 0, 'programas-para-curso')) === true
          }
        }
      } catch (error) {
        captureRouteFailure(error, { endpoint: '/teacher', operation: 'cursos-del-instituto' })
      }
      return nada()
    }
    const [leidoPlan, leidoInstituto] = await Promise.all([leerPlanYSemana(), leerInstituto()])
    planInicial = leidoPlan.plan
    estaSemanaInicial = leidoPlan.semana
    tareasIniciales = leidoPlan.tareas
    cursosDelInstituto = leidoInstituto.cursos
    coordinacion = leidoInstituto.coordina
    coordinaSinMaterias = leidoInstituto.sinMaterias
    conCursoDelInstituto = leidoInstituto.conCurso
    soloCursosDelInstituto = leidoInstituto.soloCursos
    armarPrimerCurso = leidoInstituto.armar
    // ux57: si ya cerró alguno, el que arme no es el primero. Sin poder leerlos, tampoco se lo llama así.
    if (armarPrimerCurso) conCursosCerrados = (await conTope(async () => (await cursosCerradosDeLaDocente(docente.id)).length > 0, 'cursos-cerrados')) !== false
    sugerenciasVencidas = leidoInstituto.vencidas
    linksPorVencer = leidoInstituto.links
    // L51 (C618): la línea del plan está en todas las secciones; solo se pregunta cuando no cuenta a nadie.
    if (planInicial?.plan?.alumnos === 0) {
      sinLineaDelPlan = (await conTope(async () => ((await getTeacherViewer()) ? soloDaCursosDelInstituto(docente.id) : false), 'linea-del-plan')) === true
    }
    // L48-7 (J4): con un curso del instituto abierto, desde 15 días antes de que empiece a contar en el plan.
    avisoDelPiloto = conCursoDelInstituto ? avisoDelFinDelPiloto(process.env, new Date()) : null
  }
  return <PanelDelDocente planInicial={planInicial} estaSemanaInicial={estaSemanaInicial} tareasIniciales={tareasIniciales} ahoraDelServidor={ahoraDelServidor} cursosDelInstituto={cursosDelInstituto} coordinacion={coordinacion} coordinaSinMaterias={coordinaSinMaterias} conCursoDelInstituto={conCursoDelInstituto} soloCursosDelInstituto={soloCursosDelInstituto} armarPrimerCurso={armarPrimerCurso} conCursosCerrados={conCursosCerrados} sinLineaDelPlan={sinLineaDelPlan} sugerenciasVencidas={sugerenciasVencidas} linksPorVencer={linksPorVencer} avisoDelPiloto={avisoDelPiloto} />
}
