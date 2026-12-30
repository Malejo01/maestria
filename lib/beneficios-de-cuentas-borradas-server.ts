import { sql } from '@/lib/db'
import { marcaDeCuentaBorrada } from '@/lib/marca-de-cuenta-borrada'
import { captureRouteFailure } from '@/lib/observability'
import { esFaltaDeMigracion } from '@/lib/valvula-de-migracion'

/**
 * EQE5.1 (J6) · Borrar la cuenta y volver no devuelve beneficios: los códigos de descuento ya usados, el descuento por referido (es
 * para el primer pago) y lo gratis de las materias de «Me preparo solo».
 *
 * Mientras la cuenta está borrada, queda en `cuentas_borradas.beneficios` con la misma marca de H6 y nada más: sin nombres de materias
 * ni montos. Al volver pasa a la cuenta nueva y la marca se olvida; si no vuelve, se olvida al año (O6).
 *
 * De las materias se guarda solo cuántas ya habían usado algo gratis: ocupan su lugar en el tope de 5, y así tampoco se repite lo gratis
 * de cada una. Una materia sin usar no gastó nada y no se cuenta.
 */
export interface Beneficios {
  codigos?: { id: number; el: string; /** Ya lo canjeó por un pase (100 %). */ canje?: true }[]
  /** Ya tuvo un pago acreditado. */
  pago?: true
  materias?: number
}

/** O6: cuánto se guardan si la persona no vuelve, desde que borró la cuenta. */
export const DIAS_CON_BENEFICIOS = 365

async function leer<T>(operation: string, consulta: () => PromiseLike<unknown>, si: (filas: T[]) => void) {
  try {
    si((await consulta()) as T[])
  } catch (error) {
    if (!esFaltaDeMigracion(error)) captureRouteFailure(error, { endpoint: 'lib/beneficios-de-cuentas-borradas-server', operation })
  }
}

/** Se lee ANTES de borrar y no lanza: ninguna falla puede impedir el borrado. Incluye lo que ya traía de otra cuenta borrada. */
export async function beneficiosAntesDeBorrar(userId: string): Promise<Beneficios> {
  const b: Beneficios = {}
  let materias = 0
  await Promise.all([
    leer<{ codigo_id: number; primer_uso_el: string | Date; canje: boolean }>(
      'codigos',
      () => sql`
        SELECT u.codigo_id, u.primer_uso_el,
               (COALESCE((to_jsonb(u) ->> 'canjeado_antes')::boolean, false)
                OR EXISTS (SELECT 1 FROM pagos p WHERE p.user_id = u.user_id AND p.codigo_id = u.codigo_id AND p.estado = 'aprobado'
                             AND p.detalle ->> 'canje' = 'true')) AS canje
        FROM codigos_descuento_usos u WHERE u.user_id = ${userId} ORDER BY u.codigo_id LIMIT 200
      `,
      (filas) => {
        if (filas.length > 0) b.codigos = filas.map((f) => ({ id: Number(f.codigo_id), el: new Date(f.primer_uso_el).toISOString(), ...(f.canje ? { canje: true as const } : {}) }))
      },
    ),
    leer(
      'pagos',
      () => sql`SELECT 1 FROM pagos WHERE user_id = ${userId} AND estado = 'aprobado' LIMIT 1`,
      (filas) => {
        if (filas.length > 0) b.pago = true
      },
    ),
    leer<{ pago_antes: boolean; materias_de_antes: number }>(
      'de-antes',
      () => sql`SELECT pago_antes, materias_de_antes FROM users WHERE id = ${userId}`,
      ([f]) => {
        if (f?.pago_antes === true) b.pago = true
        materias += Number(f?.materias_de_antes ?? 0)
      },
    ),
    // Las mismas que cuentan para el tope (`materiasQueCuentan`), con algún uso.
    leer<{ n: number }>(
      'materias',
      () => sql`
        SELECT COUNT(*)::int AS n FROM teacher_programs p
        WHERE p.user_id = ${userId} AND p.personal = TRUE AND p.status IN ('active', 'archived') AND to_jsonb(p) ->> 'curso_id' IS NULL
          AND NOT EXISTS (SELECT 1 FROM programas_compartidos pc
                          WHERE pc.id = (to_jsonb(p) ->> 'programa_compartido_id')::int AND pc.institucion_id IS NOT NULL)
          AND EXISTS (SELECT 1 FROM autodidacta_usos u WHERE u.program_id = p.id AND u.user_id = ${userId})
      `,
      ([f]) => {
        materias += Number(f?.n ?? 0)
      },
    ),
  ])
  if (materias > 0) b.materias = Math.min(materias, 1000)
  return b
}

