import { useId } from 'react'
import type { TotalesDeLosLinks } from '@/lib/instituciones-totales-link-server'
import { CURSOS_MINIMOS, UMBRAL_DE_ALUMNOS } from '@/lib/instituciones'
import { INSTITUCION } from '@/lib/textos'

const t = INSTITUCION.coordinacion.totalesDeLink

/** L40-d (H5) · Los totales de los cursos con link: cuántos cursos hay abiertos y tres números de todo el instituto. Ningún curso, nombre ni mail. */
export function TotalesDeLink({ totales }: { totales: TotalesDeLosLinks }) {
  const idTitulo = useId()
  const filas = [
    [t.alumnos, totales.alumnos],
    [t.practicas, totales.practicas],
    [t.promedio, totales.promedio === null ? null : t.nota(totales.promedio.toLocaleString('es-AR', { maximumFractionDigits: 1 }))],
  ] as const
  return (
    <section aria-labelledby={idTitulo} className="space-y-3" data-totales-de-link>
      <h2 id={idTitulo} className="titulo-m text-texto">{t.titulo}</h2>
      <p className="cuerpo-s text-texto-suave">{t.detalle}</p>
      <p className="cuerpo-s font-semibold text-texto">{t.abiertos(totales.abiertos)}</p>
      {totales.cerrados && totales.alumnos !== null ? <p className="cuerpo-s text-texto-suave">{t.cerrados(totales.cerrados)}</p> : null}
      {totales.alumnos === null ? (
        <div className="space-y-1">
          <p className="cuerpo-s text-texto-suave">{t.vacio}</p>
          <p className="cuerpo-s text-texto-suave">{t.comoAparecen(CURSOS_MINIMOS, UMBRAL_DE_ALUMNOS)}</p>
          {totales.abiertos === 0 && <p className="cuerpo-s text-texto-suave">{t.sinCursos}</p>}
        </div>
      ) : (
        <dl className="divide-y divide-borde overflow-hidden rounded-lg border border-borde bg-superficie-tarjeta">
          {filas.map(([nombre, valor]) => (
            <div key={nombre} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-3">
              <dt className="cuerpo-s text-texto-suave">{nombre}</dt>
              <dd className="cuerpo-s font-semibold text-texto">{valor ?? t.sinDato}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  )
}
