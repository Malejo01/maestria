'use client'

import { MandarElLinkDelCurso, useEsGrupoDelCurso } from '@/components/docente/grupo-del-curso'
import { useEffect, useState } from 'react'
import { Check, Copy } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { BotonWhatsApp } from '@/components/docente/boton-whatsapp'
import { useOrigen } from '@/hooks/use-origen'
import { primerNombreDe } from '@/lib/nombres-cortos'
import { pedirJson } from '@/lib/pedir-json'
import { ONBOARDING_DOCENTE } from '@/lib/textos'
import { cn } from '@/lib/utils'

const L = ONBOARDING_DOCENTE.link

/**
 * EQB23.1 · «Mandarle el link» y «Copiar el link» de quien todavía no entró: se le reenvía, sin abrir su pantalla.
 * Es el link de la materia, el mismo que da «Agregar alumno».
 */
export function AccionesDelLink({
  nombre,
  codigo,
  mensaje,
  soloCopiar,
}: {
  nombre: string
  codigo: string
  /** EQB25.1 · El mensaje de «Mandarle el link», si no es el genérico (ya trae el link). «Copiar el link» no cambia. */
  mensaje?: string
  /** EQB27.1 · El link de un curso: solo el botón de copiar, primario y con este texto (`nombre` no se muestra). */
  soloCopiar?: { etiqueta: string }
}) {
  const [estado, setEstado] = useState<'nada' | 'copiado' | 'fallo'>('nada')
  const origen = useOrigen()
  const delCurso = useEsGrupoDelCurso(codigo)
  const link = `${origen}/aula/${codigo}`
  const primero = primerNombreDe(nombre).trim() || nombre
  // Como «Mandarle el link»: a los 3 s el botón vuelve a decir «Copiar el link».
  useEffect(() => {
    if (estado !== 'copiado') return
    const t = window.setTimeout(() => setEstado('nada'), 3000)
    return () => window.clearTimeout(t)
  }, [estado])

  async function copiar() {
    try {
      await navigator.clipboard.writeText(link)
      setEstado('copiado')
    } catch {
      setEstado('fallo')
    }
  }

  if (delCurso) return <MandarElLinkDelCurso />

  return (
    // EQB21.2 · Sin el dominio todavía (servidor e hidratación) ocupa su lugar pero no se ve ni se toca.
    <span className={cn('flex flex-wrap items-center gap-2', (!origen || delCurso === undefined) && 'invisible')} data-acciones-del-link>
      {!soloCopiar && <BotonWhatsApp sinCopiar etiqueta={L.whatsApp} para={nombre} mensaje={mensaje ?? L.mensajeWhatsApp(primero, link)} />}
      <Boton variante={soloCopiar ? 'principal' : 'secundario'} className={soloCopiar && 'h-auto min-h-11 whitespace-normal py-2'} onClick={() => void copiar()}>
        {estado === 'copiado' ? <Check aria-hidden="true" strokeWidth={TRAZO_ICONO} /> : <Copy aria-hidden="true" strokeWidth={TRAZO_ICONO} />}
        <span aria-live="polite">{estado === 'copiado' ? L.copiado : (soloCopiar?.etiqueta ?? L.copiar)}</span>
        {!soloCopiar && <span className="sr-only">: {nombre}</span>}
      </Boton>
      {estado === 'fallo' && (
        <span role="alert" className="nota w-full break-all text-flojo">
          {L.noSeCopio} {link}
        </span>
      )}
    </span>
  )
}

export interface CursoConLink {
  id: number
  name: string
  join_code: string
  status: string
  member_count: number
  /** AT3 · Los que entraron más los invitados por nombre. */
  student_count?: number
  /** EQB28.2 · false: el plan gratis no deja entrar alumnos nuevos por este link. */
  recibePorLink?: boolean
}

/** EQB27.1 · Los cursos abiertos, para copiar su link. undefined mientras se leen (o sin pedirlos); null si no se pudo. */
export function useCursosAbiertos(activo: boolean): CursoConLink[] | null | undefined {
  const [cursos, setCursos] = useState<CursoConLink[] | null | undefined>(undefined)
  useEffect(() => {
    if (!activo) return
    let vigente = true
    void pedirJson<{ classrooms: CursoConLink[] }>('/api/teacher/classrooms').then((res) => {
      if (vigente) setCursos('error' in res ? null : (res.data.classrooms ?? []).filter((c) => c.status === 'open'))
    })
    return () => {
      vigente = false
    }
  }, [activo])
  return cursos
}
