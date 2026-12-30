'use client'

import Link from 'next/link'
import type { PlanDelPanel } from '@/components/docente/use-plan-docente'
import { CONTADOR_DE_CURSO, DISTINTIVO_DEL_PLAN, EMPEZAR_CON_UN_CURSO, PLAN } from '@/lib/textos'
import { fechaConCeroYAnioAR, fechaCortaConCeroAR, fechaCortaAR } from '@/lib/fecha-ar'

const T = PLAN.contador

const fechaCorta = (iso: string) => fechaCortaConCeroAR(iso)

/**
 * El texto del contador, o null si no corresponde mostrar nada.
 *
 *   gratis, particular        "2 de 2 alumnos · plan gratis"
 *   gratis, curso             "19 alumnos en tu curso (entran hasta 35 con el link) · plan gratis"
 *   gratis, sin dato          "Particulares 1 de 2 · Curso 18 de 35"
 *                             (sin alumnos de curso: "1 de 2 alumnos · plan gratis")
 *   prueba   "6 de 10 alumnos · prueba, quedan 18 días"
 *   activo   "12 de 15 alumnos · tu plan vence el 15/12/2026"
 *   vencido  "12 de 15 alumnos · tu plan venció el 15/12"
 *
 * AC3: nunca «5 de 2»: en el gratis con curso se cuentan por separado, y si un
 * particular conserva más de los que entran, se dice cuántos sin el cupo.
 */
export function textoDelContador(datos: PlanDelPanel | null): string | null {
  return contadorDelPlan(datos)?.texto ?? null
}

/**
 * El texto y si está en el tope (el único caso en naranja).
 * EQB29.2: en el gratis de un curso el tope que avisa es el del link; con los 2 por nombre usados el curso
 * sigue entrando. Por nombre solo avisa si se pasó.
 */
export function contadorDelPlan(datos: PlanDelPanel | null): { texto: string; lleno: boolean } | null {
  const plan = datos?.plan
  if (!plan || plan.estado === 'exento' || plan.cupo === null) return null
  if (plan.estado === 'gratis') return contadorDelGratis(plan)
  const texto = textoFueraDelGratis(plan)
  return texto === null ? null : { texto, lleno: plan.alumnos >= plan.cupo }
}

function contadorDelGratis(plan: NonNullable<PlanDelPanel['plan']>): { texto: string; lleno: boolean } {
  const cupo = plan.cupoGratis
  const lugares = plan.lugares
  // Curso: siempre la frase del curso, haya entrado alguien por el link o no (C497). Sin dato, B1: con alumnos de curso, por separado.
  if (lugares && (plan.modalidad === 'curso' || (plan.modalidad !== 'particular' && lugares.curso > 0))) {
    const porTipo = plan.modalidad === 'curso' ? CONTADOR_DE_CURSO.porTipo : T.porTipo
    return {
      texto: porTipo(lugares.particulares, cupo, lugares.curso, plan.alumnosPorCurso),
      lleno: (plan.modalidad === 'curso' ? lugares.particulares > cupo : lugares.particulares >= cupo) || lugares.curso >= plan.alumnosPorCurso,
    }
  }
  const alumnos = plan.modalidad === 'particular' || !lugares ? plan.alumnos : lugares.particulares
  // Un particular que ya tenía más de los que entran los conserva: sin «3 de 2».
  if (alumnos > cupo) return { texto: `${T.soloAlumnos(alumnos)} · ${T.gratis} ${T.permite(cupo)}`, lleno: true }
  return { texto: `${T.alumnos(alumnos, cupo)} · ${T.gratis}`, lleno: plan.modalidad !== 'curso' && alumnos >= cupo }
}

function textoFueraDelGratis(plan: NonNullable<PlanDelPanel['plan']>): string | null {
  if (plan.cupo === null) return null
  const alumnos = T.alumnos(plan.alumnos, plan.cupo)
  if (plan.estado === 'prueba') return `${alumnos} · ${T.prueba(plan.venceEl ? plan.diasRestantes : null)}`
  if (plan.estado === 'vencido') {
    // En solo lectura el cupo del plan que terminó ya no rige ("3 de 10"
    // confunde): sólo cuántos tiene y cuándo terminó.
    const cuantos = T.soloAlumnos(plan.alumnos)
    if (!plan.venceEl) return cuantos
    const fecha = fechaCorta(plan.venceEl)
    return `${cuantos} · ${plan.nivel === 0 ? T.pruebaTermino(fecha) : T.vencio(fecha)}`
  }
  if (!plan.venceEl) return alumnos
  return `${alumnos} · ${T.vence(fechaConCeroYAnioAR(plan.venceEl))}`
}

/**
 * G6: arriba del panel, discreto: "12 de 15 alumnos · tu plan vence el 15/12/2026".
 * Los alumnos se cuentan como el cupo (invitados e invitaciones pendientes
 * incluidos). Con la cuenta exenta, o sin la 026, no se muestra nada.
 */
export function ContadorDelPlan({ datos, conTareas = false }: { datos: PlanDelPanel | null; /** L52 (C630): en «Hoy», con las tareas del gratis agotadas, se dice acá. */ conTareas?: boolean }) {
  const contador = contadorDelPlan(datos)
  if (!contador) return null
  const plan = datos?.plan
  const sinTareas = conTareas && plan?.estado === 'gratis' && plan.cuestionarios !== null && plan.cuestionarios >= plan.topeCuestionarios
  const lleno = contador.lleno || sinTareas
  const agotadas = sinTareas ? DISTINTIVO_DEL_PLAN.teQuedan(0, plan.topeCuestionarios) : null
  // AC3: naranja sólo en el tope.
  // EQB29.2b · También en el tope: es cuando más sirve.
  const verPlanes = datos?.plan.estado === 'gratis' && datos.plan.modalidad === 'curso'
  // L43 · C557: pasada del tope, la línea lleva a los planes (en curso ya está el enlace de arriba).
  const pasada = !verPlanes && datos?.plan.estado === 'gratis' && datos.plan.alumnos > datos.plan.cupoGratis && contador.lleno
  return (
    <p className={`nota ${lleno ? 'font-semibold text-flojo' : 'text-texto-suave'}`} aria-live="polite" data-lleno={lleno ? 'si' : 'no'}>
      {contador.texto}
      {agotadas && ` · ${agotadas}`}
      {agotadas && plan?.vuelveEl && ` · ${DISTINTIVO_DEL_PLAN.volvesAArmar(fechaCortaAR(plan.vuelveEl))}`}
      {verPlanes && (
        <>
          {' · '}
          {/* `py-3` agranda el toque sin mover la línea (es un link en el texto). */}
          <Link href="/precios" className="py-3 font-semibold text-accion underline underline-offset-4">
            {EMPEZAR_CON_UN_CURSO.verQueIncluye}
          </Link>
        </>
      )}
      {(pasada || (sinTareas && !verPlanes)) && (
        <>
          {' · '}
          <Link href="/precios" className="inline-flex min-h-11 items-center font-semibold text-accion underline underline-offset-4">
            {T.verPlanes}
          </Link>
        </>
      )}
    </p>
  )
}
