# LS331 · TODO, FIXME, XXX y HACK

Barrido del 11/12/2026 sobre `loop4/integracion`, en `app/`, `components/`, `hooks/`, `lib/`, `proxy.ts` y `scripts/` (sin `node_modules` ni `.next`), buscando las cuatro palabras con y sin mayúsculas, en comentarios y en texto (`TODO`, `FIXME`, `XXX`, `HACK`, `@todo`, `todo:`).

**Resultado: no hay ningún marcador pendiente. Cero `FIXME`, cero `XXX`, cero `HACK` y cero `TODO` en el sentido de «tarea por hacer».**

Las únicas 11 coincidencias son la palabra española «TODO» (= «todo») escrita en mayúsculas para enfatizar, en prosa. No hay nada que borrar ni que hacer.

| Archivo | Línea | Qué dice | Clase |
|---|---|---|---|
| `components/docente/grupo/pagina-del-grupo.test.tsx` | 9 | «ARRIBA DE TODO» | palabra común |
| `lib/alumnos-docente-server.ts` | 46 | «TODO se resuelve…» (regla de privacidad) | palabra común |
| `lib/area-para-generar.ts` | 145 | «TODO contenido matemático debe estar entre $...$» (instrucción al modelo) | palabra común, parte del prompt: no tocar |
| `lib/email/baja.qa.test.ts` | 84 | cargas de prueba `docente-a\|todo\|…` | dato de prueba |
| `lib/embudo-hitos.ts` | 141 | «suma TODO su gasto» | palabra común |
| `lib/history-stats.ts` | 25 | «sobre TODO el historial» | palabra común |
| `lib/lectura-programa.ts` | 40 | «TODO el pedido» | palabra común |
| `lib/markdown-explicacion.ts` | 8 | «trata TODO `$...$` como fórmula» | palabra común |
| `lib/perfil-alumnos.test.ts` | 17 | «con TODO lo que el docente puede escribir» | palabra común |
| `lib/practica-extra-server.ts` | 17 | «TODO se resuelve con el id…» | palabra común |
| `scripts/qa/medios-profes.ts` | 15 | «borra TODO lo que creó» | palabra común |

No cambié ningún archivo para este ítem.

## Marcadores equivalentes (no pedidos; solo para que se sepa)

Busqué también «por ahora», «provisorio», «temporal», «parche» y «workaround». De unas 40 coincidencias, casi todas son texto de interfaz («Por ahora no mandamos mails»), el nombre del hook `useAvisoTemporal` o archivos temporales de scripts. Tres son deuda declarada y quedan como están:

| Dónde | Qué es | Por qué no se toca |
|---|---|---|
| `lib/topes-por-plan.ts:34, 49` (`TOPES_PROVISORIOS`, `PROVISORIO = true`) | Los topes de gasto por plan son «de partida, no salen de datos»; el lead los reemplaza con lo que dé `scripts/qa/consumo-agregado.ts` sobre producción | Son cupos y precios: fuera del alcance del ítem |
| `lib/textos.ts:5676` | «Los números de los topes son provisorios» (la pantalla que mide cuántos docentes pasarían cada tope) | Lo mismo: va junto con lo anterior |
| `lib/materias-de-ejemplo.ts:185` | Las variantes de Secundario de la materia de ejemplo: «por ahora» solo matemática; las demás áreas usan la de Superior | Decisión de contenido, no una línea sin riesgo |

## Para el equipo

Como no hay marcadores, una guardia que prohíba `TODO`/`FIXME`/`XXX`/`HACK` nuevos tendría que distinguir la palabra española «todo» de un marcador (por ejemplo, exigir `TODO:` o `TODO(` con dos puntos o paréntesis). No la armé: no se pidió, y con cero marcadores hoy no previene nada que ya esté pasando.
