'use client'

import { useEffect, useState } from 'react'
import { Boton } from '@/components/sistema/boton'
import { pedirJson } from '@/lib/pedir-json'
import { COMPARTIR_PROGRESO as T } from '@/lib/textos'

/**
 * BR3 · «Compartir con tu profe: sí / no» en la materia que vino de un programa compartido. Cambia en cualquier
 * momento; «No» retira el consentimiento en el momento. Dice exactamente qué se comparte. En una materia que no
 * viene de un programa (o sin la migración 071) no se dibuja nada. El aviso va en una región viva siempre montada.
 */
export function CompartirConProfe({ materiaId }: { materiaId: number }) {
  const url = `/api/autodidacta/${materiaId}/compartir`
  const [estado, setEstado] = useState<{ compartir: boolean; sinPrograma: boolean } | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [aviso, setAviso] = useState<string | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let vigente = true
    void pedirJson<{ deProgramaCompartido: boolean; compartir: boolean }>(url).then((res) => {
      if (vigente && !('error' in res)) {
        // Si el programa se borró pero la materia seguía compartiendo, igual se dibuja, solo para poder dejar de compartir.
        if (res.data.deProgramaCompartido || res.data.compartir) setEstado({ compartir: res.data.compartir, sinPrograma: !res.data.deProgramaCompartido })
      }
    })
    return () => {
      vigente = false
    }
  }, [url])

  async function cambiar(compartir: boolean) {
    if (estado?.compartir === compartir) return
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
    setEstado(estado?.sinPrograma && !res.data.compartir ? null : { compartir: res.data.compartir, sinPrograma: estado?.sinPrograma ?? false })
    setAviso(res.data.compartir ? T.avisoSi : T.avisoNo)
  }

  return (
    <div data-compartir-con-profe>
      {estado && (
        <section aria-labelledby={`compartir-${materiaId}`} className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
          <h2 id={`compartir-${materiaId}`} className="titulo-m text-texto">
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
                {T.si}
              </Boton>
            )}
            <Boton variante={!estado.compartir ? 'principal' : 'secundario'} aria-pressed={!estado.compartir} disabled={guardando} onClick={() => void cambiar(false)}>
              {T.no}
            </Boton>
          </div>
          {error && (
            <p role="alert" className="cuerpo-s text-flojo">
              {T.noSePudo}
            </p>
          )}
        </section>
      )}
      <p role="status" className="nota text-texto-suave">
        {guardando ? T.guardando : aviso}
      </p>
    </div>
  )
}
