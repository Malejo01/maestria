import { useId } from 'react'
import Link from 'next/link'
import { ImprimirElInforme } from '@/components/admin/instituciones/imprimir-el-informe'
import type { ActividadDelInstituto, InformeDelInstituto, MateriaDelInforme } from '@/lib/informe-del-instituto-server'
import type { EncuestaDelPiloto } from '@/lib/lectura-del-piloto'
import { INFORME_DEL_PILOTO as T } from '@/lib/textos'

export interface TurnoParaElegir {
  nombre: string
  href: string
  activo: boolean
}

interface Props {
  instituto: string
  /** El período ya escrito (con las fechas en texto). */
  periodo: string
  /** Fecha de hoy, ya escrita. */
  generado: string
  turnos: readonly TurnoParaElegir[]
  /** Dónde vuelve «Todo el piloto». */
  hrefTodo: string
  hrefVolver: string
  /** Hay un turno elegido: «Todo el piloto» deja de ser el activo. */
  turnoElegido: boolean
  informe: InformeDelInstituto
}

const numero = (v: number | string): string => String(v)

function opinion(e: EncuestaDelPiloto): string {
  if (typeof e.respuestas === 'string' && e.respuestas.startsWith('sin dato')) return e.respuestas
  const base = T.respuestas(e.respuestas)
  if (e.promedio !== null) return `${base}, ${T.promedio(String(e.promedio).replace('.', ','))}`
  return e.respuestas === 0 ? base : `${base}, ${T.pocasRespuestas}`
}

function Dato({ etiqueta, children }: { etiqueta: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="nota text-texto-suave">{etiqueta}</dt>
      <dd className="cuerpo-s tabular-nums text-texto">{children}</dd>
    </div>
  )
}

function Materia({ m }: { m: MateriaDelInforme }) {
  const a = m.aprobados
  return (
    <li className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4 print:break-inside-avoid" data-materia={m.programaId}>
      <h3 className="cuerpo break-words font-semibold text-texto">{m.nombre}</h3>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Dato etiqueta={T.columnas.entraron}>{numero(m.entraron)}</Dato>
        <Dato etiqueta={T.columnas.practicaron}>{numero(m.practicaron)}</Dato>
        <Dato etiqueta={T.columnas.dosOMas}>{numero(m.dosOMas)}</Dato>
        <Dato etiqueta={T.columnas.practicasPorAlumno}>{m.practicasPorAlumno === null ? T.sinPracticas : numero(m.practicasPorAlumno).replace('.', ',')}</Dato>
        <Dato etiqueta={T.columnas.tp}>{numero(m.tp)}</Dato>
      </dl>
      <p className="nota text-texto-suave">{T.practicasAyuda}</p>
      <div className="space-y-1">
        <h4 className="cuerpo-s font-semibold text-texto">{T.temasFlojos}</h4>
        {m.temasFlojos.length === 0 ? (
          <p className="nota text-texto-suave">{T.sinTemas}</p>
        ) : (
          <ul role="list" className="cuerpo-s space-y-1 text-texto" data-temas-flojos>
            {m.temasFlojos.map((t) => (
              <li key={t.tema}>{T.tema(t.tema, t.aciertos, t.respuestas)}</li>
            ))}
          </ul>
        )}
        <p className="nota text-texto-suave">{T.temasAyuda}</p>
      </div>
      <div className="space-y-1">
        <h4 className="cuerpo-s font-semibold text-texto">{T.opinion}</h4>
        <dl className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <Dato etiqueta={T.segundaPractica}>{opinion(m.opinion.segundaPractica)}</Dato>
          <Dato etiqueta={T.postExamen}>{opinion(m.opinion.postExamen)}</Dato>
        </dl>
        <p className="nota text-texto-suave">{T.opinionAyuda}</p>
      </div>
      <div className="space-y-1" data-aprobados>
        <h4 className="cuerpo-s font-semibold text-texto">{T.aprobados}</h4>
        {typeof a === 'string' ? (
          <p className="cuerpo-s text-texto">{a}</p>
        ) : (
          <dl className="grid grid-cols-3 gap-2">
            <Dato etiqueta={T.aprobe}>{numero(a.aprobe)}</Dato>
            <Dato etiqueta={T.noAprobe}>{numero(a.noAprobe)}</Dato>
            <Dato etiqueta={T.noRendi}>{numero(a.noRendi)}</Dato>
          </dl>
        )}
      </div>
    </li>
  )
}

