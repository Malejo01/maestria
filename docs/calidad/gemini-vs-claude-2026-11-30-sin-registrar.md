> **Corrida no registrada (hallazgo de AL, 30/11/2026).** Este informe lo escribió `scripts/qa/comparar-gemini-claude.ts --real` el 30/11 entre las 17:27 y las 18:12, en plena tanda AJ, sin que quedara en ningún informe ni en el control de gasto. Pisaba `gemini-vs-claude-2026-11-23.md` (la medición Y4, que se había salteado por falta de clave); se restauró aquel y estos resultados se guardan acá. El gasto (≈ US$0,16 en Gemini + ≈ US$0,16 en Claude) se suma al de AJ en `docs/informes/cadena-ah-al-2026-11-30.md`.

# Gemini contra Claude Haiku (2026-11-23)

Sólo medición (ronda Y · Y4): **el modelo por defecto no se cambió.** Las mismas 40 generaciones de 6 preguntas con los dos modelos, contra staging (sólo lectura): 10 temas de primario a superior × 4 combinaciones de modo y tipos. Generado por `scripts/qa/comparar-gemini-claude.ts`.

## Métricas

| | gemini-3.1-flash-lite | claude-haiku-5-5 |
|---|---|---|
| Generaciones que funcionaron | 40 de 40 | 35 de 40 |
| Preguntas entregadas / pedidas | 100,0 % | 87,5 % |
| Descartadas por los validadores (de lo que devolvió el modelo) | 7,9 % | 4,6 % |
| Tipos pedidos que no salieron (avisos de U1) | 8 | 7 |
| Tiempo por generación (promedio / p90) | 7,7 s / 13,0 s | 29,3 s / 61,9 s |
| Tokens por generación (entrada / salida) | 4878 / 1832 | 14002 / 4954 |
| Costo estimado total | US$0,1587 | US$0,1551 |
| Costo por generación | US$0,0040 | US$0,0039 |

## Recomendación

Claude Haiku no ganó en todo: funcionó 35 de 40 contra 40 de 40, con un descarte de 4,6 % contra 7,9 % y un costo de US$0,1551 contra US$0,1587. **Recomiendo quedarse con gemini-3.1-flash-lite** salvo que los 10 pares a ciegas muestren una diferencia clara de calidad a favor de Claude. El modelo por defecto **no se cambió**.

## 10 pares a ciegas

En cada par, una pregunta es de cada modelo, en orden al azar. Leelas sin mirar la clave (`gemini-vs-claude-2026-11-23-clave.md`) y anotá cuál preferís y por qué (claridad, nivel, distractores, explicación).

### Par 1 · Matemática (Secundario) · Función lineal: pendiente y ordenada al origen

**A**

**Un tanque de agua tiene 200 litros al inicio y pierde 5 litros por minuto. La cantidad de agua $A$ (en litros) en función del tiempo $t$ (en minutos) es $A(t) = 200 - 5t$. ¿Cuál es la pendiente de esta función? Indicá el número que la representa.**

*Correcta:* -5

*Explicación:* La pendiente de una función lineal de la forma $y = mx + b$ es el coeficiente que acompaña a la variable independiente, es decir $m$. Aquí $A(t) = -5t + 200$, así que $m = -5$: el signo negativo indica que el tanque se vacía con el paso del tiempo. Recordá que la pendiente mide cuánto cambia la variable dependiente por cada unidad que avanza la independiente.

**B**

**Observá el gráfico de la función lineal $f(x) = mx + b$. Identificá el valor de la ordenada al origen.**

*Correcta:* 3

*Explicación:* La ordenada al origen es el punto donde la recta corta al eje $y$. En el gráfico, observamos que la recta intercepta al eje vertical en el valor indicado.

Prefiero: ___ · Por qué: ___

### Par 2 · Contabilidad (Superior) · El patrimonio y sus variaciones

**A**

**Una empresa inicia sus actividades con un activo de 500.000 pesos y un pasivo de 200.000 pesos. ¿Cuál es el valor del patrimonio neto inicial?**

*Correcta:* 300000

*Explicación:* El patrimonio neto se calcula como la diferencia entre el activo y el pasivo, según la ecuación contable fundamental $PN = A - P$. En este caso, $500.000 - 200.000 = 300.000$.

**B**

**La empresa comercial "Distribuidora del Norte S.A." presenta al cierre del ejercicio un activo total de 850.000 pesos y un pasivo total de 340.000 pesos. Calculá el patrimonio neto de la entidad, expresado en pesos.**

*Correcta:* 510000

