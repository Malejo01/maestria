'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { Boton } from '@/components/sistema/boton'
import { Cargando } from '@/components/sistema/cargando'
import { EstadoVacio } from '@/components/sistema/estado-vacio'
import { CargaFallida } from '@/components/carga-fallida'
import { OrigenDelTema } from '@/components/docente/origen-del-tema'
import { useToast } from '@/hooks/use-toast'
import { pedirJson } from '@/lib/pedir-json'
import type { EstadoParaElAlumno, TemaDelProgreso } from '@/lib/progreso-del-alumno'
import { useAppStore } from '@/lib/store'
import { PROGRESO_POR_TEMA as T } from '@/lib/textos'
import { temaCortoParaAlumno } from '@/lib/tema-corto'
import { cn } from '@/lib/utils'

const CLASES: Record<EstadoParaElAlumno, string> = {
  bien: 'bg-logrado-fondo text-logrado',
  regular: 'border border-borde bg-superficie-tarjeta text-texto',
  a_reforzar: 'bg-flojo-fondo text-flojo',
  poco: 'border border-borde bg-superficie-tarjeta text-texto-suave',
}

/**
 * AZ2 · «Por tema» en Mi progreso: bien, regular o a reforzar, sin nota ni
 * porcentaje, con «Practicar esto» y de dónde sale (tareas o práctica, AO3).
 * La regla es la que ve el docente (lib/progreso-del-alumno.ts).
 */
export function ProgresoPorTema() {
  const [temas, setTemas] = useState<TemaDelProgreso[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    let vigente = true
    pedirJson<{ temas?: TemaDelProgreso[] }>('/api/student/progreso').then((res) => {
      if (!vigente) return
      if ('error' in res) setError(res.error)
      else {
        setError(null)
        setTemas(res.data.temas ?? [])
      }
    })
    return () => {
      vigente = false
    }
  }, [intento])

  if (error) return <CargaFallida que={T.queCargamos} detalle={error} onReintentar={() => { setError(null); setIntento((n) => n + 1) }} />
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
  return <ListaDeTemas temas={temas} />
}

function ListaDeTemas({ temas }: { temas: TemaDelProgreso[] }) {
  const [armando, setArmando] = useState<string | null>(null)
  return (
    <section aria-labelledby="progreso-por-tema" className="flex flex-col gap-3">
      <div>
        <h2 id="progreso-por-tema" className="cuerpo font-bold text-texto">
          {T.titulo}
        </h2>
        <p className="cuerpo-s text-texto-suave">{T.detalle}</p>
      </div>
      <ul className="flex flex-col gap-3">
        {temas.map((t) => {
          const clave = `${t.materia}|${t.tema}`
          return (
            <li key={clave} className="flex flex-col gap-2 rounded-lg border border-borde bg-superficie-tarjeta p-3">
              <div className="min-w-0">
                <p title={t.tema} className="cuerpo-s break-words font-semibold text-texto">
                  {temaCortoParaAlumno(t.tema)}
                </p>
                <p className="nota text-texto-suave">{t.materia}</p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <OrigenDelTema origen={t.origen} estado={T.estados[t.estado]}>
                  <span className={cn('inline-flex items-center rounded-sm px-2 py-1 text-[11px] font-semibold leading-[14px]', CLASES[t.estado])}>
                    {T.estados[t.estado]}
                  </span>
                </OrigenDelTema>
                <span className="nota text-texto-suave">{T.explicacion[t.estado]}</span>
              </div>
              {t.estado !== 'bien' && (
                <PracticarEsto
                  materia={t.materia}
                  tema={t.tema}
                  bloqueado={armando !== null && armando !== clave}
                  alCambiar={(a) => setArmando(a ? clave : null)}
                />
              )}
            </li>
          )
        })}
      </ul>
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

  async function practicar() {
    if (enCurso.current || bloqueado) return
    enCurso.current = true
    setArmando(true)
    alCambiar(true)
    const nivel = userProfile?.nivel || 'Primario'
    const grado = userProfile?.grado || '2do Grado'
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
      const datos = await respuesta.json().catch(() => null)
      if (!respuesta.ok || !datos?.questions?.length) throw new Error('sin preguntas')
      startQuiz({ subject: materia, subjectName: materia, nivel, grado, topics, mode: 'practico', questionCount: datos.questions.length }, datos.questions)
    } catch {
      toast({ title: T.sinPractica, variant: 'destructive' })
    } finally {
      enCurso.current = false
      setArmando(false)
      alCambiar(false)
    }
  }

  return (
    <Boton variante="secundario" onClick={practicar} disabled={armando || bloqueado} aria-busy={armando} className="self-start">
      {armando ? T.practicando : T.practicar}
    </Boton>
  )
}
