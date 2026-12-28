import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { GestionDeLaInstitucion } from '@/components/institucion/gestion-de-la-institucion'
import { CursosDeLaCoordinacion } from '@/components/institucion/cursos-de-la-coordinacion'
import { InvitarYRefrescar } from '@/components/institucion/invitar-y-refrescar'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { getTeacherViewer } from '@/lib/auth-session'
import { institucionesActivas } from '@/lib/instituciones'
import { docentesDeLaInstitucion, invitacionesPendientes, vistaDeCoordinacion } from '@/lib/instituciones-server'
import { INSTITUCION as T, MI_CUENTA, SEGUIMIENTO_EJEMPLO } from '@/lib/textos'
import { fechaLargaAR } from '@/lib/fecha-ar'
import { portalGlobalActivo } from '@/lib/portal-institucion'

export const dynamic = 'force-dynamic'
export const metadata: Metadata = { title: T.enCuenta.titulo }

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
  // LS489: después de comprobar que es coordinadora, las dos listas se leen juntas.
  const [pendientesLeidas, docentesLeidos] = await Promise.all([invitacionesPendientes(viewer.id), docentesDeLaInstitucion(viewer.id)])
  const pendientes = pendientesLeidas ?? []
  const docentes = docentesLeidos ?? []

  const c = T.coordinacion
  // L28-c (C452): la primera vez de la coordinación. Sin nadie más, lo primero es invitar y todavía no hay temas que mirar.
  const sinOtrosDocentes = docentes.every((d) => d.userId === viewer.id)
  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 py-6" data-coordinacion>
      <Link href="/cuenta" className="cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion underline-offset-2 hover:underline">
        {MI_CUENTA.titulo}
      </Link>
      <header className="space-y-1">
        <h1 className="titulo-l text-texto">{c.titulo(vista.institucion.nombre)}</h1>
        <p className="cuerpo-s text-texto-suave">{c.detalle}</p>
        <p className="nota text-texto-suave">{c.soloLectura}</p>
        {portalGlobalActivo() && (
          <Link href="/teacher/institucion/seguimiento" className="cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion underline-offset-2 hover:underline">
            {SEGUIMIENTO_EJEMPLO.enlace}
          </Link>
        )}
      </header>

      {sinOtrosDocentes && <p key="empeza" className="cuerpo-l text-texto">{c.empezaPorInvitar}</p>}
      {/* Con `key`: si cambia de lugar (alguien se sumó mientras tanto), el link recién generado no se pierde. */}
      {sinOtrosDocentes && <InvitarYRefrescar key="invitar" />}

      <section aria-labelledby="coordinacion-cursos" className="space-y-3">
        <h2 id="coordinacion-cursos" className="titulo-m text-texto">{c.cursosTitulo}</h2>
        {vista.cursos.length === 0 ? (
          <EstadoVacio titulo={c.cursosVacio.titulo} detalle={c.cursosVacio.detalle} nivel="h3" />
        ) : (
          <CursosDeLaCoordinacion vista={vista} sinTemas={sinOtrosDocentes} />
        )}
      </section>

      {!sinOtrosDocentes && (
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

      {!sinOtrosDocentes && <InvitarYRefrescar key="invitar" />}

      <GestionDeLaInstitucion
        invitaciones={pendientes.map((i) => ({ id: i.id, creada: fecha(i.creadaEl), vence: fecha(i.venceEl), vencida: i.estado === 'vencida' }))}
        docentes={docentes.map((d) => ({ userId: d.userId, nombre: d.nombre, esCoordinacion: d.rol === 'coordinacion' }))}
      />
    </div>
  )
}
