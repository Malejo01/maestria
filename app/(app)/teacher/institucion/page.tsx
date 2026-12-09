import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { EyeOff } from 'lucide-react'
import { GestionDeLaInstitucion } from '@/components/institucion/gestion-de-la-institucion'
import { InvitarDocente } from '@/components/institucion/invitar-docente'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { getTeacherViewer } from '@/lib/auth-session'
import { institucionesActivas, resumenDeOcultos } from '@/lib/instituciones'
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
function Oculto() {
  const c = T.coordinacion
  return (
    <span className="inline-flex items-center gap-1 whitespace-nowrap text-texto-suave" title={c.ocultoAccesible}>
      <EyeOff size={14} aria-hidden="true" />
      <span aria-hidden="true">{c.oculto}</span>
      <span className="sr-only">{c.ocultoAccesible}</span>
    </span>
  )
}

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
  const resumen = resumenDeOcultos(vista.cursos)
  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 py-6" data-coordinacion>
      <Link href="/cuenta" className="cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion underline-offset-2 hover:underline">
        {MI_CUENTA.titulo}
      </Link>
      <header className="space-y-1">
        <h1 className="titulo-l text-texto">{c.titulo(vista.institucion.nombre)}</h1>
        <p className="cuerpo-s text-texto-suave">{c.detalle}</p>
        <p className="nota text-texto-suave">{c.soloLectura}</p>
      </header>

      <section aria-labelledby="coordinacion-cursos" className="space-y-3">
        <h2 id="coordinacion-cursos" className="titulo-m text-texto">{c.cursosTitulo}</h2>
        {vista.cursos.length === 0 ? (
          <EstadoVacio titulo={c.cursosVacio.titulo} detalle={c.cursosVacio.detalle} nivel="h3" />
        ) : (
          <>
          {resumen.ocultos > 0 && (
            <div className="space-y-2">
              <p className="cuerpo-s text-texto-suave" data-ocultos-conteo>{c.ocultosConteo(resumen.ocultos, resumen.total)}</p>
              {resumen.masDeLaMitad && (
                <p className="cuerpo-s text-texto" data-casi-todo-oculto>
                  {c.casiTodoOculto}{' '}
                  <a href="#coordinacion-temas" className="font-semibold text-accion underline-offset-2 hover:underline">{c.irATemas}</a>
                </p>
              )}
              <details className="nota text-texto-suave">
                <summary className="min-h-11 cursor-pointer py-2 font-semibold text-texto">{c.porQueOcultos.titulo}</summary>
                <p>{c.porQueOcultos.detalle}</p>
              </details>
            </div>
          )}
          <div className="overflow-x-auto rounded-lg border border-borde bg-superficie-tarjeta">
            <table className="cuerpo-s w-full text-left">
              <thead>
                <tr className="border-b border-borde text-texto-suave">
                  {Object.entries(c.columnasAgregadas).map(([clave, nombre]) => (
                    <th key={nombre} scope="col" className={`px-4 py-3 font-semibold${clave === 'materia' || clave === 'docente' ? ' hidden sm:table-cell' : ''}`}>{nombre}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-borde">
                {vista.cursos.map((curso) => (
                  <tr key={curso.id} data-curso={curso.id}>
                    <th scope="row" className="px-4 py-3 font-semibold text-texto">
                      {curso.curso}
                      <span className="nota block font-normal text-texto-suave sm:hidden">{curso.docente}</span>
                    </th>
                    <td className="hidden px-4 py-3 text-texto sm:table-cell">{curso.materia}</td>
                    <td className="hidden px-4 py-3 text-texto sm:table-cell">{curso.docente}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-texto">{curso.alumnos ?? <Oculto />}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-texto">{curso.entregas ?? <Oculto />}</td>
                    <td className="px-4 py-3 text-texto">
                      {curso.temasFlojos ? (
                        <>
                          {c.temasFlojosDelCurso(curso.temasFlojos.cantidad)}
                          {curso.temasFlojos.nombres.length > 0 && (
                            <span className="nota block text-texto-suave">{curso.temasFlojos.nombres.map((t) => t.tema).join(', ')}</span>
                          )}
                        </>
                      ) : (
                        <Oculto />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
              {(vista.totales.alumnos !== null || vista.totales.entregas !== null) && (
                <tfoot>
                  <tr className="border-t border-borde text-texto-suave">
                    <th scope="row" className="px-4 py-3 font-semibold text-texto-suave sm:hidden">{c.totalVisible}</th>
                    <th scope="row" colSpan={3} className="hidden px-4 py-3 font-semibold text-texto-suave sm:table-cell">{c.totalVisible}</th>
                    <td className="whitespace-nowrap px-4 py-3 text-texto-suave">{vista.totales.alumnos ?? ''}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-texto-suave">{vista.totales.entregas ?? ''}</td>
                    <td className="px-4 py-3 text-texto-suave">—</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
          </>
        )}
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
