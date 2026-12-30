'use client'

import Link from 'next/link'
import { formatearPesos } from '@/lib/numeros'
import { fechaCompletaDeDiaAR } from '@/lib/fecha-ar'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useUltimo } from '@/hooks/use-ultimo'
import { useAlVolverDelCache } from '@/hooks/use-al-volver-del-cache'
import { Boton } from '@/components/sistema/boton'
import { Cargando, CargandoConNombre } from '@/components/sistema/cargando'
import { pedirJson } from '@/lib/pedir-json'
import type { PedidoDePago } from '@/lib/pagos'
import type { ResumenDelPago } from '@/lib/pagos-server'
import { CARGANDO, PAGAR as T } from '@/lib/textos'
import { errorParaMostrar } from '@/lib/sesion-vencida'
import { EnlaceExterno } from '@/components/sistema/enlace-externo'

const CAMPO = 'h-11 flex-1 rounded-md border border-borde-control bg-superficie-tarjeta px-3 cuerpo-s uppercase text-texto'

/**
 * Ronda T · C2 — El resumen antes de pagar: el plan, "¿Tenés un código?" y el
 * total que calculó el servidor. Con Checkout Pro, "Pagar con Mercado Pago"
 * crea la preferencia y redirige. Sin él (la válvula), el link fijo y, con
 * código, WhatsApp a Mauro.
 */
