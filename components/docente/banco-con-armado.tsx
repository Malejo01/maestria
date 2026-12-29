'use client'

import { useState } from 'react'
import { useBarraDeAccion } from '@/hooks/use-barra-de-accion'
import { useRouter } from 'next/navigation'
import { Boton } from '@/components/sistema/boton'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { ListaDelBanco } from '@/components/docente/banco-de-preguntas'
import type { PreguntaDelBanco } from '@/lib/banco'
import { materiasDeLasElegidas, urlDeArmarConBanco } from '@/lib/banco-a-tarea'
import { MAX_PREGUNTAS_POR_TAREA } from '@/lib/modo-y-cantidad'
import { BANCO as T } from '@/lib/textos'

/**
 * BO5 · El Banco con casillas: lo que se elige acá viaja a Armar por la URL (ver `lib/banco-a-tarea.ts`).
 * La selección se conserva al cambiar de filtro (se guarda por clave, no por lo que está a la vista).
 * Se pregunta para qué materia es la tarea solo si lo elegido no es todo de una misma materia (y el filtro no la dice).
 */
export function BancoConArmado() {
  const router = useRouter()
  // EQB6.1 (H02): publica el alto de la barra pegajosa para que el foco no quede debajo (scroll-padding en globals.css).
  const refDeLaBarra = useBarraDeAccion()
  const [elegidas, setElegidas] = useState<Map<string, PreguntaDelBanco>>(new Map())
  const [materiaDelFiltro, setMateriaDelFiltro] = useState('')
  const [preguntando, setPreguntando] = useState(false)
  const [materiaElegida, setMateriaElegida] = useState('')

  const lista = [...elegidas.values()]
  const materias = materiasDeLasElegidas(lista)

  const enElTope = lista.length >= MAX_PREGUNTAS_POR_TAREA

  function elegir(p: PreguntaDelBanco, si: boolean) {
    setElegidas((antes) => {
      // Una tarea lleva hasta MAX_PREGUNTAS_POR_TAREA: pasado eso no se suma (destildar siempre se puede).
      if (si && !antes.has(p.clave) && antes.size >= MAX_PREGUNTAS_POR_TAREA) return antes
      const nuevo = new Map(antes)
      if (si) nuevo.set(p.clave, p)
      else nuevo.delete(p.clave)
      return nuevo
    })
  }

  /** Lo que se sacó del banco ya no puede quedar elegido. */
  function olvidar(clave: string) {
    setElegidas((antes) => {
      if (!antes.has(clave)) return antes
      const nuevo = new Map(antes)
      nuevo.delete(clave)
      return nuevo
    })
  }

  /** Al recargar el banco (por ejemplo, después de editar una guardada) lo elegido toma la versión que acaba de llegar. */
  function refrescar(llegadas: PreguntaDelBanco[]) {
    setElegidas((antes) => {
      if (antes.size === 0) return antes
      let cambio = false
      const nuevo = new Map(antes)
      for (const p of llegadas) {
        if (nuevo.has(p.clave) && nuevo.get(p.clave) !== p) {
          nuevo.set(p.clave, p)
          cambio = true
        }
      }
      return cambio ? nuevo : antes
    })
  }

  function armar() {
    const delFiltro = Number(materiaDelFiltro) || null
    // Con la materia del filtro puesta y preguntas de ella elegidas, no hace falta preguntar.
    if (delFiltro && materias.some((m) => m.id === delFiltro)) {
      router.push(urlDeArmarConBanco(delFiltro, lista))
      return
    }
    // C559: todo lo elegido es de una sola materia: no hay nada que preguntar.
    if (materias.length === 1 && materias[0].cuantas === lista.length) {
      router.push(urlDeArmarConBanco(materias[0].id, lista))
      return
    }
    // Varias materias (o alguna pregunta sin materia, que quedaría afuera): se pregunta; si hay una sola materia, ya viene elegida.
    setMateriaElegida(materias.length === 1 ? String(materias[0].id) : '')
    setPreguntando(true)
  }

  const idElegido = Number(materiaElegida) || null
  const afuera = idElegido ? lista.filter((p) => p.materiaId !== idElegido).length : 0

  return (
    // Con la barra pegada abajo, un respiro al final de la lista: en el celular la barra y la de navegación no tapan el último ítem.
    <div className={lista.length > 0 ? 'space-y-4 pb-24 sm:pb-4' : 'space-y-4'}>
      <ListaDelBanco
        elegidas={elegidas}
        onElegir={elegir}
        conAcciones
        sinElegirMas={enElTope}
        onSacada={olvidar}
        onCargada={refrescar}
        onFiltros={(f) => setMateriaDelFiltro(f.materia)}
      />

      {lista.length > 0 && (
        <div
          role="region"
          aria-label={T.barraAria}
          data-barra-del-banco
          ref={refDeLaBarra}
          className="sticky bottom-[calc(var(--alto-barra-inferior,0px)+env(safe-area-inset-bottom))] z-20 -mx-4 flex flex-wrap items-center gap-3 border-t-2 border-borde bg-superficie-base p-3 sm:mx-0 sm:rounded-md sm:border-2"
        >
          <div className="min-w-0 flex-1" role="status" data-contador-del-banco>
            <p className="cuerpo-s font-semibold text-texto">{T.elegidas(lista.length)}</p>
            {enElTope && <p className="nota text-texto-suave" data-tope-del-banco>{T.tope(MAX_PREGUNTAS_POR_TAREA)}</p>}
          </div>
          <Boton variante="secundario" onClick={() => setElegidas(new Map())}>
            {T.quitarSeleccion}
          </Boton>
          <Boton onClick={armar} data-armar-con-estas>
            {T.armarConEstas(lista.length)}
          </Boton>
        </div>
      )}

      <Dialog open={preguntando} onOpenChange={setPreguntando}>
        <DialogContent className="max-w-md">
          <DialogTitle className="text-texto">{T.materiaTitulo}</DialogTitle>
          <DialogDescription className="text-texto-suave">{T.materiaDetalle}</DialogDescription>
          {materias.length === 0 ? (
            <p className="cuerpo-s text-texto" role="alert">{T.sinMateria}</p>
          ) : (
            <label className="block space-y-1">
              <span className="nota font-semibold text-texto">{T.materiaEtiqueta}</span>
              <select
                className="h-11 w-full rounded-md border border-borde-control bg-superficie-tarjeta px-3 cuerpo-s text-texto"
                value={materiaElegida}
                onChange={(e) => setMateriaElegida(e.target.value)}
              >
                <option value="">{T.materiaElegir}</option>
                {materias.map((m) => (
                  <option key={m.id} value={m.id}>
                    {T.materiaConPreguntas(m.nombre, m.cuantas)}
                  </option>
                ))}
              </select>
            </label>
          )}
          {afuera > 0 && <p className="nota text-texto-suave" data-preguntas-afuera>{T.materiaAfuera(afuera)}</p>}
          <div className="flex flex-wrap gap-2">
            <Boton
              disabled={!idElegido}
              onClick={() => {
                if (!idElegido) return
                setPreguntando(false)
                router.push(urlDeArmarConBanco(idElegido, lista))
              }}
            >
              {T.materiaIr}
            </Boton>
            <Boton variante="secundario" onClick={() => setPreguntando(false)}>
              {T.materiaCancelar}
            </Boton>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
