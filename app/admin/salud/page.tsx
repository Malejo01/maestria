import { formatearPesos } from '@/lib/numeros'
import { TablaConScroll } from '@/components/sistema/tabla-con-scroll'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getAdminViewer } from '@/lib/auth-session'
import { leerSalud } from '@/lib/salud-server'
import { formatearUsd } from '@/lib/gasto-ia'
import { fallanDemasiado, porcentaje, resumenDeGeneraciones } from '@/lib/salud'
import { ADMIN, GARANTIA, SALUD as T } from '@/lib/textos'
import { cn } from '@/lib/utils'
import { SECCION_ADMIN, tituloDeAdmin } from '@/lib/titulos'
import { fechaYHoraNumAR } from '@/lib/fecha-ar'
import { EnlaceExterno } from '@/components/sistema/enlace-externo'

/**
 * Ronda Y · Y1 — /admin/salud: las generaciones de las últimas 24 h (cuántas
 * fallan y cuánto descartan los validadores), el gasto de IA del día y del
 * mes, los pagos para revisar y los errores recientes de Sentry. Sólo lee.
 */
export const metadata = { title: tituloDeAdmin(SECCION_ADMIN.salud) }

export const dynamic = 'force-dynamic'

const usd = (v: number) => formatearUsd(v, 4)

function Dato({ etiqueta, valor, atencion = false }: { etiqueta: string; valor: string; atencion?: boolean }) {
  return (
    <div className={cn('rounded-lg border bg-superficie-tarjeta p-4', atencion ? 'border-flojo' : 'border-borde')}>
      <p className="nota text-texto-suave">{etiqueta}</p>
      <p className={cn('titulo-l mt-1 tabular-nums', atencion ? 'text-flojo' : 'text-texto')}>{valor}</p>
    </div>
  )
}

