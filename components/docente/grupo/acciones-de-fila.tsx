'use client'

import Link from 'next/link'
import { ClipboardPlus, ListChecks, MoreHorizontal, UserRound } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { hrefDeArmarParaAlumno } from '@/lib/tarea-para-alumno'
import { urlDeRevisionDelAlumno } from '@/lib/revision-del-alumno'
import { PAGINA_DEL_GRUPO } from '@/lib/textos'

const T = PAGINA_DEL_GRUPO.tareas.planilla

const ITEM = 'min-h-11 cursor-pointer gap-3 rounded-sm px-3 cuerpo-s text-texto focus:bg-superficie-suave focus:text-texto'

/**
 * CI4 · El menú «…» de una fila de «Quién hizo»: sus respuestas (solo si entregó),
 * su ficha y armarle una tarea (con la materia del grupo, como la ficha). El nombre
 * y WhatsApp siguen a la vista. No se imprime.
 */
export function AccionesDeFila({
  nombre,
  userId,
  tareaId,
  materiaId,
  entrego,
}: {
  nombre: string
  userId: string
  tareaId: number
  materiaId: number | null
  entrego: boolean
}) {
  return (
    <span className="absolute right-1 top-1 sm:static sm:ml-auto print:hidden" data-acciones-de-fila>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Boton variante="icono" aria-label={T.masAcciones(nombre)}>
            <MoreHorizontal aria-hidden="true" strokeWidth={TRAZO_ICONO} />
          </Boton>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56 rounded-lg border-borde-fuerte p-2">
          {entrego && (
            <DropdownMenuItem asChild className={ITEM}>
              <Link href={urlDeRevisionDelAlumno(userId, tareaId)}>
                <ListChecks aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                {T.accionesDeFila.respuestas}
              </Link>
            </DropdownMenuItem>
          )}
          <DropdownMenuItem asChild className={ITEM}>
            <Link href={`/teacher/alumnos/${encodeURIComponent(userId)}`}>
              <UserRound aria-hidden="true" strokeWidth={TRAZO_ICONO} />
              {T.accionesDeFila.ficha}
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild className={ITEM}>
            <Link href={hrefDeArmarParaAlumno({ materiaId, alumnoId: userId })}>
              <ClipboardPlus aria-hidden="true" strokeWidth={TRAZO_ICONO} />
              {T.accionesDeFila.armar}
            </Link>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </span>
  )
}
