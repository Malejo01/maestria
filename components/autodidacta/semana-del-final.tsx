import { Boton } from '@/components/sistema/boton'
import { SIMULACRO_CORTO, avisoDeLaSemanaDelFinal } from '@/lib/autodidacta'
import { AUTODIDACTA } from '@/lib/textos'

const T = AUTODIDACTA.semanaDelFinal

/**
 * BK3 · El aviso de arriba de la materia en la semana del final: «Te faltan 5 días: hoy, simulacro de
 * 20 minutos» («Falta 1 día» en singular) con el botón directo; el día del examen, «Hoy es el examen:
 * repasá lo flojo». No muestra nada fuera de los 7 días ni después del examen.
 *
 * `puedeSimulacro`: el simulacro es del pase; sin él, el botón lleva a practicar lo flojo.
 */
export function SemanaDelFinal({
  dias,
  puedeSimulacro,
  puedePracticar,
  ocupado,
  hayFlojos,
  onSimulacro,
  onRepasarLoFlojo,
  temasDeHoy,
}: {
  dias: number | null
  puedeSimulacro: boolean
  puedePracticar: boolean
  ocupado: boolean
  hayFlojos: boolean
  onSimulacro: () => void
  onRepasarLoFlojo: () => void
  /** BK5c · Los temas del simulacro de hoy: antes iban en una tarjeta «Para hoy» aparte que repetía el aviso. */
  temasDeHoy?: string[]
}) {
  const aviso = avisoDeLaSemanaDelFinal(dias)
  if (!aviso) return null
  const elExamen = aviso.tipo === 'hoy-es-el-examen'
  const simulacro = !elExamen && puedeSimulacro
  return (
    <section className="space-y-2 rounded-lg border-2 border-accion bg-accion-tenue p-4" data-semana-del-final={elExamen ? 'examen' : aviso.dias}>
      <p className="cuerpo font-semibold text-texto">
        {elExamen ? T.hoyEsElExamen : `${T.faltan(aviso.dias)}: ${T.hoySimulacro(SIMULACRO_CORTO.minutos)}`}
      </p>
      {!elExamen && temasDeHoy && temasDeHoy.length > 0 && <p className="cuerpo-s text-texto">{T.temasDeHoy(temasDeHoy.join(' · '))}</p>}
      {!elExamen && !puedeSimulacro && <p className="cuerpo-s text-texto-suave">{T.sinPase}</p>}
      {simulacro && (
        <Boton disabled={ocupado} onClick={onSimulacro}>
          {T.hacerElSimulacro(SIMULACRO_CORTO.minutos)}
        </Boton>
      )}
      {!simulacro && hayFlojos && (
        <Boton disabled={ocupado || !puedePracticar} onClick={onRepasarLoFlojo}>
          {T.repasarLoFlojo}
        </Boton>
      )}
    </section>
  )
}
