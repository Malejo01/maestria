import { notFound } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { emailDeUsuario, resumenDelPlan } from '@/lib/planes-server'
import { esDeUnCursoSinPlan } from '@/lib/plan-del-curso-server'
import { MENSAJE_CON_UN_PLAN } from '@/lib/planes'
import { INFORME_IMPRESO, PLANES_GRATIS, TITULOS as TIT, vocabularioDe } from '@/lib/textos'
import { InformeParaImprimir } from '@/components/docente/grupo/informe-para-imprimir'
import { grupoDelDocente } from '@/lib/grupo-del-docente-server'
import { etiquetaDeMateriaDe } from '@/lib/etiqueta-materia-server'

export const metadata = { title: TIT.imprimirInforme }

export const dynamic = 'force-dynamic'

/**
 * O9: el informe del grupo para imprimir. En (focus), sin la barra de la app,
 * que no va al papel (como la hoja del diagnóstico, J7). El grupo se valida en
 * el servidor: de otro docente, 404. El orden y el filtro de la planilla
 * vienen en la URL, los mismos que en la página del grupo.
 */
export default async function ImprimirInformeDelGrupo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const grupo = await grupoDelDocente(id)
  if (!grupo) notFound()
  // B1: el informe para imprimir viene con un plan pago (no en el gratis).
  const teacherId = String(grupo.teacher_id)
  // EQB20.1: el resumen trae el permiso y la modalidad en la misma lectura.
  const plan = await resumenDelPlan(teacherId, await emailDeUsuario(teacherId))
  // L40-c: en un curso del instituto (piloto) se imprime; `plan` queda para la modalidad.
  if (!plan.permiteImprimirYMoodle && !(await esDeUnCursoSinPlan(teacherId, { grupoId: Number(grupo.id) }))) {
    return (
      <div className="mx-auto max-w-md space-y-4 p-6 text-center">
        {/* EQB39.3 · El mismo «Volver» de la hoja con plan: sin él no hay salida (en (focus) no hay barra). */}
        <div className="text-left">
          <Link href={`/teacher/grupos/${grupo.id}`} className="nota inline-flex min-h-11 items-center gap-1 text-texto-suave hover:text-texto">
            <ArrowLeft aria-hidden="true" className="size-4" strokeWidth={TRAZO_ICONO} />{' '}
            {plan.modalidad === 'particular' ? INFORME_IMPRESO.volverParticular : vocabularioDe(plan.modalidad)(INFORME_IMPRESO.volver)}
          </Link>
        </div>
        <h1 className="titulo-m text-texto">{INFORME_IMPRESO.boton}</h1>
        <p className="cuerpo text-texto">{MENSAJE_CON_UN_PLAN}</p>
        <Link href="/precios" className="cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion underline">
          {PLANES_GRATIS.irAPrecios}
        </Link>
      </div>
    )
  }
  const materia = await etiquetaDeMateriaDe(grupo.teacher_id, Number(grupo.teacher_program_id), grupo.subject_name).catch(
    () => grupo.subject_name,
  )
  return <InformeParaImprimir grupoId={Number(grupo.id)} nombre={grupo.name} materia={materia} modalidad={plan.modalidad} />
}
