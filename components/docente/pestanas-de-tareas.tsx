'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { useReducedMotion } from 'framer-motion'
import { esperaRevision, type EstadoDeLaCorta } from '@/lib/cortas-revisadas'
import { pedirJson } from '@/lib/pedir-json'
import { EVENTO_PARA_CORREGIR } from '@/lib/para-corregir'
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

/**
 * Cuántas respuestas esperan a la docente: las largas por corregir y (BO3) las cortas que la IA dio por malas o no pudo
 * corregir. `null` mientras se lee o si falla la de las largas; si fallan solo las cortas, cuenta las largas.
 */
function useParaCorregir(): number | null {
  const [n, setN] = useState<number | null>(null)
  useEffect(() => {
    let vivo = true
    const leer = () =>
      void Promise.all([
        pedirJson<{ ensayos: unknown[] }>('/api/teacher/correcciones'),
        pedirJson<{ cortas: { estado: EstadoDeLaCorta; correcta: boolean | null }[] }>('/api/teacher/correcciones/cortas'),
      ]).then(([largas, cortas]) => {
        if (!vivo || !('data' in largas) || !Array.isArray(largas.data.ensayos)) return
        const sumadas = 'data' in cortas && Array.isArray(cortas.data.cortas) ? cortas.data.cortas.filter(esperaRevision).length : 0
        setN(largas.data.ensayos.length + sumadas)
      })
    leer()
    // CE7a · Al guardar una revisión en esta misma pantalla, el número baja sin recargar.
    window.addEventListener(EVENTO_PARA_CORREGIR, leer)
    return () => {
      vivo = false
      window.removeEventListener(EVENTO_PARA_CORREGIR, leer)
    }
  }, [])
  return n
}

/** La flecha de `Desplazable` («hay más») tapa este ancho del borde derecho (`w-8`). */
const ANCHO_DEL_INDICIO = 32

/**
 * C441 · En el celular la pestaña activa puede quedar fuera de la tira: se desplaza a la vista, al montar y cuando cambia la
 * cuenta (que la ensancha). Solo si hace falta, y solo con las pestañas en pantalla: `scrollIntoView` también mueve la
 * página, y al guardar una corrección no se la puede devolver arriba.
 */
function useActivaALaVista(activa: PestanaDeTareas, cuenta: number | null) {
  const nav = useRef<HTMLElement>(null)
  const sinMovimiento = useReducedMotion()
  useEffect(() => {
    const actual = nav.current?.querySelector('[aria-current="page"]')
    const tira = actual?.closest('[data-desplazable]')
    if (!actual || !tira) return
    const a = actual.getBoundingClientRect()
    const t = tira.getBoundingClientRect()
    const fuera = a.left < t.left || a.right > t.right - ANCHO_DEL_INDICIO
    const enPantalla = a.bottom > 0 && a.top < window.innerHeight
    if (fuera && enPantalla) actual.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: sinMovimiento ? 'auto' : 'smooth' })
  }, [activa, cuenta, sinMovimiento])
  return nav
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
  const nav = useActivaALaVista(activa, paraCorregir)
  const T = PANEL_DOCENTE.tareas
  const etiqueta = (p: PestanaDeTareas) => (p === 'corregir' ? T.pestanas.corregir(paraCorregir ?? 0) : T.pestanas[p])
  // CW5: el contorno de foco va hacia adentro (el `overflow-x-auto` de `Desplazable` recorta el eje vertical); excepción a los +2 px de accesibilidad.md:30.
  const clases = (p: PestanaDeTareas) =>
    cn(
      'cuerpo-s -mb-px flex min-h-11 shrink-0 items-center border-b-2 px-3 font-bold focus-visible:outline-offset-[-2px]',
      activa === p ? 'border-accion text-texto forced-colors:border-b-4 forced-colors:border-[Highlight]' : 'border-transparent text-texto-suave hover:text-texto forced-colors:border-[Canvas]',
    )

  return (
    <Desplazable className="border-b border-borde">
      <nav ref={nav} aria-label={T.etiqueta} className="flex gap-1" data-pestanas-de-tareas>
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
