'use client'

import { useEffect, useId, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Anuncio } from '@/components/sistema/anuncio'
import { Boton } from '@/components/sistema/boton'
import { ConfirmarAccion } from '@/components/sistema/confirmar-accion'
import { InvitarDocente } from '@/components/institucion/invitar-docente'
import { avisarInvitacionRevocada, publicarPendientes, useIdDelLinkALaVista } from '@/components/institucion/link-a-la-vista'
import { ADMIN_EL_PILOTO, INSTITUCION as T } from '@/lib/textos'

export interface InvitacionDelInstitutoVista {
  id: number
  creada: string
  vence: string
  vencida: boolean
  /** L57 (C681): el link suma como coordinación. */
  coordinacion?: boolean
  /** L62-6: «¿Para quién es?». */
  paraQuien?: string
}

/** CY2 · Solo conteos: sin nombres de alumnas ni ningún id. */
export interface CursosDeLaDocenteVista {
  abiertos: number
  conLinkVigente: number
  seSumaron: number
  comparten: number
}

export interface DocenteDelInstitutoVista {
  /** L57 (C686) · Para enlazar a /admin/docentes/{id}. */
  id?: string
  nombre: string
  esCoordinacion: boolean
  /** Sin esta prop (llaves apagadas o lectura fallida) se dibuja lo de siempre. */
  cursos?: CursosDeLaDocenteVista
}

/** CY6 · El recuadro chico «flojo» de `app/admin/ai-usage/page.tsx`: lo que falta se ve sin depender solo del color. */
const AVISO_FLOJO = 'nota mt-1 inline-block rounded-lg border border-flojo bg-flojo-fondo px-2 py-1 text-flojo'

/** CY2 · Bajo el nombre: qué armó la docente. Texto plano, sin color que cargue el significado. */
function LineaDeCursos({ cursos }: { cursos: CursosDeLaDocenteVista }) {
  const c = ADMIN_EL_PILOTO.cursos
  if (cursos.abiertos === 0) {
    return <p className={AVISO_FLOJO} data-docente-cursos="sin-cursos">{c.sinCursos}</p>
  }
  return (
    <>
      <p className="nota mt-1 text-texto-suave" data-docente-cursos="resumen">{c.resumen(cursos.abiertos, cursos.seSumaron, cursos.comparten)}</p>
      {cursos.conLinkVigente === 0 && <p className={AVISO_FLOJO} data-docente-cursos="sin-link">{c.sinLinkVigente}</p>}
    </>
  )
}

/**
 * CW1 · La ficha del instituto del portal: quién lo integra, las invitaciones sin usar (revocar, con confirmación) y el botón
 * que genera un link nuevo. L59 (O1): el admin puede quitar a un docente (no a la coordinación). Nunca recibe un token ni un hash, y no
 * muestra cursos ni alumnos. Sin movimiento propio: no hay animaciones que atender para `useReducedMotion`.
 */
