import { cache } from 'react'
import Link from 'next/link'
import { notFound, unstable_rethrow } from 'next/navigation'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { SeguimientoDelCurso } from '@/components/institucion/seguimiento/seguimiento-del-curso'
import { cursosDeLaDocente, cursosDisponibles, leerParaSugerir, leerVistaDelCurso } from '@/lib/cursos-institucion-server'
import { SugerirAlCurso } from '@/components/institucion/seguimiento/sugerir-al-curso'
import { estadoDelLinkDelCurso, idsDeLosNombres } from '@/lib/cursos-institucion'
import type { VistaDelCurso } from '@/lib/vista-del-curso'
import { SeguimientoEjemplo } from '@/components/institucion/seguimiento/seguimiento-ejemplo'
import { YaNoSosDocente } from '@/components/institucion/ya-no-sos-docente'
import { getAdminViewer, getTeacherViewer } from '@/lib/auth-session'
import { institucionDeLaQueSalio } from '@/lib/institucion-anterior-server'
import { miInstitucion } from '@/lib/instituciones-server'
import { programaDelCursoParaArmar } from '@/lib/materia-del-programa-server'
import { portalGlobalActivo } from '@/lib/portal-institucion'
import { materiasDelInstitutoParaEjemplo } from '@/lib/portal-institucion-server'
import { captureRouteFailure } from '@/lib/observability'
import { generarSeguimiento, MATERIAS_FICTICIAS, type MateriaDeEntrada } from '@/lib/seguimiento-ejemplo'
import { CURSOS_INSTITUTO, SEGUIMIENTO_CURSO as C, SEGUIMIENTO_EJEMPLO as T, TITULOS } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/** DE4 · El título sigue a la vista: con los cursos reales de la docente, el del h1; con el ejemplo (admin, coordinación), «de ejemplo». */
export async function generateMetadata({ searchParams }: { searchParams: Promise<{ i?: string | string[]; curso?: string | string[] }> }) {
  const { curso } = await searchParams
  try {
    const reales = await cursosReales(curso)
    return { title: reales || (await quitadaDelInstituto()) ? C.titulo : TITULOS.seguimientoEjemplo }
  } catch (error) {
    // Un 404 (notFound) sigue siendo 404; un tropiezo de la base no tira la metadata: cae al título de ejemplo y queda registrado.
    unstable_rethrow(error)
    captureRouteFailure(error, { endpoint: '/teacher/institucion/seguimiento', operation: 'titulo' })
    return { title: TITULOS.seguimientoEjemplo }
  }
}

/**
 * Quién puede verla: el administrador (aunque no integre ninguna institución; puede pedir cualquier instituto con `?i=`) o la
 * coordinación de una institución (que ve SOLO la suya: `?i=` no vale para ella).
 */
async function puedeVerla(): Promise<{ admin: boolean; institucionId: number | null } | null> {
  if (await getAdminViewer()) return { admin: true, institucionId: null }
  const viewer = await getTeacherViewer()
  if (!viewer) return null
  const mia = await miInstitucion(viewer.id)
  return mia?.rol === 'coordinacion' ? { admin: false, institucionId: mia.id } : null
}

/** L37 (C516) · El instituto del que la quitaron, o null (llaves apagadas, admin, todavía integra uno o nunca integró). */
const quitadaDelInstituto = cache(async function quitadaDelInstituto(): Promise<{ nombre: string } | null> {
  if (!(await cursosDisponibles())) return null
  if (await getAdminViewer()) return null
  const viewer = await getTeacherViewer()
  if (!viewer || (await miInstitucion(viewer.id))) return null
  return institucionDeLaQueSalio(viewer.id)
})

/**
 * BZ3 · Los cursos reales de la docente. Solo con las llaves y la 076 (`cursosDisponibles`), solo si NO es la admin (ella sigue viendo el
 * ejemplo) y solo si tiene cursos. Sin `?curso=` abre el primero que todavía cumple; con `?curso=` de otra persona, cerrado o que dejó
 * de cumplir, es 404 (igual que uno que no existe). Con cursos pero ninguno visible: `vista` null (estado vacío, no el ejemplo). Devuelve null si no corresponde la vista real: sigue el ejemplo de BV6.
 */
