'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Boton } from '@/components/sistema/boton'
import { Anuncio } from '@/components/sistema/anuncio'
import { ConfirmarAccion } from '@/components/sistema/confirmar-accion'
import { INVITACIONES_DE_LA_COORDINACION, avisarInvitacionRevocada, publicarPendientes, useIdDelLinkALaVista } from '@/components/institucion/link-a-la-vista'
import { INSTITUCION as T } from '@/lib/textos'

export interface InvitacionPendienteVista {
  id: number
  creada: string
  vence: string
  vencida: boolean
  /** L57 (C681): el link suma como coordinación. */
  coordinacion?: boolean
  /** L62-6: «¿Para quién es?». */
  paraQuien?: string
}

export interface DocenteVista {
  userId: string
  nombre: string
  esCoordinacion: boolean
  /** L63 (ux75-1): cuántos cursos del instituto tiene abiertos. Ausente o null: no se sabe (o no hace falta decirlo). */
  cursosAbiertos?: number | null
}

/**
 * BG2 · Invitaciones sin usar (revocar) y docentes (quitar, con confirmación). Sin movimiento
 * propio: no hay animaciones que atender para `useReducedMotion`; el diálogo es el AlertDialog
 * del sistema. Nunca recibe el token ni el hash de una invitación.
 */
