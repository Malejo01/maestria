'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { ArrowDown, ArrowUp, ChevronRight, X } from 'lucide-react'
import { TablaConScroll } from '@/components/sistema/tabla-con-scroll'
import { TRAZO_ICONO } from '@/components/sistema/iconos'
import {
  ordenarAlumnos,
  type AlumnoEjemplo,
  type ClaveDeOrden,
  type CursoEjemplo,
  type MateriaEjemplo,
  type NivelDeTema,
  type SentidoDeOrden,
} from '@/lib/seguimiento-ejemplo'
import { SEGUIMIENTO_EJEMPLO as T } from '@/lib/textos'
import { cn } from '@/lib/utils'

const CLASE_DE_NIVEL: Record<NivelDeTema, string> = {
  bien: 'bg-logrado-fondo text-logrado',
  regular: 'border border-borde bg-superficie-suave text-texto',
  flojo: 'bg-flojo-fondo text-flojo',
}

const CHIP = 'inline-flex min-h-6 items-center whitespace-nowrap rounded-sm px-2 py-0.5 cuerpo-s font-semibold'
const FOCO = 'rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco'

/** Los tres chips con texto: «5 bien», «3 regular», «2 flojos». El color acompaña, no dice solo. */
function Chips({ a }: { a: Pick<AlumnoEjemplo, 'bien' | 'regular' | 'flojos'> }) {
  return (
    <span className="flex flex-wrap gap-1">
      <span className={cn(CHIP, CLASE_DE_NIVEL.bien)}>{T.bien(a.bien)}</span>
      <span className={cn(CHIP, CLASE_DE_NIVEL.regular)}>{T.regular(a.regular)}</span>
      <span className={cn(CHIP, CLASE_DE_NIVEL.flojo)}>{T.flojos(a.flojos)}</span>
    </span>
  )
}

function Ficha({ alumno, onCerrar }: { alumno: AlumnoEjemplo; onCerrar: () => void }) {
  const sinMovimiento = useReducedMotion()
  const cerrar = useRef<HTMLButtonElement>(null)
  const temasId = useId()
  const descId = useId()
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    cerrar.current?.focus()
  }, [alumno.id])
  useEffect(() => {
    const alApretar = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCerrar()
        return
      }
      // Foco atrapado: Tab y Mayús+Tab dan la vuelta dentro de la ficha.
      if (e.key !== 'Tab' || !panel.current) return
      const tocables = [...panel.current.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')]
      if (tocables.length === 0) return
      const primero = tocables[0]
      const ultimo = tocables[tocables.length - 1]
      const actual = document.activeElement
      if (!panel.current.contains(actual)) {
        e.preventDefault()
        primero.focus()
      } else if (e.shiftKey && actual === primero) {
        e.preventDefault()
        ultimo.focus()
      } else if (!e.shiftKey && actual === ultimo) {
        e.preventDefault()
        primero.focus()
      }
    }
    document.addEventListener('keydown', alApretar)
    return () => document.removeEventListener('keydown', alApretar)
  }, [onCerrar])
  return (
    <>
      <button type="button" tabIndex={-1} data-velo aria-label={T.ficha.cerrar} onClick={onCerrar} className="fixed inset-0 z-40 cursor-default bg-texto/20" />
      <motion.aside
      ref={panel}
      role="dialog"
      aria-modal="true"
      aria-describedby={descId}
      aria-label={T.ficha.etiqueta(alumno.nombre)}
      data-ficha
      initial={sinMovimiento ? false : { opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.18 }}
      className="fixed inset-y-0 right-0 z-40 flex w-full max-w-md flex-col gap-4 overflow-y-auto border-l border-borde bg-superficie-tarjeta p-4"
    >
      <div className="flex items-start justify-between gap-2">
        <h2 className="titulo-m text-texto">{alumno.nombre}</h2>
        <button ref={cerrar} type="button" onClick={onCerrar} aria-label={T.ficha.cerrar} className={cn('inline-flex size-11 shrink-0 items-center justify-center text-texto-suave hover:text-texto', FOCO)}>
          <X aria-hidden="true" size={18} strokeWidth={TRAZO_ICONO} />
        </button>
      </div>
      <p id={descId} className="cuerpo-s text-texto-suave">{T.ficha.practico(T.practicas(alumno.practicas), T.hace(alumno.ultimaVezDias))}</p>
      <Chips a={alumno} />
      <section aria-labelledby={temasId} className="space-y-2">
        <h3 id={temasId} className="cuerpo-s font-semibold text-texto">{T.ficha.temasTitulo}</h3>
        <ul role="list" className="divide-y divide-borde">
          {alumno.temas.map((t) => (
            <li key={t.tema} className="flex items-center justify-between gap-3 py-2">
              <span className="cuerpo-s min-w-0 text-texto">{t.tema}</span>
              <span className={cn(CHIP, CLASE_DE_NIVEL[t.nivel])}>{T.ficha.nivel[t.nivel]}</span>
            </li>
          ))}
        </ul>
      </section>
      <p className="cuerpo-s rounded-md border border-accion-tenue-borde bg-accion-tenue p-3 font-semibold text-texto">
        {alumno.repasar ? T.ficha.repasar(alumno.repasar) : T.ficha.todoBien}
      </p>
    </motion.aside>
    </>
  )
}