const cursosReales = cache(async function cursosReales(curso: string | string[] | undefined): Promise<{ cursos: Awaited<ReturnType<typeof cursosDeLaDocente>>; vista: VistaDelCurso | null; sugerir: Awaited<ReturnType<typeof leerParaSugerir>>; puedeArmar: boolean } | null> {
  if (!(await cursosDisponibles())) return null
  if (await getAdminViewer()) return null
  const viewer = await getTeacherViewer()
  if (!viewer) return null
  const cursos = await cursosDeLaDocente(viewer.id)
  if (cursos.length === 0) {
    // BZ5 (P2-5): una docente del instituto sin cursos abiertos ve un estado vacío (no un 404). El ejemplo de BV6 es de la admin y de la
    // coordinación: una docente nunca llegó a verlo, así que haya tenido cursos o no, no hay ejemplo que mostrarle. La coordinación sigue con el ejemplo.
    const mia = await miInstitucion(viewer.id)
    return mia?.rol === 'docente' ? { cursos: [], vista: null, sugerir: null, puedeArmar: false } : null
  }
  // E11: la coordinación que da clases ve sus cursos cuando pide uno (`?curso=`); sin él sigue el ejemplo, que es adonde lleva el enlace de su pantalla.
  if (!curso && (await miInstitucion(viewer.id))?.rol === 'coordinacion') return null
  const pedido = typeof curso === 'string' && curso ? Number(curso) : null
  if (pedido !== null) {
    const vista = await leerVistaDelCurso(viewer.id, pedido)
    if (!vista) notFound()
    return { cursos, vista, sugerir: await paraSugerir(viewer.id, vista.cursoId), puedeArmar: await paraArmar(viewer.id, vista.cursoId) }
  }
  for (const c of cursos) {
    const vista = await leerVistaDelCurso(viewer.id, c.id)
    if (vista) return { cursos, vista, sugerir: await paraSugerir(viewer.id, vista.cursoId), puedeArmar: await paraArmar(viewer.id, vista.cursoId) }
  }
  return { cursos, vista: null, sugerir: null, puedeArmar: false }
})

/** CI3 · Lo que hace falta para «Sugerir temas» (`leerParaSugerir` da null sin la 077). Un fallo acá no tira el seguimiento: el bloque no se dibuja. */
async function paraSugerir(docenteId: string, cursoId: number) {
  try {
    return await leerParaSugerir(docenteId, cursoId)
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/teacher/institucion/seguimiento', operation: 'para-sugerir' })
    return null
  }
}

/** L13.2 (C345) · Las mismas llaves del puente a Armar. Un fallo acá no tira el seguimiento: sale sin el botón. */
async function paraArmar(docenteId: string, cursoId: number): Promise<boolean> {
  try {
    return (await programaDelCursoParaArmar(docenteId, cursoId)) !== null
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/teacher/institucion/seguimiento', operation: 'para-armar' })
    return false
  }
}

/**
 * BV6 · /teacher/institucion/seguimiento?i=<slug> — cómo se vería el seguimiento de los alumnos del instituto, con datos
 * inventados (cartel «Ejemplo» siempre a la vista). De la base solo salen los nombres de las materias y sus temas; ningún alumno.
 * 404 sin MAESTRIA_PORTAL_INSTITUCION y para quien no es admin ni coordinación (L37, C516: la docente que quitaron ve por qué).
 */
