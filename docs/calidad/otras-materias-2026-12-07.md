# Calidad en otras materias (AX4)

Medición de la tanda AX: Lengua, Historia, Biología, Física e Inglés, 2 pedidos de 10 por materia (uno de secundario y uno del ingreso, Superior 1.º). Generación Haiku 5.5 con esfuerzo bajo, sin respaldo; verificador Sonnet; juez Opus con la etiqueta ampliada (clave mal, más de una correcta, explicación contradice, contenido falso, fuera del temario, nivel inadecuado). Un «error» es cualquiera de los seis en true. Todo contra staging, con Gemini en 0.

## Qué código corrió en cada medición

| Corrida | Código | Archivos |
|---|---|---|
| Línea de base | Sin verificador | `otras-materias-set-2026-12-07.json` |
| AX2 | El de antes de AX3 (verificador Sonnet, coherencia de siempre, plazo de 4 s) | primer contenido de este mismo archivo, en el historial de git |
| AX3 y AX3b | **El de antes, por error de medición**: el script corrió desde la carpeta principal y los imports `@/` (p. ej. `quiz-generation` → `@/lib/education-context`) se resolvieron contra el código de la carpeta principal, sin los cambios de AX3. No miden los cambios: valen como segunda y tercera muestra del código de antes. | `otras-materias-ax3-2026-12-07.{md,json}`, `otras-materias-ax3b-2026-12-07.{md,json}` |
| AX3c | **Con los cambios de AX3** (commit `7ac886f`, corrido con `--tsconfig` del worktree). En esa versión la coherencia que revisa contenido corría en todas las materias; después se la dejó sólo en Lengua, Historia, Biología y Física. | `otras-materias-ax3c-2026-12-07.{md,json}` |
| Matemática (control) | El de antes (corrió desde la carpeta principal) | `claves-ax3-matematica-2026-12-07.{md,json}` |

**Lección operativa:** un script que se corre desde otra carpeta que el worktree resuelve el alias `@/` contra la carpeta principal. Para medir código de un worktree, correr con `--tsconfig <worktree>/tsconfig.json` (o desde el worktree) y comprobar que lo medido es lo que se quería medir.

## Antes y después

| Corrida | Preguntas | Con algún error | Claves mal | Contenido falso | Sin verificar | Rehechas | Descartadas | Costo por cuestionario de 10 (generación + verificador) |
|---|---|---|---|---|---|---|---|---|
| Línea de base (sin verificador) | 100 | 8 (8,0 %) | 0 | 7 | s/d | s/d | s/d | s/d |
| AX2 (código de antes) | 99 | 7 (7,1 %) | 1 | 6 | 0 | 12 | 4 | US$0,0687 |
| AX3 (código de antes) | 100 | 5 (5,0 %) | 1 | 4 | 7 | 11 | 4 | US$0,0663 |
| AX3b (código de antes) | 100 | 8 (8,0 %) | 0 | 6 | 0 | 17 | 7 | US$0,0745 |
| **AX3c (con los cambios)** | 97 | 4 (4,1 %) | 0 | 1 | 1 | 26 | 14 | US$0,0876 |

Con 100 preguntas por corrida el ruido es de ±3 puntos: las tres corridas del código de antes (7,1 %, 5,0 % y 8,0 %) lo muestran. El total de AX3c (4,1 %) cae dentro de ese ruido. La señal es el contenido falso: 4 a 6 por corrida con el código de antes y 1 con los cambios. Es una sola muestra.

### Por materia (errores sobre 20 preguntas; entre paréntesis, las juzgadas si no son 20)

| Materia | Línea de base | AX2 | AX3 | AX3b | AX3c (con los cambios) |
|---|---|---|---|---|---|
| Lengua | 4 | 3 (de 19) | 1 | 4 | 1 (de 19), nivel inadecuado |
| Historia | 2 | 3 | 1 | 2 | 0 (de 19) |
| Biología | 1 | 0 | 1 | 2 | 1, contenido falso |
| Física | 0 | 1 | 2 | 0 | 1, más de una correcta |
| Inglés | 1 | 0 | 0 | 0 | 1 (de 19), más de una correcta |

Tipos de error en AX3c: más de una correcta 2, contenido falso 1, nivel inadecuado 1; clave mal, explicación contradice y fuera del temario, 0.