*Explicación:* El patrimonio neto se obtiene aplicando la ecuación fundamental del patrimonio: Patrimonio neto = Activo − Pasivo. Con 850.000 pesos de activo y 340.000 pesos de pasivo, el patrimonio neto resulta de 510.000 pesos. Conviene verificar siempre que el resultado sea coherente con la naturaleza residual del patrimonio frente a los acreedores.

Prefiero: ___ · Por qué: ___

### Par 3 · Matemática (Primario) · Fracciones equivalentes

**A**

**Lucía comió $\frac{2}{3}$ de una pizza. Si la pizza estuviera cortada en 12 porciones iguales, ¿cuántas porciones habría comido Lucía? (Pensá en fracciones equivalentes a $\frac{2}{3}$).**

*Correcta:* 8

*Explicación:* Para cortar en 12 porciones, hay que buscar una fracción equivalente con denominador 12. Como 3 × 4 = 12, multiplicá también el numerador por 4: 2 × 4 = 8. Lucía comió 8 porciones.

**B**

**Si tenemos la fracción $\frac{2}{5}$, ¿cuál de las siguientes fracciones es equivalente?**

A) $\frac{5}{2}$  
B) $\frac{2}{10}$  
C) $\frac{4}{5}$  
D) $\frac{4}{10}$

*Correcta:* $\frac{4}{10}$

*Explicación:* Para hallar una fracción equivalente, podés multiplicar el numerador y el denominador por el mismo número. Si multiplicamos $2 \times 2$ y $5 \times 2$, obtenemos $\frac{4}{10}$.

Prefiero: ___ · Por qué: ___

### Par 4 · Lengua (Secundario) · El texto argumentativo

**A**

**En el fragmento: El uso excesivo de pantallas durante la noche altera el ciclo del sueño, por lo tanto, es necesario establecer límites claros. ¿Qué función cumple el conector por lo tanto?**

A) Establece una relación de oposición.  
B) Añade información complementaria.  
C) Introduce una causa o motivo.  
D) Introduce una consecuencia lógica.

*Correcta:* Introduce una consecuencia lógica.

*Explicación:* Los conectores son piezas fundamentales para dar cohesión a nuestras ideas. En este caso, el conector introduce la consecuencia lógica de una afirmación previa.

**B**

**Leé el siguiente texto breve: "Los recreos deberían ser más largos, porque permiten descansar y socializar. Además, el movimiento mejora la concentración en clase." ¿Cuál de las siguientes oraciones expresa la tesis del texto?**

A) El movimiento mejora la concentración en clase.  
B) Permiten descansar y socializar durante el día escolar.  
C) Los recreos deberían ser más largos.  
D) Los recreos en la escuela tienen una larga historia.

*Correcta:* Los recreos deberían ser más largos.

*Explicación:* La tesis es la postura que el autor defiende y que intenta demostrar, en este caso que los recreos deberían ser más largos. Las otras oraciones son argumentos que la sostienen o un tema general, y distinguirlos es el primer paso para leer con atención un texto argumentativo.

Prefiero: ___ · Por qué: ___

### Par 5 · Enfermería (Superior) · Control de signos vitales

**A**

**Un paciente adulto de 72 años ingresa con sospecha de infección respiratoria. Al control inicial, la enfermera cuenta la frecuencia respiratoria durante 30 segundos y obtiene 9 respiraciones por minuto, con saturación de oxígeno del 91 %. ¿Cuál es la interpretación más adecuada de estos hallazgos?**

A) Frecuencia respiratoria dentro del rango normal; la saturación baja requiere valoración inmediata de la oxigenación.  
B) Bradipnea significativa que obliga a administrar oxígeno de inmediato sin valorar la saturación.  
C) Frecuencia respiratoria normal y saturación normal, por lo que no corresponde ninguna intervención adicional.  
D) Taquipnea leve, debido a que la frecuencia respiratoria se midió en un intervalo de tiempo insuficiente.

*Correcta:* Frecuencia respiratoria dentro del rango normal; la saturación baja requiere valoración inmediata de la oxigenación.

*Explicación:* La frecuencia respiratoria del adulto en reposo se considera normal entre 12 y 20 respiraciones por minuto, por lo que 9 rpm constituye bradipnea. Sin embargo, el recuento debe realizarse durante un minuto completo, dado que contarlo en 30 segundos es una práctica incorrecta. Aquí la prioridad es reconocer la anomalía del dato y valorar la oxigenación con una saturación del 91 %.

**B**

**Durante el control de signos vitales en un paciente con diagnóstico de insuficiencia cardíaca, usted detecta un pulso radial arrítmico y débil. ¿Qué procedimiento debe realizar a continuación para confirmar la presencia de déficit de pulso?**

