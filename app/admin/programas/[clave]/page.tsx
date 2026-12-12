import Link from 'next/link'
import { notFound } from 'next/navigation'
import { TITULOS } from '@/lib/textos'
import { tituloDeAdmin } from '@/lib/titulos'
import { Boton } from '@/components/sistema/boton'
import { EditorDePrograma } from '@/components/admin/editor-de-programa'
import type { CodigoDeDescuento } from '@/lib/codigos-descuento'
import { getAdminViewer } from '@/lib/auth-session'
import { listarCodigos } from '@/lib/codigos-descuento-server'
import { obtenerPrograma } from '@/lib/programas-compartidos-server'
import { headers } from 'next/headers'
import { urlDelPedido } from '@/lib/sitio'
import { PROGRAMAS_ADMIN as T } from '@/lib/textos'

export const metadata = { title: tituloDeAdmin(TITULOS.adminPrograma) }

export const dynamic = 'force-dynamic'

/** Solo lo que hace falta para validar (sin los nombres de quienes los usaron). */
async function leerCodigos(): Promise<CodigoDeDescuento[] | null> {
  try {
    const lista = await listarCodigos()
    return Array.isArray(lista) ? lista.map(({ creadoPor: _p, creadoEl: _c, usos: _u, ...codigo }) => codigo) : null
  } catch {
    return null
  }
}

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
  // BR11 · Para decirle a Mauro, al escribir el código, si existe y de cuánto es. Sin migración o con un error, la línea no aparece.
  const codigos = await leerCodigos()

  return (
    <main className="mx-auto max-w-5xl space-y-6 px-4 py-8 md:py-10">
      <header className="space-y-2">
        <Link href="/admin/programas" className="nota inline-flex min-h-11 items-center font-semibold text-accion hover:underline">
          {T.editor.volver}
        </Link>
        <h1 className="titulo-l text-texto">{programa.nombre}</h1>
        {programa.estado !== 'borrador' && (
          <div>
            <Boton asChild variante="secundario">
              <Link href={`/admin/programas/${programa.slug ?? programa.id}/alumnos`}>{T.editor.alumnosYNumeros}</Link>
            </Boton>
          </div>
        )}
      </header>
      <EditorDePrograma
        base={base}
        codigos={codigos}
        programa={{
          id: programa.id,
          slug: programa.slug,
          estado: programa.estado,
          nombre: programa.nombre,
          carrera: programa.carrera,
          anio: programa.anio,
          nivel: programa.nivel,
          archivoNombre: programa.archivoNombre,
          version: programa.version,
          temario: programa.temario,
        }}
      />
    </main>
  )
}
