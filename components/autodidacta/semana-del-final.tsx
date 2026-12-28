import { Boton } from '@/components/sistema/boton'
import { SIMULACRO_CORTO, avisoDeLaSemanaDelFinal, type MananaDelPlan } from '@/lib/autodidacta'
import { textoDeManana } from '@/lib/autodidacta-lista'
import { AUTODIDACTA } from '@/lib/textos'
import { cn } from '@/lib/utils'

const T = AUTODIDACTA.semanaDelFinal

/**
 * L21-a (C413) · Si la caja dibuja un botón primario (aunque quede deshabilitado). La usan la caja y la página de la materia.
 * Con lo de hoy hecho sus botones son secundarios; el día del examen solo está el de repasar; sin cupo no hay botones.
 */
export function primarioDeLaSemana({
  dias,
  puedeSimulacro,
  puedePracticar,
  hayFlojos,
  practicoHoy,
}: {
  dias: number | null
  puedeSimulacro: boolean
  puedePracticar: boolean
  hayFlojos: boolean
  practicoHoy: boolean
}): boolean {
  const aviso = avisoDeLaSemanaDelFinal(dias)
  if (!aviso) return false
  if (aviso.tipo === 'hoy-es-el-examen' ? !hayFlojos : practicoHoy) return false
  return puedeSimulacro || puedePracticar
}

/** C538 · Faltando días y sin cupo la caja no tiene botón ni temas propios: no se dibuja. El día del examen tiene su texto. */
export function hayCajaDeLaSemana({ dias, puedeSimulacro, puedePracticar }: { dias: number | null; puedeSimulacro: boolean; puedePracticar: boolean }): boolean {
  const aviso = avisoDeLaSemanaDelFinal(dias)
  if (!aviso) return false
  return aviso.tipo === 'hoy-es-el-examen' || puedeSimulacro || puedePracticar
}

/**
 * BK3 · El aviso de arriba de la materia en la semana del final: «Te faltan 5 días: hoy, simulacro de
 * 20 minutos» («Falta 1 día» en singular) con el botón directo; el día del examen, «Hoy es el examen:
 * repasá lo flojo» (sin flojos, un texto propio). CJ2: con práctica de hoy, «listo por hoy» + qué toca mañana. No muestra nada fuera de los 7 días ni después del examen.
 *
 * `puedeSimulacro`: el simulacro es del pase; sin él, el botón lleva a practicar lo flojo o, L18-a, sin flojos, de todo el programa.
 */
export function SemanaDelFinal({
  dias,
  puedeSimulacro,
  puedePracticar,
  ocupado,
  hayFlojos,
  practicoHoy = false,
  sinPase = false,
  manana,
  onSimulacro,
  onRepasarLoFlojo,
  onPracticarTodo,
  temasDeHoy,
}: {
  dias: number | null
  puedeSimulacro: boolean
  puedePracticar: boolean
  ocupado: boolean
  hayFlojos: boolean
  /** CJ2 · Hizo una práctica o un simulacro hoy (el diagnóstico no cuenta): el aviso dice «listo por hoy» y qué toca mañana. */
  practicoHoy?: boolean
  /** CJ7b · Sin pase: mañana no se promete un simulacro y «Repasar lo flojo» avisa que cuenta como una práctica gratis. */
  sinPase?: boolean
  manana?: MananaDelPlan | null
  onSimulacro: () => void
  onRepasarLoFlojo: () => void
  /** L18-a · Sin simulacro y sin temas flojos. */
  onPracticarTodo?: () => void
  /** BK5c · Los temas del simulacro de hoy: antes iban en una tarjeta «Para hoy» aparte que repetía el aviso. */
  temasDeHoy?: string[]
}) {
  const aviso = avisoDeLaSemanaDelFinal(dias)
  if (!aviso || !hayCajaDeLaSemana({ dias, puedeSimulacro, puedePracticar })) return null
  const elExamen = aviso.tipo === 'hoy-es-el-examen'
  // C398 · Sin simulacro y sin cupo (solo el día del examen, C538) la caja no invita a practicar: ni botones ni «cuenta como gratis».
  const sinCupo = !puedeSimulacro && !puedePracticar
  // C475 · Sin nada que apretar (sin cupo, o el día del examen sin flojos: C480), la caja no lleva el marco de acción.
  const sinAccion = sinCupo || (elExamen && !hayFlojos)
  const marco = cn('scroll-mt-24 space-y-2 rounded-lg p-4', sinAccion ? 'border border-borde bg-superficie-tarjeta' : 'border-2 border-accion bg-accion-tenue')
  // CJ2 · El día del examen sin flojos no hay qué repasar: un texto propio y sin botón.
  if (elExamen && !hayFlojos) {
    return (
      <section className={marco} data-semana-del-final="examen">
        <p className="cuerpo font-semibold text-texto">{T.hoyEsElExamenSinFlojos}</p>
      </section>
    )
  }
  const listo = !elExamen && practicoHoy
  const textoMañana = listo ? textoDeManana(manana, undefined, sinPase) : null
  const simulacro = !elExamen && puedeSimulacro
  const todoElPrograma = !elExamen && !puedeSimulacro && !hayFlojos
  const repasar = !simulacro && hayFlojos && !sinCupo
  // Con lo de hoy hecho, los botones pasan a secundarios (los mismos apagados).
  const variante = primarioDeLaSemana({ dias, puedeSimulacro, puedePracticar, hayFlojos, practicoHoy }) ? undefined : 'secundario'
  return (
    <section className={marco} data-semana-del-final={elExamen ? 'examen' : aviso.dias}>
      <p className="cuerpo font-semibold text-texto">
        {elExamen ? (sinCupo ? T.hoyEsElExamenSinCupo : T.hoyEsElExamen) : `${T.faltan(aviso.dias)}: ${listo ? T.listoPorHoy : todoElPrograma ? T.hoyTodoElPrograma : sinPase ? T.hoyRepasar : T.hoySimulacro(SIMULACRO_CORTO.minutos)}`}
      </p>
      {textoMañana && (
        <p className="cuerpo-s text-texto" data-manana="">
          {textoMañana}
        </p>
      )}
      {!elExamen && !listo && temasDeHoy && temasDeHoy.length > 0 && <p className="cuerpo-s text-texto">{T.temasDeHoy(temasDeHoy.join(' · '))}</p>}
      {!elExamen && !listo && !puedeSimulacro && <p className="cuerpo-s text-texto-suave">{todoElPrograma ? T.sinPaseTodo : T.sinPase}</p>}
      {simulacro && (
        <Boton variante={variante} disabled={ocupado} onClick={onSimulacro}>
          {listo ? T.hacerOtroSimulacro(SIMULACRO_CORTO.minutos) : T.hacerElSimulacro(SIMULACRO_CORTO.minutos)}
        </Boton>
      )}
      {repasar && (
        <Boton variante={variante} disabled={ocupado || !puedePracticar} onClick={onRepasarLoFlojo}>
          {T.repasarLoFlojo}
        </Boton>
      )}
      {todoElPrograma && (
        <Boton variante={variante} disabled={ocupado || !puedePracticar} onClick={onPracticarTodo}>
          {T.practicarTodo}
        </Boton>
      )}
      {(todoElPrograma || repasar) && sinPase && (
        <p className="nota text-texto-suave" data-cuenta-como-gratis="">
          {AUTODIDACTA.cuentaComoGratis}
        </p>
      )}
    </section>
  )
}
