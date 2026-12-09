import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { GestionDeLaInstitucion } from '@/components/institucion/gestion-de-la-institucion'
import { InvitarDocente } from '@/components/institucion/invitar-docente'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { getTeacherViewer } from '@/lib/auth-session'
import { institucionesActivas } from '@/lib/instituciones'
import { docentesDeLaInstitucion, invitacionesPendientes, vistaDeCoordinacion } from '@/lib/instituciones-server'
import { INSTITUCION as T, MI_CUENTA } from '@/lib/textos'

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
  const fecha = (d: Date) => d.toLocaleDateString('es-AR', { day: 'numeric', month: 'long', timeZone: 'America/Argentina/Buenos_Aires' })
  const pendientes = (await invitacionesPendientes(viewer.id)) ?? []
  const docentes = (await docentesDeLaInstitucion(viewer.id)) ?? []

  const c = T.coordinacion
  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 py-6" data-coordinacion>
      <Link href="/cuenta" className="cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion underline-offset-2 hover:underline">
        {MI_CUENTA.titulo}
      </Link>
      <header className="space-y-1">
        <h1 className="titulo-l text-texto">{c.titulo(vista.institucion.nombre)}</h1>
        <p className="cuerpo-s text-texto-suave">{c.detalle}</p>
        <p className="nota text-texto-suave">{c.soloLectura} {c.umbral}</p>
      </header>

      <section aria-labelledby="coordinacion-cursos" className="space-y-3">
        <h2 id="coordinacion-cursos" className="titulo-m text-texto">{c.cursosTitulo}</h2>
        {vista.cursos.length === 0 ? (
          <EstadoVacio titulo={c.cursosVacio.titulo} detalle={c.cursosVacio.detalle} nivel="h3" />
        ) : (
          <div className="overflow-x-auto rounded-lg border border-borde bg-superficie-tarjeta">
            <table className="cuerpo-s w-full text-left">
              <thead>
                <tr className="border-b border-borde text-texto-suave">
                  {Object.values(c.columnasAgregadas).map((nombre) => (
                    <th key={nombre} scope="col" className="px-4 py-3 font-semibold">{nombre}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-borde">
                {vista.cursos.map((curso) => (
                  <tr key={curso.id} data-curso={curso.id}>
                    <th scope="row" className="px-4 py-3 font-semibold text-texto">{curso.curso}</th>
                    <td className="px-4 py-3 text-texto">{curso.materia}</td>
                    <td className="px-4 py-3 text-texto">{curso.docente}</td>
                    <td className="px-4 py-3 text-texto">{curso.alumnos ?? <span className="text-texto-suave">{c.oculto}</span>}</td>
                    <td className="px-4 py-3 text-texto">{curso.entregas ?? <span className="text-texto-suave">{c.oculto}</span>}</td>
                    <td className="px-4 py-3 text-texto">
                      {curso.temasFlojos ? (
                        <>
                          {c.temasFlojosDelCurso(curso.temasFlojos.cantidad)}
                          {curso.temasFlojos.nombres.length > 0 && (
                            <span className="nota block text-texto-suave">{curso.temasFlojos.nombres.map((t) => t.tema).join(', ')}</span>
                          )}
                        </>
                      ) : (
                        <span className="text-texto-suave">{c.oculto}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              {(vista.totales.alumnos !== null || vista.totales.entregas !== null) && (
                <tfoot>
                  <tr className="border-t border-borde text-texto-suave">
                    <th scope="row" colSpan={3} className="px-4 py-3 font-semibold">{c.totalVisible}</th>
                    <td className="px-4 py-3">{vista.totales.alumnos ?? ''}</td>
                    <td className="px-4 py-3">{vista.totales.entregas ?? ''}</td>
                    <td className="px-4 py-3" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
        {vista.cursosConPocosAlumnos > 0 && <p className="nota text-texto-suave">{c.ocultosDetalle}</p>}
      </section>

      <section aria-labelledby="coordinacion-temas" className="space-y-3">
        <h2 id="coordinacion-temas" className="titulo-m text-texto">{c.temasTitulo}</h2>
        <p className="cuerpo-s text-texto-suave">{c.temasDetalle}</p>
        {vista.temasFlojos.length === 0 ? (
          <p className="cuerpo-s text-texto-suave">{c.temasVacio}</p>
        ) : (
          <ol className="divide-y divide-borde overflow-hidden rounded-lg border border-borde bg-superficie-tarjeta">
            {vista.temasFlojos.map((tema) => (
              <li key={tema.tema} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3">
                <span className="cuerpo-s font-semibold text-texto">{tema.tema}</span>
                <span className="nota text-texto-suave">{c.aciertos(tema.aciertos, tema.alumnos)}</span>
              </li>
            ))}
          </ol>
        )}
      </section>

      <InvitarDocente />

      <GestionDeLaInstitucion
        invitaciones={pendientes.map((i) => ({ id: i.id, creada: fecha(i.creadaEl), vence: fecha(i.venceEl), vencida: i.estado === 'vencida' }))}
        docentes={docentes.map((d) => ({ userId: d.userId, nombre: d.nombre, esCoordinacion: d.rol === 'coordinacion' }))}
      />
    </div>
  )
}
