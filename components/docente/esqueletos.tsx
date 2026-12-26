'use client'

import { Esqueleto, ZonaDeCarga } from '@/components/sistema/esqueleto'
import type { SeccionDocente } from '@/lib/navegacion'
import { MIS_ALUMNOS, MIS_TAREAS, NAVEGACION, PANEL_DOCENTE } from '@/lib/textos'

/**
 * Lo que se ve en el panel del docente mientras se leen los datos: la misma
 * forma que la pestaña real, en gris. Los títulos son los de verdad —se saben
 * sin esperar a nadie—, así que cuando llegan los datos el título no se mueve.
 *
 * Las medidas copian las de cada componente real (mis-alumnos.tsx,
 * mis-materias.tsx, mis-tareas.tsx). Si una de esas pantallas cambia de forma,
 * su esqueleto se cambia con ella.
 */

const TARJETA = 'rounded-lg border border-borde bg-superficie-tarjeta p-4'

/** Mis alumnos: filas de persona, y debajo los dos números de la semana. */
export function EsqueletoMisAlumnos({ accesos, reservarCopiarLink = false }: { accesos?: React.ReactNode; reservarCopiarLink?: boolean } = {}) {
  return (
    // EQB20.3 · La particular: mientras «Copiar link» no llegó, a 390 se le guarda su renglón (44 px del botón y 12 del hueco) después
    // del primer acceso, para que «Ver link» no baje. Va como clase de la raíz: así los accesos no se vuelven a montar.
    <div
      className={
        reservarCopiarLink
          ? 'flex flex-col gap-3 max-sm:[&:not(:has([data-copiar-tu-link]))_[data-accesos-de-alumnos]>:first-child]:mb-14'
          : 'flex flex-col gap-3'
      }
    >
      {/* CW5: el lugar de la barra de herramientas y del buscador de la pantalla real (mis-alumnos.tsx:202-233 y buscador-de-alumnos.tsx), para que al llegar los datos nada salte. */}
      <div data-esqueleto-barra className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1">
          <h1 className="titulo-l text-texto">{MIS_ALUMNOS.titulo}</h1>
          <Esqueleto className="size-11 rounded-md" />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Esqueleto className="h-11 w-32 rounded-md" />
          <span className="flex gap-2">
            <Esqueleto className="h-11 w-20 rounded-md" />
            <Esqueleto className="h-11 w-24 rounded-md" />
          </span>
        </div>
      </div>
      {accesos}
      <div data-esqueleto-buscador>
        <Esqueleto className="h-11 w-full rounded-md" />
      </div>
      <ZonaDeCarga etiqueta={PANEL_DOCENTE.cargando.alumnos} className="flex flex-col gap-3">
        {[0, 1, 2].map((fila) => (
          <div key={fila} className={`${TARJETA} flex flex-col items-start gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-4 sm:gap-y-2`}>
            <div data-esqueleto-identidad className="flex w-full min-w-0 items-center gap-4 sm:w-auto sm:flex-1 sm:basis-0">
              <Esqueleto className="size-[42px] shrink-0 rounded-md" />
              <span className="min-w-0 flex-1 basis-0 space-y-2">
                <Esqueleto className="h-4 w-36 max-w-full" />
                <Esqueleto className="h-3 w-24 max-w-full" />
                {/* La tercera línea: «hace cuánto», que en celular baja debajo del contexto. */}
                <span data-esqueleto-tercera className="block sm:hidden">
                  <Esqueleto className="h-3 w-28 max-w-full" />
                </span>
              </span>
            </div>
            <span className="flex w-full gap-2 pl-[58px] sm:w-auto sm:pl-0">
              <Esqueleto className="h-6 w-28 rounded-full" />
              <Esqueleto className="h-6 w-20 rounded-full" />
            </span>
            <Esqueleto className="hidden h-3 w-[72px] shrink-0 sm:block" />
            {/* «Quitar» de la fila real: min-h-11, px-4, icono y texto. */}
            <Esqueleto className="h-11 w-24 shrink-0 rounded-md" />
          </div>
        ))}
        <div className="mt-1 grid gap-3 sm:grid-cols-2">
          {[0, 1].map((numero) => (
            <div key={numero} className={TARJETA}>
              <Esqueleto className="h-3 w-24" />
              <Esqueleto className="mt-2 h-8 w-16" />
              <Esqueleto className="mt-2 h-3 w-32" />
            </div>
          ))}
        </div>
      </ZonaDeCarga>
    </div>
  )
}