A) Solicitar un electrocardiograma de 12 derivaciones inmediatamente.  
B) Medir la frecuencia cardíaca apical y la radial de forma simultánea durante un minuto.  
C) Repetir la toma del pulso radial en el brazo contralateral.  
D) Palpar el pulso carotídeo para verificar la intensidad del flujo.

*Correcta:* Medir la frecuencia cardíaca apical y la radial de forma simultánea durante un minuto.

*Explicación:* El déficit de pulso se define como la diferencia entre la frecuencia cardíaca apical y la frecuencia del pulso periférico. Es fundamental realizar la medición simultánea para identificar arritmias.

Prefiero: ___ · Por qué: ___

### Par 6 · Antropología (Superior) · El concepto de cultura

**A**

**En la definición clásica de Edward B. Tylor (1871), la cultura se concibe como un «todo complejo» que abarca conocimientos, creencias, arte, moral, leyes, costumbres y otras capacidades y hábitos adquiridos por el ser humano en cuanto miembro de la sociedad. ¿Qué término técnico designa la adquisición de esos rasgos mediante la participación en la vida social, y no por transmisión biológica?**

*Correcta:* aprendizaje social / enculturación / enculturación o aprendizaje social / socialización cultural

*Explicación:* La cultura, en sentido antropológico, no es hereditaria sino aprendida. El proceso mediante el cual los individuos incorporan los patrones de su grupo se denomina enculturación o aprendizaje social, y constituye uno de los ejes del concepto de cultura como herencia extrasomática. Recordá que la noción de Tylor distingue lo adquirido de lo biológicamente transmitido.

**B**

**El etnocentrismo constituye una postura analítica que permite comprender la lógica interna de otras sociedades sin emitir juicios de valor.**

*Correcta:* Falso

*Explicación:* El etnocentrismo implica evaluar otras culturas desde los parámetros de la propia, considerándola como el centro y medida de todas las cosas. Por el contrario, el relativismo cultural es la herramienta metodológica que busca suspender el juicio para comprender la lógica interna de los sistemas culturales ajenos.

Prefiero: ___ · Por qué: ___

### Par 7 · Historia (Secundario) · La Revolución de Mayo

**A**

**Un texto plantea que, tras la crisis de la monarquía española de 1808, los vecinos de Buenos Aires debatieron cómo gobernar el Río de la Plata en nombre de Fernando VII, cautivo en Bayona, mientras otros sectores cuestionaban la autoridad del virrey. ¿Qué postura defendía la mayoría de quienes participaron del cabildo abierto del 22 de mayo de 1810?**

A) Entregar el mando al virrey Cisneros para que organizara la defensa frente a Napoleón.  
B) Reemplazar al virrey por una junta que gobernara en nombre de Fernando VII, invocando la retroversión de la soberanía al pueblo.  
C) Incorporar Buenos Aires a la dominación británica como protección frente a la crisis metropolitana.  
D) Declarar la independencia absoluta de España en esa misma sesión, sin mencionar a Fernando VII.

*Correcta:* Reemplazar al virrey por una junta que gobernara en nombre de Fernando VII, invocando la retroversión de la soberanía al pueblo.

*Explicación:* Durante el cabildo abierto del 22 de mayo se discutió la legitimidad del virrey, y la propuesta mayoritaria fue formar una junta en nombre de Fernando VII. Distinguir entre lealtad al rey y independencia absoluta es clave para entender el proceso. Pensá siempre qué actor sostiene cada postura y en qué contexto.

**B**

**Un texto plantea que la caída de la Junta Suprema Central en España fue el detonante que permitió a los criollos cuestionar la legitimidad de las autoridades virreinales. ¿Qué concepto histórico explica mejor esta situación?**

A) La vacancia del poder real  
B) El absolutismo monárquico  
C) La soberanía popular  
D) La independencia absoluta

*Correcta:* La vacancia del poder real

*Explicación:* La crisis de legitimidad se produce cuando el poder central en la metrópoli desaparece, dejando a las colonias sin una autoridad reconocida, lo que obliga a los actores locales a buscar nuevas formas de gobierno.

Prefiero: ___ · Por qué: ___

### Par 8 · Matemática (Secundario) · Función lineal: pendiente y ordenada al origen

**A**

**Un tanque tiene 20 litros de agua y pierde 3 litros por hora. La cantidad de agua $A$ (en litros) en función del tiempo $t$ (en horas) es $A(t) = 20 - 3t$. ¿Cuál es la pendiente de esta función y qué representa en el contexto?**

A) La pendiente es $3$ y representa la cantidad de agua que queda al cabo de una hora.  
B) La pendiente es $-3$ y representa la pérdida de 3 litros por hora.  
C) La pendiente es 20 y representa los litros iniciales del tanque.  
D) La pendiente es $-20$ y representa el tiempo total que tarda en vaciarse.

