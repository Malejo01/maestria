import { UnsafeRawSql } from '@neondatabase/serverless'

/** Para los dobles de `sql`: el texto como lo arma el driver, con los fragmentos (`lib/fue-diagnostico-sql`) puestos en su lugar. */
export const textoDeConsulta = (partes: TemplateStringsArray, valores: unknown[]) =>
  partes.reduce((texto, parte, i) => `${texto}${parte}${i < valores.length ? (valores[i] instanceof UnsafeRawSql ? (valores[i] as UnsafeRawSql).sql : '?') : ''}`, '')

/** Los parámetros de verdad: lo que viaja aparte del texto. */
export const sinFragmentos = (valores: unknown[]) => valores.filter((v) => !(v instanceof UnsafeRawSql))

/** La consulta deja afuera los diagnósticos: por el cuestionario o por la marca del intento. */
export const DEJA_AFUERA_LOS_DIAGNOSTICOS = /NOT \(COALESCE\(to_jsonb\(\w+\) ->> 'tipo', 'tarea'\) = 'diagnostico' OR COALESCE\(to_jsonb\(\w+\) ->> 'fue_diagnostico'/