### Matemática (control del código de antes, 3 pedidos, 30 preguntas)

0 claves mal y 0 defectos con el verificador (sin él, esos pedidos tenían 2 claves mal de 20). Costo por cuestionario de 10: US$0,0754. **Con los cambios de AX3 matemática no se midió.** Lo que sí se sabe: el prompt de generación de matemática no cambió (los tests comparan su hash con el de antes) y, con la configuración final, tampoco cambia su coherencia.

## Costo

- Verificador Sonnet en otras materias: US$0,066 a 0,075 por cuestionario de 10 con el código de antes y US$0,0876 con los cambios de AX3c (≈ 4,4 veces los ≈ US$0,02 de AS0 con verificador Haiku). 1.000 cuestionarios por mes ≈ US$88.
- La suba de AX3c viene de más rechazos: 26 rehechas y 14 descartadas contra 11 a 17 y 4 a 7 con el código de antes.
- Gasto de la tanda AX: ≈ US$7,19 de los 8 de tope (el juez Opus es lo más caro). No se mide más.

## Conclusión

1. **Claves (< 2 %):** se cumple en todas las materias, y ya se cumplía sin verificador en este set (0 claves mal sobre 100). Con el verificador hubo 1 clave mal en AX2 y en AX3 y 0 en AX3b y AX3c. En matemática el verificador sí mueve la aguja (2 de 20 sin verificador contra 0 de 30 con él).
2. **Errores por materia (< 2 %):** no se cumple. Con el código de antes, Lengua, Historia y Biología quedaban entre 0 y 20 %, casi todo contenido falso con la clave bien. Con los cambios de AX3 (una sola muestra) las cinco materias están en 0 a 5,3 %, es decir, 0 ó 1 error por materia; con 20 preguntas eso no distingue 0 % de 5 %.
3. **Lo que parece funcionar:** pedirle a la coherencia que revise el contenido y sumar reglas de exactitud por materia coincide con una baja del contenido falso (de 4 a 6 a 1 por 100). No está probado que sea causa: es una muestra, y falta separar cuánto aporta cada cosa.
4. **Cuidado con leer los rechazos como aciertos:** que suban las rehechas y las descartadas (14 en AX3c) no prueba que se hayan frenado errores reales. Nadie revisó a mano las descartadas; pueden ser preguntas buenas rechazadas. Es más generación y más costo.
5. **«Sin verificar»:** 7 en AX3 (5 en `fis-i`) con el plazo de 4 s, 0 en AX3b y 1 en AX3c con 6 s para la coherencia. Como AX3 y AX3b corrieron el mismo código, la diferencia entre 7 y 0 es variación entre corridas (latencia del momento), no un efecto del código; por eso el plazo propio de 6 s de AX3c no se puede dar por probado.
6. **Limitación:** el juez es otro modelo y también puede equivocarse; qa debería mirar a mano las preguntas marcadas y una muestra de las no marcadas.

## Configuración final y qué falta medir (para Mauro)

La configuración que queda en el código (`tanda-ax/ax3-ajustes`) **no se midió tal cual**: AX3c corrió con la coherencia de contenido en todas las materias. Lo que quedó:

- La coherencia que revisa el contenido (con plazo de 6 s) corre sólo en Lengua, Historia, Biología y Física. Matemática, Inglés, Educación Física, Ciencias Sociales y el resto usan la coherencia de antes, con 4 s.
- Reglas de exactitud en el prompt de generación sólo para esas cuatro materias.
- La fase `variantes` guarda un JSON con las etiquetas por pregunta.

Para decidir hace falta una medición con esa configuración exacta y un set más grande (≥ 200 por materia), incluida matemática. Alternativas si el contenido falso en Lengua, Historia y Biología sigue importando:

- **Que la docente revise lo sensible:** marcar en el borrador las preguntas de esas materias («revisá este dato») para que las confirme antes de publicar. No cuesta modelo.
- **Un revisor de contenido aparte** (tercera llamada con Sonnet u Opus y más esfuerzo) sólo en esas materias: sube el costo y el tiempo, no medido.
- **Generar con un modelo más grande** (Sonnet) en esas materias: más caro, habría que medir si baja el contenido falso.
- **Dejarlo como está** y avisar en la ayuda que, en esas materias, conviene leer cada pregunta antes de publicar.
