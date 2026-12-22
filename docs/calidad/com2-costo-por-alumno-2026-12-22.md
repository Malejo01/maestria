## Veredicto: SIN DATOS SUFICIENTES

La regla se escribió antes de medir y no se cambia: con A = 30, después <= 25 % de antes y lo directo de después <= 10 % de antes. Acá se pide que valga en el promedio de las dos materias y en cada una.

- Promedio de las dos materias: después = 7,3 % de antes (tope 25 %), directo = 0,3 % (tope 10 %) → sin_datos.
- Análisis Matemático I: después = 9,9 %, directo = 0,4 % → sin_datos.
- Ciencias Sociales y su Didáctica: después = 5,4 %, directo = 0,2 % → pasa.

## Costo por alumno gratis por materia por mes

Costo de un alumno = suma de `estimated_cost_usd` de TODAS sus filas de `ai_usage_log` (generación, verificador, corrección y pista).

| Materia | Invitados antes | Antes | Invitados después | Directo (después) | Directo / antes | Banco (lotes) |
| --- | --- | --- | --- | --- | --- | --- |
| Análisis Matemático I | 1 | USD 0,2433 | 3 | USD 0,0011 | 0,4 % | USD 0,6925 |
| Ciencias Sociales y su Didáctica | 1 | USD 0,3376 | 2 | USD 0,0008 | 0,2 % | USD 0,5215 |
| Promedio de las dos materias | 2 | USD 0,2905 | 5 | USD 0,0009 | 0,3 % | USD 0,6070 |

- Análisis Matemático I, antes: PARCIAL. Ningún invitado tiene todas sus sesiones; el costo es el de 1 invitado(s) con las sesiones que hay y no vale para el veredicto.

Después = directo + banco ÷ A. En la fila del promedio, el banco es el promedio de las dos materias.

| Materia | A = 10: amortizado | A = 10: después | A = 10: % de antes | A = 30: amortizado | A = 30: después | A = 30: % de antes | A = 90: amortizado | A = 90: después | A = 90: % de antes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Análisis Matemático I | USD 0,0693 | USD 0,0703 | 28,9 % | USD 0,0231 | USD 0,0242 | 9,9 % | USD 0,0077 | USD 0,0088 | 3,6 % |
| Ciencias Sociales y su Didáctica | USD 0,0522 | USD 0,0529 | 15,7 % | USD 0,0174 | USD 0,0181 | 5,4 % | USD 0,0058 | USD 0,0066 | 1,9 % |
| Promedio de las dos materias | USD 0,0607 | USD 0,0616 | 21,2 % | USD 0,0202 | USD 0,0211 | 7,3 % | USD 0,0067 | USD 0,0077 | 2,6 % |

Antes, entre invitados (n = 2): mediana USD 0,2905, máximo USD 0,3376. Lo esperado era 0,13 de mediana y 0,22 de p90.

## El banco

| Materia | Lote | Unidad | Estado | gastado_usd | ai_usage_log (cruce) | Preguntas nuevas | Descartadas |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Análisis Matemático I | 1 | funciones | terminado | USD 0,2256 | USD 0,2256 | 42 | 11 |
| Análisis Matemático I | 2 | limites y continuidad | terminado | USD 0,2230 | USD 0,2230 | 42 | 20 |
| Análisis Matemático I | 3 | derivadas | terminado | USD 0,2439 | USD 0,2439 | 35 | 24 |
| Ciencias Sociales y su Didáctica | 4 | la ensenanza de las ciencias sociales | terminado | USD 0,1403 | USD 0,1403 | 25 | 6 |
| Ciencias Sociales y su Didáctica | 5 | historia argentina en la escuela primaria | terminado | USD 0,2311 | USD 0,2311 | 38 | 17 |
| Ciencias Sociales y su Didáctica | 6 | geografia y ambiente | terminado | USD 0,1502 | USD 0,1502 | 24 | 15 |

Total del banco: USD 1,2141 en los lotes y USD 1,2141 en `ai_usage_log` (tope USD 2,5000). Diferencia 0,0 %.
Descartadas por lote: la tabla solo guarda el total; el desglose «mal», dedup y BW0 sale de la salida de `armar-banco-del-programa.ts` y se anota aparte.

Stock activo del banco: Análisis Matemático I 136 · Ciencias Sociales y su Didáctica 87.

## La reposición (el invitado «intenso»)

Costó USD 0,1615 en 5 práctica(s) de un solo tema (intenso-1: banco · intenso-2: ia · intenso-1: banco · intenso-2: banco · intenso-3: ia) y sumó 17 pregunta(s) al banco por reposición.

## Tiempo hasta la primera pregunta

