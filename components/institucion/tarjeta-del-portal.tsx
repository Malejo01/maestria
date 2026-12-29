import Link from 'next/link'
import { CompartirElPortal } from '@/components/portal/compartir-el-portal'
import { LEGAL_CONTACT_EMAIL } from '@/lib/legal-config'
import { PORTAL_DE_LA_COORDINACION as T } from '@/lib/textos'

/** C605 · Cómo llega la coordinación a su portal. `direccion` es la URL completa que se muestra; null con el portal sin publicar. */
export function TarjetaDelPortal({ portal, instituto, materias = null }: { portal: { slug: string; direccion: string } | null; instituto: string; materias?: { publicadas: number; pedidas: number } | null }) {
  return (
    <section aria-label={T.titulo} className="space-y-2 rounded-lg border border-borde bg-superficie-tarjeta p-4">
      <h2 className="titulo-m text-texto">{T.titulo}</h2>
      {portal ? (
        <>
          <p className="cuerpo-s select-all break-all text-texto">{portal.direccion}</p>
          {materias && <p className="nota text-texto-suave">{T.materias(materias.publicadas, materias.pedidas)}</p>}
          <div className="flex flex-wrap items-start gap-x-4 gap-y-1">
            <CompartirElPortal slug={portal.slug} instituto={instituto} soloCopiar />
            <Link href={`/i/${portal.slug}`} className="cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion underline underline-offset-4">
              {T.verComoAlumno}
            </Link>
          </div>
        </>
      ) : (
        <>
          <p className="cuerpo-s text-texto">{T.sinPublicar}</p>
          <a href={`mailto:${LEGAL_CONTACT_EMAIL}`} className="cuerpo-s inline-flex min-h-11 max-w-full items-center break-all font-semibold text-accion underline underline-offset-4">
            {LEGAL_CONTACT_EMAIL}
          </a>
        </>
      )}
    </section>
  )
}
