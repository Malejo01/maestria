'use client'

import { fechaLargaAR } from '@/lib/fecha-ar'
import { useEffect, useRef, useState } from 'react'
import { Boton } from '@/components/sistema/boton'
import { INVITACIONES_DE_LA_COORDINACION, alRevocarInvitacion, publicarLinkALaVista, quedanOtrasPendientes, sumarPendiente } from '@/components/institucion/link-a-la-vista'
import { INSTITUCION as T } from '@/lib/textos'

/**
 * DE3 · El origen con el que se arma el link: el que llega solo si es `https://` o coincide con el de la ventana; si no
 * (por ejemplo un `http://localhost` que cayó de `urlDelPedido`), el de la ventana.
 */
export function origenDelLink(origen: string | undefined, ventana: string): string {
  if (origen && (/^https:\/\//.test(origen) || origen === ventana)) return origen
  return ventana
}

/** BC2 · La coordinación genera un link de invitación. El token se muestra una vez. */
export function InvitarDocente({
  endpoint = INVITACIONES_DE_LA_COORDINACION,
  idDelTitulo,
  alGenerar,
  origen,
  conCoordinacion = false,
}: {
  /** CW1 · El admin genera el link por su propia ruta. Por defecto, la de la coordinación. */
  endpoint?: string
  /** El id del título para `aria-labelledby`: distinto si hubiera dos en la página. */
  idDelTitulo?: string
  /** CW7 · Se llama después de un POST que salió bien (el admin recarga su lista de invitaciones sin usar). */
  alGenerar?: () => void
  /** DE3 · El origen con el que se arma el link. Sin él, el de esta ventana. */
  origen?: string
  /** L57 (C681) · Solo el admin, en un instituto sin coordinación: ofrece además el link que suma como coordinación. */
  conCoordinacion?: boolean
} = {}) {
  const [estado, setEstado] = useState<'quieto' | 'generando' | 'error' | 'tope' | 'coordinada'>('quieto')
  const [link, setLink] = useState<{ url: string; vence: string; id: number | null; habiaOtro: boolean; coordinacion: boolean } | null>(null)
  const [copiado, setCopiado] = useState(false)
  const [noSeCopio, setNoSeCopio] = useState(false)
  const campo = useRef<HTMLInputElement>(null)
  const botonDeGenerar = useRef<HTMLButtonElement>(null)
  const botonDeCoordinacion = useRef<HTMLButtonElement>(null)
  const pidioCoordinacion = useRef(false)
  // L57 · Con «ya tiene», ese botón no vuelve en esta pantalla: no hay nada que reintentar.
  const [yaCoordinado, setYaCoordinado] = useState(false)
  // L37 (C514) · Si falló, el botón estuvo deshabilitado y el foco cayó al body: vuelve a él, salvo que ya esté en otro control.
  useEffect(() => {
    if (estado !== 'error' && estado !== 'tope' && estado !== 'coordinada') return
    const activo = document.activeElement
    // Al botón que se había tocado; si el de coordinación ya no está, al de docente.
    if (!activo || activo === document.body) ((pidioCoordinacion.current && botonDeCoordinacion.current) || botonDeGenerar.current)?.focus()
  }, [estado])
  // DE3 · «Generando…» deja el botón deshabilitado y el foco caía al body: cuando el link llega, el foco va al campo.
  // Por la dirección y no por el objeto: quitar el aviso de la anterior no le saca el foco a quien está revocando.
  const urlALaVista = link?.url
  useEffect(() => {
    if (!urlALaVista) return
    campo.current?.focus()
    campo.current?.select()
  }, [urlALaVista])
  // L56 (C677) · La lista marca la fila de la invitación que está a la vista.
  useEffect(() => {
    publicarLinkALaVista(endpoint, link?.id ?? null)
    return () => publicarLinkALaVista(endpoint, null)
  }, [endpoint, link])
  // L56 (C674) · Un link revocado no se sigue ofreciendo para copiar. Si no se sabe cuál es, se oculta ante cualquier revocación.
  // Si la revocada es otra, ya no se puede asegurar que la anterior siga valiendo: el aviso se va.
  useEffect(
    () =>
      alRevocarInvitacion(endpoint, (id) =>
        setLink((actual) => {
          if (!actual || actual.id === null || actual.id === id) return null
          return actual.habiaOtro ? { ...actual, habiaOtro: false } : actual
        }),
      ),
    [endpoint],
  )

  async function generar(coordinacion = false) {
    pidioCoordinacion.current = coordinacion
    setEstado('generando')
    setCopiado(false)
    setNoSeCopio(false)
    try {
      const res = await fetch(endpoint, coordinacion ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rol: 'coordinacion' }) } : { method: 'POST' })
      if (res.status === 409) {
        // Por código y no por texto: una pestaña abierta antes de un cambio de textos no debe decir otra cosa.
        const codigo = ((await res.json().catch(() => null)) as { codigo?: string } | null)?.codigo
        setLink(null)
        if (codigo === 'ya_tiene_coordinacion') setYaCoordinado(true)
        setEstado(codigo === 'ya_tiene_coordinacion' ? 'coordinada' : codigo === 'tope' ? 'tope' : 'error')
        return
      }
      if (!res.ok) throw new Error(String(res.status))
      const datos = (await res.json()) as { id?: number; token: string; venceEl: string }
      const id = datos.id ?? null
      // L56 (C677) · El aviso sale de las pendientes de la lista (sin la recién generada), no del link que estaba a la vista.
      const habiaOtro = quedanOtrasPendientes(endpoint, id)
      if (id !== null) sumarPendiente(endpoint, id)
      setLink({
        url: `${origenDelLink(origen, window.location.origin)}/teacher/institucion/unirse/${datos.token}`,
        vence: fechaLargaAR(datos.venceEl),
        id,
        habiaOtro,
        coordinacion,
      })
      setEstado('quieto')
      alGenerar?.()
    } catch {
      setLink(null)
      setEstado('error')
    }
  }

  async function copiar() {
    if (!link) return
    try {
      await navigator.clipboard.writeText(link.url)
      setCopiado(true)
      setNoSeCopio(false)
    } catch {
      setCopiado(false)
      setNoSeCopio(true)
      campo.current?.focus()
      campo.current?.select()
    }
  }

  return (
    <section aria-labelledby={idDelTitulo ?? 'invitar-docente'} className="flex flex-col gap-3 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-invitar-docente>
      <h2 id={idDelTitulo ?? 'invitar-docente'} className="cuerpo-l text-texto">{T.invitar.titulo}</h2>
      <p className="cuerpo-s text-texto-suave">{T.invitar.detalle}</p>
      <Boton ref={botonDeGenerar} variante="secundario" className="self-start" onClick={() => void generar()} disabled={estado === 'generando'}>
        {estado === 'generando' ? T.invitar.generando : T.invitar.boton}
      </Boton>
      {conCoordinacion && !yaCoordinado && (
        <Boton ref={botonDeCoordinacion} variante="secundario" className="self-start" onClick={() => void generar(true)} disabled={estado === 'generando'}>
          {T.invitar.botonCoordinacion}
        </Boton>
      )}
      {estado === 'coordinada' && <p role="alert" className="cuerpo-s text-texto">{T.invitar.yaTieneCoordinacion}</p>}
      {estado === 'error' && <p role="alert" className="cuerpo-s text-texto">{T.invitar.error}</p>}
      {estado === 'tope' && <p role="alert" className="cuerpo-s text-texto">{T.invitar.tope}</p>}
      {/* LS118b · La región viva está siempre montada (vacía no ocupa lugar) y el link entra adentro: una región que nace con el texto no se anuncia. */}
      <div aria-live="polite" className="empty:sr-only">
      {link && (
        <div className="space-y-2">
          <p className="cuerpo-s text-texto">{T.invitar.listo}</p>
          {link.coordinacion && <p className="cuerpo-s font-semibold text-texto">{T.invitar.esDeCoordinacion}</p>}
          <input
            ref={campo}
            readOnly
            value={link.url}
            aria-label={T.invitar.copiar}
            onFocus={(e) => e.currentTarget.select()}
            className="cuerpo-s min-h-11 w-full rounded-md border border-borde-control bg-superficie-base px-3 text-texto"
          />
          <p className="nota text-texto-suave">{T.invitar.vence(link.vence)}</p>
          {link.habiaOtro && <p className="cuerpo-s text-texto">{T.invitar.anteriorSigue}</p>}
          <Boton variante="principal" onClick={copiar}>{copiado ? T.invitar.copiado : T.invitar.copiar}</Boton>
          {noSeCopio && <p className="cuerpo-s text-texto">{T.noPudimosCopiar}</p>}
        </div>
      )}
      </div>
    </section>
  )
}
