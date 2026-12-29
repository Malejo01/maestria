'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'
import { Check, ClipboardPlus, Copy, MessageCircle, ListChecks, TimerOff, MoreHorizontal, RotateCcw, UserRound } from 'lucide-react'
import { Boton } from '@/components/sistema/boton'
import { EnlaceExterno } from '@/components/sistema/enlace-externo'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { usePantallaAncha } from '@/hooks/use-pantalla-ancha'
import { hrefDeArmarParaAlumno } from '@/lib/tarea-para-alumno'
import { urlDeRevisionDelAlumno } from '@/lib/revision-del-alumno'
import { linkDeWhatsAppA } from '@/lib/mensajes-whatsapp'
import { MENSAJES_WHATSAPP, OTRO_INTENTO, PAGINA_DEL_GRUPO } from '@/lib/textos'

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
  otroIntento,
  quitarPlazo,
}: {
  nombre: string
  userId: string
  tareaId: number
  materiaId: number | null
  entrego: boolean
  /** EQB2.2 · El mensaje de «Recordarle»: por debajo de `xl` los botones salen de la fila y van acá, en el menú. */
  recordatorio?: string
  /** EQE6.1 · «Darle otro intento» (o más tiempo, si no la hizo); recibe el foco que hay que devolver al cerrar. */
  otroIntento?: { etiqueta: string; abrir: (volverA: HTMLElement | null) => void }
  /** EQE6.1 · Tiene su propio plazo en una tarea que ya cerró: se le puede sacar. */
  quitarPlazo?: () => void
}) {
  const ancha = usePantallaAncha()
  const disparador = useRef<HTMLButtonElement>(null)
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
    <span className="absolute right-1 top-1 xl:static xl:ml-auto print:hidden" data-acciones-de-fila>
      <DropdownMenu modal={false} onOpenChange={(abre) => abre && setCopiado('nada')}>
        <DropdownMenuTrigger asChild>
          <Boton ref={disparador} variante="icono" aria-label={T.masAcciones(nombre)}>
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
          {otroIntento && (
            <DropdownMenuItem className={ITEM} onSelect={() => otroIntento.abrir(disparador.current)}>
              <RotateCcw aria-hidden="true" strokeWidth={TRAZO_ICONO} />
              {otroIntento.etiqueta}
            </DropdownMenuItem>
          )}
          {quitarPlazo && (
            <DropdownMenuItem className={ITEM} onSelect={quitarPlazo}>
              <TimerOff aria-hidden="true" strokeWidth={TRAZO_ICONO} />
              {OTRO_INTENTO.quitar}
            </DropdownMenuItem>
          )}
          {recordatorio && !ancha && (
            <>
              <DropdownMenuItem asChild className={`${ITEM} xl:hidden`}>
                <EnlaceExterno href={linkDeWhatsAppA(recordatorio, null)} conIcono={false} destino="WhatsApp" data-recordarle-del-menu>
                  <MessageCircle aria-hidden="true" strokeWidth={TRAZO_ICONO} />
                  {W.recordarle}
                </EnlaceExterno>
              </DropdownMenuItem>
              <DropdownMenuItem
                className={`${ITEM} xl:hidden`}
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
