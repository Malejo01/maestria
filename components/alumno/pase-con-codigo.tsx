'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { Boton } from '@/components/sistema/boton'
import { useAlVolverDelCache } from '@/hooks/use-al-volver-del-cache'
import { almacenLocal, almacenSesion, leerCodigo, olvidarCodigo } from '@/lib/codigo-del-link'
import { MOTIVO_DEL_RECHAZO } from '@/lib/codigos-descuento'
import { pedirJson } from '@/lib/pedir-json'
import type { ResumenDelPago } from '@/lib/pagos-server'
import { AUTODIDACTA as T } from '@/lib/textos'
import { errorParaMostrar } from '@/lib/sesion-vencida'

type Cubre = { porcentaje: number; canje: boolean } | { motivo: string } | null

/**
 * BI4 · El pase de la materia con el código del link ya puesto. Lee el código
 * que dejó /preparar (sessionStorage), le pregunta al servidor cuánto cubre
 * (el mismo resumen del pago: el monto nunca sale de acá) y lo dice con
 * palabras: «Tu instituto te regala el pase» si cubre todo, o el porcentaje.
 * Sin código, es el botón de siempre.
 */
export function PaseConCodigo({ materiaId, textoDelPase, sinCobro, dias }: { materiaId: number; /** ux76 · null: el pase no está a la venta; solo se muestra el canje de un código. */ textoDelPase: string | null; /** Se dice solo sin pase a la venta y sin un código que lo regale. */ sinCobro?: string; /** C534 · Días hasta el examen; null sin fecha. Pasado el examen el pase no se ofrece (L40). */ dias: number | null }) {
  const [codigo, setCodigo] = useState<string | null>(null)
  const [cubre, setCubre] = useState<Cubre>(null)
  const [activando, setActivando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // LS377 · Volver atrás desde el pago devuelve la página con «Activando…» puesto: se destraba.
  useAlVolverDelCache(() => setActivando(false))

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- sessionStorage solo se lee en el cliente, después de hidratar
    setCodigo(leerCodigo(almacenSesion(), almacenLocal()))
  }, [])

  useEffect(() => {
    if (!codigo) return
    let vigente = true
    void pedirJson<ResumenDelPago>('/api/pagos/resumen', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan: 'pase_alumno', forma: 'pase', cantidad: 1, materia: materiaId, codigo }),
    }).then((res) => {
      if (!vigente || 'error' in res) return
      const c = res.data.codigo
      // BI7b: cubre a un servidor viejo (sin el arreglo) que aún devuelva un 100 % sin canje.
      // Un 100 % que el servidor no puede canjear no se anuncia como «cubre todo».
      if (c?.ok && c.porcentaje >= 100 && !res.data.canje) setCubre(null)
      else if (c?.ok) setCubre({ porcentaje: c.porcentaje, canje: res.data.canje })
      else if (c) setCubre({ motivo: c.motivo })
    })
    return () => {
      vigente = false
    }
  }, [codigo, materiaId])

  async function activar() {
    setActivando(true)
    setError(null)
    const res = await pedirJson<{ url: string }>('/api/pagos/checkout', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ plan: 'pase_alumno', forma: 'pase', cantidad: 1, materia: materiaId, codigo }),
    })
    if ('error' in res) {
      setError(errorParaMostrar(res, T.codigoDelInstituto.noSePudo))
      setActivando(false)
      return
    }
    olvidarCodigo(almacenSesion(), almacenLocal())
    window.location.assign(res.data.url)
  }

  const C = T.codigoDelInstituto
  const linkConCodigo = `/precios/pagar?plan=pase_alumno&forma=pase&cantidad=1&materia=${materiaId}&codigo=${encodeURIComponent(codigo ?? '')}`
  const linkSinCodigo = `/precios/pagar?plan=pase_alumno&forma=pase&cantidad=1&materia=${materiaId}`

  // Por qué no sirvió el código del link: se dice con o sin el pase a la venta.
  const porQueNo = cubre && 'motivo' in cubre && <p className="nota text-texto-suave">{cubre.motivo === MOTIVO_DEL_RECHAZO.no_existe ? C.codigoDelLinkNoValido : cubre.motivo}</p>

  if (textoDelPase === null && !(cubre && 'porcentaje' in cubre && cubre.canje)) {
    // El pase no está a la venta, pero un código escrito (no por link) tiene que poder canjearse.
    return (
      <div className="space-y-1">
        {sinCobro && <p className="cuerpo-s text-texto">{sinCobro}</p>}
        {porQueNo}
        <Link href={linkSinCodigo} className="cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion underline underline-offset-4">
          {T.tengoUnCodigo}
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-2" data-codigo-del-link={codigo && cubre && 'porcentaje' in cubre ? (cubre.canje ? 'regalo' : 'descuento') : undefined}>
      <p className="nota text-texto">{dias === null ? T.paseExplicado.sinFecha : dias === 0 ? T.paseExplicado.elDiaDelExamen : T.paseExplicado.conFecha}</p>
      {cubre && 'porcentaje' in cubre && cubre.canje ? (
        <>
          <p className="cuerpo-s font-semibold text-logrado">{C.regalado}</p>
          <Boton disabled={activando} onClick={activar}>
            {activando ? C.activando : C.activar}
          </Boton>
        </>
      ) : cubre && 'porcentaje' in cubre ? (
        <>
          <p className="cuerpo-s font-semibold text-logrado">{C.cubre(cubre.porcentaje)}</p>
          <Boton asChild variante="secundario">
            <Link href={linkConCodigo}>{C.verPago}</Link>
          </Boton>
        </>
      ) : (
        <>
          {porQueNo}
          <Boton asChild variante="secundario">
            <Link href={linkSinCodigo}>{textoDelPase}</Link>
          </Boton>
        </>
      )}
      {error && (
        <p role="alert" className="cuerpo-s text-flojo">
          {error}
        </p>
      )}
    </div>
  )
}
