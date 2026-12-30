import type { Metadata } from 'next'
import Link from 'next/link'
import { headers } from 'next/headers'
import { notFound } from 'next/navigation'
import { GestionDeLaInstitucion } from '@/components/institucion/gestion-de-la-institucion'
import { CursosDeLaCoordinacion } from '@/components/institucion/cursos-de-la-coordinacion'
import { idsDeInvitacionesDeCoordinacion } from '@/lib/invitacion-de-coordinacion-server'
import { rotulosDeInvitaciones } from '@/lib/rotulo-de-invitacion-server'
import { InvitarYRefrescar } from '@/components/institucion/invitar-y-refrescar'
import { TarjetaDelPortal } from '@/components/institucion/tarjeta-del-portal'
import { materiasDelPortal, portalDeLaCoordinacion } from '@/lib/portal-de-la-coordinacion-server'
import { urlDelPedido } from '@/lib/sitio'
import { TotalesDeLink } from '@/components/institucion/totales-de-link'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { getTeacherViewer } from '@/lib/auth-session'
import { CURSOS_MINIMOS, UMBRAL_DE_ALUMNOS, institucionesActivas } from '@/lib/instituciones'
import { totalesDeLinkActivos } from '@/lib/coordinacion-vista'
import { totalesDeLink, type TotalesDeLosLinks } from '@/lib/instituciones-totales-link-server'
import { cursosDeLaDocente, cursosDisponibles } from '@/lib/cursos-institucion-server'
import { cursosDeLasDocentes } from '@/lib/instituciones-admin-server'
import { docentesDeLaInstitucion, invitacionesPendientes, vistaDeCoordinacion } from '@/lib/instituciones-server'
import { INSTITUCION as T, NAVEGACION } from '@/lib/textos'
import { fechaLargaAR, horaAR } from '@/lib/fecha-ar'
import { captureRouteFailure } from '@/lib/observability'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: T.enCuenta.titulo }

const ID_INVITAR = 'invitar-a-un-docente'
const ENLACE = 'cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion underline-offset-2 hover:underline'

/** C515 · ¿La coordinación además tiene cursos del instituto? Si la lectura falla, la pantalla se ve igual, sin el enlace. */
async function tieneCursosPropios(docenteId: string): Promise<boolean> {
  try {
    return (await cursosDisponibles()) && (await cursosDeLaDocente(docenteId)).length > 0
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/teacher/institucion', operation: 'cursos-propios' })
    return false
  }
}

/** L63 (ux75-1) · Cursos abiertos por docente (la consulta del admin; de acá solo sale la cantidad). null: no se sabe. */
async function leerCursosPorDocente(institucionId: number): Promise<Map<string, number> | null> {
  try {
    const filas = await cursosDeLasDocentes(institucionId)
    return Array.isArray(filas) ? new Map(filas.map((f) => [f.userId, f.abiertos])) : null
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/teacher/institucion', operation: 'cursos-por-docente' })
    return null
  }
}

/** L40-d · Los totales de los cursos con link. Apagada la variable no se lee nada; si la lectura falla, la pantalla se ve igual. */
async function leerTotales(userId: string): Promise<TotalesDeLosLinks | null> {
  if (!totalesDeLinkActivos()) return null
  try {
    return await totalesDeLink(userId)
  } catch (error) {
    captureRouteFailure(error, { endpoint: '/teacher/institucion', operation: 'totales-de-link' })
    return null
  }
}

/** C605 · La dirección que se muestra: el dominio propio si está cargado; si no, el de este pedido. */
async function baseDeEstaPantalla(): Promise<string> {
  return urlDelPedido(new Request('http://localhost/', { headers: await headers() }))
}

/**
 * BC2 · /teacher/institucion — la coordinación de una escuela o instituto. De solo lectura:
 * cursos, entregas y temas flojos de los docentes que se sumaron, con el umbral de 5 alumnos.
 *
 * Es un 404 (como si no existiera) sin MAESTRIA_INSTITUCIONES=1, para quien no es docente y
 * para quien no es la coordinación de una institución.
 */
