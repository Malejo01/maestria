import { TablaConScroll } from '@/components/sistema/tabla-con-scroll'
import { fechaCompletaDeDiaAR } from '@/lib/fecha-ar'
import { formatearUsd, type GastoDeUnDocenteEnUnDia } from '@/lib/gasto-ia'
import { etiquetaDeTabla, GASTO_IA as T } from '@/lib/textos'

/** BA2 · Quienes pasaron el tope diario (sólo observación: no bloquea a nadie). */
export function DocentesSobreElTope({ filas, tope }: { filas: GastoDeUnDocenteEnUnDia[]; tope: number }) {
  return (
    <section aria-labelledby="tope-ia" className="space-y-3">
      <h2 id="tope-ia" className="titulo-m text-texto">{T.tope.titulo}</h2>
      <p className="cuerpo-s text-texto-suave">{T.tope.detalle(formatearUsd(tope))}</p>
      {filas.length === 0 ? (
        <p className="cuerpo-s text-texto-suave">{T.tope.vacio}</p>
      ) : (
        <TablaConScroll etiqueta={etiquetaDeTabla(T.tope.titulo)} className="rounded-lg border border-borde bg-superficie-tarjeta p-4">
          <table className="w-full min-w-[30rem] border-collapse text-left">
            <caption className="sr-only">{T.tope.titulo}</caption>
            <thead>
              <tr className="nota text-texto-suave">
                <th scope="col" className="py-2 pr-3 font-semibold">{T.tope.columnas.docente}</th>
                <th scope="col" className="py-2 pr-3 font-semibold">{T.tope.columnas.dia}</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">{T.tope.columnas.gasto}</th>
                <th scope="col" className="py-2 pr-3 text-right font-semibold">{T.tope.columnas.llamadas}</th>
                <th scope="col" className="py-2 font-semibold">{T.tope.columnas.plan}</th>
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={`${f.id}-${f.dia}`} className="cuerpo-s border-t border-borde text-texto">
                  <th scope="row" className="py-2 pr-3 font-normal">{f.nombre?.trim() || T.tope.sinNombre}</th>
                  <td className="py-2 pr-3 tabular-nums">{fechaCompletaDeDiaAR(f.dia)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{formatearUsd(f.usd)}</td>
                  <td className="py-2 pr-3 text-right tabular-nums">{f.llamadas}</td>
                  <td className="py-2">{T.tope.plan(f.planNivel)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </TablaConScroll>
      )}
    </section>
  )
}
