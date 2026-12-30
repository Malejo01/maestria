import { TablaConScroll } from '@/components/sistema/tabla-con-scroll'
import { dividir, formatearConversion, semanaCorta } from '@/lib/embudo-hitos'
import { cohortesDePublico, type PasoDePublico, type PersonaDelPublico } from '@/lib/embudo-publicos'
import { NOMBRE_DEL_CANAL } from '@/lib/origen'
import { EMBUDO_HITOS as H, EMBUDO_PUBLICOS as T, etiquetaDeTabla } from '@/lib/textos'

/** L60-4 · En el lugar de un cuadro que el filtro de campaña o anuncio no alcanza: se dice, en vez de mostrarlo vacío. */
export function PublicoSinFiltro({ publico }: { publico: keyof typeof T.publicos }) {
  return (
    <section aria-labelledby={`embudo-${publico}`} className="space-y-2 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-publico={publico}>
      <h2 id={`embudo-${publico}`} className="cuerpo font-bold text-texto">{T.publicos[publico].titulo}</h2>
      <p className="cuerpo-s text-texto-suave">{T.sinFiltro}</p>
    </section>
  )
}

/** L60-4 · Un público del embudo: el total por paso y las cohortes por semana × canal. Solo conteos, nunca personas. */
export function EmbudoDePublico<P extends PasoDePublico>({ publico, pasos, personas }: { publico: keyof typeof T.publicos; pasos: readonly P[]; personas: readonly PersonaDelPublico<P>[] }) {
  const t = T.publicos[publico]
  const { total, filas } = cohortesDePublico(personas, pasos)
  const celda = (conteos: Record<P, number>, paso: P, i: number) => (
    <td key={paso} className="py-2 pr-3 text-right tabular-nums" data-paso={paso}>
      {conteos[paso]}
      {i > 0 && <span className="nota font-normal text-texto-suave"> ({formatearConversion(dividir(conteos[paso], conteos[pasos[0]]))})</span>}
    </td>
  )
  return (
    <section aria-labelledby={`embudo-${publico}`} className="space-y-2 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-publico={publico}>
      <h2 id={`embudo-${publico}`} className="cuerpo font-bold text-texto">{t.titulo}</h2>
      <p className="nota text-texto-suave">{t.detalle}</p>
      {filas.length === 0 ? (
        <p className="cuerpo-s text-texto-suave">{T.vacio}</p>
      ) : (
        <TablaConScroll etiqueta={etiquetaDeTabla(t.titulo)}>
          <table className="w-full min-w-[32rem] text-left">
            <caption className="sr-only">{t.titulo}</caption>
            <thead>
              <tr className="nota text-texto-suave">
                <th scope="col" className="py-2 pr-3 font-semibold">{H.columnas.semanaYCanal}</th>
                {pasos.map((p) => (
                  <th key={p} scope="col" className="py-2 pr-3 text-right font-semibold">{T.pasos[p]}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              <tr className="cuerpo-s border-t border-borde font-semibold text-texto" data-total>
                <th scope="row" className="py-2 pr-3 text-left">{T.total}</th>
                {pasos.map((p, i) => celda(total, p, i))}
              </tr>
              {filas.map((f) => (
                <tr key={`${f.semana}|${f.canal}`} className="cuerpo-s border-t border-borde text-texto" data-cohorte={`${f.semana}|${f.canal}`}>
                  <th scope="row" className="py-2 pr-3 text-left font-normal">
                    <time dateTime={f.semana} title={H.semanaDesde(f.semana)} className="nota block tabular-nums text-texto-suave">{semanaCorta(f.semana)}</time>
                    {f.canal === 'sin-dato' ? H.sinDato : NOMBRE_DEL_CANAL[f.canal]}
                  </th>
                  {pasos.map((p, i) => celda(f.conteos, p, i))}
                </tr>
              ))}
            </tbody>
          </table>
        </TablaConScroll>
      )}
    </section>
  )
}
