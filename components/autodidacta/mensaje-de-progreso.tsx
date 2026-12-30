'use client'

import { useEffect, useState } from 'react'
import { Boton } from '@/components/sistema/boton'
import { pedirJson } from '@/lib/pedir-json'
import { diasHastaElExamen, hayPaseALaVenta, puedeGenerar, seOfreceElPase } from '@/lib/autodidacta'
import type { MateriaConPlan } from '@/lib/autodidacta-server'
import { destinoDelPaso, fotoDeNiveles, mensajeDeProgreso, verFoto, type MensajeDeProgreso as Mensaje } from '@/lib/autodidacta-progreso'
import { AUTODIDACTA, AUTODIDACTA_PROGRESO as P, MENSAJE_DE_PROGRESO as T } from '@/lib/textos'

/**
 * BK4 · El bloque de «qué se movió»: lo que subió, lo que sigue costando y UN botón con lo que
 * conviene hacer ahora. Sin racha, sin porcentaje, sin nota y sin rojo. Presentacional: lo que
 * dice sale de `mensajeDeProgreso` (lib/autodidacta-progreso.ts).
 */
/** BK5b: hasta tres líneas por tipo de movimiento; el resto se cuenta. */
const TOPE_DE_LINEAS = 3

export function MensajeDeProgreso({
  mensaje,
  alElegir,
  sinPlan = false,
  sinCupo = null,
  alVerElPase,
}: {
  mensaje: Mensaje
  alElegir: (paso: Mensaje['paso']) => void
  /** L20-d · En el portal no hay plan: sin nada que practicar, no se ofrece «Volver a mi plan». */
  sinPlan?: boolean
  /** C693 · El aviso de cupo, cuando no quedan prácticas: va en el lugar de «Practicar <tema>». */
  sinCupo?: string | null
  /** L69-8 · Con el pase a la venta, debajo del aviso de cupo va «Ver el pase de la materia». */
  alVerElPase?: () => void
}) {
  const { paso } = mensaje
  const boton = paso.tipo === 'practicar' ? T.practicar(paso.tema) : paso.tipo === 'simulacro' ? T.simulacro : T.plan
  return (
    <section aria-labelledby="mensaje-progreso" className="space-y-2 rounded-lg border-2 border-accion bg-accion-tenue p-4" data-mensaje-de-progreso={mensaje.situacion}>
      <h2 id="mensaje-progreso" className="etiqueta text-accion">{T.titulo}</h2>
      <ul role="list" className="cuerpo-s space-y-1 text-texto">
        {mensaje.situacion === 'primera' && <li>{T.primera}</li>}
        {mensaje.situacion === 'igual' && <li>{T.igual}</li>}
        {mensaje.subieron.slice(0, TOPE_DE_LINEAS).map((s) => (
          <li key={`s-${s.tema}`} className="break-words">{T.subio(s.tema, P.niveles[s.a])}</li>
        ))}
        {mensaje.subieron.length > TOPE_DE_LINEAS && <li>{T.yNSubieronMas(mensaje.subieron.length - TOPE_DE_LINEAS)}</li>}
        {mensaje.bajaron.slice(0, TOPE_DE_LINEAS).map((t) => (
          <li key={`b-${t}`} className="break-words">{T.bajo(t)}</li>
        ))}
        {mensaje.bajaron.length > TOPE_DE_LINEAS && <li>{T.yNBajaronMas(mensaje.bajaron.length - TOPE_DE_LINEAS)}</li>}
        <li className="break-words" data-sigue-costando="">
          {mensaje.flojos.length > 0 ? (
            <>
              {T.sigueCostando}
              <ul className="mt-1 list-disc space-y-0.5 pl-5">
                {mensaje.flojos.slice(0, TOPE_DE_LINEAS).map((t) => (
                  <li key={t}>{t}</li>
                ))}
                {mensaje.flojos.length > TOPE_DE_LINEAS && <li className="list-none">{T.yNMas(mensaje.flojos.length - TOPE_DE_LINEAS)}</li>}
              </ul>
            </>
          ) : (
            T.ningunoCuesta
          )}
        </li>
      </ul>
      {sinCupo && paso.tipo === 'practicar' ? (
        <div className="space-y-1 pt-1">
          <p className="cuerpo-s text-texto">{sinCupo}</p>
          {alVerElPase && <Boton variante="secundario" onClick={alVerElPase} className="h-auto min-h-11 whitespace-normal">{T.verElPase}</Boton>}
        </div>
      ) : !(sinPlan && paso.tipo === 'plan') && (
        <div className="space-y-1 pt-1">
          <p className="nota text-texto-suave">{paso.tipo === 'simulacro' ? T.poco : T.queConviene}</p>
          <Boton variante="secundario" onClick={() => alElegir(paso)} className="h-auto min-h-11 whitespace-normal">{boton}</Boton>
        </div>
      )}
    </section>
  )
}

