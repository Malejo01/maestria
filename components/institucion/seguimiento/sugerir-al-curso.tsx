'use client'

import { createContext, useContext, useEffect, useId, useRef, useState } from 'react'
import { ChevronDown } from 'lucide-react'
import { ArmarConTemas } from '@/components/institucion/seguimiento/armar-con-temas'
import { Boton } from '@/components/sistema/boton'
import { MAX_TEMAS_SUGERIDOS, type SugerenciaDelCurso, type SugerenciaVencida, type UnidadParaSugerir } from '@/lib/cursos-institucion'
import { fechaLargaAR } from '@/lib/fecha-ar'
import { pedirJson } from '@/lib/pedir-json'
import { SEGUIMIENTO_CURSO } from '@/lib/textos'

const T = SEGUIMIENTO_CURSO.sugerir

/** CK7b (P2-2b): `false` cuando «Temas para reforzar» ya no se muestra (se quitó a una alumna): lo precargado desde ahí deja de valer. No lleva datos. */
export const ReforzarVisible = createContext(true)

/**
 * CI3 · «Sugerir temas para practicar»: la docente elige hasta 3 temas del programa de su curso y el curso los ve en su materia.
 * Va de la docente al curso: acá no entra ni sale ningún dato de alumnos. Los ids viajan; los nombres los pone el servidor.
 *
 * Con una sugerencia vigente muestra «Sugeriste: X · Y (hasta el …)» con «Cambiar» y «Quitar»; sin ella, las casillas por unidad
 * (precargadas con «Temas para reforzar» si los hay). El contador es `role="status"`.
 */