export function DocentesDelInstituto({
  institucionId,
  invitaciones,
  docentes,
  origen,
  puedeInvitarCoordinacion = false,
  conTotales = false,
  conRotulo = false,
}: {
  institucionId: number
  /** DE3 · El origen del portal para el link de la invitación (el `base` de la ficha). Sin él, el de esta ventana. */
  origen?: string
  invitaciones: InvitacionDelInstitutoVista[]
  docentes: DocenteDelInstitutoVista[]
  /** L57 (C681): sin coordinación y con la 093. */
  puedeInvitarCoordinacion?: boolean
  /** L59 (O1, C679): la coordinación ve totales de los cursos con link. */
  conTotales?: boolean
  /** L62-6: con la 094, se ofrece «¿Para quién es?» al invitar. */
  conRotulo?: boolean
}) {
  const router = useRouter()
  const idDelTitulo = useId()
  const base = `/api/admin/instituciones/portal/${institucionId}/invitaciones`
  const g = T.gestion
  const recienGenerada = useIdDelLinkALaVista(base)
  // L56 (C677) · Las que todavía valen, para que «Generar link» sepa si hay que avisar.
  useEffect(() => {
    publicarPendientes(base, invitaciones.filter((i) => !i.vencida).map((i) => i.id))
    return () => publicarPendientes(base, null)
  }, [base, invitaciones])
  const [ocupado, setOcupado] = useState<number | null>(null)
  const [fallo, setFallo] = useState(false)
  const [porRevocar, setPorRevocar] = useState<{ id: number; creada: string } | null>(null)
  const [aviso, setAviso] = useState<string | null>(null)
  // CW7 · Con un link nuevo a la vista no se dice «No hay invitaciones sin usar», aunque la lista tarde en recargar.
  const [hayLinkNuevo, setHayLinkNuevo] = useState(false)

  // L59 (O1)
  const [porQuitar, setPorQuitar] = useState<{ id: string; nombre: string; abiertos: number | null } | null>(null)
  const [quitando, setQuitando] = useState(false)
  const [falloAlQuitar, setFalloAlQuitar] = useState(false)

  async function quitar(docente: { id: string; nombre: string }) {
    setQuitando(true)
    setFalloAlQuitar(false)
    try {
      const res = await fetch(`/api/admin/instituciones/portal/${institucionId}/docentes/${encodeURIComponent(docente.id)}`, { method: 'DELETE' })
      // 404: ya no es parte del instituto; se recarga la lista.
      if (!res.ok && res.status !== 404) throw new Error(String(res.status))
      if (res.ok) setAviso(g.confirmar.listo(docente.nombre))
      setPorQuitar(null)
      router.refresh()
    } catch {
      setFalloAlQuitar(true)
    } finally {
      setQuitando(false)
    }
  }

  // DE3 (C252) · `Anuncio` solo se oye cuando el texto cambia: el aviso se vacía y el mismo texto entra en el cuadro siguiente.
  const cuadro = useRef<number | null>(null)
  useEffect(() => () => { if (cuadro.current !== null) cancelAnimationFrame(cuadro.current) }, [])
  function anunciarRevocada() {
    if (cuadro.current !== null) cancelAnimationFrame(cuadro.current)
    setAviso(null)
    cuadro.current = requestAnimationFrame(() => {
      cuadro.current = null
      setAviso(g.pendientes.revocarDialogo.listo)
    })
  }

  // DE3 · Después de revocar, la fila se va cuando llega la lista nueva: el foco pasa a la fila siguiente, la anterior o el título.
  const tituloPendientes = useRef<HTMLHeadingElement>(null)
  const dondeEstaba = useRef<{ id: number; indice: number } | null>(null)
  useEffect(() => {
    const previo = dondeEstaba.current
    if (!previo || invitaciones.some((i) => i.id === previo.id)) return
    dondeEstaba.current = null
    const vecina = invitaciones[previo.indice] ?? invitaciones[previo.indice - 1]
    const boton = vecina ? document.querySelector<HTMLElement>(`[data-invitacion="${vecina.id}"] button`) : null
    ;(boton ?? tituloPendientes.current)?.focus()
  }, [invitaciones])

  // DE3 · Si el DELETE falló, el diálogo vuelve con el error: el foco va a «Sí, revocarla», ya habilitado.
  useEffect(() => {
    if (!fallo || ocupado !== null) return
    const botones = Array.from(document.querySelectorAll<HTMLElement>('[role="alertdialog"] button'))
    botones.find((b) => b.textContent === g.pendientes.revocarDialogo.si)?.focus()
  }, [fallo, ocupado, g.pendientes.revocarDialogo.si])

  async function revocar(id: number) {
    setOcupado(id)
    setFallo(false)
    try {
      const res = await fetch(`${base}/${id}`, { method: 'DELETE' })
      if (res.ok || res.status === 404) avisarInvitacionRevocada(base, id)
      if (res.status === 404) {
        // Ya no existe (se usó o la revocó otra persona): se recarga la lista.
        router.refresh()
        setPorRevocar(null)
        return
      }
      if (!res.ok) throw new Error(String(res.status))
      dondeEstaba.current = { id, indice: Math.max(0, invitaciones.findIndex((i) => i.id === id)) }
      anunciarRevocada()
      setHayLinkNuevo(false)
      router.refresh()
      setPorRevocar(null)
    } catch {
      // DE3 · El diálogo queda abierto con el motivo: se puede reintentar sin volver a abrirlo.
      setFallo(true)
    } finally {
      setOcupado(null)
    }
  }

  return (
    <section aria-labelledby={idDelTitulo} className="space-y-6" data-docentes-del-instituto>
      <div className="space-y-3">
        <h2 id={idDelTitulo} className="titulo-m text-texto">{g.docentes.titulo}</h2>
        <p className="nota text-texto-suave">{g.docentes.aCoordinacion}</p>
        {docentes.length === 0 ? null : (
          <ul role="list" className="divide-y divide-borde overflow-hidden rounded-lg border border-borde bg-superficie-tarjeta" data-docentes-lista>
            {docentes.map((d, i) => (
              <li key={i} className="px-4 py-3">
                <span className="cuerpo-s font-semibold text-texto">
                  {d.id ? (
                    <Link href={`/admin/docentes/${encodeURIComponent(d.id)}`} className="inline-flex min-h-11 items-center text-accion [overflow-wrap:anywhere] hover:underline">
                      {d.nombre}
                    </Link>
                  ) : (
                    d.nombre
                  )}
                  {d.esCoordinacion && <span className="nota ml-2 font-normal text-texto-suave">{g.docentes.coordinacion}</span>}
                </span>
                {d.cursos && (!d.esCoordinacion || d.cursos.abiertos > 0) && <LineaDeCursos cursos={d.cursos} />}
                {d.id && !d.esCoordinacion && (
                  <div className="mt-2">
                    <Boton variante="secundario" aria-label={T.gestion.docentes.quitarA(d.nombre)} disabled={quitando} onClick={() => setPorQuitar({ id: d.id!, nombre: d.nombre, abiertos: d.cursos?.abiertos ?? null })}>
                      {T.gestion.docentes.quitar}
                    </Boton>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <InvitarDocente
        endpoint={base}
        idDelTitulo={`${idDelTitulo}-invitar`}
        origen={origen}
        conCoordinacion={puedeInvitarCoordinacion}
        conRotulo={conRotulo}
        alGenerar={() => {
          setHayLinkNuevo(true)
          router.refresh()
        }}
      />

      <div className="space-y-3" data-invitaciones-pendientes>
        <h3 ref={tituloPendientes} tabIndex={-1} className="cuerpo-l text-texto">{g.pendientes.titulo}</h3>
        <p className="cuerpo-s text-texto-suave">{g.pendientes.detalle}{invitaciones.some((i) => !i.vencida) && ` ${g.pendientes.revocarAviso}`}</p>
        {invitaciones.length === 0 ? (
          hayLinkNuevo ? null : <p className="cuerpo-s text-texto-suave">{g.pendientes.vacio}</p>
        ) : (
          <ul role="list" className="divide-y divide-borde overflow-hidden rounded-lg border border-borde bg-superficie-tarjeta">
            {invitaciones.map((inv) => (
              <li key={inv.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3" data-invitacion={inv.id}>
                <div className="space-y-0.5">
                  <p className="cuerpo-s font-semibold text-texto">{inv.vencida ? g.pendientes.vencida : g.pendientes.vigente}</p>
                  {inv.paraQuien && <p className="cuerpo-s text-texto [overflow-wrap:anywhere]">{g.pendientes.paraQuien(inv.paraQuien)}</p>}
                  <p className="nota text-texto-suave">{g.pendientes.creada(inv.creada)}, {g.pendientes.vence(inv.vence)}.</p>
                  {inv.coordinacion && <p className="nota text-texto">{g.pendientes.deCoordinacion}</p>}
                  {inv.id === recienGenerada && <p className="nota font-semibold text-texto">{g.pendientes.recienGenerada}</p>}
                </div>
                {/* L57 · Una vencida ya no abre: no hay nada que revocar. */}
                {!inv.vencida && (
                  <Boton variante="secundario" disabled={ocupado !== null} onClick={() => setPorRevocar({ id: inv.id, creada: inv.creada })}>
                    {ocupado === inv.id ? g.pendientes.revocando : g.pendientes.revocar}
                  </Boton>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <Anuncio texto={aviso} />
      <ConfirmarAccion
        abierto={porQuitar !== null}
        titulo={g.confirmar.titulo(porQuitar?.nombre ?? '')}
        detalle={`${g.confirmar.detalleAdmin(porQuitar?.abiertos ?? null)}${conTotales && porQuitar?.abiertos !== 0 ? ` ${g.confirmar.detalleTotales}` : ''}`}
        textoConfirmar={g.confirmar.confirmar}
        textoCancelar={g.confirmar.cancelar}
        textoOcupado={g.confirmar.quitando}
        ocupado={quitando}
        error={falloAlQuitar ? g.docentes.error : null}
        alCancelar={() => {
          setPorQuitar(null)
          setFalloAlQuitar(false)
        }}
        alConfirmar={() => porQuitar && void quitar(porQuitar)}
      />
      <ConfirmarAccion
        abierto={porRevocar !== null}
        titulo={g.pendientes.revocarDialogo.titulo(porRevocar?.creada ?? '')}
        detalle={g.pendientes.revocarDialogo.detalle}
        textoConfirmar={g.pendientes.revocarDialogo.si}
        textoCancelar={g.pendientes.revocarDialogo.no}
        textoOcupado={g.pendientes.revocando}
        ocupado={ocupado !== null}
        error={fallo ? g.pendientes.error : null}
        // Si se revocó, Radix no devuelve el foco al botón que ya no existe: lo lleva el efecto de arriba.
        alCerrarFoco={(e) => { if (dondeEstaba.current) e.preventDefault() }}
        alCancelar={() => {
          setPorRevocar(null)
          setFallo(false)
        }}
        alConfirmar={() => porRevocar && void revocar(porRevocar.id)}
      />
    </section>
  )
}