export default async function SaludPage() {
  const admin = await getAdminViewer()
  if (!admin) notFound()
  const s = await leerSalud()
  const dia = s.dia && resumenDeGeneraciones(s.dia)
  const alertaHora = s.hora ? fallanDemasiado(s.hora) : false
  const sinDato = <p className="cuerpo-s text-texto-suave">{T.sinDato}</p>

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-8 md:py-10" data-salud>
      <header className="space-y-1">
        <h1 className="titulo-l text-texto">{T.titulo}</h1>
        <p className="cuerpo-s text-texto-suave">{T.detalle}</p>
      </header>

      <section aria-labelledby="salud-generaciones" className="space-y-3">
        <h2 id="salud-generaciones" className="titulo-m text-texto">
          {T.generaciones.titulo}
        </h2>
        {!s.dia || !dia ? (
          sinDato
        ) : s.dia.total === 0 ? (
          <p className="cuerpo-s text-texto-suave">{T.generaciones.sinGeneraciones}</p>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Dato etiqueta={T.generaciones.total} valor={s.dia.total.toLocaleString('es-AR')} />
            <Dato etiqueta={T.generaciones.fallidas} valor={s.dia.fallidas.toLocaleString('es-AR')} />
            <Dato etiqueta={T.generaciones.tasaDeFallas} valor={porcentaje(dia.tasaDeFallas) ?? ADMIN.sinDato} />
            <Dato etiqueta={T.generaciones.tasaDeDescarte} valor={porcentaje(dia.tasaDeDescarte) ?? ADMIN.sinDato} />
          </div>
        )}
        {s.dia?.sin049 && <p className="nota text-texto-suave">{T.generaciones.sinDescarte}</p>}
        {s.dia && s.dia.total > 0 && (
          <p className={cn('cuerpo-s', alertaHora ? 'font-semibold text-flojo' : 'text-texto-suave')} data-alerta-hora={alertaHora}>
            {s.hora ? T.generaciones.ultimaHora(s.hora.fallidas, s.hora.total) : T.generaciones.sinUltimaHora}
          </p>
        )}
      </section>

      <section aria-labelledby="salud-lotes" className="space-y-3" data-lotes-sin-terminar={s.lotes ? s.lotes.cuantos : 'sin-dato'}>
        <h2 id="salud-lotes" className="titulo-m text-texto">
          {T.lotes.titulo}
        </h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Dato etiqueta={T.lotes.etiqueta} valor={s.lotes ? s.lotes.cuantos.toLocaleString('es-AR') : ADMIN.sinDato} atencion={Boolean(s.lotes?.cuantos)} />
        </div>
        {s.lotes && s.lotes.cuantos > 0 && (
          <>
            <p className="cuerpo-s text-texto-suave">{T.lotes.ayuda}</p>
            <ul role="list" className="flex flex-wrap gap-x-4">
              {s.lotes.programas.map((p) => (
                <li key={p.clave}>
                  <Link href={`/admin/programas/${p.clave}#banco-de-preguntas`} className="cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion [overflow-wrap:anywhere]">
                    {T.lotes.ver(p.nombre)}
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section aria-labelledby="salud-ia" className="space-y-3">
        <h2 id="salud-ia" className="titulo-m text-texto">
          {T.ia.titulo}
        </h2>
        {!s.ia ? (
          sinDato
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <Dato etiqueta={T.ia.hoy} valor={usd(s.ia.hoyUsd)} />
              <Dato etiqueta={T.ia.mes} valor={usd(s.ia.mesUsd)} />
            </div>
            {s.ia.porEndpoint.length > 0 && (
              <TablaConScroll etiqueta={T.ia.porEndpoint} className="rounded-lg border border-borde bg-superficie-tarjeta">
                <table className="w-full min-w-[28rem] text-left cuerpo-s">
                  <caption className="sr-only">{T.ia.porEndpoint}</caption>
                  <thead className="border-b border-borde text-texto-suave">
                    <tr>
                      <th scope="col" className="px-4 py-2 font-semibold">{T.ia.columnas.endpoint}</th>
                      <th scope="col" className="px-4 py-2 text-right font-semibold">{T.ia.columnas.llamadas}</th>
                      <th scope="col" className="px-4 py-2 text-right font-semibold">{T.ia.columnas.fallidas}</th>
                      <th scope="col" className="px-4 py-2 text-right font-semibold">{T.ia.columnas.usd}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {s.ia.porEndpoint.map((e) => (
                      <tr key={e.endpoint} className="border-b border-borde last:border-b-0">
                        <td className="px-4 py-2 text-texto">{e.endpoint}</td>
                        <td className="px-4 py-2 text-right tabular-nums text-texto">{e.llamadas}</td>
                        <td className={cn('px-4 py-2 text-right tabular-nums', e.fallidas > 0 ? 'text-flojo' : 'text-texto')}>{e.fallidas}</td>
                        <td className="px-4 py-2 text-right tabular-nums text-texto">{usd(e.usd)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TablaConScroll>
            )}
          </>
        )}
      </section>

      <section aria-labelledby="salud-pagos" className="space-y-3">
        <h2 id="salud-pagos" className="titulo-m text-texto">
          {T.pagos.titulo}
        </h2>
        {s.pagos === undefined ? (
          sinDato
        ) : s.pagos === null ? (
          <p className="cuerpo-s text-texto-suave">{T.pagos.sinTabla}</p>
        ) : s.pagos.length === 0 ? (
          <p className="cuerpo-s text-texto-suave">{T.pagos.ninguno}</p>
        ) : (
          <ul role="list" className="space-y-2" data-pagos-a-revisar={s.pagos.length}>
            {s.pagos.map((p) => (
              <li key={p.id} className="rounded-lg border border-flojo bg-superficie-tarjeta p-3">
                <p className="cuerpo-s font-semibold text-texto">{T.pagos.fila(p.id, p.docente)}</p>
                <p className="nota text-texto-suave">
                  {T.pagos.motivo[p.motivo]} · {formatearPesos(p.monto)}
                </p>
              </li>
            ))}
          </ul>
        )}
        {s.paraDevolver === undefined && <p className="cuerpo-s text-texto-suave">{T.pagos.paraDevolverFallo}</p>}
        {s.paraDevolver && s.paraDevolver.length > 0 && (
          <div className="space-y-2">
            <h3 className="cuerpo font-bold text-texto">{T.pagos.paraDevolver}</h3>
            <p className="nota text-texto-suave">{T.pagos.paraDevolverDetalle}</p>
            <ul role="list" className="space-y-2" data-pagos-para-devolver={s.paraDevolver.length}>
              {s.paraDevolver.map((p) => (
                <li key={p.id} className="rounded-lg border border-flojo bg-superficie-tarjeta p-3">
                  <p className="cuerpo-s font-semibold text-texto">{T.pagos.fila(p.id, p.docente)}</p>
                  <p className="nota text-texto-suave">
                    {formatearPesos(p.monto)}
                    {p.mpPaymentId ? ` · ${GARANTIA.pagoMp(p.mpPaymentId)}` : ''}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        )}
        {s.sinPagar === undefined && <p className="nota text-texto-suave">{T.pagos.sinPagarSinDato}</p>}
        {typeof s.sinPagar === 'number' && s.sinPagar > 0 && <p className="nota text-texto-suave">{T.pagos.sinPagar(s.sinPagar)}</p>}
      </section>

      <section aria-labelledby="salud-respaldo" className="space-y-3" data-respaldo={!s.respaldo ? 'sin-dato' : s.respaldo.faltan.length > 0 ? 'sin-configurar' : 'configurado'}>
        <h2 id="salud-respaldo" className="titulo-m text-texto">
          {T.respaldo.titulo}
        </h2>
        {!s.respaldo ? (
          sinDato
        ) : (
          <p className={cn('cuerpo-s', s.respaldo.faltan.length > 0 ? 'font-semibold text-flojo' : 'text-texto-suave')}>
            {s.respaldo.faltan.length > 0
              ? T.respaldo.noConfigurado(s.respaldo.faltan.join(' y '))
              : s.respaldo.ultimo
                ? T.respaldo.ultimo(
                    fechaYHoraNumAR(s.respaldo.ultimo.fecha),
                    `${(s.respaldo.ultimo.bytes / 1024).toLocaleString('es-AR', { maximumFractionDigits: 0 })} KB`,
                    s.respaldo.cantidad,
                  )
                : T.respaldo.ninguno}
          </p>
        )}
      </section>

      <section aria-labelledby="salud-errores" className="space-y-3">
        <h2 id="salud-errores" className="titulo-m text-texto">
          {T.errores.titulo}
        </h2>
        {!s.sentry ? (
          sinDato
        ) : s.sentry.errores === null ? (
          <p className="cuerpo-s text-texto-suave">{T.errores.sinToken}</p>
        ) : s.sentry.errores.length === 0 ? (
          <p className="cuerpo-s text-texto-suave">{T.errores.ninguno}</p>
        ) : (
          <ul role="list" className="space-y-2">
            {s.sentry.errores.map((e, i) => (
              <li key={i} className="rounded-lg border border-borde bg-superficie-tarjeta p-3">
                <EnlaceExterno href={e.link} conIcono={false} className="cuerpo-s font-semibold text-texto underline-offset-2 hover:underline">
                  {e.titulo}
                </EnlaceExterno>
                <p className="nota text-texto-suave">{T.errores.veces(e.veces)}</p>
              </li>
            ))}
          </ul>
        )}
        <EnlaceExterno href={s.sentry?.link ?? 'https://sentry.io/issues/'} className="cuerpo-s min-h-11 font-semibold text-accion">
          {T.errores.abrirSentry}
        </EnlaceExterno>
      </section>
    </div>
  )
}
