import Link from 'next/link'
import { notFound } from 'next/navigation'
import { EditorDePrograma } from '@/components/admin/editor-de-programa'
import { getAdminViewer } from '@/lib/auth-session'
import { obtenerPrograma } from '@/lib/programas-compartidos-server'
import { headers } from 'next/headers'
import { urlDelPedido } from '@/lib/sitio'
import { PROGRAMAS_ADMIN as T } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * BR1 · /admin/programas/[clave]: el editor de un programa (clave: el slug, o el id mientras es borrador).
 * Los números de los alumnos que entraron por el link (BR3) se suman acá más adelante.
 */
export default async function ProgramaAdminPage({ params }: { params: Promise<{ clave: string }> }) {
  // Como el resto de /admin: quien no es admin no ve ni que la página existe.
  if (!(await getAdminViewer())) notFound()
  // El link se arma con el origen de esta misma página (en staging abre en staging, no en producción);
  // con NEXT_PUBLIC_SITE_URL cargada manda el dominio propio. Un host no confiable cae al del sitio.
  const base = urlDelPedido(new Request('http://localhost/', { headers: await headers() }))
  const programa = await obtenerPrograma((await params).clave)
  if (programa === 'sin_migracion') {
    return (
      <main className="mx-auto max-w-5xl px-4 py-8">
        <p className="cuerpo-s text-flojo">{T.faltaMigracion}</p>
      </main>
    )
  }
  if (!programa) notFound()

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 md:py-10">
      <header className="space-y-2">
        <Link href="/admin/programas" className="nota inline-flex min-h-11 items-center font-semibold text-accion hover:underline">
          {T.editor.volver}
        </Link>
        <h1 className="titulo-l text-texto">{programa.nombre}</h1>
        {programa.estado !== 'borrador' && (
          <Link
            href={`/admin/programas/${programa.slug ?? programa.id}/alumnos`}
            className="cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion hover:underline"
          >
            {T.editor.alumnosYNumeros}
          </Link>
        )}
      </header>
      <EditorDePrograma
        base={base}
        programa={{
          id: programa.id,
          slug: programa.slug,
          estado: programa.estado,
          nombre: programa.nombre,
          carrera: programa.carrera,
          anio: programa.anio,
          nivel: programa.nivel,
          archivoNombre: programa.archivoNombre,
          actualizadoEl: programa.actualizadoEl,
          temario: programa.temario,
        }}
      />
    </main>
  )
}
