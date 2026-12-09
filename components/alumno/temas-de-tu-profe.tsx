'use client'

import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { Boton } from '@/components/sistema/boton'
import { PREGUNTAS_POR_TEMA } from '@/components/alumno/practicar-tema'
import { TemasPorUnidad } from '@/components/alumno/temas-por-unidad'
import { opcionesDeMaterias } from '@/lib/etiqueta-materia'
import { vistaDelAulaParaAlumno } from '@/lib/aula-pendiente'
import { pedirJson } from '@/lib/pedir-json'
import { MIS_TAREAS_ALUMNO } from '@/lib/textos'
import type { StudentClassroom } from '@/lib/types'

const T = MIS_TAREAS_ALUMNO.secciones

/**
 * AK2 · En /practicar, para quien está en un grupo: arriba «Temas de tu profe»
 * (un clic practica un tema abierto, sin nota) y debajo queda el flujo libre.
 * Sin grupo, o sin sesión, no se dibuja nada y /practicar queda como estaba.
 */
export function TemasDeTuProfe({ alResolver, inicial, alIrAPorTuCuenta }: { alResolver?: () => void; inicial?: StudentClassroom[]; alIrAPorTuCuenta?: () => void } = {}) {
  const [armando, setArmando] = useState(false)
  const resolver = useRef(alResolver)
  useEffect(() => {
    resolver.current = alResolver
  })
  const porTuCuenta = useRef<HTMLHeadingElement>(null)
  const [grupos, setGrupos] = useState<StudentClassroom[] | null>(inicial ?? null)

  useEffect(() => {
    // AQ1: si la página ya trajo los grupos desde el servidor no se vuelven a pedir.
    if (inicial) return
    let vigente = true
    void pedirJson<{ classrooms?: StudentClassroom[] }>('/api/student/classrooms').then((r) => {
      if (!vigente) return
      setGrupos('error' in r ? [] : (r.data.classrooms ?? []))
      // AL3: avisa que ya se sabe si hay grupos, para que la pantalla no se empuje después.
      resolver.current?.()
    })
    return () => {
      vigente = false
    }
  }, [inicial])

  const abiertos = (grupos ?? []).filter((g) => g.status !== 'closed' && vistaDelAulaParaAlumno(g) === 'material')
  if (abiertos.length === 0) return null
  // BE2: dos grupos con la misma materia (Superior 1.º y Secundario 3.º) se distinguen: «Matemática · 3.º Sec.».
  const nombres = new Map(opcionesDeMaterias((grupos ?? []).map((g) => ({ id: g.id, subjectName: g.subjectName, nivel: g.nivel, grado: g.grado }))).map((o) => [o.id, o.nombre]))

  // LS9 · El atajo baja a «Practicar por tu cuenta» y le pasa el foco: de ahí el siguiente Tab cae en la configuración.
  const irAPorTuCuenta = (evento: MouseEvent) => {
    evento.preventDefault()
    alIrAPorTuCuenta?.()
    porTuCuenta.current?.focus()
    // Sin `behavior: 'smooth'`: si algún día se usa, tiene que ir condicionado con `useReducedMotion()`.
    porTuCuenta.current?.scrollIntoView?.({ block: 'start' })
  }

  return (
    <section aria-labelledby="temas-de-tu-profe" className="mx-auto flex max-w-3xl flex-col gap-3 px-4 pt-2" data-seccion="temas-de-tu-profe">
      {/* BE2: el atajo es un botón de verdad, a todo el ancho en el celular: se ve sin bajar y se toca sin errar. */}
      <Boton asChild variante="secundario" className="w-full sm:w-auto sm:self-start">
        <a href="#practicar-por-tu-cuenta" onClick={irAPorTuCuenta} data-atajo="por-tu-cuenta">
          {T.irAPorTuCuenta} <span aria-hidden="true">↓</span>
        </a>
      </Boton>
      <div>
        <h2 id="temas-de-tu-profe" className="titulo-m text-texto">
          {T.temasDeTuProfe}
        </h2>
        <p className="cuerpo-s text-texto-suave">{T.temasDeTuProfeDetalle}</p>
      </div>
      {/* BE6: mientras se arma, un aviso fijo y visible sin bajar (la etiqueta del botón sola no se veía). */}
      {armando && (
        <p role="status" aria-live="polite" className="cuerpo-s sticky top-2 z-10 rounded-md border border-accion bg-accion-tenue p-3 text-texto" data-armando-aviso="">
          {T.armandoAviso(PREGUNTAS_POR_TEMA)}
        </p>
      )}
      {abiertos.map((grupo) => {
        const temas = (grupo.unidadesDePractica ?? grupo.units ?? []).flatMap((u) => u.topics)
        return (
          <div key={grupo.id} className="rounded-lg border border-borde bg-superficie-tarjeta p-4" data-practica-grupo={grupo.id}>
            <h3 className="cuerpo mb-2 text-texto">{nombres.get(Number(grupo.id)) ?? grupo.subjectName}</h3>
            {temas.length === 0 ? (
              <p className="cuerpo-s text-texto-suave">{T.sinTemas}</p>
            ) : (
              <TemasPorUnidad classroom={grupo} bloqueado={armando} alCambiar={setArmando} />
            )}
          </div>
        )
      })}
      <h2 id="practicar-por-tu-cuenta" ref={porTuCuenta} tabIndex={-1} className="titulo-m mt-2 text-texto focus:outline-none">
        {T.porTuCuenta}
      </h2>
    </section>
  )
}