const COLUMNAS: { clave: ClaveDeOrden; texto: string }[] = [
  { clave: 'alumno', texto: T.columnas.alumno },
  { clave: 'practicas', texto: T.columnas.practico },
  { clave: 'ultima', texto: T.columnas.ultima },
  { clave: 'ayuda', texto: T.columnas.temas },
]

function TablaDelCurso({ curso, onAbrir }: { curso: CursoEjemplo; onAbrir: (a: AlumnoEjemplo) => void }) {
  const [orden, setOrden] = useState<{ clave: ClaveDeOrden; sentido: SentidoDeOrden }>({ clave: 'ayuda', sentido: 'desc' })
  const filas = ordenarAlumnos(curso.alumnos, orden.clave, orden.sentido)
  const ordenar = (clave: ClaveDeOrden) =>
    setOrden((o) => (o.clave === clave ? { clave, sentido: o.sentido === 'asc' ? 'desc' : 'asc' } : { clave, sentido: clave === 'alumno' ? 'asc' : 'desc' }))
  return (
    <TablaConScroll etiqueta={T.tablaEtiqueta(curso.nombre)}>
      <table className="w-full border-collapse text-left">
        <caption className="sr-only">{T.ordenAyuda}</caption>
        <thead>
          <tr className="border-b border-borde">
            {COLUMNAS.map((c) => {
              const activa = orden.clave === c.clave
              return (
                <th key={c.clave} scope="col" className={cn('p-0', c.clave === 'ultima' && 'max-sm:hidden')} aria-sort={activa ? (orden.sentido === 'asc' ? 'ascending' : 'descending') : 'none'}>
                  <button type="button" onClick={() => ordenar(c.clave)} aria-label={T.ordenarPor(c.texto)} className={cn('cuerpo inline-flex min-h-11 items-center gap-1 px-3 text-texto', FOCO, c.clave === 'ultima' && 'max-sm:hidden')}>
                    {c.texto}
                    {activa && (orden.sentido === 'asc' ? <ArrowUp aria-hidden="true" size={14} strokeWidth={TRAZO_ICONO} /> : <ArrowDown aria-hidden="true" size={14} strokeWidth={TRAZO_ICONO} />)}
                  </button>
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {filas.map((a) => (
            <tr key={a.id} className="border-b border-borde last:border-b-0">
              <th scope="row" className="p-0 text-left font-normal">
                <button type="button" data-alumno={a.id} onClick={() => onAbrir(a)} aria-label={T.verFicha(a.nombre)} className={cn('cuerpo inline-flex min-h-11 items-center px-3 text-accion underline-offset-2 hover:underline', FOCO)}>
                  {a.nombre}
                </button>
              </th>
              <td className="cuerpo whitespace-nowrap px-3 font-normal text-texto">{T.practicas(a.practicas)}</td>
              <td className="cuerpo whitespace-nowrap px-3 font-normal text-texto max-sm:hidden">{T.hace(a.ultimaVezDias)}</td>
              <td className="px-3 py-0.5"><Chips a={a} /></td>
            </tr>
          ))}
        </tbody>
      </table>
    </TablaConScroll>
  )
}

/**
 * BV6 · La vista docente de ejemplo: materias → curso (tabla ordenable y temas flojos) → ficha lateral del alumno.
 * Todo viene generado en código (lib/seguimiento-ejemplo.ts); no hay ni una llamada al servidor ni un alumno real.
 */
export function SeguimientoEjemplo({ materias }: { materias: MateriaEjemplo[] }) {
  const [materiaId, setMateriaId] = useState<string | null>(null)
  const [cursoId, setCursoId] = useState<string | null>(null)
  const [alumno, setAlumno] = useState<AlumnoEjemplo | null>(null)
  const abrioDesde = useRef<string | null>(null)
  const base = useId()
  const volverA = useRef<string | null>(null)
  // Al cerrar la ficha, el foco vuelve al alumno desde el que se abrió (el botón sigue en la tabla).
  useEffect(() => {
    if (alumno || !volverA.current) return
    const id = volverA.current
    volverA.current = null
    ;[...document.querySelectorAll<HTMLElement>('[data-alumno]')].find((b) => b.dataset.alumno === id)?.focus()
  }, [alumno])

  const materia = materias.find((m) => m.id === materiaId) ?? null
  const curso = materia?.cursos.find((c) => c.id === cursoId) ?? null

  const cerrarFicha = () => {
    volverA.current = abrioDesde.current
    setAlumno(null)
  }
  const irA = (m: string | null, c: string | null) => {
    setMateriaId(m)
    setCursoId(c)
    setAlumno(null)
  }

  const migas: { texto: string; ir?: () => void }[] = [{ texto: T.migaRaiz, ir: materia ? () => irA(null, null) : undefined }]
  if (materia) migas.push({ texto: materia.nombre, ir: curso ? () => irA(materia.id, null) : undefined })
  if (curso) migas.push({ texto: curso.nombre })

  return (
    <div className="space-y-1">
      {/* BV10: las migas y la nota del orden en una misma franja (la nota baja a otra línea si no entra). */}
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <nav aria-label={T.migasEtiqueta}>
          <ol role="list" className="flex flex-wrap items-center gap-x-1">
            {migas.map((m, i) => (
              <li key={`${m.texto}-${i}`} className="flex items-center gap-1">
                {i > 0 && <ChevronRight aria-hidden="true" className="size-4 text-texto-suave" strokeWidth={TRAZO_ICONO} />}
                {m.ir ? (
                  <button type="button" onClick={m.ir} className={cn('cuerpo-s inline-flex min-h-11 items-center font-semibold text-texto-suave hover:text-texto', FOCO)}>{m.texto}</button>
                ) : (
                  <span aria-current="page" className="cuerpo-s font-semibold text-texto">{m.texto}</span>
                )}
              </li>
            ))}
          </ol>
        </nav>
        {curso && (
          <p className="cuerpo-s text-texto-suave" data-nota-orden>
            {T.notaDeOrden}
          </p>
        )}
      </div>

      {!materia && (
        <section aria-labelledby={`${base}-materias`} className="space-y-3">
          <h2 id={`${base}-materias`} className="titulo-m text-texto">{T.materiasTitulo}</h2>
          <ul role="list" className="grid gap-3 md:grid-cols-3">
            {materias.map((m) => (
              <li key={m.id}>
                <button type="button" onClick={() => irA(m.id, null)} className={cn('flex min-h-11 w-full flex-col items-start gap-2 border border-borde bg-superficie-tarjeta p-4 text-left hover:border-borde-fuerte rounded-lg', FOCO)}>
                  <span className="cuerpo-l text-texto">{m.nombre}</span>
                  <span className="cuerpo-s text-texto-suave">{T.tarjetaDeMateria(m.cursos.length, m.totalDeAlumnos)}</span>
                  <span className={cn(CHIP, 'border border-borde bg-superficie-suave text-texto')}>{T.conTemaFlojo(m.conTemaFlojo, m.totalDeAlumnos)}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {materia && !curso && (
        <section aria-labelledby={`${base}-cursos`} className="space-y-3">
          <h2 id={`${base}-cursos`} className="titulo-m text-texto">{T.cursosTitulo(materia.nombre)}</h2>
          <ul role="list" className="grid gap-3 md:grid-cols-2">
            {materia.cursos.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => irA(materia.id, c.id)} className={cn('flex min-h-11 w-full flex-col items-start gap-2 border border-borde bg-superficie-tarjeta p-4 text-left hover:border-borde-fuerte rounded-lg', FOCO)}>
                  <span className="cuerpo-l text-texto">{c.nombre}</span>
                  <span className="cuerpo-s text-texto-suave">{T.cursoAlumnos(c.alumnos.length)}</span>
                  <span className="cuerpo-s text-texto">
                    {c.temasFlojos.length > 0 ? `${T.temasFlojosDelCurso} ${c.temasFlojos.map((t) => T.temasFlojosItem(t.tema, t.alumnos)).join(', ')}` : T.sinTemasFlojos}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {curso && (
        <section aria-labelledby={`${base}-curso`} className="space-y-2">
          <h2 id={`${base}-curso`} className="sr-only">{curso.nombre}</h2>
          <p className="cuerpo-s text-texto" data-temas-flojos>
            {curso.temasFlojos.length > 0 ? (
              <>
                <span className="font-semibold">{T.temasFlojosDelCurso}</span> {curso.temasFlojos.map((t) => T.temasFlojosItem(t.tema, t.alumnos)).join(', ')}
              </>
            ) : (
              T.sinTemasFlojos
            )}
          </p>
          <TablaDelCurso
            curso={curso}
            onAbrir={(a) => {
              abrioDesde.current = a.id
              setAlumno(a)
            }}
          />
        </section>
      )}

      {alumno && <Ficha alumno={alumno} onCerrar={cerrarFicha} />}
    </div>
  )
}
