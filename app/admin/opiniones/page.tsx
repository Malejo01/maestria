import { DeATandas } from '@/components/admin/de-a-tandas'
import { TablaConScroll } from '@/components/sistema/tabla-con-scroll'
import { notFound } from 'next/navigation'
import { Download } from 'lucide-react'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { getAdminViewer } from '@/lib/auth-session'
import { MINIMO_PARA_PROMEDIO, nombreVisible, resumirOpiniones, type FilaDeOpinion } from '@/lib/opiniones'
import { leerOpiniones } from '@/lib/opiniones-server'
import { decideNombreConsentido } from '@/lib/progreso-compartido-server'
import { etiquetaDeTabla, OPINIONES_ADMIN as T } from '@/lib/textos'
import { fechaCompletaAR } from '@/lib/fecha-ar'
import { SECCION_ADMIN, tituloDeAdmin } from '@/lib/titulos'

/**
 * BR4 · /admin/opiniones: el promedio por pregunta y por materia, los comentarios con fecha y materia
 * (el nombre solo si el alumno aceptó compartir: BR3 reemplaza `NUNCA_EL_NOMBRE`) y el CSV. Solo ADMIN_EMAILS.
 */
export const metadata = { title: tituloDeAdmin(SECCION_ADMIN.opiniones) }

export const dynamic = 'force-dynamic'

/** L42 (C551) · Cuántos comentarios se muestran cada vez. */
const COMENTARIOS_POR_TANDA = 20

const num = (n: number | null) => (n === null ? T.sinDato : n.toLocaleString('es-AR', { minimumFractionDigits: 1, maximumFractionDigits: 1 }))
/** Promedio + cuántos contestaron; con menos de 3 (`MINIMO_PARA_PROMEDIO`), solo la cantidad: sería la opinión de una o dos personas. */
const promedioDe = (promedio: number | null, n: number) =>
  n === 0 ? T.sinDato : n < MINIMO_PARA_PROMEDIO ? T.pocasPorPregunta(n) : T.conRespuestas(num(promedio), n)
const fecha = fechaCompletaAR

