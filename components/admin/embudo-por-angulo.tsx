import { TablaConScroll } from '@/components/sistema/tabla-con-scroll'
import { tablaPorAngulo } from '@/lib/embudo-angulos'
import type { DocenteConHitos, GastoCargado } from '@/lib/embudo-hitos'
import { formatearPesosConCentavos } from '@/lib/numeros'
import { EMBUDO_ANGULOS as T, etiquetaDeTabla } from '@/lib/textos'
import { cn } from '@/lib/utils'

/**
 * BU3 · El costo por ángulo del anuncio en /admin/embudo. Server Component.
 * `tieneLa067 = false` (la columna `utm_content` no existe) → solo el aviso. `conFiltro` → se cuenta pero no se calcula
 * el costo: el gasto no se filtra. Si ninguna campaña de gasto dice su ángulo, la pantalla lo dice en vez de repartir.
 */
export function EmbudoPorAngulo({
  docentes,
  gastos,
  tieneLa067,
  conFiltro,
}: {
  docentes: readonly DocenteConHitos[]
  gastos: readonly GastoCargado[]
  tieneLa067: boolean
  conFiltro: boolean
}) {
  const tabla = tieneLa067 ? tablaPorAngulo(docentes, conFiltro ? [] : gastos) : null
  return (
    <section aria-labelledby="embudo-angulos" className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-angulos>
      <h2 id="embudo-angulos" className="cuerpo font-bold text-texto">{T.titulo}</h2>
      {tabla === null ? (
        <p className="cuerpo-s text-texto-suave" data-sin-067>{T.sinLa067}</p>
      ) : (
        <>
          <p className="nota text-texto-suave">{T.detalle}</p>
          <p className="nota text-texto-suave" data-periodo>{T.periodo}</p>
          {!tabla.hayAngulos ? (
            <p className="cuerpo-s text-texto-suave" data-sin-angulos>{T.sinAngulos}</p>
          ) : (
            <TablaConScroll etiqueta={etiquetaDeTabla(T.titulo)}>
              <table className="w-full min-w-[40rem] text-left">
                <caption className="sr-only">{T.titulo}</caption>
                <thead>
                  <tr className="nota text-texto-suave">
                    <th scope="col" className="py-2 pr-3 font-semibold">{T.columnas.angulo}</th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">{T.columnas.registros}</th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">{T.columnas.activados}</th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">{T.columnas.pagos}</th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">{T.columnas.gasto}</th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">{T.columnas.costoPorRegistro}</th>
                    <th scope="col" className="py-2 pr-3 text-right font-semibold">{T.columnas.costoPorActivado}</th>
                    <th scope="col" className="py-2 text-right font-semibold">{T.columnas.costoPorPago}</th>
                  </tr>
                </thead>
                <tbody>
                  {tabla.filas.map((f) => (
                    <tr key={f.angulo} className={cn('cuerpo-s border-t border-borde text-texto', f.angulo === 'sin-angulo' && 'text-texto-suave')} data-angulo={f.angulo}>
                      <th scope="row" className="py-2 pr-3 font-semibold">{T.nombres[f.angulo]}</th>
                      <td className="py-2 pr-3 text-right tabular-nums">{f.registros}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{f.activados}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{f.pagos}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{formatearPesosConCentavos(f.gasto)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{formatearPesosConCentavos(f.costoPorRegistro)}</td>
                      <td className="py-2 pr-3 text-right tabular-nums">{formatearPesosConCentavos(f.costoPorActivado)}</td>
                      <td className="py-2 text-right tabular-nums">{formatearPesosConCentavos(f.costoPorPago)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TablaConScroll>
          )}
          {conFiltro && <p className="nota text-texto-suave" data-con-filtro>{T.conFiltro}</p>}
          {!conFiltro && !tabla.algunGastoDistingue && <p className="nota font-semibold text-texto" data-sin-gasto-por-angulo>{T.sinGasto}</p>}
          {!conFiltro && tabla.gastoSinAtribuir !== null && (
            <p className="nota text-texto-suave" data-gasto-sin-atribuir>{T.gastoSinAtribuir(formatearPesosConCentavos(tabla.gastoSinAtribuir))}</p>
          )}
          <p className="nota text-texto-suave">{T.costosNota}</p>
        </>
      )}
    </section>
  )
}
