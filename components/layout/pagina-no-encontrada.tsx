'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Boton } from '@/components/sistema/boton'
import { Isotipo } from '@/components/sistema/logo'
import { NO_ENCONTRADA } from '@/lib/textos'

/** L44 · C569: a dónde lleva el botón de cada 404 propia de la docente. */
export const LISTA_DE_LA_DOCENTE = { alumno: '/teacher?seccion=alumnos', tarea: '/teacher?seccion=tareas' } as const

/**
 * BD10 · El cuerpo de la 404. Sin datos de la persona (ni nombre ni correo):
 * la misma pantalla la ve un visitante, un alumno o alguien sin permiso de admin.
 *
 * LS228 · Una sola landmark `main`. Next dibuja esta 404 a veces sola (una ruta que no existe: no hay marco)
 * y a veces adentro del caparazón de la app (un `notFound()` de una pantalla del docente o del alumno), que ya
 * tiene su `<main id="contenido">`. El servidor no sabe cuál de los dos es, así que sale con `role="main"` (la
 * 404 sola, también sin JavaScript) y, ya en el navegador, si hay un `main` alrededor, lo suelta.
 */
export function PaginaNoEncontrada({ inicio, propia }: {
  inicio: string
  /** L44 · C569: título y botón de la pantalla que sabe qué falta. Sin el detalle del «enlace mal escrito». */
  propia?: { titulo: string; boton: string }
}) {
  const raiz = useRef<HTMLDivElement>(null)
  const [conMarco, setConMarco] = useState(false)
  useEffect(() => {
    setConMarco(Boolean(raiz.current?.parentElement?.closest('main, [role="main"]')))
  }, [])
  return (
    <div ref={raiz} role={conMarco ? undefined : 'main'} className="flex min-h-dvh items-center justify-center bg-superficie-base p-6">
      <div className="flex max-w-md flex-col items-start gap-4">
        <Isotipo size={40} decorativo />
        <h1 className="titulo-l text-texto">{propia?.titulo ?? NO_ENCONTRADA.titulo}</h1>
        {!propia && <p className="cuerpo font-normal text-texto-suave">{NO_ENCONTRADA.detalle}</p>}
        <Boton asChild>
          <Link href={inicio}>{propia?.boton ?? NO_ENCONTRADA.irAlInicio}</Link>
        </Boton>
      </div>
    </div>
  )
}
