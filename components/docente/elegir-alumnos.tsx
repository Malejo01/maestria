'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { Cargando } from '@/components/sistema/cargando'
import { Boton } from '@/components/sistema/boton'
import { MANDAR_A_ALUMNOS as T, vocabularioDe } from '@/lib/textos'
import {
  alternarVisibles,
  contarElegidos,
  destinatariosDe,
  filtrarElegibles,
  nombresDe,
  resumenDeElegidos,
  todosLosVisiblesElegidos,
  type AlumnoElegible,
  type Destinatario,
} from '@/lib/elegir-alumnos'

/** Lo que el diálogo necesita saber del selector. */
export interface QuienRecibe {
  /** «Todo el grupo»: el pedido va sin destinatarios. */
  todoElGrupo: boolean
  destinatarios: Destinatario[]
  /** Cuántos elegidos hay (0 con «Todo el grupo»). */
  elegidos: number
  /** Los nombres de los elegidos, en el orden de la lista. */
  nombres?: string[]
  /** Mientras se lee la lista de alumnos: no se puede mandar todavía. */
  cargando?: boolean
  /** AS8: el grupo no tiene miembros ni invitaciones: no hay a quién elegir y el selector no se dibuja. */
  vacio?: boolean
}

const CAMPO =
  'h-12 w-full rounded-md border border-borde-fuerte bg-superficie-tarjeta px-3 text-[15px] text-texto placeholder:text-texto-suave placeholder:opacity-70'
const OPCION =
  'cuerpo-s flex min-h-11 cursor-pointer items-center gap-3 rounded-md border border-borde bg-superficie-tarjeta px-3 py-2 text-texto has-[:checked]:border-texto has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2'

/**
 * AS2 · «A quién» en «Mandar la tarea»: todo el grupo (por defecto) o algunos
 * alumnos. Sin la migración 052 no dibuja nada y el diálogo manda como siempre.
 * El llamador lo monta con `key={grupoId}`: al cambiar de grupo arranca de cero.
 */
