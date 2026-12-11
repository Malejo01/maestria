import Link from 'next/link'
import { notFound } from 'next/navigation'
import { EditorDePrograma } from '@/components/admin/editor-de-programa'
import { obtenerPrograma } from '@/lib/programas-compartidos-server'
import { urlDelSitio } from '@/lib/sitio'
import { PROGRAMAS_ADMIN as T } from '@/lib/textos'

export const dynamic = 'force-dynamic'

/**
 * BR1 · /admin/programas/[clave]: el editor de un programa (clave: el slug, o el id mientras es borrador).
 * Los números de los alumnos que entraron por el link (BR3) se suman acá más adelante.
 */
export default async function ProgramaAdminPage({ params }: { params: Promise<{ clave: string }> }) {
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
      </header>
      <EditorDePrograma
        base={urlDelSitio()}
        programa={{
          id: programa.id,
          slug: programa.slug,
          estado: programa.estado,
          nombre: programa.nombre,
          carrera: programa.carrera,
          anio: programa.anio,
          nivel: programa.nivel,
          archivoNombre: programa.archivoNombre,
          temario: programa.temario,
        }}
      />
    </main>
  )
}
