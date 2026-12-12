'use client'

import dynamic from 'next/dynamic'
import { Cargando } from '@/components/sistema/cargando'
import { CARGANDO, REVISAR_CUESTIONARIO } from '@/lib/textos'

/**
 * LS427: `TeacherQuizReview` (la revisión y edición de un cuestionario, ~63 KB
 * de fuente) sólo se necesita cuando el docente abre una revisión: dentro de un
 * diálogo («Revisá y aprobá») o al tocar «Revisar» en Mis tareas. Se importaba
 * estática desde tres pantallas que se cargan siempre (la ficha del alumno, la
 * de una invitación, «Armar diagnóstico», el panel), así que viajaba aunque
 * nadie la abriera. Acá se baja recién al abrirla; mientras llega, un estado de
 * carga con rol `status` (como el de las pestañas del grupo, LS391).
 */
export const TeacherQuizReview = dynamic(() => import('@/components/teacher-quiz-review').then((m) => m.TeacherQuizReview), {
  ssr: false,
  loading: () => (
    <p role="status" className="cuerpo-s text-texto-suave">
      {CARGANDO.pantalla}
    </p>
  ),
})

/**
 * La revisión en vivo de Mis tareas arrastra `RevisarCuestionario` y, con él,
 * las piezas de `TeacherQuizReview`: se baja al abrirla. Reemplaza la pantalla
 * entera, así que el estado de carga lo dice con su texto (igual que en
 * `subject-content`).
 */
export const RevisionEnVivo = dynamic(() => import('@/components/docente/revision-en-vivo').then((m) => m.RevisionEnVivo), {
  ssr: false,
  loading: () => (
    <p role="status" className="flex items-center justify-center gap-2 py-24 cuerpo-s text-texto-suave">
      <Cargando className="size-5" /> {REVISAR_CUESTIONARIO.abriendo}
    </p>
  ),
})
