import type { Metadata } from 'next'
import Link from 'next/link'
import { ChevronRight } from 'lucide-react'
import { Logo } from '@/components/sistema/logo'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { ComoHago } from '@/components/ayuda/como-hago'
import { getTeacherViewer, getViewer } from '@/lib/auth-session'
import { GUIAS_DE_ALUMNOS, guiaEnModalidad, type GuiaLeida } from '@/lib/ayuda'
import { leerGuias } from '@/lib/ayuda-server'
import { leerModalidad } from '@/lib/modalidad-server'
import { ETIQUETAS_ACCESIBLES, AYUDA, COMO_HAGO } from '@/lib/textos'

/** Ronda V · V6 — El índice del centro de ayuda (público: sirve antes de registrarse). */
export const metadata: Metadata = { title: 'Ayuda', description: AYUDA.detalle }

function ListaDeGuias({ guias }: { guias: GuiaLeida[] }) {
  return (
    <ul role="list" className="overflow-hidden rounded-lg border border-borde bg-superficie-tarjeta" data-guias>
      {guias.map((g) => (
        <li key={g.slug} className="border-b border-borde last:border-b-0">
          <Link href={`/ayuda/${g.slug}`} className="flex min-h-11 items-center gap-3 px-4 py-3 hover:bg-superficie-suave">
            <div className="min-w-0 flex-1">
              <p className="cuerpo-s font-semibold text-texto">{g.titulo}</p>
              <p className="nota text-texto-suave">{g.resumen}</p>
            </div>
            <ChevronRight className="size-4 shrink-0 text-texto-suave" aria-hidden="true" strokeWidth={TRAZO_ICONO} />
          </Link>
        </li>
      ))}
    </ul>
  )
}

export default async function AyudaPage() {
  const [guias, docente, viewer] = await Promise.all([leerGuias(), getTeacherViewer(), getViewer()])
  const modalidad = docente ? await leerModalidad(docente.id) : null
  const lista = guias.map((guia) => guiaEnModalidad(guia, modalidad))
  // C577: quien no tiene cuenta no sabe cuáles son las suyas.
  const sinCuenta = !viewer || viewer.isGuest
  return (
    <div className="w-full max-w-2xl space-y-6">
      <header className="space-y-2">
        <Link href="/" aria-label={ETIQUETAS_ACCESIBLES.logo} className="[[data-con-barra]_&]:hidden">
          <Logo />
        </Link>
        <h1 className="titulo-l text-texto">{AYUDA.titulo}</h1>
        <p className="cuerpo-s text-texto-suave">{AYUDA.detalle}</p>
      </header>
      {/* AN5: sólo docentes (el buscador consulta a la IA y tiene tope diario). */}
      {docente && (
        <section aria-labelledby="como-hago-titulo" className="space-y-2">
          <h2 id="como-hago-titulo" className="titulo-m text-texto">
            {COMO_HAGO.titulo}
          </h2>
          <p className="cuerpo-s text-texto-suave">{COMO_HAGO.detalle}</p>
          <ComoHago modalidad={modalidad} />
        </section>
      )}
      {sinCuenta ? (
        [
          { titulo: AYUDA.paraDocentes, id: 'ayuda-docentes', de: lista.filter((g) => !GUIAS_DE_ALUMNOS.includes(g.slug)) },
          { titulo: AYUDA.paraAlumnos, id: 'ayuda-alumnos', de: lista.filter((g) => GUIAS_DE_ALUMNOS.includes(g.slug)) },
        ].map((grupo) => (
          <section key={grupo.id} aria-labelledby={grupo.id} className="space-y-2">
            <h2 id={grupo.id} className="titulo-m text-texto">
              {grupo.titulo}
            </h2>
            <ListaDeGuias guias={grupo.de} />
          </section>
        ))
      ) : (
        <ListaDeGuias guias={lista} />
      )}
    </div>
  )
}
