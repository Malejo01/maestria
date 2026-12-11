'use client'

import { useEffect, useRef, useState } from 'react'
import { Boton } from '@/components/sistema/boton'
import { TildeElegido } from '@/components/sistema/tilde-elegido'
import { pedirJson } from '@/lib/pedir-json'
import { COMPARTIR_PROGRESO as T } from '@/lib/textos'

/**
 * BR3 · «Compartir con tu profe: sí / no» en la materia que vino de un programa compartido. Cambia en cualquier
 * momento; «No» retira el consentimiento en el momento. Dice exactamente qué se comparte. En una materia que no
 * viene de un programa (o sin la migración 071) no se dibuja nada. El aviso va en una región viva siempre montada.
 *
 * BR8 · Quien ya contestó (sí o no, alguna vez) ve una línea con su estado y «Cambiar», que abre el control completo
 * (con lo que se comparte, palabra por palabra). Quien nunca contestó lo ve completo. Al cambiar, vuelve a la línea.
 */
export function CompartirConProfe({ materiaId }: { materiaId: number }) {
  const url = `/api/autodidacta/${materiaId}/compartir`
  const [estado, setEstado] = useState<{ compartir: boolean; sinPrograma: boolean; respondio: boolean } | null>(null)
  const [abierto, setAbierto] = useState(false)
  // El botón «Cambiar» desaparece al abrir (y el control completo al cambiar): el foco pasa al título o al aviso, no se pierde.
  const titulo = useRef<HTMLHeadingElement>(null)
  const avisoRef = useRef<HTMLParagraphElement>(null)
  const [cambios, setCambios] = useState(0)
  // «Dejarlo así» y elegir la opción que ya tenía cierran sin cambiar nada: el foco vuelve a «Cambiar».
  const botonCambiar = useRef<HTMLButtonElement>(null)
  const [vueltas, setVueltas] = useState(0)
  const [guardando, setGuardando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let vigente = true
    void pedirJson<{ deProgramaCompartido: boolean; compartir: boolean; respondio?: boolean }>(url).then((res) => {
      if (vigente && !('error' in res)) {
        // Si el programa se borró pero la materia seguía compartiendo, igual se dibuja, solo para poder dejar de compartir.
        if (res.data.deProgramaCompartido || res.data.compartir) setEstado({ compartir: res.data.compartir, sinPrograma: !res.data.deProgramaCompartido, respondio: res.data.respondio === true })
      }
    })
    return () => {
      vigente = false
    }
  }, [url])

  useEffect(() => {
    if (abierto) titulo.current?.focus()
  }, [abierto])
  useEffect(() => {
    if (cambios > 0) avisoRef.current?.focus()
  }, [cambios])
  useEffect(() => {
    if (vueltas > 0) botonCambiar.current?.focus()
  }, [vueltas])

  function dejarloAsi() {
    setError(false)
    setAbierto(false)
    setVueltas((n) => n + 1)
  }

  async function cambiar(compartir: boolean) {
    if (estado?.compartir === compartir) {
      // Elegir lo que ya tenía no cambia nada: si el control estaba abierto sobre la línea, se cierra.
      if (abierto && estado.respondio) dejarloAsi()
      return
    }
    setGuardando(true)
    setError(false)
    setAviso(null)
    const res = await pedirJson<{ compartir: boolean }>(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ compartir }) })
    setGuardando(false)
    if ('error' in res) {
      setError(true)
      return
    }
    // Sin programa y ya sin compartir, no queda nada que elegir: la tarjeta se va y el aviso queda.
    setEstado(estado?.sinPrograma && !res.data.compartir ? null : { compartir: res.data.compartir, sinPrograma: estado?.sinPrograma ?? false, respondio: true })
    setAbierto(false)
    setCambios((n) => n + 1)
    setAviso(res.data.compartir ? T.avisoSi : T.avisoNo)
  }

  return (
    <div data-compartir-con-profe>
      {estado && estado.respondio && !abierto && (
        <section aria-label={T.titulo} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-borde bg-superficie-tarjeta p-4" data-compartir-en-una-linea>
          <p className="cuerpo-s text-texto">{estado.compartir ? T.lineaSi : T.lineaNo}</p>
          <Boton ref={botonCambiar} variante="secundario" aria-expanded={false} onClick={() => setAbierto(true)}>
            {T.cambiar}
          </Boton>
        </section>
      )}
      {estado && (!estado.respondio || abierto) && (
        <section aria-labelledby={`compartir-${materiaId}`} className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
          <h2 ref={titulo} tabIndex={-1} id={`compartir-${materiaId}`} className="titulo-m text-texto">
            {T.titulo}
          </h2>
          <p className="cuerpo-s text-texto">{estado.compartir ? T.estaCompartiendo : T.noEstaCompartiendo}</p>
          {estado.sinPrograma && <p className="cuerpo-s text-texto">{T.programaYaNoEsta}</p>}
          <p className="nota text-texto-suave">
            {T.queVe} {T.noVe}
          </p>
          <div role="group" aria-label={T.grupo} className="flex flex-wrap gap-2">
            {!estado.sinPrograma && (
              <Boton variante={estado.compartir ? 'principal' : 'secundario'} aria-pressed={estado.compartir} disabled={guardando} onClick={() => void cambiar(true)}>
                <TildeElegido elegido={estado.compartir} />
                {T.si}
              </Boton>
            )}
            <Boton variante={!estado.compartir ? 'principal' : 'secundario'} aria-pressed={!estado.compartir} disabled={guardando} onClick={() => void cambiar(false)}>
              <TildeElegido elegido={!estado.compartir} />
              {T.no}
            </Boton>
          </div>
          {/* LS213: acción aparte, debajo de Sí y No: no es una tercera opción. */}
          {estado.respondio && (
            <div>
              <Boton variante="secundario" disabled={guardando} onClick={dejarloAsi}>
                {T.dejarloAsi}
              </Boton>
            </div>
          )}
          {error && (
            <p role="alert" className="cuerpo-s text-flojo">
              {T.noSePudo}
            </p>
          )}
        </section>
      )}
      <p ref={avisoRef} tabIndex={-1} role="status" className="nota text-texto-suave">
        {guardando ? T.guardando : aviso}
      </p>
    </div>
  )
}
