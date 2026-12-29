import Link from 'next/link'
import { Boton } from '@/components/sistema/boton'
import { diasHastaElExamen } from '@/lib/autodidacta'
import { tarjetaDeMateria, type DatosDeLaTarjeta } from '@/lib/autodidacta-lista'
import { fechaCompletaDeDiaAR } from '@/lib/fecha-ar'
import type { EmpezadoDeLaMateria } from '@/lib/empezado-de-la-materia'
import { AUTODIDACTA as T, AUTODIDACTA_SIN_FECHA, CUESTIONARIO_EMPEZADO, TRABAJO_PRACTICO } from '@/lib/textos'
import { pedirDiagnosticoAlAbrir } from '@/lib/abrir-diagnostico'

export interface MateriaDeLaLista {
  id: number
  nombre: string
  fechaExamen: string | null
  temas: number
}

/**
 * CD3 · La tarjeta de una materia en «Me preparo solo»: dice qué hacer hoy (la línea de hoy y «Practicar hoy», que va a «Para hoy»
 * de la materia), cuándo fue la última práctica y cómo va, en positivo. Sin datos del resumen queda como era: nombre, temas y fecha.
 * A 390 el botón ocupa todo el ancho (área táctil de 44 px); desde 640 se ajusta a su texto.
 */
export function TarjetaDeMateria({
  materia,
  datos,
  ahora = new Date(),
  empezado = null,
  esAlumno = false,
}: {
  materia: MateriaDeLaLista
  datos?: DatosDeLaTarjeta
  ahora?: Date
  /** CP1: lo que quedó empezado en este dispositivo. Cambia la etiqueta y el destino del botón que ya se dibuja; no agrega nada. */
  empezado?: EmpezadoDeLaMateria | null
  /** L13.1-a: con sesión y sin ser docente. La tarjeta «¿Cuándo rendís?» no existe en la vista previa. */
  esAlumno?: boolean
}) {
  const tarjeta = datos ? tarjetaDeMateria(datos, ahora) : null
  const dias = materia.fechaExamen ? diasHastaElExamen(ahora, materia.fechaExamen) : null
  const progresoEmpezado = empezado
    ? empezado.tipo === 'cuestionario'
      ? CUESTIONARIO_EMPEZADO.progreso(empezado.respondidas, empezado.total)
      : TRABAJO_PRACTICO.empezado.progreso(empezado.conRespuesta, empezado.total)
    : null
  // C457: el cupo se descuenta al generar, así que la última práctica dejada a medias se puede seguir.
  const botonDeHoy = tarjeta?.puedePracticarHoy || tarjeta?.puedeHacerSimulacro || (tarjeta?.sinCupo && progresoEmpezado)
  return (
    <div data-materia={materia.id} className="space-y-3 rounded-lg border border-borde bg-superficie-tarjeta p-4">
      <Link href={`/autodidacta/${materia.id}`} className="flex min-h-11 items-center justify-between gap-3 hover:text-accion">
        <span className="min-w-0">
          <span className="cuerpo block break-words font-semibold text-texto">{materia.nombre}</span>
          <span className="nota text-texto-suave">
            {T.temas(materia.temas)}
            {dias === null ? ` · ${T.sinFechaDeExamen}` : dias < 0 ? ` · ${T.examenFue(fechaCompletaDeDiaAR(materia.fechaExamen!))}` : ` · ${T.faltan(dias)}`}
          </span>
        </span>
        <span className="cuerpo-s font-semibold text-accion">{T.abrir}</span>
      </Link>
      {/* L13.1-a: sin fecha no hay plan; lleva a la tarjeta «¿Cuándo rendís?» de la materia. */}
      {esAlumno && !materia.fechaExamen && (
        <Link
          href={`/autodidacta/${materia.id}#fecha-del-examen`}
          aria-label={`${AUTODIDACTA_SIN_FECHA.enLaLista}: ${materia.nombre}`}
          className="cuerpo-s inline-flex min-h-11 items-center font-semibold text-accion underline underline-offset-2 hover:text-accion-hover"
        >
          {AUTODIDACTA_SIN_FECHA.enLaLista}
        </Link>
      )}
      {tarjeta && (
        <div className="space-y-1" data-hoy-de-la-materia="">
          {tarjeta.lineaDeHoy && <p className="cuerpo-s break-words font-semibold text-texto">{tarjeta.lineaDeHoy}</p>}
          <p className="nota text-texto-suave" data-ultima-practica="">
            {tarjeta.ultima}
          </p>
          {tarjeta.progreso && (
            <p className="nota text-texto" data-estado-materia="">
              {tarjeta.progreso}
            </p>
          )}
        </div>
      )}
      {/* C473: pasado el examen no hay plan posible, así que no se ofrece el diagnóstico (lo empezado sí se sigue). */}
      {datos && !datos.hayResultados && (progresoEmpezado || !(dias !== null && dias < 0)) && (
        <Boton asChild variante="secundario" className="w-full sm:w-auto">
          {progresoEmpezado ? (
            <Link href={`/autodidacta/${materia.id}`} aria-label={T.lista.seguirDe(materia.nombre, progresoEmpezado)} data-seguir="">
              {T.lista.seguir}
            </Link>
          ) : (
            <Link
              href={`/autodidacta/${materia.id}`}
              aria-label={`${T.lista.empezarConElDiagnostico}: ${materia.nombre}`}
              onClick={(e) => {
                // C690: en otra pestaña no queda nada pendiente en esta.
                if (!e.ctrlKey && !e.metaKey && !e.shiftKey) pedirDiagnosticoAlAbrir(materia.id)
              }}
            >
              {T.lista.empezarConElDiagnostico}
            </Link>
          )}
        </Boton>
      )}
      {((dias !== null && dias < 0) || botonDeHoy) && (
        <div className="flex flex-wrap gap-2">
          {dias !== null && dias < 0 && (
            <Boton asChild variante="secundario" className="w-full sm:w-auto">
              <Link href={`/autodidacta/${materia.id}#como-te-fue`} aria-label={T.comoTeFue.contarDe(materia.nombre)}>
                {T.comoTeFue.contar}
              </Link>
            </Boton>
          )}
          {botonDeHoy && (
            <Boton asChild className="w-full sm:w-auto">
              {progresoEmpezado ? (
                <Link href={`/autodidacta/${materia.id}`} aria-label={T.lista.seguirDe(materia.nombre, progresoEmpezado)} data-seguir="">
                  {T.lista.seguir}
                </Link>
              ) : tarjeta?.puedeHacerSimulacro ? (
                <Link href={`/autodidacta/${materia.id}#para-hoy`} aria-label={T.lista.hacerElSimulacroDe(materia.nombre)}>
                  {T.lista.hacerElSimulacro}
                </Link>
              ) : (
                <Link href={`/autodidacta/${materia.id}#para-hoy`} aria-label={T.lista.practicarHoyDe(materia.nombre)}>
                  {T.lista.practicarHoy}
                </Link>
              )}
            </Boton>
          )}
        </div>
      )}
    </div>
  )
}