export function ElegirAlumnos({
  grupoId,
  onCambio,
  modalidad = null,
}: {
  grupoId: number
  onCambio: (quien: QuienRecibe) => void
  /** BM2b: la modalidad de la docente. `particular`: «Todos mis alumnos» (y con uno solo, no hay «A quién»); `curso`: «Todo el curso (N)». */
  modalidad?: 'particular' | 'curso' | null
}) {
  const id = useId()
  const [leida, setLeida] = useState<'cargando' | 'error' | 'no' | 'ok'>('cargando')
  const [permitido, setPermitido] = useState(true)
  const [alumnos, setAlumnos] = useState<AlumnoElegible[]>([])
  const [modo, setModo] = useState<'grupo' | 'alumnos'>('grupo')
  const [elegidos, setElegidos] = useState<Set<string>>(new Set())
  const [texto, setTexto] = useState('')

  const aviso = useRef(onCambio)
  useEffect(() => {
    aviso.current = onCambio
  })

  useEffect(() => {
    let vigente = true
    fetch(`/api/teacher/classrooms/${grupoId}/destinatarios`)
      .then(async (res) => {
        const datos = await res.json().catch(() => null)
        if (!res.ok || !datos) throw new Error(`HTTP ${res.status}`)
        return datos as { disponible: boolean; permitido: boolean; alumnos: AlumnoElegible[] }
      })
      .then((datos) => {
        if (!vigente) return
        setPermitido(datos.permitido)
        setAlumnos(datos.alumnos ?? [])
        setLeida(datos.disponible ? 'ok' : 'no')
      })
      .catch(() => {
        if (vigente) setLeida('error')
      })
    return () => {
      vigente = false
    }
  }, [grupoId])

  const cantidad = contarElegidos(alumnos, elegidos)
  const todo = modo === 'grupo'

  useEffect(() => {
    aviso.current({
      todoElGrupo: todo,
      destinatarios: todo ? [] : destinatariosDe(alumnos, elegidos),
      elegidos: todo ? 0 : cantidad,
      nombres: todo ? [] : nombresDe(alumnos, elegidos),
      cargando: leida === 'cargando',
      vacio: leida === 'ok' && alumnos.length === 0,
    })
  }, [todo, alumnos, elegidos, cantidad, leida])

  const visibles = useMemo(() => filtrarElegibles(alumnos, texto), [alumnos, texto])

  // LS17 · El diálogo arranca con «Preparando…» y el foco inicial cae en el primer botón que hay
  // («Exportar a Moodle»). Cuando aparecen los radios, el foco va al marcado, salvo que la persona ya
  // haya puesto el foco en un campo o en un botón de otra parte.
  const radioDelGrupo = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (leida !== 'ok') return
    const radio = radioDelGrupo.current
    if (!radio) return
    const activo = document.activeElement
    const sinDestino = !activo || activo === document.body || activo.getAttribute('role') === 'dialog' || activo.getAttribute('aria-haspopup') === 'menu'
    if (sinDestino) radio.focus()
  }, [leida])

  if (leida === 'no') return null
  // AS8: sin nadie en el grupo, «A quién» no tiene sentido: el diálogo explica que se entra por el link.
  if (leida === 'ok' && alumnos.length === 0) return null
  // BM2b: la docente particular con UN solo alumno: no hay a quién elegir (el aviso de arriba ya fue «todo el grupo»).
  if (leida === 'ok' && modalidad === 'particular' && alumnos.length === 1) return null

  if (leida === 'cargando') {
    return (
      <p className="cuerpo-s flex items-center gap-2 text-texto-suave" role="status">
        <Cargando />
        {T.lista.cargando}
      </p>
    )
  }

  function alternar(clave: string) {
    setElegidos((actuales) => {
      const siguiente = new Set(actuales)
      if (siguiente.has(clave)) siguiente.delete(clave)
      else siguiente.add(clave)
      return siguiente
    })
  }

  const todosVisibles = todosLosVisiblesElegidos(visibles, elegidos)
  const { vistos, restantes } = resumenDeElegidos(alumnos.filter((alumno) => elegidos.has(alumno.clave)))

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="nota mb-2 block font-semibold text-texto-suave">{T.quien.leyenda}</legend>

      <div className="flex flex-wrap gap-2">
        <label htmlFor={`${id}-quien-grupo`} className={OPCION}>
          <input
            id={`${id}-quien-grupo`}
            ref={radioDelGrupo}
            type="radio"
            name={`${id}-quien`}
            checked={todo}
            onChange={() => setModo('grupo')}
            className="size-5 shrink-0 accent-accion"
          />
          {modalidad === 'particular' ? T.quien.todosMisAlumnos : modalidad === 'curso' ? vocabularioDe('curso')(T.quien.todoElGrupoConN(alumnos.length)) : T.quien.todoElGrupo}
        </label>
        <label htmlFor={`${id}-quien-alumnos`} className={`${OPCION} ${leida === 'ok' && permitido ? '' : 'opacity-70'}`}>
          <input
            id={`${id}-quien-alumnos`}
            type="radio"
            name={`${id}-quien`}
            checked={!todo}
            disabled={leida !== 'ok' || !permitido}
            onChange={() => setModo('alumnos')}
            className="size-5 shrink-0 accent-accion"
          />
          {T.quien.elegirAlumnos}
        </label>
      </div>

      {leida === 'error' && (
        <p className="nota text-flojo" role="alert">
          {T.lista.noSeLeyo}
        </p>
      )}
      {leida === 'ok' && !permitido && <p className="nota text-texto-suave">{T.quien.soloParticular}</p>}

      {!todo && leida === 'ok' && (
        <div className="flex flex-col gap-3">
          {(
            <>
              <div>
                <label htmlFor={`${id}-buscar`} className="nota mb-2 block font-semibold text-texto-suave">
                  {T.lista.buscar}
                </label>
                <input
                  id={`${id}-buscar`}
                  type="search"
                  value={texto}
                  onChange={(evento) => setTexto(evento.target.value)}
                  autoComplete="off"
                  enterKeyHint="search"
                  aria-describedby={`${id}-buscar-ayuda`}
                  className={CAMPO}
                />
                <p id={`${id}-buscar-ayuda`} className="nota mt-1 text-texto-suave">
                  {T.lista.buscarAyuda}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="cuerpo-s font-semibold text-texto" aria-live="polite" data-contador-de-elegidos>
                  {T.lista.elegidos(cantidad)}
                </p>
                {visibles.length > 0 && (
                  <Boton variante="secundario" onClick={() => setElegidos(alternarVisibles(elegidos, visibles, !todosVisibles))}>
                    {todosVisibles ? T.lista.desmarcarTodos : T.lista.marcarTodos}
                  </Boton>
                )}
              </div>

              {cantidad > 0 && (
                <div className="flex flex-wrap items-center gap-2" data-elegidos-arriba>
                  <span className="nota font-semibold text-texto-suave">{T.lista.elegidosArriba}</span>
                  {vistos.map((alumno) => (
                    <span
                      key={alumno.clave}
                      className="nota inline-flex min-h-11 items-center gap-1 rounded-md border border-borde bg-superficie-suave pl-3 text-texto"
                    >
                      {alumno.nombre}
                      <button
                        type="button"
                        aria-label={T.lista.sacarA(alumno.nombre)}
                        onClick={() => alternar(alumno.clave)}
                        className="inline-flex size-11 items-center justify-center rounded-md text-texto hover:text-texto"
                      >
                        <X aria-hidden="true" className="size-4" strokeWidth={TRAZO_ICONO} />
                      </button>
                    </span>
                  ))}
                  {restantes > 0 && <span className="nota text-texto-suave">{T.lista.yMas(restantes)}</span>}
                </div>
              )}

              {/* AS8: altura mínima según cuántos hay, para que el diálogo no salte de alto al buscar. */}
              <div className={alumnos.length <= 2 ? 'min-h-24' : alumnos.length <= 4 ? 'min-h-44' : 'min-h-64'}>
              {visibles.length === 0 ? (
                <p className="cuerpo-s text-texto-suave">{T.lista.sinCoincidencias(texto.trim())}</p>
              ) : (
                <ul className="flex max-h-64 flex-col gap-2 overflow-y-auto p-1">
                  {visibles.map((alumno) => (
                    <li key={alumno.clave}>
                      <label className={OPCION}>
                        <input
                          type="checkbox"
                          checked={elegidos.has(alumno.clave)}
                          onChange={() => alternar(alumno.clave)}
                          aria-label={T.lista.alumnoAria(alumno.nombre)}
                          className="size-5 shrink-0 accent-accion"
                        />
                        <span className="min-w-0">
                          <span className="block break-words">{alumno.nombre}</span>
                          {alumno.pendiente && <span className="nota block text-texto-suave">{T.lista.invitado}</span>}
                        </span>
                      </label>
                    </li>
                  ))}
                </ul>
              )}
              </div>
            </>
          )}
        </div>
      )}
    </fieldset>
  )
}