export function GestionDeLaInstitucion({
  invitaciones,
  docentes,
  conTotales,
  minimos,
}: {
  invitaciones: InvitacionPendienteVista[]
  docentes: DocenteVista[]
  /** L56 (C679): la coordinación ve los totales de los cursos con link. */
  conTotales?: boolean
  /** L63 (ux75-3): el umbral de los totales; llega del servidor porque lib/instituciones usa node:crypto. */
  minimos?: { cursos: number; alumnos: number }
}) {
  const router = useRouter()
  const recienGenerada = useIdDelLinkALaVista(INVITACIONES_DE_LA_COORDINACION)
  // L56 (C677) · Las que todavía valen, para que «Generar link» sepa si hay que avisar.
  useEffect(() => {
    publicarPendientes(INVITACIONES_DE_LA_COORDINACION, invitaciones.filter((i) => !i.vencida).map((i) => i.id))
    return () => publicarPendientes(INVITACIONES_DE_LA_COORDINACION, null)
  }, [invitaciones])
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [fallo, setFallo] = useState<'revocar' | 'quitar' | 'coordinacion' | null>(null)
  const [porQuitar, setPorQuitar] = useState<DocenteVista | null>(null)
  // El último nombre: el título no se vacía mientras el diálogo se cierra con su animación.
  // Quien se está por quitar, aun mientras el diálogo se cierra: el texto no cambia a la vista.
  const [ultimo, setUltimo] = useState<DocenteVista | null>(null)
  const tituloDeDocentes = useRef<HTMLHeadingElement>(null)
  /** L28-c (C453): el «Quitar» que abrió el diálogo, y si de verdad se quitó (entonces el botón desaparece). */
  const botonDeQuitar = useRef<HTMLButtonElement | null>(null)
  const seQuito = useRef(false)
  // LS444 · Revocar una invitación no se deshace (el link deja de abrir): se confirma, con la fecha en que se creó.
  const [porRevocar, setPorRevocar] = useState<{ id: number; creada: string } | null>(null)
  const [avisoDeRevocada, setAvisoDeRevocada] = useState<string | null>(null)
  const [avisoDeQuitada, setAvisoDeQuitada] = useState<string | null>(null)
  /** L29 (C454): el «Revocar» que abrió el diálogo, y si la invitación de verdad ya no está. */
  const botonDeRevocar = useRef<HTMLButtonElement | null>(null)
  const tituloDePendientes = useRef<HTMLHeadingElement>(null)
  const seRevoco = useRef(false)

  async function revocar(id: number) {
    setOcupado(`inv-${id}`)
    setFallo(null)
    setAvisoDeRevocada(null)
    setAvisoDeQuitada(null)
    try {
      const res = await fetch(`${INVITACIONES_DE_LA_COORDINACION}/${id}`, { method: 'DELETE' })
      if (res.ok || res.status === 404) avisarInvitacionRevocada(INVITACIONES_DE_LA_COORDINACION, id)
      if (res.status === 404) {
        // Ya no existe (la revocó otra persona o se usó): se recarga la lista.
        seRevoco.current = true
        router.refresh()
        return
      }
      if (!res.ok) throw new Error(String(res.status))
      seRevoco.current = true
      setAvisoDeRevocada(g.pendientes.revocarDialogo.listo)
      router.refresh()
    } catch {
      setFallo('revocar')
    } finally {
      setOcupado(null)
      setPorRevocar(null)
    }
  }

  async function quitar() {
    if (!porQuitar) return
    const docente = porQuitar
    setOcupado(`doc-${docente.userId}`)
    setFallo(null)
    // L46 (C580) · El aviso de lo anterior no puede quedar como si fuera el de esto.
    setAvisoDeRevocada(null)
    setAvisoDeQuitada(null)
    try {
      const res = await fetch(`/api/teacher/institucion/docentes/${encodeURIComponent(docente.userId)}`, { method: 'DELETE' })
      if (res.status === 404 || res.status === 409) {
        // La lista quedó vieja (ya la quitaron, o es coordinación): se muestra el motivo y se recarga.
        setFallo(res.status === 409 ? 'coordinacion' : null)
        if (res.status === 404) {
          seQuito.current = true
          setPorQuitar(null)
        }
        router.refresh()
        return
      }
      if (!res.ok) throw new Error(String(res.status))
      seQuito.current = true
      setPorQuitar(null)
      setAvisoDeQuitada(g.confirmar.listo(docente.nombre))
      router.refresh()
    } catch {
      setFallo('quitar')
    } finally {
      setOcupado(null)
    }
  }

  const g = T.gestion
  return (
    <>
      <section aria-labelledby="gestion-pendientes" className="space-y-3" data-invitaciones-pendientes>
        <h2 id="gestion-pendientes" ref={tituloDePendientes} tabIndex={-1} className="titulo-m text-texto outline-none">{g.pendientes.titulo}</h2>
        {invitaciones.length > 0 && <p className="cuerpo-s text-texto-suave">{g.pendientes.detalle}{invitaciones.some((i) => !i.vencida) && ` ${g.pendientes.revocarAviso}`}</p>}
        {invitaciones.length === 0 ? (
          <p className="cuerpo-s text-texto-suave">{g.pendientes.vacio}</p>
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
                  <Boton variante="secundario" disabled={ocupado !== null} onClick={(e) => {
                    botonDeRevocar.current = e.currentTarget
                    seRevoco.current = false
                    setPorRevocar({ id: inv.id, creada: inv.creada })
                  }}>
                    {ocupado === `inv-${inv.id}` ? g.pendientes.revocando : g.pendientes.revocar}
                  </Boton>
                )}
              </li>
            ))}
          </ul>
        )}
        {fallo === 'revocar' && <p role="alert" className="cuerpo-s text-texto">{g.pendientes.error}</p>}
        {/* L37 (C514): el aviso a la vista; al lector se lo dice `Anuncio`. */}
        {avisoDeRevocada && <p aria-hidden="true" className="cuerpo-s text-texto">{avisoDeRevocada}</p>}
      </section>

      <section aria-labelledby="gestion-docentes" className="space-y-3" data-docentes-de-la-institucion>
        <h2 id="gestion-docentes" ref={tituloDeDocentes} tabIndex={-1} className="titulo-m text-texto outline-none">{g.docentes.titulo}</h2>
        <p className="cuerpo-s text-texto-suave">{g.docentes.detalle}</p>
        <ul role="list" className="divide-y divide-borde overflow-hidden rounded-lg border border-borde bg-superficie-tarjeta">
          {docentes.map((d) => (
            <li key={d.userId} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <span className="cuerpo-s font-semibold text-texto">
                {d.nombre}
                {d.esCoordinacion && <span className="nota ml-2 font-normal text-texto-suave">{g.docentes.coordinacion}</span>}
                {d.cursosAbiertos != null && <span className="nota block font-normal text-texto-suave">{g.docentes.cursosAbiertos(d.cursosAbiertos)}</span>}
              </span>
              {!d.esCoordinacion && (
                <Boton variante="secundario" aria-label={g.docentes.quitarA(d.nombre)} disabled={ocupado !== null} onClick={(e) => {
                  botonDeQuitar.current = e.currentTarget
                  seQuito.current = false
                  setFallo(null)
                  setUltimo(d)
                  setPorQuitar(d)
                }}>
                  {g.docentes.quitar}
                </Boton>
              )}
            </li>
          ))}
        </ul>
        {avisoDeQuitada && <p aria-hidden="true" className="cuerpo-s text-texto [overflow-wrap:anywhere]">{avisoDeQuitada}</p>}
      </section>

      <Anuncio texto={avisoDeQuitada ?? avisoDeRevocada} />
      <ConfirmarAccion
        abierto={porRevocar !== null}
        titulo={g.pendientes.revocarDialogo.titulo(porRevocar?.creada ?? '')}
        detalle={g.pendientes.revocarDialogo.detalle}
        textoConfirmar={g.pendientes.revocarDialogo.si}
        textoCancelar={g.pendientes.revocarDialogo.no}
        textoOcupado={g.pendientes.revocando}
        ocupado={ocupado !== null}
        alCancelar={() => setPorRevocar(null)}
        alConfirmar={() => porRevocar && void revocar(porRevocar.id)}
        // L29 (C454): al cancelar (o si falló) vuelve al botón. L37 (C514): si ya no está, el botón desaparece y va al título.
        alCerrarFoco={(evento) => {
          evento.preventDefault()
          if (seRevoco.current) tituloDePendientes.current?.focus()
          else botonDeRevocar.current?.focus()
        }}
      />

      <ConfirmarAccion
        abierto={porQuitar !== null}
        titulo={g.confirmar.titulo(ultimo?.nombre ?? '')}
        detalle={g.confirmar.detalle(ultimo?.cursosAbiertos ?? null, Boolean(conTotales), minimos ?? null)}
        textoConfirmar={g.confirmar.confirmar}
        textoCancelar={g.confirmar.cancelar}
        textoOcupado={g.confirmar.quitando}
        ocupado={ocupado !== null}
        error={fallo === 'coordinacion' ? g.docentes.noSePuede : fallo === 'quitar' ? g.docentes.error : null}
        alCancelar={() => setPorQuitar(null)}
        alConfirmar={quitar}
        // L28-c (C453): al cancelar vuelve al botón. Solo si de verdad se quitó (o el botón ya no está) va al título de la sección.
        alCerrarFoco={(evento) => {
          evento.preventDefault()
          const boton = botonDeQuitar.current
          if (!seQuito.current && boton?.isConnected) boton.focus()
          else tituloDeDocentes.current?.focus()
        }}
      />
    </>
  )
}
