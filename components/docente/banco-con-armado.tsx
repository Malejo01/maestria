'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { Boton } from '@/components/sistema/boton'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { ListaDelBanco } from '@/components/docente/banco-de-preguntas'
import type { PreguntaDelBanco } from '@/lib/banco'
import { materiasDeLasElegidas, urlDeArmarConBanco } from '@/lib/banco-a-tarea'
import { BANCO as T } from '@/lib/textos'

/**
 * BO5 · El Banco con casillas: lo que se elige acá viaja a Armar por la URL (ver `lib/banco-a-tarea.ts`).
 * La selección se conserva al cambiar de filtro (se guarda por clave, no por lo que está a la vista).
 * Si el filtro de materia no está puesto, se pregunta para qué materia es la tarea antes de ir.
 */
export function BancoConArmado() {
  const router = useRouter()
  const [elegidas, setElegidas] = useState<Map<string, PreguntaDelBanco>>(new Map())
  const [materiaDelFiltro, setMateriaDelFiltro] = useState('')
  const [preguntando, setPreguntando] = useState(false)
  const [materiaElegida, setMateriaElegida] = useState('')

  const lista = [...elegidas.values()]
  const materias = materiasDeLasElegidas(lista)

  function elegir(p: PreguntaDelBanco, si: boolean) {
    setElegidas((antes) => {
      const nuevo = new Map(antes)
      if (si) nuevo.set(p.clave, p)
      else nuevo.delete(p.clave)
      return nuevo
    })
  }

  function armar() {
    const delFiltro = Number(materiaDelFiltro) || null
    // Con la materia del filtro puesta y preguntas de ella elegidas, no hace falta preguntar.
    if (delFiltro && materias.some((m) => m.id === delFiltro)) {
      router.push(urlDeArmarConBanco(delFiltro, lista))
      return
    }
    // Sin filtro (o con uno que no coincide con lo elegido): se pregunta; si hay una sola materia, ya viene elegida.
    setMateriaElegida(materias.length === 1 ? String(materias[0].id) : '')
    setPreguntando(true)
  }

  const idElegido = Number(materiaElegida) || null
  const afuera = idElegido ? lista.filter((p) => p.materiaId !== idElegido).length : 0

  return (
    <>
      <ListaDelBanco elegidas={elegidas} onElegir={elegir} conAcciones onFiltros={(f) => setMateriaDelFiltro(f.materia)} />

      {lista.length > 0 && (
        <div
          role="region"
          aria-label={T.barraAria}
          data-barra-del-banco
          className="sticky bottom-[calc(var(--alto-barra-inferior,0px)+env(safe-area-inset-bottom))] z-20 -mx-4 flex flex-wrap items-center gap-3 border-t-2 border-borde bg-superficie-base p-3 sm:mx-0 sm:rounded-md sm:border-2"
        >
          <p className="cuerpo-s flex-1 font-semibold text-texto" role="status" data-contador-del-banco>
            {T.elegidas(lista.length)}
          </p>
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
          <DialogTitle className="titulo-m text-texto">{T.materiaTitulo}</DialogTitle>
          <DialogDescription className="cuerpo-s text-texto-suave">{T.materiaDetalle}</DialogDescription>
          {materias.length === 0 ? (
            <p className="cuerpo-s text-texto" role="alert">{T.sinMateria}</p>
          ) : (
            <label className="block space-y-1">
              <span className="nota font-semibold text-texto">{T.materiaEtiqueta}</span>
              <select
                className="h-11 w-full rounded-md border border-borde-fuerte bg-superficie-tarjeta px-3 cuerpo-s text-texto"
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
    </>
  )
}
