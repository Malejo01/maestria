'use client'

import { useRef, useState } from 'react'
import { Boton } from '@/components/sistema/boton'
import { ConfirmarAccion } from '@/components/sistema/confirmar-accion'
import { fechaLargaAR } from '@/lib/fecha-ar'
import { pedirJson } from '@/lib/pedir-json'
import { CURSOS_INSTITUTO as T } from '@/lib/textos'

/**
 * BZ2 · «Quitar» a un alumno que comparte con la docente. Dice la verdad: puede volver con el mismo link hasta que se renueve, y ofrece
 * «Quitar y armar un link nuevo». Solo se dibuja en la fila de alguien que comparte (el seguimiento, BZ3: acá todavía no hay filas).
 */
export function QuitarAlumno({
  cursoId,
  materiaId,
  nombre,
  alQuitar,
  alLinkNuevo,
  suave = false,
}: {
  cursoId: number
  materiaId: number
  nombre: string
  alQuitar: (materiaId: number) => void
  /** Si pidió «y armar un link nuevo»: la url completa y cuándo vence (se muestra una sola vez). */
  alLinkNuevo?: (link: { url: string; vence: string }) => void
  /** CG7a: «Quitar» con menos peso que una acción primaria (terciario con el color de «flojo»), para las filas del seguimiento. */
  suave?: boolean
}) {
  const [abierto, setAbierto] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const botonQueAbrio = useRef<HTMLButtonElement | null>(null)
  const seQuito = useRef(false)

  async function quitar(conLinkNuevo: boolean) {
    setOcupado(true)
    setError(null)
    // Primero el link nuevo y después quitar: si el link no se puede armar, no se quita a nadie y el link viejo sigue (quitar sin cortar el
    // link dejaría volver a quien se quitó). Si ya se renovó, el link nuevo se entrega aunque quitar falle: el viejo ya no sirve.
    if (conLinkNuevo) {
      const nuevo = await pedirJson<{ token: string; slug: string; venceEl: string }>(`/api/teacher/institucion/cursos/${cursoId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accion: 'renovar_link' }),
      })
      if ('error' in nuevo) {
        setOcupado(false)
        return setError(T.docente.link.error)
      }
      alLinkNuevo?.({ url: `${window.location.origin}/i/${nuevo.data.slug}/c/${nuevo.data.token}`, vence: fechaLargaAR(nuevo.data.venceEl) })
    }
    const res = await pedirJson<{ ok: true }>(`/api/teacher/institucion/cursos/${cursoId}/alumnos/${materiaId}`, { method: 'DELETE' })
    setOcupado(false)
    if ('error' in res) return setError(T.docente.quitar.error)
    seQuito.current = true
    setAbierto(false)
    alQuitar(materiaId)
  }

  return (
    <>
      <Boton variante={suave ? 'terciario' : 'secundario'} className={suave ? 'text-flojo hover:text-flojo' : undefined} aria-label={T.docente.quitar.boton(nombre)} onClick={(e) => {
        botonQueAbrio.current = e.currentTarget
        seQuito.current = false
        setAbierto(true)
      }}>
        {T.docente.quitar.corto}
      </Boton>
      {error && !abierto && <p role="alert" className="nota text-flojo">{error}</p>}
      <ConfirmarAccion
        abierto={abierto}
        titulo={T.docente.quitar.titulo(nombre)}
        detalle={T.docente.quitar.detalle}
        textoConfirmar={T.docente.quitar.soloQuitar}
        textoCancelar={T.docente.quitar.cancelar}
        ocupado={ocupado}
        error={error}
        alConfirmar={() => void quitar(false)}
        alCancelar={() => {
          setAbierto(false)
          setError(null)
        }}
        // L28-c (C453): al cancelar, el foco vuelve al botón. Si se quitó, no se toca: la fila se va y lo maneja quien la usa.
        alCerrarFoco={(evento) => {
          if (seQuito.current) return
          evento.preventDefault()
          botonQueAbrio.current?.focus()
        }}
        // BZ5 (P2-3): «Quitar y armar un link nuevo» es la principal, «Solo quitar» un secundario neutro y «Cancelar» el terciario.
        confirmarComo="secundario"
        cancelarComo="terciario"
        accionPrincipal={
          <Boton variante="principal" disabled={ocupado} onClick={() => void quitar(true)}>
            {T.docente.quitar.nuevoLink}
          </Boton>
        }
      />
    </>
  )
}