*Correcta:* La pendiente es $-3$ y representa la pérdida de 3 litros por hora.

*Explicación:* La pendiente indica cuánto cambia la variable dependiente por cada unidad de la variable independiente. Como el tanque pierde 3 litros por cada hora, el coeficiente de $t$ es $-3$, con signo negativo porque la cantidad disminuye. La ordenada al origen, 20, es la cantidad inicial.

**B**

**Dada la función lineal $f(x) = 3x - 5$, ¿cuál es el valor de la pendiente y de la ordenada al origen?**

A) Pendiente -3 y ordenada al origen 5  
B) Pendiente 3 y ordenada al origen -5  
C) Pendiente -5 y ordenada al origen 3  
D) Pendiente 3 y ordenada al origen 5

*Correcta:* Pendiente 3 y ordenada al origen -5

*Explicación:* La forma general de la función lineal es $f(x) = mx + b$, donde $m$ es la pendiente y $b$ es la ordenada al origen. En este caso, $m=3$ y $b=-5$.

Prefiero: ___ · Por qué: ___

### Par 9 · Química (Secundario) · Estequiometría básica

**A**

**Dada la reacción de combustión del metano: $CH_4 + 2O_2 → CO_2 + 2H_2O$. Si reaccionan completamente 2 moles de $CH_4$, ¿cuántos moles de $O_2$ se necesitan?**

A) 4 moles  
B) 2 moles  
C) 1 mol  
D) 8 moles

*Correcta:* 4 moles

*Explicación:* Para resolver este problema, observamos los coeficientes estequiométricos de la ecuación balanceada. La relación es de 1 mol de $CH_4$ por cada 2 moles de $O_2$, por lo tanto, para 2 moles de $CH_4$ se requieren 4 moles de $O_2$.

**B**

**La glucosa tiene una masa molar de 180 g/mol. ¿Cuántos moles hay en una muestra de 90 g de glucosa?**

A) 0,25 mol  
B) 90 mol  
C) 2 mol  
D) 0,5 mol

*Correcta:* 0,5 mol

*Explicación:* Para pasar de masa a moles hay que dividir la masa por la masa molar: $n = \frac{m}{M}$. Si invertís la operación, obtenés 2 mol, que es el error más frecuente al resolver estos ejercicios. Recordá que la masa molar siempre se usa como divisor cuando buscás moles.

Prefiero: ___ · Por qué: ___

### Par 10 · Matemática (Primario) · Fracciones equivalentes

**A**

**Si multiplicamos el numerador y el denominador de una fracción por el mismo número distinto de cero, ¿qué ocurre con su valor?**

A) Cambia, porque la fracción se hace más grande  
B) No cambia, porque obtenemos una fracción equivalente  
C) No cambia, pero solo si el número es 1  
D) Cambia, porque la fracción se hace más chica

*Correcta:* No cambia, porque obtenemos una fracción equivalente

*Explicación:* Multiplicar arriba y abajo por el mismo número da una fracción equivalente, que representa la misma cantidad. Pensá en una pizza cortada en 2 partes o en 4 partes: la mitad sigue siendo la mitad. Si el número es 1, no cambia nada, pero la propiedad funciona con cualquier número distinto de cero.

**B**

**Si multiplicamos el numerador y el denominador de una fracción por el mismo número, ¿qué sucede con la fracción original?**

A) La fracción se vuelve más pequeña.  
B) La fracción pierde su valor original.  
C) La fracción representa la misma cantidad.  
D) La fracción se vuelve más grande.

*Correcta:* La fracción representa la misma cantidad.

*Explicación:* Al multiplicar ambos términos por un mismo número, estamos creando una fracción equivalente. Esto significa que, aunque los números cambien, la cantidad representada sigue siendo la misma.

Prefiero: ___ · Por qué: ___


## Clave de los pares a ciegas


| Par | A | B |
|---|---|---|
| 1 | claude-haiku-5-5 | gemini-3.1-flash-lite |
| 2 | gemini-3.1-flash-lite | claude-haiku-5-5 |
| 3 | claude-haiku-5-5 | gemini-3.1-flash-lite |
| 4 | gemini-3.1-flash-lite | claude-haiku-5-5 |
| 5 | claude-haiku-5-5 | gemini-3.1-flash-lite |
| 6 | claude-haiku-5-5 | gemini-3.1-flash-lite |
| 7 | claude-haiku-5-5 | gemini-3.1-flash-lite |
| 8 | claude-haiku-5-5 | gemini-3.1-flash-lite |
| 9 | gemini-3.1-flash-lite | claude-haiku-5-5 |
| 10 | claude-haiku-5-5 | gemini-3.1-flash-lite |
