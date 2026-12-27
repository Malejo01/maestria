'use client'

import { useState } from 'react'
import { Boton } from '@/components/sistema/boton'
import { sinEmojis } from '@/lib/sin-emojis'
import { textoPlano } from '@/lib/lectura-docente'
import type { ErrorRecurrente } from '@/lib/alumnos-docente-server'
import { agruparErrores, haceCuanto, type GrupoDeErrores } from '@/lib/alumnos-docente'
import { pedirJson } from '@/lib/pedir-json'
import { A_REFORZAR, FICHA_ALUMNO } from '@/lib/textos'

const T = FICHA_ALUMNO.errores

const LARGO_DEL_ENUNCIADO = 140

/**
 * AR0 · El enunciado corto del error. El genérico que entra del navegador
 * («Error en la práctica») no dice nada: se reemplaza por el tema.
 */
export function enunciadoCorto(item: Pick<ErrorRecurrente, 'tema' | 'diagnostico'>): string {
  const texto = textoPlano(sinEmojis(item.diagnostico))
  if (!texto || /^error en la práctica\.?$/i.test(texto)) return T.sinEnunciado(item.tema)
  if (texto.length <= LARGO_DEL_ENUNCIADO) return texto
  const corte = texto.slice(0, LARGO_DEL_ENUNCIADO)
  return `${corte.slice(0, Math.max(corte.lastIndexOf(' '), 40)).replace(/[,;:\s]+$/, '')}…`
}

/**
 * AQ4 · «Errores que se le repiten» en la ficha, con «Ya lo superó» / «Volver a
 * reforzar» (O2). Antes el botón sólo existía en el diálogo del alumno de la
 * planilla del grupo. Marcar un error no lo saca de la lista: queda como
 * «superado» con la opción de deshacerlo, hasta que se vuelve a leer la ficha.
 *
 * La ruta pide el grupo de la materia del error (`grupoId` de cada uno); sin él
 * no se dibuja el botón.
 */
export function ErroresDelAlumno({
  errores,
  userId,
  ahora,
}: {
  errores: (Omit<ErrorRecurrente, 'materia'> & { materia?: string })[]
  userId: string
  ahora: Date | null
}) {
  const [superados, setSuperados] = useState<Set<number>>(() => new Set())
  const [marcando, setMarcando] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  const grupos = agruparErrores(errores, enunciadoCorto)
  // Con errores de más de una materia, cada fila dice de cuál es (el mismo tema puede estar en dos).
  const variasMaterias = new Set(errores.map((e) => e.materia)).size > 1

  async function marcar(grupo: GrupoDeErrores<(typeof errores)[number]>, superado: boolean) {
    const { grupoId } = grupo.item
    if (grupoId === null) return
    const clave = grupo.item.id
    setMarcando(clave)
    setError(null)
    const resultados = await Promise.allSettled(
      grupo.ids.map((id) =>
        pedirJson(`/api/teacher/classrooms/${grupoId}/students/${encodeURIComponent(userId)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ misconceptionId: id, superado }),
        }),
      ),
    )
    setMarcando(null)
    // Con que haya entrado uno, el estado se marca; si fallaron todos, se avisa.
    const entro = resultados.some((r) => r.status === 'fulfilled' && !('error' in r.value))
    if (!entro) {
      setError(T.noSePudo)
      return
    }
    setSuperados((actuales) => {
      const nuevos = new Set(actuales)
      if (superado) nuevos.add(clave)
      else nuevos.delete(clave)
      return nuevos
    })
  }

  return (
    <>
      {errores.some((e) => e.grupoId !== null) && <p className="nota mt-1 text-texto-suave">{T.ayudaSuperar}</p>}
      <ul role="list" className="mt-4 flex flex-col gap-3">
        {grupos.map((grupo) => {
          const item = grupo.item
          const superado = superados.has(item.id)
          const deQue = variasMaterias && item.materia ? `${item.tema}, ${item.materia}` : item.tema
          return (
            <li key={item.id} className="border-l-2 border-flojo pl-3" data-error-del-alumno data-superado={superado || undefined}>
              <p className="cuerpo-s text-texto">{enunciadoCorto(item)}</p>
              <p className="nota text-texto-suave">
                {deQue} · {ahora ? haceCuanto(new Date(item.detectadoEl), ahora) : ''}
                {grupo.veces > 1 && ` · ${T.veces(grupo.veces)}`}
                {superado && <span className="font-semibold text-logrado"> · {A_REFORZAR.superado}</span>}
              </p>
              {item.grupoId !== null && (
                <Boton
                  variante="secundario"
                  className="mt-1 min-h-11 px-3"
                  disabled={marcando === item.id}
                  aria-label={superado ? T.volverEtiqueta(deQue) : T.marcarEtiqueta(deQue)}
                  onClick={() => void marcar(grupo, !superado)}
                >
                  {superado ? A_REFORZAR.volverAReforzar : A_REFORZAR.marcarSuperado}
                </Boton>
              )}
            </li>
          )
        })}
      </ul>
      {error && (
        <p role="alert" className="nota mt-3 text-flojo">
          {error}
        </p>
      )}
    </>
  )
}