export function SugerirAlCurso({
  cursoId,
  unidades,
  sugerencia,
  idsActuales,
  precargados,
  vencida = null,
  vencidaSinTemas = false,
  armar,
}: {
  cursoId: number
  unidades: readonly UnidadParaSugerir[]
  sugerencia: SugerenciaDelCurso | null
  /** Los ids de la sugerencia que siguen en el temario (lo que se marca al «Cambiar»). */
  idsActuales: readonly string[]
  /** Los ids de «Temas para reforzar» (solo se usan sin sugerencia vigente). */
  precargados: readonly string[]
  /** CO2 · La última sugerencia que venció (sin vigente): se ofrece «Sugerir de nuevo» con sus ids. Es lo que la docente guardó. */
  vencida?: SugerenciaVencida | null
  /** CO6b · La anterior venció y ninguno de sus temas sigue en el programa: queda una línea fija bajo el título. */
  vencidaSinTemas?: boolean
  /** L13.2 (C344) · El nombre del curso, solo con el puente a Armar disponible: la sugerencia vigente ofrece armar con sus temas. */
  armar?: { curso: string }
}) {
  const base = useId()
  const [actual, setActual] = useState(sugerencia)
  const [guardados, setGuardados] = useState<readonly string[]>(idsActuales)
  const [editando, setEditando] = useState(sugerencia === null)
  const [elegidos, setElegidos] = useState<ReadonlySet<string>>(new Set(sugerencia ? idsActuales : precargados.slice(0, MAX_TEMAS_SUGERIDOS)))
  const [vinoPrecargado, setVinoPrecargado] = useState(sugerencia === null && precargados.length > 0)
  // CM6c: plegado salvo con una sugerencia vigente o algo precargado; lo elegido vive en el estado, así que plegar no pierde nada.
  // CO2: con una vencida (y sin vigente) también abre: la docente ve qué había sugerido.
  const [desplegado, setDesplegado] = useState(sugerencia !== null || precargados.length > 0 || (vencida !== null && sugerencia === null))
  const [verVencida, setVerVencida] = useState(vencida !== null && sugerencia === null)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [aviso, setAviso] = useState('')
  /** Los ids recién quitados: mientras existan se ofrece «Deshacer». Se van al tocar una casilla, al sugerir o al cambiar. */
  const [quitados, setQuitados] = useState<readonly string[] | null>(null)
  const pedirFoco = useRef<'deshacer' | 'cambiar' | 'quitar' | 'denuevo' | 'formulario' | null>(null)
  const formulario = useRef<HTMLDivElement>(null)
  const encabezado = useRef<HTMLHeadingElement>(null)
  const botonDeshacer = useRef<HTMLButtonElement>(null)
  const botonCambiar = useRef<HTMLButtonElement>(null)
  const botonQuitar = useRef<HTMLButtonElement>(null)
  const botonDeNuevo = useRef<HTMLButtonElement>(null)

  const reforzarVisible = useContext(ReforzarVisible)
  // Si la sección de la que vino la preselección se esconde, se desmarca lo que no tocó la docente (tocar una casilla apaga `vinoPrecargado`).
  if (!reforzarVisible && vinoPrecargado) {
    setVinoPrecargado(false)
    setElegidos(new Set())
  }

  const hayTemas = unidades.some((u) => u.temas.length > 0)
  const lleno = elegidos.size >= MAX_TEMAS_SUGERIDOS

  function alternar(id: string) {
    setVinoPrecargado(false)
    setQuitados(null)
    setElegidos((previos) => {
      const sig = new Set(previos)
      if (!sig.delete(id) && sig.size < MAX_TEMAS_SUGERIDOS) sig.add(id)
      return sig
    })
  }

  async function sugerir(deLaVencida?: readonly string[]) {
    const ids = deLaVencida ? [...deLaVencida] : [...elegidos]
    if (ids.length === 0 || ocupado) return
    setOcupado(true)
    setError(null)
    setAviso('')
    setQuitados(null)
    const res = await pedirJson<{ sugerencia: SugerenciaDelCurso }>(`/api/teacher/institucion/cursos/${cursoId}/sugerencia`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ temas: ids }),
    })
    setOcupado(false)
    if ('error' in res) {
      // CM6c: si se plegó mientras guardaba, el error no queda escondido.
      if (deLaVencida) pedirFoco.current = 'denuevo'
      setDesplegado(true)
      return setError(T.error)
    }
    setActual(res.data.sugerencia)
    setGuardados(ids)
    setElegidos(new Set(ids))
    setVerVencida(false)
    setEditando(false)
    setVinoPrecargado(false)
    setAviso(T.guardada)
    pedirFoco.current = 'cambiar'
    setDesplegado(true)
  }

  async function quitar() {
    if (ocupado) return
    setOcupado(true)
    setError(null)
    setAviso('')
    const res = await pedirJson<{ ok: true }>(`/api/teacher/institucion/cursos/${cursoId}/sugerencia`, { method: 'DELETE' })
    setOcupado(false)
    if ('error' in res) {
      pedirFoco.current = 'quitar'
      setDesplegado(true)
      return setError(T.errorAlQuitar)
    }
    setQuitados(guardados)
    setVerVencida(false)
    setActual(null)
    setGuardados([])
    setElegidos(new Set())
    setEditando(true)
    setAviso(T.quitada)
    pedirFoco.current = 'deshacer'
    setDesplegado(true)
  }

  /** CJ4 · Vuelve a poner lo recién quitado: el mismo PUT, así que cuenta 7 días desde ahora. */
  async function deshacer() {
    if (!quitados || ocupado) return
    setOcupado(true)
    setError(null)
    const ids = [...quitados]
    const res = await pedirJson<{ sugerencia: SugerenciaDelCurso }>(`/api/teacher/institucion/cursos/${cursoId}/sugerencia`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ temas: ids }),
    })
    setOcupado(false)
    if ('error' in res) {
      pedirFoco.current = 'deshacer'
      setDesplegado(true)
      return setError(T.errorAlDeshacer)
    }
    setActual(res.data.sugerencia)
    setGuardados(ids)
    setElegidos(new Set(ids))
    setQuitados(null)
    setEditando(false)
    setVinoPrecargado(false)
    setAviso(T.deshecha)
    pedirFoco.current = 'cambiar'
    setDesplegado(true)
  }

  useEffect(() => {
    const que = pedirFoco.current
    pedirFoco.current = null
    if (que === 'deshacer') botonDeshacer.current?.focus()
    else if (que === 'cambiar') botonCambiar.current?.focus()
    else if (que === 'quitar') botonQuitar.current?.focus()
    else if (que === 'denuevo') botonDeNuevo.current?.focus()
    else if (que === 'formulario') (formulario.current?.querySelector<HTMLInputElement>('input[type="checkbox"]') ?? encabezado.current)?.focus()
  })

  function cambiar() {
    setElegidos(new Set(guardados))
    setError(null)
    setAviso('')
    pedirFoco.current = 'formulario'
    setEditando(true)
  }

  return (
    <section id="sugerir" aria-labelledby={`${base}-titulo`} className="scroll-mt-24 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-sugerir-al-curso={cursoId}>
      <details open={desplegado} onToggle={(e) => setDesplegado(e.currentTarget.open)} className="group space-y-3">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco [&::-webkit-details-marker]:hidden">
        <h3 ref={encabezado} tabIndex={-1} id={`${base}-titulo`} className="cuerpo-l font-bold text-texto">{T.titulo}</h3>
        <ChevronDown aria-hidden="true" className="size-4 shrink-0 motion-safe:transition-transform group-open:rotate-180" />
      </summary>

      {/* CJ7a · El estado, «Deshacer» y su nota van justo bajo el título, no debajo del formulario que se reabre; `scroll-mb-24` deja el foco sobre la barra inferior. */}
      <div className="scroll-mb-24 space-y-1 [&:not([data-deshacer])]:contents" data-deshacer={quitados && quitados.length > 0 ? '' : undefined}>
        <p role="status" className="cuerpo-s text-texto empty:sr-only" data-aviso>{aviso}</p>
        {quitados && quitados.length > 0 && (
          <>
            <Boton ref={botonDeshacer} variante="secundario" disabled={ocupado} aria-describedby={`${base}-deshacer-nota`} className="scroll-mb-24" onClick={() => void deshacer()}>{T.deshacer}</Boton>
            <p id={`${base}-deshacer-nota`} className="nota text-texto-suave">{T.deshacerNota}</p>
          </>
        )}
      </div>

      {vencidaSinTemas && !actual && !vencida && (
        <p className="cuerpo-s text-texto-suave" data-vencida-sin-temas>{T.vencioSinTemas}</p>
      )}

      {actual && !editando ? (
        <div className="space-y-2" data-sugerencia-vigente>
          <p className="cuerpo-s font-semibold text-texto">{T.sugeriste(actual.temas, fechaLargaAR(actual.hasta))}</p>
          <div className="flex flex-wrap gap-2">
            <Boton ref={botonCambiar} variante="secundario" disabled={ocupado} onClick={cambiar}>{T.cambiar}</Boton>
            <Boton ref={botonQuitar} variante="terciario" disabled={ocupado} onClick={() => void quitar()}>{T.quitar}</Boton>
          </div>
          {armar && (
            <div className="space-y-1">
              <ArmarConTemas sugeridos cursoId={cursoId} curso={armar.curso} temas={actual.temas} idNota={`${base}-armar-nota`} />
              <p id={`${base}-armar-nota`} className="nota text-texto-suave">{SEGUIMIENTO_CURSO.armar.notaSugerencia}</p>
            </div>
          )}
        </div>
      ) : verVencida && vencida ? (
        <div className="space-y-2" data-sugerencia-vencida>
          <p className="cuerpo-s font-semibold text-texto">{T.vencio(vencida.temas, fechaLargaAR(vencida.vencioEl))}</p>
          <div className="flex flex-wrap gap-2">
            <Boton ref={botonDeNuevo} variante="secundario" disabled={ocupado} onClick={() => void sugerir(vencida.ids)}>{ocupado ? T.guardando : T.sugerirDeNuevo}</Boton>
            <Boton variante="terciario" disabled={ocupado} className="min-h-11 underline underline-offset-4" onClick={() => {
              pedirFoco.current = 'formulario'
              setVerVencida(false)
            }}>{T.elegirOtros}</Boton>
          </div>
        </div>
      ) : !hayTemas ? (
        <p className="cuerpo-s text-texto-suave">{T.sinTemas}</p>
      ) : (
        <div ref={formulario} className="space-y-3">
          <p className="cuerpo-s text-texto-suave">{T.detalle}</p>
          {vinoPrecargado && <p className="nota text-texto-suave" data-precargado>{T.precargado}</p>}
          <div role="group" aria-label={T.gruposEtiqueta} className="space-y-3">
            {unidades.map((u, i) =>
              u.temas.length === 0 ? null : (
                <fieldset key={`${i}-${u.nombre}`} className="space-y-1">
                  <legend className="cuerpo-s font-semibold text-texto">{u.nombre || `Unidad ${i + 1}`}</legend>
                  {u.temas.map((t) => {
                    const marcado = elegidos.has(t.id)
                    return (
                      <label key={t.id} className="flex min-h-11 cursor-pointer items-center gap-3">
                        <input
                          type="checkbox"
                          className="size-6 shrink-0 accent-[var(--accion)]"
                          checked={marcado}
                          disabled={ocupado || (lleno && !marcado)}
                          onChange={() => alternar(t.id)}
                        />
                        <span className="cuerpo-s text-texto">{t.nombre}</span>
                      </label>
                    )
                  })}
                </fieldset>
              ),
            )}
          </div>
          <p role="status" className="nota text-texto-suave" data-contador>{T.contador(elegidos.size, MAX_TEMAS_SUGERIDOS)}</p>
          <div className="flex flex-wrap gap-2">
            <Boton variante="principal" disabled={ocupado || elegidos.size === 0} onClick={() => void sugerir()}>
              {ocupado ? T.guardando : T.sugerir}
            </Boton>
            {actual && (
              <Boton variante="terciario" disabled={ocupado} onClick={() => {
              pedirFoco.current = 'cambiar'
              setEditando(false)
            }}>{T.cancelar}</Boton>
            )}
          </div>
        </div>
      )}

      <p className="nota text-texto-suave">{T.privacidad}</p>
      </details>
      {/* CM6c: fuera del `<details>`: plegado no lo esconde ni lo calla. */}
      {error && <p role="alert" className="cuerpo-s mt-3 text-flojo" data-error>{error}</p>}
    </section>
  )
}
