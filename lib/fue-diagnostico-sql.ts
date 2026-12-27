import { UnsafeRawSql } from '@neondatabase/serverless'

/**
 * EQD1.4 (decisión F4) · La única condición SQL de «este intento fue de un diagnóstico». La dice el cuestionario mientras existe y la marca
 * del intento (`quiz_attempts.fue_diagnostico`, migración 084) cuando ya se borró: sin la marca, el alumno vería la clave.
 *
 * La columna se lee con `to_jsonb`: antes de la 084 da NULL y todo sigue igual. Los alias son constantes del código, nunca datos.
 */
const marca = (intento: string) => `COALESCE(to_jsonb(${intento}) ->> 'fue_diagnostico', 'false') = 'true'`

/** La marca sola: para las consultas que deciden por la tarea (que puede no estar) y no tienen el cuestionario a mano. */
export function fueDiagnostico(intento: string): UnsafeRawSql {
  return new UnsafeRawSql(`(${marca(intento)})`)
}

/** `intento` es el alias de `quiz_attempts`; `cuestionario`, el de `teacher_quizzes` (puede venir vacío de un LEFT JOIN). */
export function esDiagnostico(intento: string, cuestionario: string): UnsafeRawSql {
  return new UnsafeRawSql(`(COALESCE(to_jsonb(${cuestionario}) ->> 'tipo', 'tarea') = 'diagnostico' OR ${marca(intento)})`)
}
