'use client'

import { useEffect, useId, useRef, useState } from 'react'
import Link from 'next/link'
import { motion, useReducedMotion } from 'framer-motion'
import { ChevronDown } from 'lucide-react'
import { ProgresoPorUnidad } from '@/components/autodidacta/progreso-por-unidad'
import { Boton } from '@/components/sistema/boton'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { Insignia } from '@/components/sistema/insignia'
import { diasHastaElExamen } from '@/lib/autodidacta'
import { fechaCompletaDeDiaAR } from '@/lib/fecha-ar'
import type { ResumenDeMaterias, ResumenDeMateria } from '@/lib/resumen-de-materias-server'
import { AUTODIDACTA, MI_PROGRESO, PROGRESO_POR_TEMA } from '@/lib/textos'

const T = MI_PROGRESO.materias
/** EQD1.1 · Los mismos rótulos que «Por tema», en la pestaña de al lado. */
const ESTADOS = PROGRESO_POR_TEMA.estados
const NIVELES = { bien: ESTADOS.bien, regular: ESTADOS.regular, flojo: ESTADOS.a_reforzar, sin_datos: ESTADOS.poco }

/** L6 · Cuántas tarjetas se ven de entrada; el resto, detrás de «Ver las otras N». */
export const MATERIAS_VISIBLES = 6

function lineaDelExamen(m: ResumenDeMateria): string | null {
  if (!m.fechaExamen) return null
  const dias = diasHastaElExamen(new Date(), m.fechaExamen)
  const fecha = fechaCompletaDeDiaAR(m.fechaExamen)
  return dias < 0 ? AUTODIDACTA.examenFue(fecha) : T.examenConCuenta(fecha, dias)
}

function Tarjeta({ m, indice }: { m: ResumenDeMateria; indice: number }) {
  const sinMovimiento = useReducedMotion()
  const examen = lineaDelExamen(m)
  const sinNingunDato = m.temasTotal > 0 && m.sinDatos === m.temasTotal
  const proporcion = m.temasTotal > 0 ? m.bien / m.temasTotal : 0
  return (
    <motion.li
      initial={sinMovimiento ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: sinMovimiento ? 0 : 0.2, delay: sinMovimiento ? 0 : Math.min(indice, 5) * 0.04 }}
      className="flex flex-col gap-3 rounded-lg border border-borde bg-superficie-tarjeta p-4"
      data-materia-progreso={m.id}
    >
      <div className="min-w-0">
        <h3 className="cuerpo break-words font-bold text-texto">{m.nombre}</h3>
        {examen && <p className="nota text-texto-suave">{examen}</p>}
      </div>
      {m.hayResultados ? (
        <>
          <div className="flex flex-col gap-2">
            <p className="cuerpo-s text-texto">{T.temasBien(m.bien, m.temasTotal)}</p>
            <div aria-hidden="true" className="h-2 overflow-hidden rounded-sm bg-superficie-suave">
              <div className="h-full bg-logrado" style={{ width: `${Math.round(proporcion * 100)}%` }} />
            </div>
            {(m.reforzar > 0 || m.sinDatos > 0) && (
              <div className="flex flex-wrap gap-2">
                {m.reforzar > 0 && <Insignia tono="accion">{T.aReforzar(m.reforzar)}</Insignia>}
                {m.sinDatos > 0 && <Insignia>{T.sinDatos(m.sinDatos)}</Insignia>}
              </div>
            )}
          </div>
          {m.flojos.length > 0 && (
            <div>
              <p className="etiqueta text-texto-suave">{T.temasFlojos}</p>
              <ul role="list" className="cuerpo-s list-inside list-disc text-texto">
                {m.flojos.map((t, i) => (
                  <li key={`${t}-${i}`} className="break-words">{t}</li>
                ))}
              </ul>
            </div>
          )}
          <details className="group">
            <summary className="cuerpo-s flex min-h-11 cursor-pointer items-center justify-between gap-2 font-semibold text-texto">
              {T.verTemas}
              <ChevronDown aria-hidden="true" className="size-5 shrink-0 motion-safe:transition-transform group-open:rotate-180" />
            </summary>
            <ProgresoPorUnidad unidades={m.unidades} estados={m.estados} encabezado={false} niveles={NIVELES} />
          </details>
        </>
      ) : (
        <p className="cuerpo-s text-texto-suave">{T.sinPracticas}</p>
      )}
      <div>
        <Boton asChild variante={sinNingunDato ? 'principal' : 'secundario'}>
          <Link href={`/autodidacta/${m.id}`} aria-label={`${sinNingunDato ? T.empezar : T.abrir}: ${m.nombre}`}>
            {sinNingunDato ? T.empezar : T.abrir}
          </Link>
        </Boton>
      </div>
    </motion.li>
  )
}

/**
 * BX5 · La pestaña «Mis materias» de «Mi progreso»: una tarjeta por materia de «Me preparo solo», con cómo va cada tema.
 * Es solo para mirar (sin nota); para practicar hay un único salto, «Abrir la materia».
 */
export function MisMaterias({ datos }: { datos: ResumenDeMaterias }) {
  const idTitulo = useId()
  const [verTodas, setVerTodas] = useState(false)
  const lista = useRef<HTMLUListElement>(null)
  // Al mostrar las otras, el botón desaparece: el foco va a la primera tarjeta nueva, para no perderlo con el teclado.
  useEffect(() => {
    if (verTodas) lista.current?.querySelectorAll('li')[MATERIAS_VISIBLES]?.querySelector<HTMLElement>('a, button')?.focus()
  }, [verTodas])
  const visibles = verTodas ? datos.materias : datos.materias.slice(0, MATERIAS_VISIBLES)
  const ocultas = datos.materias.length - visibles.length
  return (
    <section aria-labelledby={idTitulo} className="flex flex-col gap-4" data-mis-materias="">
      <div>
        <h2 id={idTitulo} className="titulo-m text-texto">{T.titulo}</h2>
        <p className="cuerpo-s text-texto-suave">{T.detalle}</p>
      </div>
      {datos.materias.length === 0 ? (
        <EstadoVacio
          nivel="h3"
          titulo={T.vacio.titulo}
          detalle={T.vacio.detalle}
          accion={
            <Boton asChild>
              <Link href="/autodidacta">{T.vacio.boton}</Link>
            </Boton>
          }
        />
      ) : (
        <ul ref={lista} role="list" className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,320px),1fr))]">
          {visibles.map((m, i) => (
            <Tarjeta key={m.id} m={m} indice={i} />
          ))}
        </ul>
      )}
      {ocultas > 0 && (
        <div>
          <Boton variante="secundario" onClick={() => setVerTodas(true)}>
            {T.verMas(ocultas)}
          </Boton>
        </div>
      )}
      {datos.hayMas && <p className="nota text-texto-suave">{T.hayMas}</p>}
    </section>
  )
}