export default async function SeguimientoEjemploPage({ searchParams }: { searchParams: Promise<{ i?: string | string[]; curso?: string | string[] }> }) {
  const { i, curso } = await searchParams
  const reales = await cursosReales(curso)
  if (reales) {
    const activo = reales.vista?.cursoId ?? null
    // L22-d (C424): solo el estado del link (nada de las alumnas), con la hora del servidor.
    const cursoActivo = reales.cursos.find((c) => c.id === activo)
    return (
      <div className="mx-auto w-full max-w-5xl space-y-4 px-1 pb-24 pt-2" data-seguimiento-real>
        <Link href="/teacher/institucion/cursos" className="cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion underline-offset-2 hover:underline">
          {CURSOS_INSTITUTO.docente.titulo}
        </Link>
        <header className="space-y-1">
          <h1 className="titulo-l text-texto">{C.titulo}</h1>
          <p className="cuerpo-s text-texto-suave">{C.detalle}</p>
        </header>
        {reales.cursos.length > 1 && (
          <nav aria-label={C.selectorEtiqueta}>
            <ul role="list" className="flex flex-wrap gap-2">
              {reales.cursos.map((c) => (
                <li key={c.id}>
                  <Link
                    href={`/teacher/institucion/seguimiento?curso=${c.id}`}
                    aria-current={c.id === activo ? 'page' : undefined}
                    className={`cuerpo-s inline-flex min-h-11 items-center rounded-md border px-3 font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco ${c.id === activo ? 'border-accion bg-accion-tenue text-texto' : 'border-borde text-texto-suave hover:text-texto'}`}
                  >
                    {c.nombre}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        )}
        {reales.cursos.length === 0 ? (
          <EstadoVacio
            titulo={C.sinCursosAbiertos.titulo}
            detalle={C.sinCursosAbiertos.detalle}
            nivel="h2"
            accion={
              <Link href="/teacher/institucion/cursos" className="cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion underline-offset-2 hover:underline">
                {C.sinCursosAbiertos.enlace}
              </Link>
            }
          />
        ) : reales.vista ? (
          <SeguimientoDelCurso
            key={activo}
            vista={reales.vista}
            puedeArmar={reales.puedeArmar}
            linkDelCurso={cursoActivo && { estado: estadoDelLinkDelCurso(cursoActivo, new Date()), venceEl: cursoActivo.venceEl }}
            sugerir={
              reales.sugerir && (
                <SugerirAlCurso
                  cursoId={reales.vista.cursoId}
                  armar={reales.puedeArmar ? { curso: reales.vista.curso } : undefined}
                  unidades={reales.sugerir.unidades}
                  sugerencia={reales.sugerir.sugerencia}
                  idsActuales={reales.sugerir.idsActuales}
                  vencida={reales.sugerir.vencida}
                  vencidaSinTemas={reales.sugerir.vencidaSinTemas}
                  precargados={idsDeLosNombres(reales.sugerir.temario, (reales.vista.temasParaReforzar ?? []).map((t) => t.tema))}
                />
              )
            }
          />
        ) : (
          <EstadoVacio
            titulo={C.sinCursosVisibles.titulo}
            detalle={C.sinCursosVisibles.detalle}
            nivel="h2"
            accion={
              <Link href="/teacher/institucion/cursos" className="cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion underline-offset-2 hover:underline">
                {C.sinCursosVisibles.enlace}
              </Link>
            }
          />
        )}
      </div>
    )
  }
  const salio = await quitadaDelInstituto()
  if (salio) return <YaNoSosDocente titulo={C.titulo} instituto={salio.nombre} />
  if (!portalGlobalActivo()) notFound()
  const quien = await puedeVerla()
  if (!quien) notFound()
  const slugPedido = quien.admin && typeof i === 'string' && i ? i : undefined

  let leidas: Awaited<ReturnType<typeof materiasDelInstitutoParaEjemplo>> = null
  try {
    leidas = await materiasDelInstitutoParaEjemplo(
      quien.admin ? { slug: slugPedido } : { institucionId: quien.institucionId ?? undefined },
      { soloPublicados: !quien.admin },
    )
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/teacher/institucion/seguimiento', operation: 'materias-de-ejemplo' })
    leidas = null
  }
  const entrada: MateriaDeEntrada[] = leidas ? leidas.materias : MATERIAS_FICTICIAS
  const instituto = leidas?.instituto.nombre ?? ''
  const materias = generarSeguimiento(leidas?.instituto.slug ?? 'ejemplo', entrada)

  const noEncontrado = quien.admin && slugPedido !== undefined && !leidas

  return (
    <div className="mx-auto w-full max-w-5xl">
      <div role="note" data-cartel-ejemplo className="sticky top-0 z-20 flex min-h-10 flex-wrap items-center gap-x-4 gap-y-0 border-b-2 border-accion bg-accion-tenue px-6 py-1 text-texto">
        <span className="titulo-m rounded-md bg-accion px-3 py-0.5 text-texto-sobre-accion">{T.cartelEtiqueta}</span>
        <span className="cuerpo">{T.cartel}</span>
      </div>
      <div className="space-y-1 px-1 pb-24 pt-2">
        {/* BV10: la leyenda «Cómo se ve el seguimiento…» en la misma línea que el título (se parte en pantallas angostas). */}
        <header className="flex flex-wrap items-baseline gap-x-3 gap-y-0" data-encabezado>
          <h1 className="titulo-l text-texto">{T.titulo}</h1>
          <p className="cuerpo-s text-texto-suave">{leidas ? T.detalle(instituto) : T.detalleFicticio}</p>
        </header>
        {noEncontrado && (
          <p data-instituto-no-encontrado className="cuerpo-s rounded-md border border-borde bg-superficie-suave p-3 text-texto">
            {T.institutoNoEncontrado}
          </p>
        )}
        <SeguimientoEjemplo materias={materias} />
      </div>
    </div>
  )
}
