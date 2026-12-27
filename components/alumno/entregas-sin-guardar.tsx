'use client'

import { useEffect, useRef, useState } from 'react'
import { Anuncio } from '@/components/sistema/anuncio'
import { Boton } from '@/components/sistema/boton'
import { colaDeGuardadoPara } from '@/hooks/use-pendientes-de-guardado'
import { leerRechazos, olvidarRechazo, type EntregaRechazada } from '@/lib/entregas-rechazadas'
import { diaDeLaSemanaEnAR, fechaCortaAR, horaAR } from '@/lib/fecha-ar'
import { ENTREGA_SIN_GUARDAR as T } from '@/lib/textos'

const almacen = () => {
  try {
    return window.localStorage
  } catch {
    return null
  }
}

function frase(e: EntregaRechazada): string {
  const terminada = new Date(e.terminadoEl)
  const cuando = Number.isNaN(terminada.getTime()) ? null : T.cuando(diaDeLaSemanaEnAR(terminada), fechaCortaAR(terminada), horaAR(terminada))
  return T.frase(e.titulo ?? null, e.materia ?? null, T.motivos[e.motivo] ?? T.motivos.otro, cuando)
}

/** EQC11.1 · Lo que se rechazó de fondo, dicho arriba de Mis tareas hasta que la persona lo lee. */
export function EntregasSinGuardar({ viewerId, alVaciar }: { viewerId: string; alVaciar: () => void }) {
  const [entregas, setEntregas] = useState<EntregaRechazada[]>([])
  // Se anuncia solo lo que aparece: sacar una no vuelve a leer las otras.
  const [anuncio, setAnuncio] = useState('')
  const dichas = useRef(new Set<string>())
  const lista = useRef<HTMLUListElement>(null)
  const sacada = useRef(false)
  const habia = useRef(0)

  useEffect(() => {
    const releer = () => {
      const leidas = leerRechazos(almacen(), viewerId)
      const nuevas = leidas.filter((e) => !dichas.current.has(e.id))
      for (const e of nuevas) dichas.current.add(e.id)
      if (nuevas.length > 0) setAnuncio(nuevas.map(frase).join(' '))
      // Se fue alguno (se guardó, o se leyó en otra pestaña): la región viva no se queda con la frase vieja.
      else if (leidas.length < habia.current) setAnuncio('')
      habia.current = leidas.length
      // Sin cambios, la misma lista: la cola avisa en cada paso de un reintento.
      setEntregas((antes) => (antes.map((e) => e.id).join() === leidas.map((e) => e.id).join() ? antes : leidas))
    }
    queueMicrotask(releer)
    const soltar = colaDeGuardadoPara(viewerId).suscribir(releer)
    window.addEventListener('storage', releer)
    return () => {
      soltar()
      window.removeEventListener('storage', releer)
    }
  }, [viewerId])

  // Al tocar «Entendido» el botón desaparece: el foco pasa al que queda o, sin ninguno, al título de la pantalla.
  useEffect(() => {
    if (!sacada.current) return
    sacada.current = false
    if (entregas.length === 0) alVaciar()
    else lista.current?.querySelector('button')?.focus()
  }, [entregas, alVaciar])

  function entendido(id: string) {
    olvidarRechazo(almacen(), viewerId, id)
    sacada.current = true
    setAnuncio('')
    setEntregas((antes) => antes.filter((e) => e.id !== id))
  }

  return (
    <>
      <Anuncio texto={anuncio} />
      {entregas.length > 0 && (
        <section aria-label={T.region}>
          <ul role="list" ref={lista} className="flex flex-col gap-2">
            {entregas.map((e) => (
              <li key={e.id} className="flex flex-col items-start gap-2 rounded-lg border border-flojo bg-flojo-fondo p-3 sm:flex-row sm:items-center">
                <p className="cuerpo-s min-w-0 flex-1 text-texto [overflow-wrap:anywhere]">{frase(e)}</p>
                <Boton variante="secundario" className="shrink-0" onClick={() => entendido(e.id)}>
                  {T.entendido}
                  <span className="sr-only">: {e.titulo ?? e.materia ?? ''}</span>
                </Boton>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
