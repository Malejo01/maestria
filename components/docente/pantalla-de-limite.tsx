'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Boton } from '@/components/sistema/boton'
import { hayComoPagar, OpcionesDePago } from '@/components/docente/opciones-de-pago'
import { MuroDelTercerAlumno } from '@/components/docente/muro-del-tercer-alumno'
import { fechaLargaAR, horaAR } from '@/lib/fecha-ar'
import { cupoDeNivel, MENSAJE_SOLO_PARTICULAR, type CuerpoDeBloqueo } from '@/lib/planes'
import { PLAN } from '@/lib/textos'

const T = PLAN.limite

type ArmarConElegidas = { n: number; onArmar: () => void }

/** Título y bajada de la pantalla según por qué se frenó. */
export function textosDelLimite(bloqueo: CuerpoDeBloqueo): { titulo: string; detalle: string } {
  const { plan } = bloqueo
  const siguiente = plan.siguiente

  if (plan.motivo === 'vencido' || (plan.motivo === 'sin_cupo' && plan.cupo === null)) {
    return { titulo: PLAN.vencimiento.tituloPlan, detalle: T.vencido(plan.cupoGratis) }
  }
  if (plan.motivo === 'tope_cuestionarios') {
    return {
      titulo: T.tituloCuestionarios(plan.cuestionarios ?? plan.topeCuestionarios, plan.topeCuestionarios),
      detalle: T.detalleCuestionarios(plan.topeCuestionarios, siguiente?.nivel ?? null, siguiente ? cupoDeNivel(siguiente.nivel) : 0),
    }
  }
  if (plan.motivo === 'solo_particular') {
    return { titulo: T.tituloSoloParticular, detalle: `${MENSAJE_SOLO_PARTICULAR} ${T.comoSeguirEnElAula}` }
  }
  // C597 · Ninguno de los dos es un tope de alumnos.
  if (plan.motivo === 'sin_cursos') return { titulo: T.tituloSinCursos, detalle: bloqueo.error }
  if (plan.motivo === 'con_un_plan') return { titulo: T.tituloConUnPlan, detalle: bloqueo.error }
  const titulo = T.titulo(plan.alumnos, plan.cupo ?? 0)
  if (!siguiente) return { titulo, detalle: T.sinNivel }
  if (plan.estado === 'gratis') {
    return { titulo, detalle: T.detalleGratis(plan.cupoGratis, siguiente.nivel, cupoDeNivel(siguiente.nivel)) }
  }
  return { titulo, detalle: T.detalle(siguiente.nivel) }
}

/**
 * G3, "al excederse": el docente intentó sumar un alumno por encima del cupo,
 * generar con el plan vencido o pasar el tope de cuestionarios del gratis
 * (H7). Cuántos tiene, cuál es su tope, cuánto cuesta lo siguiente —por mes y
 * el pase— y el botón al pago, si el link existe.
 */