/**
 * Lo trae solo: espera a que el resultado esté guardado, vuelve a leer la materia y compara con la foto de antes de
 * practicar. Si no hay un resultado nuevo, o la materia no cargó, no muestra nada (nunca inventa).
 *
 * `esperar`: la promesa del guardado. `undefined` = no hay nada que esperar (ya está guardado); `null` = el guardado
 * todavía no arrancó (se espera a que llegue la promesa; si no llega nunca, no se muestra nada).
 *
 * `irA` navega con `window.location.assign` a propósito: la materia tiene que leerse de nuevo con el resultado ya
 * guardado, y `?practicar=` lo interpreta la página al cargar.
 *
 * La región `role="status"` está siempre montada (vacía sin mensaje): un aviso que aparece en una región ya presente se anuncia.
 */
export function ProgresoTrasPractica({ materiaId, esperar, irA }: { materiaId: number; esperar?: Promise<unknown> | null; irA: (destino: string) => void }) {
  const [mensaje, setMensaje] = useState<Mensaje | null>(null)
  const [enPortal, setEnPortal] = useState(false)
  const [sinCupo, setSinCupo] = useState<string | null>(null)
  const [hayPase, setHayPase] = useState(false)

  useEffect(() => {
    if (esperar === null) return
    let vigente = true
    void (async () => {
      try {
        await esperar
      } catch {
        // Si el guardado falló, abajo no habrá resultado nuevo y no se muestra nada.
      }
      const res = await pedirJson<MateriaConPlan>(`/api/autodidacta/${materiaId}`)
      if (!vigente || 'error' in res) return
      const foto = verFoto(window.sessionStorage, materiaId)
      // Sin foto o sin un resultado nuevo, no hay qué contar.
      if (!foto || res.data.resultados <= foto.resultados) return
      const dias = res.data.fechaExamen ? diasHastaElExamen(new Date(), res.data.fechaExamen) : null
      // L20-d · `portal` solo viene para el invitado del portal, que no tiene plan.
      setEnPortal(Boolean(res.data.portal))
      const { acceso } = res.data
      setSinCupo(!acceso || puedeGenerar(acceso, 'practica') ? null : acceso.basico ? AUTODIDACTA.lista.sinCupoDelMes : AUTODIDACTA.lista.sinCupo)
      // L69-8: la misma regla de la materia (el servidor ya deja sin precio y sin ofertas lo que no se puede pagar). El portal no lo ofrece.
      const ofrece = Boolean(acceso) && seOfreceElPase({ acceso, fechaExamen: res.data.fechaExamen, hoy: new Date() })
      setHayPase(!res.data.portal && hayPaseALaVenta(ofrece ? res.data.precioPase : null, res.data.ofertas))
      // ux84: los mismos temas que «Para reforzar» de la materia: los del programa de hoy.
      const delPrograma = res.data.unidades ? new Set(res.data.unidades.flatMap((u) => u.topics.map((t) => t.name))) : null
      const estados = delPrograma ? res.data.estados.filter((e) => delPrograma.has(e.tema)) : res.data.estados
      setMensaje(mensajeDeProgreso({ antes: foto.niveles, resultadosAntes: foto.resultados, despues: fotoDeNiveles(estados), diasAlExamen: dias, tipo: foto.tipo, estados }))
    })()
    return () => {
      vigente = false
    }
  }, [materiaId, esperar])

  return (
    <div role="status" aria-live="polite" data-progreso-tras-practica="">
      {mensaje && <MensajeDeProgreso mensaje={mensaje} sinPlan={enPortal} sinCupo={sinCupo} alVerElPase={hayPase ? () => irA(`/autodidacta/${materiaId}?ver=pase#pase`) : undefined} alElegir={(paso) => irA(destinoDelPaso(materiaId, paso))} />}
    </div>
  )
}