/** L62-5 · Docentes, cursos y tareas: cuatro números. */
function Actividad({ a }: { a: ActividadDelInstituto }) {
  const id = useId()
  const curso = (cual: 'abiertos' | 'cerrados') => (typeof a.cursos === 'string' ? a.cursos : numero(a.cursos[cual]))
  return (
    <section className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4 print:break-inside-avoid" aria-labelledby={id} data-actividad>
      <h2 id={id} className="titulo-m text-texto">{T.actividad.titulo}</h2>
      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Dato etiqueta={T.actividad.docentes}>{numero(a.docentes)}</Dato>
        <Dato etiqueta={T.actividad.abiertos}>{curso('abiertos')}</Dato>
        <Dato etiqueta={T.actividad.cerrados}>{curso('cerrados')}</Dato>
        <Dato etiqueta={T.actividad.tareas}>{numero(a.tareas)}</Dato>
      </dl>
      <p className="nota text-texto-suave">{T.actividad.notaTareas}</p>
    </section>
  )
}

/** COM7 · La hoja del informe del piloto. Solo recibe números ya leídos y ya suprimidos: ningún nombre de persona. */
export function InformeDelPiloto({ instituto, periodo, generado, turnos, hrefTodo, hrefVolver, turnoElegido, informe }: Props) {
  const idMaterias = useId()
  return (
    <article className="space-y-6" data-informe-del-piloto>
      <header className="space-y-2">
        <Link href={hrefVolver} className="nota inline-flex min-h-11 items-center font-semibold text-accion hover:underline print:hidden">
          {T.volver}
        </Link>
        <h1 className="titulo-l text-texto">{T.de(instituto)}</h1>
        <p className="cuerpo-s font-semibold text-texto" data-nota-del-informe>{T.nota}</p>
        <p className="cuerpo-s text-texto" data-periodo>{periodo}</p>
        <p className="nota text-texto-suave">{T.generado(generado)}</p>
      </header>
      <div className="space-y-3 print:hidden">
        {turnos.length > 0 && (
          <nav aria-label={T.periodo.elegir} className="flex flex-wrap items-center gap-2" data-turnos>
            <Link href={hrefTodo} aria-current={turnoElegido ? undefined : 'page'} className="cuerpo-s inline-flex min-h-11 items-center rounded-md border border-borde px-3 font-semibold text-accion hover:underline aria-[current=page]:bg-superficie-suave aria-[current=page]:text-texto">
              {T.periodo.todo}
            </Link>
            {turnos.map((t) => (
              <Link key={t.href} href={t.href} aria-current={t.activo ? 'page' : undefined} className="cuerpo-s inline-flex min-h-11 items-center rounded-md border border-borde px-3 font-semibold text-accion hover:underline aria-[current=page]:bg-superficie-suave aria-[current=page]:text-texto">
                {t.nombre}
              </Link>
            ))}
          </nav>
        )}
        <ImprimirElInforme />
      </div>
      {informe.actividad && <Actividad a={informe.actividad} />}
      <section className="space-y-3" aria-labelledby={idMaterias}>
        <h2 id={idMaterias} className="titulo-m text-texto">{T.materias}</h2>
        {informe.programas.length === 0 ? (
          <p className="cuerpo-s text-texto-suave" data-informe-vacio>{T.vacio}</p>
        ) : (
          <ul role="list" className="space-y-4">
            {informe.programas.map((m) => (
              <Materia key={m.programaId} m={m} />
            ))}
          </ul>
        )}
      </section>
    </article>
  )
}
