'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Boton } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { INSTITUCION as T } from '@/lib/textos'

export interface InvitacionPendienteVista {
  id: number
  creada: string
  vence: string
  vencida: boolean
}

export interface DocenteVista {
  userId: string
  nombre: string
  esCoordinacion: boolean
}

/**
 * BG2 · Invitaciones sin usar (revocar) y docentes (quitar, con confirmación). Sin movimiento
 * propio: no hay animaciones que atender para `useReducedMotion`; el diálogo es el AlertDialog
 * del sistema. Nunca recibe el token ni el hash de una invitación.
 */
export function GestionDeLaInstitucion({ invitaciones, docentes }: { invitaciones: InvitacionPendienteVista[]; docentes: DocenteVista[] }) {
  const router = useRouter()
  const [ocupado, setOcupado] = useState<string | null>(null)
  const [fallo, setFallo] = useState<'revocar' | 'quitar' | null>(null)
  const [porQuitar, setPorQuitar] = useState<DocenteVista | null>(null)

  async function revocar(id: number) {
    setOcupado(`inv-${id}`)
    setFallo(null)
    try {
      const res = await fetch(`/api/teacher/institucion/invitaciones/${id}`, { method: 'DELETE' })
      if (!res.ok) throw new Error(String(res.status))
      router.refresh()
    } catch {
      setFallo('revocar')
    } finally {
      setOcupado(null)
    }
  }

  async function quitar() {
    if (!porQuitar) return
    const docente = porQuitar
    setOcupado(`doc-${docente.userId}`)
    setFallo(null)
    try {
      const res = await fetch(`/api/teacher/institucion/docentes/${encodeURIComponent(docente.userId)}`, { method: 'DELETE' })
      if (!res.ok) throw new Error(String(res.status))
      setPorQuitar(null)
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
        <h2 id="gestion-pendientes" className="titulo-m text-texto">{g.pendientes.titulo}</h2>
        <p className="cuerpo-s text-texto-suave">{g.pendientes.detalle}</p>
        {invitaciones.length === 0 ? (
          <p className="cuerpo-s text-texto-suave">{g.pendientes.vacio}</p>
        ) : (
          <ul className="divide-y divide-borde overflow-hidden rounded-lg border border-borde bg-superficie-tarjeta">
            {invitaciones.map((inv) => (
              <li key={inv.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3" data-invitacion={inv.id}>
                <div className="space-y-0.5">
                  <p className="cuerpo-s font-semibold text-texto">{inv.vencida ? g.pendientes.vencida : g.pendientes.vigente}</p>
                  <p className="nota text-texto-suave">{g.pendientes.creada(inv.creada)}, {g.pendientes.vence(inv.vence)}.</p>
                </div>
                <Boton variante="secundario" disabled={ocupado !== null} onClick={() => revocar(inv.id)}>
                  {ocupado === `inv-${inv.id}` ? g.pendientes.revocando : g.pendientes.revocar}
                </Boton>
              </li>
            ))}
          </ul>
        )}
        {fallo === 'revocar' && <p role="alert" className="cuerpo-s text-texto">{g.pendientes.error}</p>}
      </section>

      <section aria-labelledby="gestion-docentes" className="space-y-3" data-docentes-de-la-institucion>
        <h2 id="gestion-docentes" className="titulo-m text-texto">{g.docentes.titulo}</h2>
        <p className="cuerpo-s text-texto-suave">{g.docentes.detalle}</p>
        <ul className="divide-y divide-borde overflow-hidden rounded-lg border border-borde bg-superficie-tarjeta">
          {docentes.map((d) => (
            <li key={d.userId} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <span className="cuerpo-s font-semibold text-texto">
                {d.nombre}
                {d.esCoordinacion && <span className="nota ml-2 font-normal text-texto-suave">{g.docentes.coordinacion}</span>}
              </span>
              {!d.esCoordinacion && (
                <Boton variante="secundario" aria-label={g.docentes.quitarA(d.nombre)} disabled={ocupado !== null} onClick={() => { setFallo(null); setPorQuitar(d) }}>
                  {g.docentes.quitar}
                </Boton>
              )}
            </li>
          ))}
        </ul>
      </section>

      <AlertDialog open={porQuitar !== null} onOpenChange={(abierto) => !abierto && ocupado === null && setPorQuitar(null)}>
        <AlertDialogContent className="rounded-lg border-borde">
          <AlertDialogHeader>
            <AlertDialogTitle className="titulo-m text-texto">{porQuitar ? g.confirmar.titulo(porQuitar.nombre) : ''}</AlertDialogTitle>
            <AlertDialogDescription className="cuerpo-s text-texto-suave">{g.confirmar.detalle}</AlertDialogDescription>
          </AlertDialogHeader>
          {fallo === 'quitar' && <p role="alert" className="nota text-flojo">{g.docentes.error}</p>}
          <AlertDialogFooter>
            <Boton variante="secundario" disabled={ocupado !== null} onClick={() => setPorQuitar(null)}>{g.confirmar.cancelar}</Boton>
            <Boton disabled={ocupado !== null} onClick={quitar}>
              {ocupado !== null && <Cargando />}
              {ocupado !== null ? g.confirmar.quitando : g.confirmar.confirmar}
            </Boton>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
