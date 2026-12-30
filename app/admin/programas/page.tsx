import Link from 'next/link'
import { Archive, ArrowRight, CircleCheck, PencilLine, type LucideIcon } from 'lucide-react'
import { Insignia } from '@/components/sistema/insignia'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { notFound } from 'next/navigation'
import { getAdminViewer } from '@/lib/auth-session'
import { CargarAMano } from '@/components/admin/cargar-a-mano'
import { SubirProgramas } from '@/components/admin/subir-programas'
import { fechaCorta } from '@/lib/pedido-de-materia'
import type { EstadoDePrograma } from '@/lib/programas-compartidos'
import { listarProgramas } from '@/lib/programas-compartidos-server'
import { institutoDeLosProgramas } from '@/lib/portal-institucion-server'
import { captureRouteFailure } from '@/lib/observability'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'
import { PROGRAMAS_ADMIN as T } from '@/lib/textos'
import { SECCION_ADMIN, tituloDeAdmin } from '@/lib/titulos'

export const metadata = { title: tituloDeAdmin(SECCION_ADMIN.programas) }

export const dynamic = 'force-dynamic'

/** BR11d · Cada estado se distingue por palabra, ícono y forma del borde (el color solo acompaña). */
const ESTADO: Record<EstadoDePrograma, { tono: 'logrado' | 'borrador' | 'apagado'; icono: LucideIcon }> = {
  publicado: { tono: 'logrado', icono: CircleCheck },
  borrador: { tono: 'borrador', icono: PencilLine },
  archivado: { tono: 'apagado', icono: Archive },
}

/**
 * BR1 · /admin/programas: subir varios programas, ver su estado y abrir uno para revisarlo.
 * El layout de /admin ya frena a quien no es admin (404).
 */
export default async function ProgramasAdminPage() {
  // Como el resto de /admin: quien no es admin no ve ni que la página existe.
  if (!(await getAdminViewer())) notFound()
  let programas: Awaited<ReturnType<typeof listarProgramas>> | null = null
  let error: string | null = null
  try {
    programas = await listarProgramas()
  } catch {
    error = T.noSePudo
  }
  // L19-d · Una sola lectura para toda la lista; si falla (o falta la 074), las filas van sin la línea del portal.
  const institutos: Awaited<ReturnType<typeof institutoDeLosProgramas>> = Array.isArray(programas)
    ? await institutoDeLosProgramas().catch((error: unknown) => {
        // Sin la 074 es lo esperado; cualquier otra cosa se registra.
        if (!esFaltaDeMigracion(error)) captureRouteFailure(error, { endpoint: '/admin/programas', operation: 'portal-en-la-lista' })
        return {}
      })
    : {}
  // L39-b (C528) · Los borradores que pidió un alumno van arriba, aparte.
  const lista = Array.isArray(programas) ? programas : []
  const pedidos = lista.filter((p) => p.pedido && p.estado === 'borrador')
  const resto = lista.filter((p) => !pedidos.includes(p))
  const fila = (p: (typeof lista)[number]) => (
    <li key={p.id} data-programa={p.slug ?? p.id}>
      <Link
        href={`/admin/programas/${p.slug ?? p.id}`}
        className="flex min-h-11 flex-wrap items-center justify-between gap-3 rounded-lg border border-borde bg-superficie-tarjeta p-4 hover:border-borde-fuerte"
      >
        <span className="min-w-0">
          <span className="cuerpo block font-bold text-texto">{p.nombre}</span>
          <span className="nota block text-texto-suave">
            {[p.carrera || T.lista.sinCarrera, p.anio ? T.lista.anio(p.anio) : null, p.nivel, T.lista.unidades(p.unidades), T.lista.temas(p.temas)]
              .filter(Boolean)
              .join(' · ')}
          </span>
          {institutos[p.id] && (
            <span className="nota block break-words text-texto-suave" data-portal-del-programa>
              {T.lista.portal(institutos[p.id].nombre)}
            </span>
          )}
          {p.pedido && (
            <span className="nota block font-semibold text-texto" data-pedido-de-alumno>
              {T.lista.pedido(fechaCorta(p.pedido.fecha), p.pedido.anio)}
            </span>
          )}
          {p.estado === 'publicado' && (
            <span className="nota block font-semibold text-texto" data-alumnos-que-entraron>
              {(p.alumnos ?? 0) > 0 ? T.lista.alumnos(p.alumnos) : T.lista.sinAlumnos}
            </span>
          )}
        </span>
        <span className="nota inline-flex items-center gap-3 font-semibold text-texto" data-estado-del-programa={p.estado}>
          <Insignia tono={ESTADO[p.estado].tono} className="gap-1">
            {(() => {
              const Icono = ESTADO[p.estado].icono
              return <Icono aria-hidden="true" strokeWidth={TRAZO_ICONO} className="size-3.5" />
            })()}
            {T.estados[p.estado]}
          </Insignia>
          <span className="inline-flex items-center gap-1 text-accion">
            {T.lista.abrir}
            <ArrowRight aria-hidden="true" strokeWidth={TRAZO_ICONO} className="size-4" />
          </span>
        </span>
      </Link>
    </li>
  )

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-8 md:py-10">
      <header className="space-y-1">
        <h1 className="titulo-l text-texto">{T.titulo}</h1>
        <p className="cuerpo-s text-texto-suave">{T.detalle}</p>
      </header>

      {programas === 'sin_migracion' && <p className="cuerpo-s text-flojo">{T.faltaMigracion}</p>}
      {error && <p className="cuerpo-s text-flojo">{error}</p>}

      {Array.isArray(programas) && (
        <>
          {pedidos.length > 0 && (
            <section className="space-y-3" aria-labelledby="pedidos-de-materia">
              <h2 id="pedidos-de-materia" className="titulo-m text-texto">
                {T.lista.pedidos}
              </h2>
              <ul role="list" className="space-y-3">
                {pedidos.map(fila)}
              </ul>
            </section>
          )}

          <section className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4" aria-labelledby="subir-programas">
            <h2 id="subir-programas" className="titulo-m text-texto">
              {T.subir.titulo}
            </h2>
            <p className="cuerpo-s text-texto-suave">{T.subir.detalle}</p>
            <SubirProgramas />
            <CargarAMano />
          </section>

          {(resto.length > 0 || pedidos.length === 0) && (
            <section className="space-y-3" aria-labelledby="lista-programas">
              <h2 id="lista-programas" className="titulo-m text-texto">
                {T.lista.titulo}
              </h2>
              {programas.length === 0 ? (
                <p className="cuerpo-s text-texto-suave">{T.lista.vacia}</p>
              ) : (
                <ul role="list" className="space-y-3">
                  {resto.map(fila)}
                </ul>
              )}
            </section>
          )}
        </>
      )}
    </div>
  )
}
