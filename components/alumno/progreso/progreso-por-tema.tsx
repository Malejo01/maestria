'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { Boton, BOTONES_QUE_PARTEN } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { CargaFallida } from '@/components/carga-fallida'
import { useToast } from '@/hooks/use-toast'
import { pedirJson } from '@/lib/pedir-json'
import { errorParaMostrar } from '@/lib/sesion-vencida'
import { useAntesDePracticar } from '@/components/antes-de-practicar'
import { PracticarTema, PREGUNTAS_POR_TEMA } from '@/components/alumno/practicar-tema'
import { AvisoDeArmado } from '@/components/alumno/aviso-de-armado'
import { aiCutoffMessage } from '@/lib/ai-cutoff-message'
import { grupoParaPracticar, type EstadoParaElAlumno, type TemaDelProgreso, type TopeDelInvitado } from '@/lib/progreso-del-alumno'
import type { StudentClassroom } from '@/lib/types'
import { useAppStore } from '@/lib/store'
import { SESION_VENCIDA, PROGRESO_POR_TEMA as T } from '@/lib/textos'
import { temaCortoParaAlumno, nombreDeTemaParaAlumno } from '@/lib/tema-corto'
import { cn } from '@/lib/utils'

const CLASES: Record<EstadoParaElAlumno, string> = {
  bien: 'bg-logrado-fondo text-logrado',
  regular: 'border border-borde bg-superficie-tarjeta text-texto',
  a_reforzar: 'bg-flojo-fondo text-flojo',
  poco: 'border border-borde bg-superficie-tarjeta text-texto-suave',
}

/** Cuántos temas se ven de entrada; el resto, detrás de «Ver todos los temas». */
export const TEMAS_A_LA_VISTA_DEL_ALUMNO = 6

/**
 * AZ2 · «Por tema» en Mi progreso: bien, regular o a reforzar, sin nota ni
 * porcentaje, con «Practicar esto» y de dónde sale (tareas o práctica, AO3).
 * La regla es la que ve el docente (lib/progreso-del-alumno.ts).
 */
export function ProgresoPorTema({ invitado = false }: { invitado?: boolean }) {
  const [temas, setTemas] = useState<TemaDelProgreso[] | null>(null)
  const [grupos, setGrupos] = useState<StudentClassroom[]>([])
  const [tope, setTope] = useState<TopeDelInvitado | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    let vigente = true
    void (async () => {
      const res = await pedirJson<{ temas?: TemaDelProgreso[] }>('/api/student/progreso')
      if (!vigente) return
      if ('error' in res) return setError(errorParaMostrar(res) ?? SESION_VENCIDA.sinProgreso)
      // Los grupos y el tope son para «Practicar esto»; si fallan, la lista se ve igual y sólo falta ese botón.
      const [aulas, practica] = await Promise.all([
        pedirJson<{ classrooms?: StudentClassroom[]; viewer?: unknown }>('/api/student/classrooms'),
        invitado ? pedirJson<{ invitado?: boolean; quedan?: number; gruposApagados?: number[] }>('/api/student/guest/practica') : Promise.resolve(null),
      ])
      if (!vigente) return
      setGrupos('error' in aulas ? [] : (aulas.data.classrooms ?? []))
      // Para la franja «Tu sesión venció»: una invitada sin grupo no tiene docente a quien pedirle nada.
      // Sin `viewer` la lista viene vacía porque venció la sesión: no dice nada de sus grupos.
      if (invitado && !('error' in aulas) && aulas.data.viewer) {
        if (aulas.data.classrooms?.length) delete document.documentElement.dataset.invitadoSinGrupo
        else document.documentElement.dataset.invitadoSinGrupo = ''
      }
      setTope(practica && !('error' in practica) && typeof practica.data.quedan === 'number' ? { quedan: practica.data.quedan, apagados: practica.data.gruposApagados ?? [] } : null)
      setError(null)
      setTemas(res.data.temas ?? [])
    })()
    return () => {
      vigente = false
    }
  }, [intento, invitado])

  if (error === SESION_VENCIDA.sinProgreso) return <p className="cuerpo-s rounded-lg border border-borde bg-superficie-tarjeta p-4 text-texto">{error}</p>
  if (error) return <CargaFallida delAlumno que={T.queCargamos} detalle={error} onReintentar={() => { setError(null); setIntento((n) => n + 1) }} />
  if (!temas) {
    return (
      <div role="status" className="flex items-center gap-2 py-8 text-texto-suave">
        <Cargando className="size-5 text-accion" />
        <span className="cuerpo-s">{T.cargando}</span>
      </div>
    )
  }
  if (temas.length === 0) {
    return (
      <EstadoVacio
        titulo={T.vacio.titulo}
        detalle={T.vacio.detalle}
        accion={
          <Boton asChild>
            <Link href="/aulas">{T.vacio.accion}</Link>
          </Boton>
        }
      />
    )
  }
  return <ListaDeTemas temas={temas} grupos={grupos} invitado={invitado} tope={tope} />
}