/** Las tarjetas de materia, en la misma grilla que las reales. */
export function EsqueletoTarjetasDeMateria() {
  return (
    <ZonaDeCarga
      etiqueta={PANEL_DOCENTE.cargando.materias}
      className="grid gap-3 grid-cols-[repeat(auto-fill,minmax(220px,1fr))]"
    >
      {[0, 1, 2].map((tarjeta) => (
        <div key={tarjeta} className="rounded-lg border border-borde p-4">
          <div className="flex items-center gap-3">
            <Esqueleto className="size-10 shrink-0 rounded-md" />
            <Esqueleto className="h-4 flex-1" />
          </div>
          <Esqueleto className="mt-4 h-3 w-24" />
          <Esqueleto className="mt-2 h-3 w-32" />
          <Esqueleto className="mt-4 h-9 w-full rounded-md" />
        </div>
      ))}
    </ZonaDeCarga>
  )
}

/** Mis materias entera, para cuando todavía no se sabe ni quién es el docente. */
export function EsqueletoMisMaterias() {
  return (
    <div className={`${TARJETA} space-y-4`}>
      <ZonaDeCarga etiqueta={PANEL_DOCENTE.cargando.materias} className="flex flex-wrap gap-2">
        <Esqueleto className="h-9 w-36 rounded-lg" />
        <Esqueleto className="h-9 w-24 rounded-md" />
      </ZonaDeCarga>
      <EsqueletoTarjetasDeMateria />
    </div>
  )
}

/** Las tareas guardadas: una tarjeta por tarea, con su acción principal abajo. */
export function EsqueletoListaDeTareas() {
  return (
    <ZonaDeCarga etiqueta={PANEL_DOCENTE.cargando.tareas} className="grid gap-3 lg:grid-cols-2">
      {[0, 1, 2, 3].map((tarea) => (
        <div key={tarea} className="flex flex-col gap-3 rounded-lg border border-borde p-4">
          <span className="space-y-2">
            <Esqueleto className="h-4 w-56 max-w-full" />
            <Esqueleto className="h-3 w-44 max-w-full" />
          </span>
          <Esqueleto className="h-10 w-44 max-w-full rounded-md" />
        </div>
      ))}
    </ZonaDeCarga>
  )
}

/** Mis tareas entera: los dos botones de arriba y la lista. */
export function EsqueletoMisTareas() {
  return (
    <div className="space-y-4">
      <ZonaDeCarga etiqueta={PANEL_DOCENTE.cargando.tareas} className="flex flex-wrap gap-2">
        <Esqueleto className="h-10 w-32 rounded-md" />
        <Esqueleto className="h-10 w-36 rounded-md" />
      </ZonaDeCarga>
      <section className={`${TARJETA} space-y-4`}>
        <h1 className="titulo-l text-texto">{MIS_TAREAS.titulo}</h1>
        <EsqueletoListaDeTareas />
      </section>
    </div>
  )
}

/** El panel antes de saber nada: la pestaña la dice la URL, que sí se sabe. */
/** BD4 · Hoy: la grilla 2 × 2 de los accesos grandes (min-h-14 cada uno), para que al llegar la sesión nada salte. */
export function EsqueletoHoy() {
  return (
    <div className="space-y-4">
      <h1 className="sr-only">{NAVEGACION.docente.hoy}</h1>
      <ZonaDeCarga etiqueta={PANEL_DOCENTE.cargando.hoy} className="grid grid-cols-2 gap-3">
        {[0, 1, 2, 3].map((i) => (
          <Esqueleto key={i} className="min-h-14 rounded-lg" />
        ))}
      </ZonaDeCarga>
    </div>
  )
}

/**
 * EQB4.1 · «Para hoy» mientras se lee: la tarjeta con su título y filas de alto fijo (h-40), no un hueco en blanco.
 * Al llegar los datos, lo de abajo se corre lo mínimo.
 */
export function EsqueletoParaHoy() {
  return (
    <div data-reserva="para-hoy" className={`${TARJETA} h-40 overflow-hidden`}>
      <ZonaDeCarga etiqueta={PANEL_DOCENTE.cargando.paraHoy} className="space-y-3">
        {[0, 1, 2].map((fila) => (
          <div key={fila} className="flex items-center justify-between gap-3 rounded-md border border-borde px-3 py-2">
            <Esqueleto className="h-4 w-56 max-w-full" />
            <Esqueleto className="h-11 w-24 shrink-0 rounded-md" />
          </div>
        ))}
      </ZonaDeCarga>
    </div>
  )
}

export function EsqueletoPanel({ seccion }: { seccion: SeccionDocente }) {
  if (seccion === 'hoy') return <EsqueletoHoy />
  if (seccion === 'materias') return <EsqueletoMisMaterias />
  if (seccion === 'tareas') return <EsqueletoMisTareas />
  return <EsqueletoMisAlumnos />
}
