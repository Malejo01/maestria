'use client'

import Link from 'next/link'
import { useState } from 'react'
import { Check, ClipboardPlus, Copy, MessageCircle, ListChecks, MoreHorizontal, UserRound } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { EnlaceExterno } from '@/components/sistema/enlace-externo'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { usePantallaAncha } from '@/hooks/use-pantalla-ancha'
import { hrefDeArmarParaAlumno } from '@/lib/tarea-para-alumno'
import { urlDeRevisionDelAlumno } from '@/lib/revision-del-alumno'
import { linkDeWhatsAppA } from '@/lib/mensajes-whatsapp'
import { MENSAJES_WHATSAPP, PAGINA_DEL_GRUPO } from '@/lib/textos'

const T = PAGINA_DEL_GRUPO.tareas.planilla
const W = MENSAJES_WHATSAPP.botones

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
  recordatorio,
}: {
  nombre: string
  userId: string
  tareaId: number
  materiaId: number | null
  entrego: boolean
  /** EQB2.2 · El mensaje de «Recordarle»: por debajo de `sm` los botones salen de la fila y van acá, en el menú. */
  recordatorio?: string
}) {
  const ancha = usePantallaAncha()
  const [copiado, setCopiado] = useState<'nada' | 'si' | 'fallo'>('nada')
  async function copiar() {
    try {
      await navigator.clipboard.writeText(recordatorio ?? '')
      setCopiado('si')
    } catch {
      setCopiado('fallo')
    }
  }
  return (
    <span className="absolute right-1 top-1 sm:static sm:ml-auto print:hidden" data-acciones-de-fila>
      <DropdownMenu modal={false} onOpenChange={(abre) => abre && setCopiado('nada')}>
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
          {recordatorio && !ancha && (
            <>
              <DropdownMenuItem asChild className={`${ITEM} sm:hidden`}>
                <EnlaceExterno href={linkDeWhatsAppA(recordatorio, null)} conIcono={false} destino="WhatsApp" data-recordarle-del-menu>
                  <MessageCircle aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                  {W.recordarle}
                </EnlaceExterno>
              </DropdownMenuItem>
              <DropdownMenuItem
                className={`${ITEM} sm:hidden`}
                onSelect={(e) => {
                  e.preventDefault()
                  void copiar()
                }}
              >
                {copiado === 'si' ? <Check aria-hidden="true" strokeWidth={TRAZO_ICONO} /> : <Copy aria-hidden="true" strokeWidth={TRAZO_ICONO} />}
                {W.copiar}
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {/* El aviso de «copiado» se dice una vez, acá afuera (el ítem del menú no cambia de texto: no se lee dos veces). */}
      <span role="status" className="sr-only">
        {copiado === 'si' ? W.copiado : copiado === 'fallo' ? W.noSePudoCopiar : ''}
      </span>
    </span>
  )
}