export default async function OpinionesAdminPage() {
  const admin = await getAdminViewer()
  if (!admin) notFound()

  let filas: FilaDeOpinion[] | 'sin_migracion' | null = null
  try {
    filas = await leerOpiniones()
  } catch {
    filas = null
  }
  const decide = await decideNombreConsentido().catch(() => () => false)
  const lista = Array.isArray(filas) ? filas : []
  const resumen = resumirOpiniones(lista)
  const comentarios = lista.filter((f) => !f.cerrada && f.comentario)

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 md:py-10" data-opiniones>
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <h1 className="titulo-l text-texto">{T.titulo}</h1>
          <p className="cuerpo-s text-texto-suave">{T.detalle}</p>
        </div>
        {Array.isArray(filas) && resumen.contestadas > 0 && (
          <div className="max-w-xs space-y-1">
            <a
              href="/api/admin/opiniones?formato=csv"
              className="inline-flex min-h-11 items-center gap-2 rounded-md border border-borde-control bg-superficie-tarjeta px-4 py-2.5 cuerpo-s font-bold text-texto hover:border-texto"
            >
              <Download className="size-4" aria-hidden="true" strokeWidth={TRAZO_ICONO} />
              {T.exportar}
            </a>
            <p className="nota text-texto-suave">{T.csvSinNombre}</p>
          </div>
        )}
      </header>

      {filas === 'sin_migracion' && <p className="cuerpo-s text-flojo">{T.faltaMigracion}</p>}
      {filas === null && <p role="alert" className="cuerpo-s text-flojo">{T.noSePudo}</p>}

      {Array.isArray(filas) && resumen.contestadas === 0 && <p className="cuerpo-s text-texto-suave">{T.ninguna}</p>}

      {Array.isArray(filas) && resumen.contestadas > 0 && (
        <>
          <section className="space-y-3" aria-labelledby="op-preguntas">
            <h2 id="op-preguntas" className="titulo-m text-texto">{T.porPregunta}</h2>
            <dl className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-borde bg-superficie-tarjeta p-4">
                <dt className="nota text-texto-suave">{T.preguntaSirvio}</dt>
                <dd className="titulo-l mt-1 tabular-nums text-texto">{promedioDe(resumen.porPregunta.sirvio, resumen.respuestasPorPregunta.sirvio)}</dd>
              </div>
              <div className="rounded-lg border border-borde bg-superficie-tarjeta p-4">
                <dt className="nota text-texto-suave">{T.preguntaAyudo}</dt>
                <dd className="titulo-l mt-1 tabular-nums text-texto">{promedioDe(resumen.porPregunta.ayudoAPrepararse, resumen.respuestasPorPregunta.ayudoAPrepararse)}</dd>
              </div>
              <div className="rounded-lg border border-borde bg-superficie-tarjeta p-4">
                <dt className="nota text-texto-suave">{T.recomendaria}</dt>
                <dd className="cuerpo mt-1 text-texto">
                  {(['si', 'tal_vez', 'no'] as const).map((r) => `${T.recomendariaOpciones[r]}: ${resumen.recomendaria[r]}`).join(' · ')}
                </dd>
                <dd className="nota mt-1 text-texto-suave">{T.totalRecomendaria(resumen.recomendaria.si + resumen.recomendaria.tal_vez + resumen.recomendaria.no)}</dd>
              </div>
            </dl>
            {resumen.cerradas > 0 && <p className="nota text-texto-suave">{T.cerradas(resumen.cerradas)}</p>}
          </section>

          <section className="space-y-3" aria-labelledby="op-materias">
            <h2 id="op-materias" className="titulo-m text-texto">{T.porMateria}</h2>
            <TablaConScroll etiqueta={etiquetaDeTabla(T.porMateria)} primeraFija className="rounded-lg border border-borde bg-superficie-tarjeta">
              <table className="w-full min-w-[32rem] text-left cuerpo-s">
                <caption className="sr-only">{T.porMateria}</caption>
                <thead className="border-b border-borde nota text-texto-suave">
                  <tr>
                    <th scope="col" className="p-3">{T.columnas.materia}</th>
                    <th scope="col" className="p-3">{T.columnas.sirvio}</th>
                    <th scope="col" className="p-3">{T.columnas.ayudo}</th>
                    <th scope="col" className="p-3">{T.columnas.respuestas}</th>
                  </tr>
                </thead>
                <tbody>
                  {resumen.porMateria.map((m) => (
                    <tr key={m.materia} className="border-b border-borde last:border-0">
                      <th scope="row" className="p-3 font-semibold text-texto">{m.materia}</th>
                      <td className="p-3 tabular-nums">{promedioDe(m.sirvio, m.respuestasSirvio)}</td>
                      <td className="p-3 tabular-nums">{promedioDe(m.ayudoAPrepararse, m.respuestasAyudo)}</td>
                      <td className="p-3 tabular-nums">
                        {m.contestadas}
                        {m.pocas && <span className="nota block text-texto-suave">{T.pocasRespuestas}</span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TablaConScroll>
          </section>

          <section className="space-y-3" aria-labelledby="op-comentarios">
            <h2 id="op-comentarios" className="titulo-m text-texto">{T.comentarios}</h2>
            {comentarios.length === 0 ? (
              <p className="cuerpo-s text-texto-suave">{T.sinComentarios}</p>
            ) : (
              <DeATandas paso={COMENTARIOS_POR_TANDA} verMas={T.verMas}>
                {comentarios.map((f, i) => (
                  <li key={`${f.fecha}-${i}`} tabIndex={-1} className="min-w-0 space-y-1 rounded-lg border border-borde bg-superficie-tarjeta p-4">
                    <p className="nota text-texto-suave">
                      {[fecha(f.fecha), f.materia, T.momento[f.momento], nombreVisible(f, decide) ?? T.anonimo].join(' · ')}
                    </p>
                    <p className="cuerpo-s text-texto [overflow-wrap:anywhere]">{f.comentario}</p>
                  </li>
                ))}
              </DeATandas>
            )}
          </section>
        </>
      )}
    </div>
  )
}
