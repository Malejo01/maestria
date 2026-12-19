import Link from 'next/link'
import { headers } from 'next/headers'
import { ArrowLeft } from 'lucide-react'
import { notFound } from 'next/navigation'
import { EditorDeInstitucion } from '@/components/admin/instituciones/editor-de-institucion'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { getAdminViewer } from '@/lib/auth-session'
import { portalGlobalActivo } from '@/lib/portal-institucion'
import { institutoDeLosProgramas, obtenerInstitucion } from '@/lib/portal-institucion-server'
import { listarProgramas } from '@/lib/programas-compartidos-server'
import { urlDelPedido } from '@/lib/sitio'
import { ADMIN_INSTITUCIONES as T, TITULOS } from '@/lib/textos'
import { tituloDeAdmin } from '@/lib/titulos'

export const metadata = { title: tituloDeAdmin(TITULOS.adminInstitucion) }

export const dynamic = 'force-dynamic'

/** BV2 · Un instituto: datos, carreras, programas, llave y link. Quien no es admin recibe 404 sin leer nada. */
export default async function InstitucionAdminPage({ params }: { params: Promise<{ id: string }> }) {
  if (!(await getAdminViewer())) notFound()
  const { id } = await params
  if (!/^\d{1,10}$/.test(id)) notFound()
  const inst = await obtenerInstitucion(Number(id))
  if (inst === null) notFound()

  // El link se arma con el origen de esta misma página (en staging abre en staging, no en producción).
  const base = urlDelPedido(new Request('http://localhost/', { headers: await headers() }))
  const programas = inst === 'sin_migracion' ? 'sin_migracion' : await listarProgramas()
  const duenos = inst === 'sin_migracion' || programas === 'sin_migracion' ? {} : await institutoDeLosProgramas()

  const faltaLa074 = inst === 'sin_migracion' || programas === 'sin_migracion'

  return (
    <div className="mx-auto max-w-3xl space-y-6 px-4 py-8 md:py-10">
      <Link href="/admin/instituciones" className="nota inline-flex min-h-11 items-center gap-1 font-semibold text-accion hover:underline">
        <ArrowLeft aria-hidden="true" strokeWidth={TRAZO_ICONO} className="size-4" />
        {T.volver}
      </Link>
      <header className="space-y-1">
        <h1 className="titulo-l text-texto">{faltaLa074 ? T.titulo : inst.nombre}</h1>
        {!faltaLa074 && inst.slug && (
          <Link href={`/teacher/institucion/seguimiento?i=${encodeURIComponent(inst.slug)}`} className="cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion hover:underline">
            {T.vistaDocente}
          </Link>
        )}
      </header>
      {faltaLa074 ? (
        <p className="cuerpo-s text-flojo">{T.faltaMigracion}</p>
      ) : (
        <>
          {!portalGlobalActivo() && (
            <p className="cuerpo-s font-semibold text-texto" data-portal-global-apagado>
              {T.variableApagada}
            </p>
          )}
          <EditorDeInstitucion
            institucion={inst}
            base={base}
            programas={programas.map((p) => ({ id: p.id, nombre: p.nombre, carrera: p.carrera, estado: p.estado, enOtro: duenos[p.id] && duenos[p.id].institucionId !== inst.id ? duenos[p.id].nombre : null }))}
          />
        </>
      )}
    </div>
  )
}