export function ResumenDePago({
  pedido,
  codigoInicial = '',
  sinVolver,
}: {
  pedido: PedidoDePago
  codigoInicial?: string
  /** L66: dentro de un diálogo que ya tiene «Volver», sin el enlace de salida. */
  sinVolver?: boolean
}) {
  const [codigo, setCodigo] = useState(codigoInicial)
  const [aplicado, setAplicado] = useState(codigoInicial)
  const [resumen, setResumen] = useState<ResumenDelPago | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pagando, setPagando] = useState(false)
  // BO2: el pase de alumno pide la declaración al pagar (no al entrar a «Me preparo solo»).
  const [declaro, setDeclaro] = useState(false)
  const pideDeclaracion = pedido.plan === 'pase_alumno'
  // LS377 · Volver atrás desde Mercado Pago devuelve la página con «Yendo…» puesto: se destraba.
  useAlVolverDelCache(() => setPagando(false))
  // L52 (C629): deshabilitado mientras va, el botón suelta el foco; si falla, se le devuelve.
  const botonDePagar = useRef<HTMLButtonElement>(null)
  const devolverElFoco = useRef(false)
  useEffect(() => {
    if (pagando || !devolverElFoco.current) return
    devolverElFoco.current = false
    botonDePagar.current?.focus()
  }, [pagando])

  // El pedido es un objeto nuevo en cada render del padre: la clave lo fija.
  const clave = `${pedido.plan}|${pedido.forma}|${pedido.cantidad}|${pedido.alcance ?? ''}`
  const pedidoRef = useUltimo(pedido)
  useEffect(() => {
    let vigente = true
    void pedirJson<ResumenDelPago>('/api/pagos/resumen', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...pedidoRef.current, codigo: aplicado }),
    }).then((res) => {
      if (!vigente) return
      if ('error' in res) {
        setError(errorParaMostrar(res))
      } else {
        setError(null)
        setResumen(res.data)
      }
    })
    return () => {
      vigente = false
    }
  }, [clave, aplicado, pedidoRef])

  // LS412 · Un código que no sirve ya marca el campo (aria-invalid + el motivo como descripción); además, el foco vuelve a él.
  const campoDelCodigo = useRef<HTMLInputElement>(null)
  const motivoDelCodigo = resumen?.codigo && !resumen.codigo.ok ? resumen.codigo.motivo : null
  useEffect(() => {
    if (motivoDelCodigo) campoDelCodigo.current?.focus()
  }, [motivoDelCodigo])

  function aplicar(evento: FormEvent) {
    evento.preventDefault()
    setAplicado(codigo.trim())
  }

  async function pagar() {
    setPagando(true)
    setError(null)
    const res = await pedirJson<{ url: string }>('/api/pagos/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...pedido, codigo: resumen?.codigo?.ok ? aplicado : '', ...(resumen?.cobro ? { montoEsperado: resumen.cobro.monto } : {}), ...(pideDeclaracion ? { declaracionAdulto: declaro } : {}) }),
    })
    if ('error' in res) {
      devolverElFoco.current = true
      setPagando(false)
      if (res.codigo === 'monto_cambio') {
        // COM3: el monto cambió: se vuelve a pedir el resumen (con el total nuevo) y se avisa; no se cobra nada.
        setError(T.montoCambio)
        void pedirJson<ResumenDelPago>('/api/pagos/resumen', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...pedidoRef.current, codigo: aplicado }),
        }).then((nuevo) => {
          if (!('error' in nuevo)) setResumen(nuevo.data)
        })
        return
      }
      setError(errorParaMostrar(res))
      return
    }
    window.location.assign(res.data.url)
  }

  const casillaDeDeclaracion = (
    <label className="cuerpo-s flex min-h-11 items-center gap-3 text-texto" data-declaracion-adulto="">
      <input type="checkbox" className="size-5 accent-[var(--accion)]" checked={declaro} onChange={(e) => setDeclaro(e.target.checked)} />
      {T.declaracionAdulto}
    </label>
  )
  /** BO2 · En el camino manual del pase, el enlace queda deshabilitado hasta tildar (el servidor no lo puede exigir: se paga afuera). */
  const sinTildar = pideDeclaracion && !declaro
  const cobro = resumen?.cobro
  const sinPrecio = Boolean(resumen && !cobro)
  const descuento = resumen?.codigo?.ok ? resumen.codigo.porcentaje : null

  return (
    <div className="space-y-4" data-resumen-de-pago="">
      {!resumen && !error && <CargandoConNombre etiqueta={CARGANDO.resumenDePago} visible className="justify-start" />}

      {cobro && (
        <dl className="space-y-2 rounded-lg border border-borde bg-superficie-tarjeta p-4">
          <div className="flex justify-between gap-3">
            <dt className="cuerpo-s text-texto-suave">{T.plan}</dt>
            <dd className="cuerpo-s text-right font-semibold text-texto">{cobro.descripcion}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="cuerpo-s text-texto-suave">{T.precioDeLista}</dt>
            <dd className="cuerpo-s text-texto">{formatearPesos(cobro.montoLista)}</dd>
          </div>
          {descuento !== null && (
            <div className="flex justify-between gap-3">
              <dt className="cuerpo-s text-logrado">{T.descuento(descuento)}</dt>
              <dd className="cuerpo-s text-logrado">−{formatearPesos(cobro.montoLista - cobro.monto)}</dd>
            </div>
          )}
          {resumen?.descuentoInstituto ? (
            <div className="flex justify-between gap-3" data-beneficio-instituto="">
              <dt className="cuerpo-s text-logrado">{T.beneficioDelInstituto(resumen.descuentoInstituto)}</dt>
              <dd className="cuerpo-s text-logrado">−{formatearPesos(cobro.montoLista - cobro.monto)}</dd>
            </div>
          ) : null}
          <div className="flex justify-between gap-3 border-t border-borde pt-2">
            <dt className="cuerpo font-bold text-texto">{T.total}</dt>
            <dd className="titulo-m text-texto" data-total={cobro.monto}>
              {formatearPesos(cobro.monto)}
            </dd>
          </div>
        </dl>
      )}
      {pedido.plan === 'pase_alumno' && cobro?.paseHasta && <p className="cuerpo-s text-texto">{T.paseIncluye(fechaCompletaDeDiaAR(cobro.paseHasta))}</p>}
      {/* L63 (ux83): «Escribinos» solo si hay a dónde. */}
      {resumen && !cobro && resumen.manual?.whatsapp && <p className="cuerpo-s text-flojo">{T.sinPrecio}</p>}
      {resumen && !cobro && !resumen.manual?.whatsapp && (
        <div className="space-y-2">
          <p className="cuerpo-s text-flojo">{T.sinPrecioSinContacto}</p>
          {!sinVolver && <VolverDelPago materia={pedido.materia} />}
        </div>
      )}

      {/* L59 (K16): sin precio no hay nada que descontar: no se pide código. El pase sí: un código del 100 % lo canjea.
          LS358: si ya se mandó un código y no sirvió, el campo se queda con el motivo (si no, desaparecería sin decir por qué). */}
      {(!sinPrecio || pedido.plan === 'pase_alumno' || resumen?.codigo?.ok === false) && (
      <form onSubmit={aplicar} className="flex flex-col gap-1">
        {/* LS130b · Un `label` es inline: dentro de un contenedor flex-col se estiraría a todo el ancho (y mediría 4 px más). `self-start` lo deja del tamaño de su texto, como antes. */}
        <label htmlFor="codigo" className="cuerpo-s self-start font-semibold text-texto">
          {T.tenesUnCodigo}
        </label>
        <div className="flex gap-2">
          <input
            ref={campoDelCodigo}
            id="codigo"
            className={CAMPO}
            value={codigo}
            maxLength={40}
            onChange={(e) => setCodigo(e.target.value)}
            // ux76: «FUNDADORA-…» es un código de docentes.
            placeholder={pedido.plan === 'pase_alumno' ? undefined : T.ejemploDeCodigo}
            autoComplete="off"
            autoCapitalize="characters"
            spellCheck={false}
            enterKeyHint="done"
            aria-invalid={resumen?.codigo?.ok === false}
            aria-describedby={resumen?.codigo ? 'codigo-resultado' : undefined}
          />
          <Boton type="submit" variante="secundario">
            {T.aplicar}
          </Boton>
        </div>
        {/* LS118b · La región viva está siempre montada (vacía no ocupa lugar) y el texto entra adentro: una región que nace con el texto no se anuncia. */}
        <div role="status" className="empty:sr-only">
          {resumen?.codigo && (
            <p id="codigo-resultado" className={`nota ${resumen.codigo.ok ? 'text-logrado' : 'text-flojo'}`}>
              {resumen.codigo.ok ? T.codigoAplicado(resumen.codigo.texto, resumen.codigo.porcentaje) : resumen.codigo.motivo}
            </p>
          )}
        </div>
      </form>
      )}

      {resumen?.canje && cobro && (
        <div className="space-y-2" data-canje="">
          <p className="cuerpo-s font-semibold text-logrado">{T.canje.regalado}</p>
          <Boton ref={botonDePagar} className="w-full" disabled={pagando} onClick={pagar}>
            {pagando && <Cargando />}
            {pagando ? T.canje.activando : T.canje.activar}
          </Boton>
        </div>
      )}

      {resumen?.conCheckout && !resumen.canje && cobro && (
        <div className="space-y-2">
          {pideDeclaracion && casillaDeDeclaracion}
          <Boton ref={botonDePagar} className="w-full" disabled={pagando || cobro.monto <= 0 || (pideDeclaracion && !declaro)} onClick={pagar}>
            {pagando && <Cargando />}
            {pagando ? T.yendo : T.pagarConMercadoPago}
          </Boton>
          <p className="nota text-texto-suave">{T.seguro}</p>
        </div>
      )}

      {sinPrecio && resumen?.manual?.whatsapp && (
        <EnlaceDePago href={resumen.manual.whatsapp} bloqueado={false} variante="secundario">
          {T.escribile}
        </EnlaceDePago>
      )}

      {/* ux77: sin ninguna forma de pagar no se pide la declaración ni se nombra un link que no hay. */}
      {!sinPrecio && resumen?.manual && !resumen.manual.link && !resumen.manual.whatsapp && !resumen.canje && (
        <div className="space-y-2">
          <p className="cuerpo-s text-texto">{T.todaviaNoSePuede}</p>
          {!sinVolver && <VolverDelPago materia={pedido.materia} />}
        </div>
      )}

      {!sinPrecio && resumen?.manual && (resumen.manual.link || resumen.manual.whatsapp) && (
        <div className="space-y-2 rounded-lg border border-borde bg-superficie-suave p-4" data-pago-manual="">
          {/* Solo cuando abajo está el botón del link fijo: con WhatsApp no hay link del que hablar. */}
          {resumen.manual.link && !(resumen.codigo?.ok && resumen.manual.whatsapp) && <p className="cuerpo-s text-texto">{T.sinCheckout}</p>}
          {pideDeclaracion && casillaDeDeclaracion}
          {resumen.codigo?.ok && resumen.manual.whatsapp ? (
            <EnlaceDePago href={resumen.manual.whatsapp} bloqueado={sinTildar}>
              {T.escribileAMauro}
            </EnlaceDePago>
          ) : resumen.manual.link ? (
            <>
              <EnlaceDePago href={resumen.manual.link} bloqueado={sinTildar}>
                {T.linkFijo}
              </EnlaceDePago>
              <p className="nota text-texto">{T.linkFijoDetalle}</p>
            </>
          ) : resumen.manual.whatsapp ? (
            <EnlaceDePago href={resumen.manual.whatsapp} bloqueado={sinTildar} variante="secundario">
              {T.escribile}
            </EnlaceDePago>
          ) : null}
        </div>
      )}

      {error && (
        <p role="alert" className="cuerpo-s text-flojo">
          {error}
        </p>
      )}
    </div>
  )
}

/** L63: sin cómo pagar, la salida: a la materia del pase o, en el plan de la docente, a Precios. */
function VolverDelPago({ materia }: { materia?: number }) {
  return (
    <Link href={materia ? `/autodidacta/${materia}` : '/precios'} className="cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion underline underline-offset-4">
      {materia ? T.gracias.volverAMiMateria : T.gracias.volverAPrecios}
    </Link>
  )
}

/** Un enlace de pago a mano: con `bloqueado` es un botón deshabilitado (sin enlace) hasta que se tilde la declaración. */
function EnlaceDePago({ href, bloqueado, variante, children }: { href: string; bloqueado: boolean; variante?: 'secundario'; children: React.ReactNode }) {
  if (bloqueado) {
    return (
      <Boton variante={variante} className="w-full gap-1.5" disabled>
        {children}
      </Boton>
    )
  }
  return (
    <Boton asChild variante={variante} className="w-full gap-1.5">
      <EnlaceExterno href={href}>
        {children}
      </EnlaceExterno>
    </Boton>
  )
}