/** Para la transacción que borra la cuenta. Sin email no hay marca, y sin nada que guardar no queda fila. */
export function consultasQueConservanLosBeneficios(email: string | null, b: Beneficios) {
  if (!email || Object.keys(b).length === 0) return []
  return [
    // Si ya había una fila sin pasar (no se pudo al volver), se juntan: los códigos se suman (al volver no se repiten) y las materias también.
    sql`
      INSERT INTO cuentas_borradas AS c (marca, beneficios) VALUES (${marcaDeCuentaBorrada(email)}, ${JSON.stringify(b)}::jsonb)
      ON CONFLICT (marca) DO UPDATE
      SET borrada_el = NOW(),
          beneficios = c.beneficios || EXCLUDED.beneficios
            || CASE WHEN c.beneficios ? 'codigos' OR EXCLUDED.beneficios ? 'codigos'
                 THEN jsonb_build_object('codigos', COALESCE(c.beneficios -> 'codigos', '[]') || COALESCE(EXCLUDED.beneficios -> 'codigos', '[]')) ELSE '{}' END
            || CASE WHEN c.beneficios ? 'materias' OR EXCLUDED.beneficios ? 'materias'
                 THEN jsonb_build_object('materias', COALESCE((c.beneficios ->> 'materias')::int, 0) + COALESCE((EXCLUDED.beneficios ->> 'materias')::int, 0)) ELSE '{}' END
    `,
  ]
}

/** Lo que le devuelve a la cuenta nueva lo que ya había usado, y lo olvida de la marca. Exportada para probar el SQL. */
export function consultasDeBeneficiosAlVolver(userId: string, marca: string) {
  return [
    // Dos ingresos a la vez: el segundo espera acá y ya no encuentra nada que sumar.
    sql`SELECT marca FROM cuentas_borradas WHERE marca = ${marca} FOR UPDATE`,
    sql`
      INSERT INTO codigos_descuento_usos (codigo_id, user_id, primer_uso_el, canjeado_antes)
      SELECT d.id, ${userId}, MIN((x ->> 'el')::timestamptz), BOOL_OR(COALESCE((x ->> 'canje')::boolean, false))
      FROM cuentas_borradas c, jsonb_array_elements(COALESCE(c.beneficios -> 'codigos', '[]')) x, codigos_descuento d
      WHERE c.marca = ${marca} AND d.id = (x ->> 'id')::int
      GROUP BY d.id
      ON CONFLICT (codigo_id, user_id) DO UPDATE
      SET primer_uso_el = LEAST(codigos_descuento_usos.primer_uso_el, EXCLUDED.primer_uso_el),
          canjeado_antes = codigos_descuento_usos.canjeado_antes OR EXCLUDED.canjeado_antes
    `,
    sql`
      UPDATE users u
      SET pago_antes = u.pago_antes OR COALESCE((c.beneficios ->> 'pago')::boolean, false),
          materias_de_antes = LEAST(u.materias_de_antes + COALESCE((c.beneficios ->> 'materias')::int, 0), 1000)
      FROM cuentas_borradas c
      WHERE c.marca = ${marca} AND u.id = ${userId} AND c.beneficios <> '{}'::jsonb
    `,
    sql`UPDATE cuentas_borradas SET beneficios = '{}'::jsonb WHERE marca = ${marca} AND beneficios <> '{}'::jsonb`,
    sql`DELETE FROM cuentas_borradas WHERE marca = ${marca} AND prueba_iniciada_el IS NULL AND usos_del_basico = '[]'::jsonb AND beneficios = '{}'::jsonb`,
  ]
}

/** Olvida lo de cualquiera que lleve más de un año sin volver y dice si queda algo de esta marca. La fila vacía se va en la limpieza de H6, en el próximo ingreso. */
export const consultaDeLoGuardado = (marca: string) => sql`
  WITH vencidos AS (
    UPDATE cuentas_borradas SET beneficios = '{}'::jsonb
    WHERE beneficios <> '{}'::jsonb AND borrada_el <= NOW() - make_interval(days => ${DIAS_CON_BENEFICIOS})
  )
  SELECT 1 FROM cuentas_borradas
  WHERE marca = ${marca} AND beneficios <> '{}'::jsonb AND borrada_el > NOW() - make_interval(days => ${DIAS_CON_BENEFICIOS})
`

/**
 * En cada ingreso, después de `recuperarConsumoAlVolver`: primero mira si hay algo (casi nunca) y no abre una transacción de más.
 * Nunca lanza: no puede impedir el ingreso, y el siguiente lo repara.
 */
export async function recuperarBeneficiosAlVolver(userId: string, email: string): Promise<void> {
  try {
    const marca = marcaDeCuentaBorrada(email)
    const hay = (await consultaDeLoGuardado(marca)) as unknown[]
    if (hay.length > 0) await sql.transaction(consultasDeBeneficiosAlVolver(userId, marca))
  } catch (error) {
    if (esFaltaDeMigracion(error)) return
    captureRouteFailure(error, { endpoint: 'lib/beneficios-de-cuentas-borradas-server', operation: 'recuperarBeneficiosAlVolver' })
  }
}

/**
 * Lo que esta cuenta ya había usado con otra que borró. Es la lectura para los cupos y los descuentos: al ingresar ya quedó en su fila,
 * así que no hace falta el email. Sin la 088, sin nada de antes o si la lectura falla: `{ pago: false, materias: 0 }`. No lanza.
 */
export async function beneficiosDeAntes(userId: string): Promise<{ pago: boolean; materias: number }> {
  let r = { pago: false, materias: 0 }
  await leer<{ pago_antes: boolean; materias_de_antes: number }>(
    'beneficiosDeAntes',
    () => sql`SELECT pago_antes, materias_de_antes FROM users WHERE id = ${userId}`,
    ([f]) => {
      r = { pago: f?.pago_antes === true, materias: Number(f?.materias_de_antes ?? 0) }
    },
  )
  return r
}