| Fase | Sesión | n | Promedio | Mediana | Máximo | Origen |
| --- | --- | --- | --- | --- | --- | --- |
| antes | diagnostico | 2 | 12,1 s | 12,1 s | 12,6 s | 0 del banco, 1 con IA, 0 mixtas |
| antes | practica | 6 | 11,0 s | 10,4 s | 13,7 s | 0 del banco, 4 con IA, 0 mixtas |
| despues | diagnostico | 5 | 4,8 s | 4,6 s | 5,6 s | 5 del banco, 0 con IA, 0 mixtas |
| despues | practica | 20 | 4,5 s | 4,5 s | 5,1 s | 20 del banco, 0 con IA, 0 mixtas |
| intenso | practica | 5 | 6,8 s | 4,0 s | 11,3 s | 3 del banco, 2 con IA, 0 mixtas |

## Gasto contra los topes

| Parte | Gastado | Tope |
| --- | --- | --- |
| Antes | USD 0,5809 | USD 0,6000 |
| Banco | USD 1,2141 | USD 2,5000 |
| Después (con el intenso) | USD 0,1662 | USD 0,4000 |
| Total de COM2h | USD 1,9612 | USD 3,5000 |

## Lo que hay que mirar

- Al invitado stg-com2h-antes-1 le faltan sesiones: lo-flojo.
- Al invitado stg-com2h-intenso-1 le faltan sesiones: intenso-3.
- antes · Análisis Matemático I · unidad-3: terminó con error («locator.waitFor: Timeout 20000ms exceeded.») pero respondió 9 pregunta(s) y costó USD 0,0989: cuenta en el promedio, con esta nota.
- antes · Análisis Matemático I · unidad-3: Corregido por el lead con la traza de Playwright: el quiz trajo 9 de 10 (una descartada por duplicada) y se respondieron las 9; el spec viejo esperó la décima y marcó error. ttfq no se midió. El costo (usd, filas) es el medido.
- antes · Ciencias Sociales y su Didáctica · lo-flojo: el quiz trajo 8 pregunta(s) de las 10 pedidas (el servidor descartó duplicadas): se respondieron las 8
- intenso · Análisis Matemático I · intenso-2: terminó con error («locator.waitFor: Timeout 20000ms exceeded.») pero respondió 9 pregunta(s) y costó USD 0,0714: cuenta en el promedio, con esta nota.

Quedan para qa, a mano: las claves de 20 preguntas del banco al azar contra su explicación, y el desglose de descartadas por lote.
## Nota del lead (22/12), escrita después de ver los números

El veredicto de arriba es el que da el script y no se toca. Lo que sigue es lectura, no ajuste.

- **Análisis, «antes», es parcial.** Al único invitado completo de «antes» le falta «lo flojo»: la primera corrida esperó una décima pregunta que no llegó (el servidor descartó una duplicada) y el spec se cortó. Al completar Ciencias Sociales, el tope de «antes» quedó en USD 0,5809 de 0,6, y una sesión cuesta entre 0,04 y 0,10: no entra. La regla dice que una parte no toma de otra, así que no se corrió.
- **Lo que sí se puede decir de Análisis.** Con una sesión menos, USD 0,2433 es un **piso** del costo de «antes». Con el denominador por debajo, el 9,9 % (A = 30) y el 0,4 % directo son **techos**. Si la sesión faltante costara 0, igual se cumpliría «≤ 25 %» y «≤ 10 %». Para revisar: Mauro decide si esto alcanza o si se corre una sesión más con otro tope.
- **«Antes» costó más de lo esperado.** La mediana fue USD 0,29 por alumno y por materia, contra 0,13 estimado. Hay de 18 a 37 filas de `ai_usage_log` por sesión: generación por partes, verificador y corrección.
- **Banco.** Se gastaron USD 1,2141 de 2,5 y entraron 206 preguntas en 6 lotes, contra las 240 de la meta: 119 en Análisis y 87 en Ciencias Sociales.
  - De las 93 descartadas, 32 son por dedup según la salida del script (4, 10, 4, 0, 7 y 7 por lote).
  - Las otras 61 son del verificador, BW0 u otras causas. El script no deja el motivo, así que no hay desglose. Para revisar: que `armar-banco-del-programa.ts` cuente cada motivo.
- **Reposición.** Con el invitado «intenso» el stock de «Dominio e imagen» se vació a la segunda práctica, como se buscaba.
  - La reposición sumó 17 preguntas al banco y costó USD 0,1615 en 5 prácticas de 2 invitados intensos. El primero se cortó en la segunda por el mismo motivo de la pregunta que no llegó.
  - Una práctica sin stock suficiente sale entera con IA (origen «ia», no «mixta»). Esto se anota y no se cambia.
- **Tiempo hasta la primera pregunta.** Sin banco tarda de 11 a 12 s. Con banco, 4,5 s.
- **Limpieza hecha.** Se borraron los 9 invitados `stg-com2h-` y sus 9 materias, con 282 filas de `ai_usage_log`. El banco queda armado. Los JSON de cada sesión quedan fuera del repo.
