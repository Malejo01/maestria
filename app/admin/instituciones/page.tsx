import Link from 'next/link'
import { headers } from 'next/headers'
import { ArrowRight } from 'lucide-react'
import { notFound } from 'next/navigation'
import { Insignia } from '@/components/sistema/insignia'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { NuevaInstitucion } from '@/components/admin/instituciones/nueva-institucion'
import { getAdminViewer } from '@/lib/auth-session'
import { portalGlobalActivo } from '@/lib/portal-institucion'
import { listarInstituciones } from '@/lib/portal-institucion-server'
import { urlDelPedido } from '@/lib/sitio'
import { ADMIN_INSTITUCIONES as T } from '@/lib/textos'
import { SECCION_ADMIN, tituloDeAdmin } from '@/lib/titulos'

export const metadata = { title: tituloDeAdmin(SECCION_ADMIN.instituciones) }

export const dynamic = 'force-dynamic'

/** BV2 · /admin/instituciones: los institutos del portal con su link, su llave y sus programas. El layout de /admin ya frena a quien no es admin. */
export default async function InstitucionesAdminPage() {
  if (!(await getAdminViewer())) notFound()
  // El link se arma con el origen de esta misma página (en staging, el de staging).
  const base = urlDelPedido(new Request('http://localhost/', { headers: await headers() })).replace(/\/+$/, '')
  let lista: Awaited<ReturnType<typeof listarInstituciones>> | null = null
  let error: string | null = null
  try {
    lista = await listarInstituciones()
  } catch {
    error = T.noSePudo
  }

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 md:py-10">
      <header className="space-y-1">
        <h1 className="titulo-l text-texto">{T.titulo}</h1>
        <p className="cuerpo-s text-texto-suave">{T.detalle}</p>
      </header>

      {!portalGlobalActivo() && (
        <p className="cuerpo-s font-semibold text-texto" data-portal-global-apagado>
          {T.variableApagada}
        </p>
      )}
      {lista === 'sin_migracion' && <p className="cuerpo-s text-flojo">{T.faltaMigracion}</p>}
      {error && <p className="cuerpo-s text-flojo">{error}</p>}

      {Array.isArray(lista) && (
        <>
          <section className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4" aria-labelledby="nueva-institucion">
            <h2 id="nueva-institucion" className="titulo-m text-texto">
              {T.nueva.titulo}
            </h2>
            <NuevaInstitucion />
          </section>

          <section className="space-y-3" aria-labelledby="lista-instituciones">
            <h2 id="lista-instituciones" className="titulo-m text-texto">
              {T.lista.titulo}
            </h2>
            {lista.length === 0 ? (
              <p className="cuerpo-s text-texto-suave">{T.lista.vacia}</p>
            ) : (
              <ul role="list" className="space-y-3">
                {lista.map((i) => (
                  <li key={i.id} data-institucion={i.slug ?? i.id}>
                    <Link
                      href={`/admin/instituciones/${i.id}`}
                      className="flex min-h-11 flex-wrap items-center justify-between gap-3 rounded-lg border border-borde bg-superficie-tarjeta p-4 hover:border-borde-fuerte"
                    >
                      <span className="min-w-0">
                        <span className="cuerpo block font-bold text-texto">{i.nombre}</span>
                        <span className="nota block break-all text-texto-suave">{i.slug ? `${base}/i/${i.slug}` : T.lista.sinSlug}</span>
                        <span className="nota block text-texto-suave">{T.lista.programas(i.programas, i.publicados)}</span>
                      </span>
                      <span className="nota inline-flex items-center gap-3 font-semibold text-texto">
                        <Insignia tono={i.portalActivo ? 'logrado' : 'apagado'}>{i.portalActivo ? T.lista.portalPrendido : T.lista.portalApagado}</Insignia>
                        <span className="inline-flex items-center gap-1 text-accion">
                          {T.lista.abrir}
                          <ArrowRight aria-hidden="true" strokeWidth={TRAZO_ICONO} className="size-4" />
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  )
}
