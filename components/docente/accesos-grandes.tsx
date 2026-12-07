'use client'

import { useCallback, useRef, useState } from 'react'
import Link from 'next/link'
import { ClipboardList, Sparkles, UserPlus, Users, type LucideIcon } from 'lucide-react'
import { BuscadorDeAlumnos } from '@/components/docente/buscador-de-alumnos'
import { Aparecer } from '@/components/sistema/aparecer'
import { Boton } from '@/components/sistema/boton'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import type { AlumnoBuscable } from '@/lib/buscar-alumno'
import { pedirJson } from '@/lib/pedir-json'
import { ACCESOS_GRANDES as T } from '@/lib/textos'
import { cn } from '@/lib/utils'

/**
 * AN3 · La primera pantalla del docente: cuatro accesos grandes (Generar,
 * Agregar alumno, Mis tareas y Mis alumnos o Mis cursos) y el buscador de
 * alumnos de AN0. Nada más. Grilla 2 × 2 en el celular, botones de 56 px o más.
 *
 * `vista` sale del perfil de inicio (AN1): con «Los dos» el llamador pasa la
 * que corresponde a la modalidad, así siempre son cuatro y entran en 390 px.
 *
 * El buscador lee los alumnos recién al enfocarlo, con la lectura que ya usa
 * «Alumnos» (`/api/teacher/alumnos`): el inicio no la pide si nadie busca.
 */
export function AccesosGrandes({ vista }: { vista: 'alumnos' | 'grupos' | null }) {
  const lista = vista === 'alumnos'
  const [alumnos, setAlumnos] = useState<AlumnoBuscable[]>([])
  const [lectura, setLectura] = useState<'sin-pedir' | 'cargando' | 'fallo' | 'lista'>('sin-pedir')
  const pedido = useRef(false)

  const leerAlumnos = useCallback(async () => {
    if (pedido.current) return
    pedido.current = true
    setLectura('cargando')
    const res = await pedirJson<{ alumnos: AlumnoBuscable[] }>('/api/teacher/alumnos')
    if ('error' in res) {
      pedido.current = false
      setLectura('fallo')
    } else {
      setAlumnos(res.data.alumnos ?? [])
      setLectura('lista')
    }
  }, [])

  return (
    <Aparecer>
      <section aria-label={T.etiqueta} className="space-y-3" data-accesos-grandes>
        <div className="grid grid-cols-2 gap-3">
          <Acceso href="/teacher?seccion=tareas&armar=1" icono={Sparkles} recorrido="acceso-generar" principal>
            {T.generar}
          </Acceso>
          <Acceso href="/teacher?seccion=alumnos&vista=alumnos&agregar=1" icono={UserPlus} recorrido="alumno">
            {T.agregarAlumno}
          </Acceso>
          <Acceso href="/teacher?seccion=tareas" icono={ClipboardList} recorrido="acceso-mis-tareas">
            {T.misTareas}
          </Acceso>
          {vista === null ? (
            // Mientras no se sabe cuál es (perfil y modalidad sin leer): mismo alto, sin saltos ni cambios de texto.
            <div aria-hidden="true" data-acceso-pendiente className="min-h-14 rounded-lg border border-borde bg-superficie-suave" />
          ) : (
            <Acceso
              href={`/teacher?seccion=alumnos&vista=${vista}`}
              icono={Users}
              recorrido={lista ? 'acceso-mis-alumnos' : 'acceso-mis-cursos'}
            >
              {lista ? T.misAlumnos : T.misCursos}
            </Acceso>
          )}
        </div>
        {/* AT6a: en el celular el buscador es la lupa de la barra (Alumnos, tareas y ayuda); acá sólo en pantallas más grandes. La lectura sale al enfocar o tocar el campo. */}
        <div className="max-sm:hidden" onFocusCapture={() => void leerAlumnos()} onPointerDownCapture={() => void leerAlumnos()}>
          <BuscadorDeAlumnos alumnos={alumnos} />
        </div>
        {lectura === 'cargando' && (
          <p role="status" aria-busy="true" className="nota text-texto-suave">
            {T.buscador.cargando}
          </p>
        )}
        {lectura === 'fallo' && (
          <div role="alert" className="flex flex-wrap items-center gap-3">
            <p className="nota text-flojo">{T.buscador.fallo}</p>
            <Boton variante="secundario" onClick={() => void leerAlumnos()}>
              {T.buscador.reintentar}
            </Boton>
          </div>
        )}
      </section>
    </Aparecer>
  )
}

function Acceso({
  href,
  icono: Icono,
  recorrido,
  principal = false,
  children,
}: {
  href: string
  icono: LucideIcon
  recorrido: string
  principal?: boolean
  children: string
}) {
  return (
    <Link
      href={href}
      data-recorrido={recorrido}
      className={cn(
        'cuerpo flex min-h-14 items-center gap-3 rounded-lg border px-4 py-3 font-bold transition-colors',
        principal
          ? 'border-accion bg-accion text-texto-sobre-accion hover:bg-accion-hover'
          : 'border-borde-fuerte bg-superficie-tarjeta text-texto hover:border-texto',
      )}
    >
      <Icono aria-hidden="true" strokeWidth={TRAZO_ICONO} className="size-6 shrink-0" />
      <span className="min-w-0">{children}</span>
    </Link>
  )
}
