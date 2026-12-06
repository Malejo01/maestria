'use client'

import Link from 'next/link'
import { useEffect, useState } from 'react'
import { pedirJson } from '@/lib/pedir-json'
import { PANEL_DOCENTE } from '@/lib/textos'
import { Desplazable } from '@/components/sistema/desplazable'
import { cn } from '@/lib/utils'

export type PestanaDeTareas = 'guardadas' | 'armar' | 'banco' | 'importar' | 'corregir'

const RUTAS: Record<PestanaDeTareas, string> = {
  guardadas: '/teacher?seccion=tareas',
  armar: '/teacher?seccion=tareas&armar=1',
  banco: '/teacher/banco',
  importar: '/teacher/importar',
  corregir: '/teacher/correcciones',
}

const ORDEN: PestanaDeTareas[] = ['guardadas', 'armar', 'banco', 'importar', 'corregir']

/** Cuántas respuestas largas esperan corrección (null mientras se lee o si falla). */
function useParaCorregir(): number | null {
  const [n, setN] = useState<number | null>(null)
  useEffect(() => {
    let vivo = true
    void pedirJson<{ ensayos: unknown[] }>('/api/teacher/correcciones').then((r) => {
      if (vivo && 'data' in r && Array.isArray(r.data.ensayos)) setN(r.data.ensayos.length)
    })
    return () => {
      vivo = false
    }
  }, [])
  return n
}

/**
 * AG2 · Las pestañas de Tareas, siempre visibles: Guardadas · Armar · Banco ·
 * Importar · Corregir (con su cuenta). Dentro de Tareas, «Guardadas» y
 * «Armar» cambian la vista sin salir (`alElegir`); en las pantallas del banco,
 * de importar y de correcciones todas son links y la activa queda marcada.
 */
export function PestanasDeTareas({
  activa,
  alElegir,
}: {
  activa: PestanaDeTareas
  /** Si está, «Guardadas» y «Armar» son botones de la misma pantalla; si no, links. */
  alElegir?: (cual: 'guardadas' | 'armar') => void
}) {
  const paraCorregir = useParaCorregir()
  const T = PANEL_DOCENTE.tareas
  const etiqueta = (p: PestanaDeTareas) => (p === 'corregir' ? T.pestanas.corregir(paraCorregir ?? 0) : T.pestanas[p])
  const clases = (p: PestanaDeTareas) =>
    cn(
      'cuerpo-s -mb-px flex min-h-11 shrink-0 items-center border-b-2 px-3 font-bold',
      activa === p ? 'border-accion text-texto' : 'border-transparent text-texto-suave hover:text-texto',
    )

  return (
    <Desplazable className="-mx-4 border-b border-borde px-4 sm:mx-0 sm:px-0">
      <nav aria-label={T.etiqueta} className="flex gap-1" data-pestanas-de-tareas>
        {ORDEN.map((p) =>
          alElegir && (p === 'guardadas' || p === 'armar') ? (
            <button key={p} type="button" aria-current={activa === p ? 'page' : undefined} onClick={() => alElegir(p)} className={clases(p)} data-recorrido={`tareas-${p}`}>
              {etiqueta(p)}
            </button>
          ) : (
            <Link
              key={p}
              href={RUTAS[p]}
              aria-current={activa === p ? 'page' : undefined}
              className={clases(p)}
              data-recorrido={`tareas-${p}`}
              {...(p === 'corregir' && paraCorregir ? { 'data-para-corregir': paraCorregir } : {})}
            >
              {etiqueta(p)}
            </Link>
          ),
        )}
      </nav>
    </Desplazable>
  )
}
