'use client'

import { useEffect, useState } from 'react'
import { Boton } from '@/components/sistema/boton'
import { pedirJson } from '@/lib/pedir-json'
import { diasHastaElExamen } from '@/lib/autodidacta'
import type { MateriaConPlan } from '@/lib/autodidacta-server'
import { destinoDelPaso, fotoDeNiveles, mensajeDeProgreso, verFoto, type MensajeDeProgreso as Mensaje } from '@/lib/autodidacta-progreso'
import { AUTODIDACTA_PROGRESO as P, MENSAJE_DE_PROGRESO as T } from '@/lib/textos'

/**
 * BK4 · El bloque de «qué se movió»: lo que subió, lo que sigue costando y UN botón con lo que
 * conviene hacer ahora. Sin racha, sin porcentaje, sin nota y sin rojo. Presentacional: lo que
 * dice sale de `mensajeDeProgreso` (lib/autodidacta-progreso.ts).
 */
export function MensajeDeProgreso({ mensaje, alElegir }: { mensaje: Mensaje; alElegir: (paso: Mensaje['paso']) => void }) {
  const { paso } = mensaje
  const boton = paso.tipo === 'practicar' ? T.practicar(paso.tema) : paso.tipo === 'simulacro' ? T.simulacro : T.plan
  return (
    <section aria-labelledby="mensaje-progreso" className="space-y-2 rounded-lg border-2 border-accion bg-accion-tenue p-4" data-mensaje-de-progreso={mensaje.situacion}>
      <h2 id="mensaje-progreso" className="etiqueta text-accion">{T.titulo}</h2>
      <ul className="cuerpo-s space-y-1 text-texto">
        {mensaje.situacion === 'primera' && <li>{T.primera}</li>}
        {mensaje.situacion === 'igual' && <li>{T.igual}</li>}
        {mensaje.subieron.map((s) => (
          <li key={`s-${s.tema}`} className="break-words">{T.subio(s.tema, P.niveles[s.a])}</li>
        ))}
        {mensaje.bajaron.map((t) => (
          <li key={`b-${t}`} className="break-words">{T.bajo(t)}</li>
        ))}
        <li className="break-words">{mensaje.flojos.length > 0 ? T.sigueCostando(mensaje.flojos) : T.ningunoCuesta}</li>
      </ul>
      <div className="space-y-1 pt-1">
        <p className="nota text-texto-suave">{paso.tipo === 'simulacro' ? T.poco : T.queConviene}</p>
        <Boton onClick={() => alElegir(paso)} className="h-auto min-h-11 whitespace-normal">{boton}</Boton>
      </div>
    </section>
  )
}

/**
 * Lo trae solo: espera a que el resultado esté guardado (`esperar`), vuelve a leer la materia y compara con la
 * foto de antes de practicar. Si no hay un resultado nuevo, o la materia no cargó, no muestra nada (nunca inventa).
 */
export function ProgresoTrasPractica({ materiaId, esperar, irA }: { materiaId: number; esperar?: () => Promise<unknown>; irA: (destino: string) => void }) {
  const [mensaje, setMensaje] = useState<Mensaje | null>(null)

  useEffect(() => {
    let vigente = true
    void (async () => {
      try {
        await esperar?.()
      } catch {
        // Si el guardado falló, abajo no habrá resultado nuevo y no se muestra nada.
      }
      const res = await pedirJson<MateriaConPlan>(`/api/autodidacta/${materiaId}`)
      if (!vigente || 'error' in res) return
      const foto = verFoto(window.sessionStorage, materiaId)
      // Sin foto o sin un resultado nuevo, no hay qué contar.
      if (!foto || res.data.resultados <= foto.resultados) return
      const dias = res.data.fechaExamen ? diasHastaElExamen(new Date(), res.data.fechaExamen) : null
      setMensaje(mensajeDeProgreso({ antes: foto.niveles, despues: fotoDeNiveles(res.data.estados), diasAlExamen: dias }))
    })()
    return () => {
      vigente = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [materiaId])

  if (!mensaje) return null
  return <MensajeDeProgreso mensaje={mensaje} alElegir={(paso) => irA(destinoDelPaso(materiaId, paso))} />
}
