import { formatearPesos } from '@/lib/numeros'
import Link from 'next/link'
import { Logo } from '@/components/sistema/logo'
import { Boton } from '@/components/sistema/boton'
import { RevisarPendiente } from '@/components/pagos/revisar-pendiente'
import { getViewer } from '@/lib/auth-session'
import { idPositivoDeConsulta } from '@/lib/id-valido'
import { leerPago } from '@/lib/pagos-server'
import { PAGAR as T, TITULOS } from '@/lib/textos'

export const metadata = { title: TITULOS.pagoRecibido, robots: { index: false, follow: false } }

export const dynamic = 'force-dynamic'

/**
 * Ronda T · C2 — /precios/gracias?pago=N: la vuelta de Mercado Pago. El estado
 * sale de la tabla `pagos` (lo escribe el webhook), NUNCA de la URL: el
 * `estado` que trae la vuelta no se usa. Sólo el pago propio.
 */
export default async function GraciasPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const params = await searchParams
  const id = idPositivoDeConsulta(params.pago)
  const viewer = await getViewer()
  const pago = viewer && id !== null ? await leerPago(viewer.id, id).catch(() => null) : null

  const cupon = Boolean(pago?.faltaPagarElCupon && !pago.vencido)
  const titulo = !pago ? T.gracias.noEncontrado : pago.vencido ? T.gracias.vencido : cupon ? T.gracias.cupon : pago.estado === 'aprobado' ? T.gracias.aprobado : pago.estado === 'pendiente' ? T.gracias.pendiente : pago.estado === 'cancelado' ? T.gracias.cancelado : T.gracias.rechazado
  const esPase = pago?.plan === 'pase_alumno' && pago.materia
  const detalle = !pago ? null : pago.vencido ? T.gracias.vencidoDetalle : cupon ? T.gracias.cuponDetalle : pago.estado === 'aprobado' ? (esPase ? T.gracias.aprobadoPase : T.gracias.aprobadoDetalle) : pago.estado === 'pendiente' ? T.enRevision : pago.estado === 'cancelado' ? T.gracias.canceladoDetalle : T.gracias.rechazadoDetalle
  const enProceso = pago?.estado === 'pendiente' && !pago.vencido
  // L52 (C628b): rechazado, cancelado o vencido se arma de nuevo desde acá.
  const reintento = pago && !enProceso && pago.estado !== 'aprobado' ? pago.reintento : undefined
  const tono = pago?.estado === 'aprobado' ? 'text-logrado' : pago?.estado === 'pendiente' ? 'text-texto' : 'text-flojo'

  return (
    <div className="w-full max-w-md space-y-6 text-center">
      <Logo className="mx-auto [[data-con-barra]_&]:hidden" />
      {enProceso && <RevisarPendiente />}
      <div role="status" className="space-y-2" data-estado-del-pago={pago?.vencido ? 'vencido' : (pago?.estado ?? 'no_encontrado')}>
        <h1 className={`titulo-l ${tono}`}>{titulo}</h1>
        {pago && (
          <p className="cuerpo text-texto">
            {pago.descripcion} · {formatearPesos(pago.monto)}
          </p>
        )}
        {detalle && <p className="cuerpo-s text-texto-suave">{detalle}</p>}
      </div>
      <div className="flex flex-wrap justify-center gap-2">
        {reintento && (
          <Boton asChild>
            <Link href={reintento}>{T.gracias.intentarDeNuevo}</Link>
          </Boton>
        )}
        <Boton asChild variante={reintento ? 'secundario' : 'principal'}>
          {esPase ? <Link href={`/autodidacta/${pago.materia}`}>{T.gracias.volverAMiMateria}</Link> : <Link href="/teacher">{T.gracias.volverAlPanel}</Link>}
        </Boton>
        {pago?.estado !== 'aprobado' && !esPase && (
          <Boton asChild variante="secundario">
            <Link href="/precios">{T.gracias.volverAPrecios}</Link>
          </Boton>
        )}
      </div>
    </div>
  )
}
