import { temasPorUnidad, type AlumnoDelCurso } from '@/lib/vista-del-curso'
import { SEGUIMIENTO_CURSO as T } from '@/lib/textos'
import { cn } from '@/lib/utils'

/** CG7a: las piezas que comparten la tabla y la tarjeta de la docente y la vista previa de la alumna (la alumna no importa el componente de la docente). */

const CLASE_DE_NIVEL = {
  bien: 'bg-logrado-fondo text-logrado',
  regular: 'border border-borde bg-superficie-suave text-texto',
  flojo: 'bg-flojo-fondo text-flojo',
} as const
const CHIP = 'inline-flex min-h-6 items-center whitespace-nowrap rounded-sm px-2 py-0.5 cuerpo-s font-semibold'

/** Cuántas unidades con flojos se abren solas: con muchos flojos no se abre todo. */
export const UNIDADES_ABIERTAS_DE_ENTRADA = 2

/** CG7a: los `unidadOrden` que se abren solos: las primeras `tope` unidades (en orden) que tienen algún flojo. */
export function unidadesAbiertasDeEntrada(temas: AlumnoDelCurso['temas'], tope = UNIDADES_ABIERTAS_DE_ENTRADA): Set<number> {
  return new Set(
    temasPorUnidad(temas)
      .filter((g) => g.temas.some((t) => t.nivel === 'flojo'))
      .slice(0, tope)
      .map((g) => g.unidadOrden),
  )
}

/** L55 (C672): con respuestas y ninguna práctica no es «Sin actividad». */
export const actividadDe = (a: Pick<AlumnoDelCurso, 'tramo' | 'soloHizo'>) => (a.soloHizo ? T.soloHizo[a.soloHizo] : T.tramos[a.tramo])

export function Chips({ a }: { a: Pick<AlumnoDelCurso, 'bien' | 'regular' | 'flojos' | 'sinDatos'> }) {
  return (
    <>
    <span className="flex flex-wrap gap-1" data-chips="">
      <span className={cn(CHIP, CLASE_DE_NIVEL.bien)}>{T.bien(a.bien)}</span>
      <span className={cn(CHIP, CLASE_DE_NIVEL.regular)}>{T.regular(a.regular)}</span>
      <span className={cn(CHIP, CLASE_DE_NIVEL.flojo)}>{T.flojos(a.flojos)}</span>
    </span>
    {/* L55 (C671): con una respuesta por tema solo puede salir «flojo» o quedar sin datos. */}
    {a.sinDatos ? <span className="nota block text-texto-suave">{T.temasSinDatos(a.sinDatos)}</span> : null}
    {a.bien === 0 && <span className="nota block text-texto-suave">{T.pocasRespuestas}</span>}
    </>
  )
}

/** CG4: los temas del alumno por unidad, en el orden del programa; se abren solas las 2 primeras unidades con flojos. Solo reagrupa lo que ya se veía. */
export function ListaDeTemas({ a }: { a: AlumnoDelCurso }) {
  if (a.temas.length === 0) return <p className="cuerpo-s text-texto-suave">{T.sinTemas}</p>
  const abiertas = unidadesAbiertasDeEntrada(a.temas)
  return (
    <div className="space-y-2">
      {temasPorUnidad(a.temas).map((g) => {
        const cuenta = (n: string) => g.temas.filter((t) => t.nivel === n).length
        return (
          <details key={g.unidadOrden} open={abiertas.has(g.unidadOrden)} data-unidad={g.unidadOrden} className="rounded-md border border-borde px-3">
            <summary className="cuerpo-s flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-x-3 gap-y-0.5 py-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foco">
              <span className="min-w-0 break-words font-semibold text-texto">{g.unidad}</span>
              <span className="nota text-texto-suave">{T.resumenDeUnidad(cuenta('flojo'), cuenta('regular'), cuenta('bien'))}</span>
            </summary>
            <ul role="list" className="divide-y divide-borde pb-1">
              {g.temas.map((t) => (
                <li key={`${t.unidadOrden}-${t.tema}`} className="flex items-center justify-between gap-3 py-1">
                  <span className="cuerpo-s min-w-0 break-words text-texto">{t.tema}</span>
                  <span className={cn(CHIP, CLASE_DE_NIVEL[t.nivel])}>{T.nivel[t.nivel]}</span>
                </li>
              ))}
            </ul>
          </details>
        )
      })}
    </div>
  )
}