export default async function InstitucionPage() {
  if (!institucionesActivas()) notFound()
  const viewer = await getTeacherViewer()
  if (!viewer) notFound()
  const vista = await vistaDeCoordinacion(viewer.id)
  if (!vista) notFound()
  const fecha = (d: Date) => fechaLargaAR(d)
  // LS489: después de comprobar que es coordinadora, las listas se leen juntas.
  const [pendientesLeidas, docentesLeidos, conCursosPropios] = await Promise.all([invitacionesPendientes(viewer.id), docentesDeLaInstitucion(viewer.id), tieneCursosPropios(viewer.id)])
  const totales = await leerTotales(viewer.id)
  const cursosPorDocente = await leerCursosPorDocente(vista.institucion.id)
  const portal = await portalDeLaCoordinacion(vista.institucion.id)
  const materias = portal?.publicado ? await materiasDelPortal(vista.institucion.id) : null
  const pendientes = pendientesLeidas ?? []
  const deCoordinacion = pendientes.length > 0 ? await idsDeInvitacionesDeCoordinacion(vista.institucion.id) : []
  // L62-6 · null sin la 094: no se pide ni se muestra el rótulo.
  const rotulos = await rotulosDeInvitaciones(vista.institucion.id)
  const docentes = docentesLeidos ?? []

  const c = T.coordinacion
  // L28-c (C452): la primera vez de la coordinación. Sin nadie más, lo primero es invitar y todavía no hay temas que mirar.
  const sinOtrosDocentes = docentes.every((d) => d.userId === viewer.id)
  // L56 (C675, C676): los temas y la tabla salen solo de los grupos. Sin grupos, con la llave de totales no hay sección de temas; con cursos con link abiertos, además los totales van primero.
  const sinGrupos = vista.cursos.length === 0
  const primeroLosTotales = sinGrupos && (totales?.abiertos ?? 0) > 0
  const bloqueDeTotales = totales && <TotalesDeLink key="totales" totales={totales} />
  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 py-6" data-coordinacion>
      <Link href="/teacher" className="cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion underline-offset-2 hover:underline">
        {NAVEGACION.docente.hoy}
      </Link>
      <header className="space-y-1">
        <h1 className="titulo-l text-texto">{c.titulo(vista.institucion.nombre)}</h1>
        <p className="cuerpo-s text-texto-suave">{totalesDeLinkActivos() ? c.detalleConTotales : c.detalle}</p>
        {!sinGrupos && <p className="nota text-texto-suave">{c.soloLectura}</p>}
        <p className="nota text-texto-suave">{c.quienHaceQue}</p>
        {(!sinOtrosDocentes || conCursosPropios) && (
          <div className="flex flex-wrap gap-x-4">
            {/* Sin otros docentes «Invitar» ya es lo primero de la pantalla: no hace falta bajar. */}
            {!sinOtrosDocentes && (
              <a href={`#${ID_INVITAR}`} className={ENLACE}>
                {T.invitar.titulo}
              </a>
            )}
            {conCursosPropios && (
              <Link href="/teacher/institucion/cursos" className={ENLACE}>
                {c.misCursos}
              </Link>
            )}
          </div>
        )}
      </header>

      {portal && (
        <TarjetaDelPortal
          key="portal"
          instituto={vista.institucion.nombre}
          materias={materias}
          portal={portal.publicado ? { slug: portal.slug, direccion: `${await baseDeEstaPantalla()}/i/${portal.slug}` } : null}
        />
      )}

      {sinOtrosDocentes && <p key="empeza" className="cuerpo-l text-texto">{c.empezaPorInvitar}</p>}
      {/* Con `key`: si cambia de lugar (alguien se sumó mientras tanto), el link recién generado no se pierde. */}
      {sinOtrosDocentes && (
        <div key="invitar" id={ID_INVITAR}>
          <InvitarYRefrescar conRotulo={rotulos !== null} />
        </div>
      )}

      {primeroLosTotales && bloqueDeTotales}

      <section key="grupos" aria-labelledby="coordinacion-cursos" className="space-y-3">
        <h2 id="coordinacion-cursos" className="titulo-m text-texto">{c.cursosTitulo}</h2>
        {primeroLosTotales ? (
          /* L63 (ux75-4): la línea corta más la explicación de qué es un grupo, siempre. */
          <div className="space-y-1">
            <p className="cuerpo-s text-texto-suave">{c.cursosVacioEnUnaLinea}</p>
            <p className="nota text-texto-suave">{c.cursosVacioConTotales}</p>
          </div>
        ) : sinGrupos ? (
          <EstadoVacio titulo={c.cursosVacio.titulo} detalle={totales ? c.cursosVacioConTotales : c.cursosVacio.detalle} nivel="h3" />
        ) : (
          <CursosDeLaCoordinacion vista={vista} sinTemas={sinOtrosDocentes} />
        )}
      </section>

      {!primeroLosTotales && bloqueDeTotales}

      {!sinOtrosDocentes && !(sinGrupos && totales) && (
        <section aria-labelledby="coordinacion-temas" className="space-y-3">
          <h2 id="coordinacion-temas" className="titulo-m text-texto">{c.temasTitulo}</h2>
          <p className="cuerpo-s text-texto-suave">{c.temasDetalle}</p>
          {vista.temasFlojos.length === 0 ? (
            <p className="cuerpo-s text-texto-suave">{c.temasVacio}</p>
          ) : (
            <ol role="list" className="divide-y divide-borde overflow-hidden rounded-lg border border-borde bg-superficie-tarjeta">
              {vista.temasFlojos.map((tema) => (
                <li key={tema.tema} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3">
                  <span className="cuerpo-s font-semibold text-texto">{tema.tema}</span>
                  <span className="nota text-texto-suave">{c.aciertos(tema.aciertos, tema.alumnos)}</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}

      {!sinOtrosDocentes && (
        <div key="invitar" id={ID_INVITAR} className="scroll-mt-20">
          <InvitarYRefrescar conRotulo={rotulos !== null} />
        </div>
      )}

      <GestionDeLaInstitucion
        conTotales={totalesDeLinkActivos()}
        minimos={{ cursos: CURSOS_MINIMOS, alumnos: UMBRAL_DE_ALUMNOS }}
        invitaciones={pendientes.map((i) => ({ coordinacion: deCoordinacion.includes(i.id), paraQuien: rotulos?.[i.id], id: i.id, creada: T.gestion.pendientes.momento(fecha(i.creadaEl), horaAR(i.creadaEl)), vence: T.gestion.pendientes.momento(fecha(i.venceEl), horaAR(i.venceEl)), vencida: i.estado === 'vencida' }))}
        docentes={docentes.map((d) => {
          const esCoordinacion = d.rol === 'coordinacion'
          const abiertos = cursosPorDocente ? (cursosPorDocente.get(d.userId) ?? 0) : null
          // La coordinación que no tiene cursos no lleva «0 cursos abiertos».
          return { userId: d.userId, nombre: d.nombre, esCoordinacion, cursosAbiertos: esCoordinacion && !abiertos ? null : abiertos }
        })}
      />
    </div>
  )
}