export function PantallaDeLimite({
  bloqueo,
  destino,
  materiaDelAlta,
  alIr,
  bajoSeguirGratis,
  conBanco,
  armarConElegidas,
  onVolver,
}: {
  bloqueo: CuerpoDeBloqueo
  /** EQB29.1 · El curso del alta que se frenó, para el muro. */
  destino?: number | null
  /** EQB31.2 · La materia de ese alta. */
  materiaDelAlta?: number
  alIr?: () => void
  /** L66 · Para el muro del tercer alumno: lo que va debajo de «Podés seguir gratis…». */
  bajoSeguirGratis?: React.ReactNode
  /** L66 · Con el tope de tareas: hay preguntas de sobra en su banco. Sin saberlo, no se promete. */
  conBanco?: boolean
  /** L66 · Con el tope y las suficientes tildadas: armar con ellas, sin IA. */
  armarConElegidas?: ArmarConElegidas
  onVolver: () => void
}) {
  const { plan } = bloqueo
  // AB6: el docente del plan gratis que quiere sumar al 3.er alumno ve primero
  // lo que ya practicaron sus 2, y después la oferta del bloque de 5.
  if (esMuroDelTercerAlumno(bloqueo)) {
    const bloque = plan.siguiente?.nivel === 1 ? (plan.siguiente.mensual?.monto ?? null) : null
    return <MuroDelTercerAlumno cupoGratis={plan.cupoGratis} alumnos={plan.alumnos} precioBloque={bloque} modalidad={plan.modalidad} alumnosPorCurso={plan.alumnosPorCurso} destino={destino} materiaDelAlta={materiaDelAlta} alIr={alIr} bajoSeguirGratis={bajoSeguirGratis} onVolver={onVolver} />
  }
  const { titulo, detalle } = textosDelLimite(bloqueo)
  // L66: con cómo pagar, el pago es el botón principal y el camino del banco queda al lado.
  const delBanco = plan.siguiente && hayComoPagar(plan.siguiente) ? 'secundario' : 'principal'
  const conBarra = plan.motivo === 'tope_cuestionarios' || (plan.motivo === 'sin_cupo' && plan.cupo !== null)

  return (
    <div className="flex flex-col gap-4">
      <div className="space-y-1">
        <DialogTitle className="text-texto">{titulo}</DialogTitle>
        <DialogDescription className="text-texto-suave">{detalle}</DialogDescription>
      </div>

      {plan.motivo === 'tope_cuestionarios' && (
        <div className="cuerpo-s space-y-1 text-texto">
          {plan.vuelveEl && <p>{T.vuelveEl(fechaLargaAR(plan.vuelveEl), horaAR(plan.vuelveEl))}</p>}
          <p>{conBanco || armarConElegidas ? T.mientrasTantoConBanco : T.mientrasTanto}</p>
        </div>
      )}

      {conBarra && (
        <div className="h-2 w-full overflow-hidden rounded-full bg-superficie-suave" role="img" aria-label={titulo}>
          <div className="h-full w-full rounded-full bg-flojo" />
        </div>
      )}

      {/* Las opciones son bloques de alumnos: no abren otro curso. */}
      {plan.motivo !== 'sin_cursos' && plan.siguiente && <OpcionesDePago opcion={plan.siguiente} destacarLaUnica={plan.motivo === 'tope_cuestionarios'} />}

      {plan.motivo === 'tope_cuestionarios' &&
        (armarConElegidas ? (
          <Boton variante={delBanco} onClick={armarConElegidas.onArmar}>
            {T.armarConElegidas(armarConElegidas.n)}
          </Boton>
        ) : conBanco ? (
          <Boton variante={delBanco} asChild>
            <Link href="/teacher/banco">{T.armarConMiBanco}</Link>
          </Boton>
        ) : null)}

      <Boton variante="secundario" onClick={onVolver}>
        {T.volver}
      </Boton>
    </div>
  )
}

/** AB6: el muro con evidencia es para el plan gratis sin cupo (sumar al alumno que no entra). */
export function esMuroDelTercerAlumno(bloqueo: CuerpoDeBloqueo): boolean {
  return bloqueo.plan.motivo === 'sin_cupo' && bloqueo.plan.estado === 'gratis' && bloqueo.plan.tipo !== 'aula'
}

/**
 * C601 · El último control que se tocó fuera de un diálogo: a él vuelve el foco al cerrar el límite. Si mientras tanto se volvió a
 * montar (generar reemplaza la pantalla), se lo busca por `data-foco-de-limite`.
 */
let ultimoControl: HTMLElement | null = null
let escuchando = false

function anotarControl(evento: Event) {
  const control = (evento.target as Element | null)?.closest?.<HTMLElement>('button, a[href]')
  if (control && !control.closest('[role="dialog"], [role="alertdialog"]')) ultimoControl = control
}

function devolverElFoco(evento: Event) {
  const marca = ultimoControl?.dataset.focoDeLimite
  const destino = ultimoControl?.isConnected ? ultimoControl : marca ? document.querySelector<HTMLElement>(`[data-foco-de-limite="${marca}"]`) : null
  if (!destino || destino.matches(':disabled')) return
  evento.preventDefault()
  destino.focus()
}

/**
 * La pantalla de límite en su propio diálogo, para los caminos que no tienen
 * uno abierto: generar desde una materia, regenerar una pregunta.
 */
export function DialogoDeLimite({
  bloqueo,
  conBanco,
  armarConElegidas,
  onCerrar,
  onCloseAutoFocus = devolverElFoco,
  abierto = bloqueo !== null,
}: {
  bloqueo: CuerpoDeBloqueo | null
  conBanco?: boolean
  armarConElegidas?: ArmarConElegidas
  /** Para cerrarlo sin vaciarlo: el contenido se queda mientras sale. */
  abierto?: boolean
  onCerrar: () => void
  /** Para quien ya sabe a dónde devolver el foco (el que abrió el diálogo que este reemplaza). */
  onCloseAutoFocus?: (event: Event) => void
}) {
  useEffect(() => {
    if (escuchando) return
    escuchando = true
    document.addEventListener('click', anotarControl, true)
  }, [])
  return (
    <Dialog open={abierto} onOpenChange={(sigue) => !sigue && onCerrar()}>
      <DialogContent className="rounded-lg border-borde sm:max-w-[560px]" onCloseAutoFocus={onCloseAutoFocus}>
        {bloqueo && <PantallaDeLimite bloqueo={bloqueo} conBanco={conBanco} armarConElegidas={armarConElegidas} onVolver={onCerrar} />}
      </DialogContent>
    </Dialog>
  )
}