function ListaDeTemas({ temas, grupos, invitado, tope }: { temas: TemaDelProgreso[]; grupos: StudentClassroom[]; invitado: boolean; tope: TopeDelInvitado | null }) {
  const [armando, setArmando] = useState<string | null>(null)
  // BE6: cuántas preguntas arma el tema que está armando (para el aviso).
  const [cuantas, setCuantas] = useState(PREGUNTAS_POR_TEMA)
  const [todos, setTodos] = useState(false)
  const encabezado = useRef<HTMLHeadingElement>(null)
  const visibles = todos ? temas : temas.slice(0, TEMAS_A_LA_VISTA_DEL_ALUMNO)
  return (
    <section aria-labelledby="progreso-por-tema" className="flex flex-col gap-3">
      <div>
        <h2 id="progreso-por-tema" ref={encabezado} tabIndex={-1} className="cuerpo font-bold text-texto focus:outline-none">
          {T.titulo}
        </h2>
        <p className="cuerpo-s text-texto-suave">{T.detalle}</p>
      </div>
      <AvisoDeArmado preguntas={armando !== null ? cuantas : undefined} />
      <ul role="list" id="lista-de-temas" className="flex flex-col gap-3">
        {visibles.map((t) => {
          const clave = `${t.materia}|${t.tema}`
          return (
            <li key={clave} className={cn('flex min-w-0 flex-col gap-2 rounded-lg border border-borde bg-superficie-tarjeta p-3 [overflow-wrap:anywhere]', BOTONES_QUE_PARTEN)}>
              <div className="min-w-0">
                <p title={nombreDeTemaParaAlumno(t.tema)} className="cuerpo-s break-words font-semibold text-texto">
                  {temaCortoParaAlumno(t.tema)}
                </p>
                <p className="nota text-texto-suave">{t.materia}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {/* Un rótulo, no un selector: sin borde ni flecha. */}
                <span className={cn('nota inline-flex items-center rounded-sm px-2 py-1 font-semibold', CLASES[t.estado])}>{T.estados[t.estado]}</span>
                <span className="nota text-texto-suave">{T.explicacion[t.estado]}</span>
              </div>
              {t.origen && <p className="nota text-texto-suave">{T.origen(t.origen.tareas, t.origen.practicas)}</p>}
              {t.estado !== 'bien' && (() => {
                const bloqueado = armando !== null && armando !== clave
                // Si el tema es del temario de un grupo, se practica con su nivel, grado y temario.
                const delGrupo = grupoParaPracticar(t.tema, grupos, invitado ? (tope ?? { quedan: 0, apagados: [] }) : null, t.materia, t.grupoId)
                const alCambiar = (a: boolean) => {
                  setArmando(a ? clave : null)
                  if (a) setCuantas(delGrupo ? PREGUNTAS_POR_TEMA : 3)
                }
                if (delGrupo) {
                  return <PracticarTema classroom={delGrupo.grupo} tema={delGrupo.tema} bloqueado={bloqueado} alCambiar={alCambiar} />
                }
                // El invitado sólo practica el temario de su grupo; quien tiene cuenta, también por su cuenta.
                return invitado ? null : <PracticarEsto materia={t.materia} tema={t.tema} bloqueado={bloqueado} alCambiar={alCambiar} />
              })()}
            </li>
          )
        })}
      </ul>
      {temas.length > TEMAS_A_LA_VISTA_DEL_ALUMNO && (
        <Boton
          variante="secundario"
          aria-expanded={todos}
          aria-controls="lista-de-temas"
          onClick={() => {
            // Al plegar, el foco vuelve al encabezado: el botón sigue ahí abajo, pero la lista ya no.
            if (todos) encabezado.current?.focus()
            setTodos((v) => !v)
          }}
          className="self-start"
        >
          {todos ? T.verMenos : T.verTodos(temas.length)}
        </Boton>
      )}
    </section>
  )
}

/** «Practicar esto»: una práctica corta de ese tema, igual que «Entrenar» en «A reforzar». */
function PracticarEsto({ materia, tema, bloqueado, alCambiar }: { materia: string; tema: string; bloqueado: boolean; alCambiar: (armando: boolean) => void }) {
  const enCurso = useRef(false)
  const [armando, setArmando] = useState(false)
  const { toast } = useToast()
  const startQuiz = useAppStore((s) => s.startQuiz)
  const getUsedQuestionIds = useAppStore((s) => s.getUsedQuestionIds)
  const userProfile = useAppStore((s) => s.userProfile)
  const { antes, aviso } = useAntesDePracticar()

  async function practicar() {
    if (enCurso.current || bloqueado) return
    enCurso.current = true
    setArmando(true)
    alCambiar(true)
    // Sin nivel y grado del perfil no se inventan: el botón ni se dibuja (ver más abajo).
    const nivel = userProfile?.nivel
    const grado = userProfile?.grado
    if (!nivel || !grado) return
    const topics = [{ id: tema, name: tema }]
    try {
      const respuesta = await fetch('/api/generate-quiz', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          subject: materia,
          nivel,
          grado,
          difficulty: 'intermedio',
          topics,
          mode: 'practico',
          questionCount: 3,
          previousQuestionIds: getUsedQuestionIds(),
        }),
      })
      const corte = await aiCutoffMessage(respuesta)
      const datos = await respuesta.json().catch(() => null)
      if (!respuesta.ok || !datos?.questions?.length) {
        toast({ title: T.sinPractica, description: corte ?? undefined, variant: 'destructive' })
        return
      }
      startQuiz({ subject: materia, subjectName: materia, nivel, grado, topics, mode: 'practico', questionCount: datos.questions.length }, datos.questions)
    } catch {
      toast({ title: T.sinPractica, variant: 'destructive' })
    } finally {
      enCurso.current = false
      setArmando(false)
      alCambiar(false)
    }
  }

  if (!userProfile?.nivel || !userProfile?.grado) return null
  return (
    <>
      <Boton variante="secundario" onClick={() => antes(() => void practicar())} disabled={armando || bloqueado} aria-busy={armando} className="self-start">
        {armando ? T.practicando : T.practicar}
      </Boton>
      {aviso}
    </>
  )
}
