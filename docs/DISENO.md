# HEGEMONÍA · Diseño y Fase 1

> No gana necesariamente el país más fuerte. Gana el que mejor entiende el tablero.

Este documento responde a los diez puntos del prompt maestro (sección 24). Se escribió antes de programar y se corrigió al terminar la Fase 1 con lo que enseñaron las simulaciones. Las cifras viven en un solo sitio, [`src/datos/balance.js`](../src/datos/balance.js); aquí se explican las reglas.

## Contradicciones detectadas y cómo se resuelven

| # | Contradicción | Resolución |
|---|---|---|
| 1 | Partidas de 10–15 minutos, 25 países y hasta 12 humanos. Con turnos por orden, cada jugador esperaría más de lo que juega. | **Turnos simultáneos.** Todos planifican a la vez con el mismo reloj y el motor resuelve todo junto. Los turnos empezaron en 40 s; tras probarlo, el director pidió más tiempo y son de 90 s: media hora como máximo, menos si se pulsa «Terminar turno». |
| 2 | La guerra territorial está en la Fase 2, pero el anexo la declara «fundamental e irrenunciable». | **Se adelanta a la Fase 1**: provincias, guerra, ocupación, anexión y fronteras vivas. Aire, mar y espionaje siguen en la Fase 2. |
| 3 | «Impredecible» y «completamente determinista». | La incertidumbre sale de las **órdenes ocultas y simultáneas** de los demás, nunca de un dado. El combate es exacto; el porcentaje de éxito mide si el rival refuerza a tiempo (sección 6). |
| 4 | Un juego sin azar con IA determinista repite la partida si repites las decisiones. | La **variante de personalidades** se elige y se ve antes de empezar. Es configuración inicial, no azar (permitido en la sección 15). |
| 5 | «Mayor tolerancia a errores» de la IA principiante sin azar. | La IA principiante **razona peor** (ataca por un solo lado, desarrolla una cosa a la vez y deja dinero sin gastar), no tira dados para fallar. |
| 6 | Inteligencia es una de las seis áreas de inversión, pero el espionaje llega en la Fase 2, y no puede haber botones sin efecto. | En la Fase 1 hay **cinco áreas**. Inteligencia aparece cuando haga algo. Hasta entonces la información militar es pública. |
| 7 | «El color cambia de inmediato» y turnos simultáneos. | Cambia en el instante de la resolución. La animación se dibuja encima de un estado ya definitivo: no retrasa nada. |
| 8 | Ocupar debe dar ventajas, pero no ser riqueza gratis. | Ocupar rinde poco, cuesta dinero y exige guarnición. Solo **anexionar** convierte la conquista en economía. |

## 1. Arquitectura técnica

```
src/datos/     países, provincias, geometría, balance, textos   (solo datos)
src/motor/     reglas: turno, economía, militar, territorio, diplomacia, objetivos   (sin DOM, sin reloj, sin azar)
src/ia/        decide órdenes leyendo el mismo estado que un humano; usa las mismas órdenes
src/partida/   anfitrión: reúne órdenes, llama a la IA, resuelve, guarda. En multijugador, esto es el servidor
src/ui/        mapa en canvas, paneles y avisos. Lee el estado y envía órdenes; nunca calcula resultados
```

- JavaScript con módulos ES, **sin dependencias en ejecución**. Funciona en ordenador y móvil.
- El estado es un objeto JSON. Mismo estado + mismas órdenes = mismo resultado, siempre. De ahí salen gratis el guardado, las repeticiones, las pruebas automáticas y el multijugador.
- El motor valida todo dos veces: al recibir la orden y al resolverla. La interfaz no puede hacer trampas.

**Camino al multijugador (Fase 5).** El anfitrión pasa a ejecutarse en un servidor. Los clientes envían órdenes, el servidor resuelve y reparte el estado con su huella (`stateHash`) para detectar desincronizaciones. Reconectar es volver a pedir el estado.

## 2. Mecánicas principales

Cada turno se reparten tres bienes escasos entre fines que compiten:

- **Dinero**: inversiones, tropas, mantenimiento, ayuda exterior y anexiones.
- **Recursos**: reclutar, fortificar y atacar. Una guerra larga los agota.
- **Capacidad industrial**: cuánto se puede construir **o** reclutar por turno. No se acumula.

Cinco áreas de inversión: Economía, Ejército, Tecnología, Infraestructura y Diplomacia. El coste se escala al tamaño del país para que desarrollarse cueste a todos un esfuerzo parecido.

## 3. Modelo de datos

```
estado
 ├ config        turnos, segundos, dificultad, variante, rivales activos…
 ├ turn, over
 ├ countries[id] money, res, dev{eco,mil,tec,inf,dip}, reputation, influence, ai{personality,memory}
 ├ provinces[id] owner, occupier, troops, fort, entrench, battleTurn, resistance, history[]
 ├ relations[a|b] trust, treaty (alianza | pacto | nada), trade, war, truceUntil
 ├ proposals[]   ofertas pendientes de respuesta
 ├ claims[id]    turno en que cada país llegó a la meta y desde entonces la sostiene
 └ log[]         acontecimientos (categoría, importancia, país, provincia, respuestas)
```

Lo fijo de cada provincia (nombre, geometría, país de origen, terreno, valores, puertos, minas) está en los datos y **no se copia** al estado. La situación de una provincia (nacional, ocupada, anexionada o disputada) **se calcula** a partir de propietario, ocupante y último combate; no se guarda aparte, así que no puede contradecirse.

25 países y 138 provincias: agrupaciones de estados y departamentos reales (en Puerto Rico y la Guayana Francesa, de municipios). La geometría se guarda como arcos compartidos entre provincias vecinas. Una frontera nacional es, literalmente, un arco cuyos dos lados tienen distinto dueño: cuando cambia el dueño, cambia la frontera.

## 4. Turnos

Durante el turno se planifican órdenes (se pueden cancelar) y se negocia (con efecto inmediato). Al pulsar «Terminar turno» o agotarse el reloj, el motor resuelve en este orden fijo:

1. Rupturas de tratados y declaraciones de guerra.
2. Mercado, inversiones, fortificaciones y pago de reclutas.
3. Movimientos propios, reservistas y órdenes de resistir (todo llega **antes** del combate).
4. Combates, de mayor a menor fuerza atacante. Si dos ejércitos se atacan mutuamente, avanza solo el más fuerte.
5. Anexiones, resistencia en zonas ocupadas y llegada de reclutas.
6. Ingresos, mantenimiento y deserciones por impago.
7. Objetivos, puntos de hegemonía y final de partida.

Los empates se deshacen por identificador, nunca por azar.

## 5. Economía

`ingresos = Σ valor de provincia × situación × desarrollo × estabilidad + comercio − mantenimiento − ocupación`

| Situación | Rinde a quien la controla | Coste |
|---|---|---|
| Nacional | 100 % | — |
| Disputada | la mitad de lo que rendiría | — |
| Ocupada | 35 % | dinero cada turno y guarnición mínima; si falta, se subleva |
| Anexionada | 80 % | dos turnos de ocupación sin combates, pago único y desgaste de reputación |

La **estabilidad** se calcula: baja al perder la capital, al tener provincias ocupadas y con guerras largas. Baja los ingresos y empuja a negociar. Si no se puede pagar el mantenimiento, las tropas desertan: nunca hay dinero negativo.

## 6. Militar

Una sola rama en la Fase 1 (terrestre, con desembarcos por rutas marítimas). Poder de cada bando:

- **Ataque**: tropas × doctrina y tecnología × logística (conexión con la capital) × flanqueo (atacar desde varias provincias) × penalización por desembarco.
- **Defensa**: (tropas + milicia local) × doctrina y tecnología × terreno × fortificación × infraestructura × atrincheramiento + apoyo de aliados vecinos.

Gana el mayor. Las bajas siguen la ley cuadrática de Lanchester: concentrar fuerzas sale mucho mejor que repartirlas. El defensor vencido se retira si tiene adónde; si está rodeado, se rinde.

**Porcentaje de éxito.** Antes de invadir se ve un porcentaje, y no es un dado: el combate no lo usa. Lo incierto es qué hará el rival en ese mismo turno. El motor calcula cuántas divisiones más tendría que llevar a la provincia para salvarla y cuántas tiene a su alcance; de ahí sale el riesgo, mayor en plena guerra que por sorpresa y mayor en la frontera que más se le aprieta. La interfaz lo explica con esas cifras: «Falla si Guatemala lleva ahí 3 divisiones o más».

La fórmula se ajustó con miles de ataques ensayados en partidas de IA y se comprobó en otras distintas (`npm run calibrar`). Por tramos, lo anunciado y lo ocurrido en estas últimas:

| En guerra | Anunciado | Real |
|---|---|---|
| Casi perdidos | 3 % | 2 % |
| 60–69 % | 65 % | 61 % |
| 70–79 % | 75 % | 72 % |
| 80–89 % | 84 % | 83 % |
| 90–94 % | 93 % | 86 % |
| 95–99 % | 98 % | 96 % |

Entre el 20 y el 59 % hay menos casos y la diferencia llega a unos 10 puntos en algún tramo. Está medido contra la IA; una persona puede reaccionar de otra forma.

### Defender una provincia

Un ataque solo usa tropas que ya están en una provincia vecina. Por eso el peor ataque posible de un enemigo se conoce con exactitud, y de ahí sale todo lo demás (`src/motor/defensa.js`):

- Si ni ese ataque basta, la provincia está **a salvo** este turno frente a los países con los que ya hay guerra. No es una estimación: en 2.215 casos ensayados no cayó ninguna. Un tercero que declare la guerra ese mismo turno sí puede sorprender (pasó en 6 de esos ensayos, contados aparte), y la interfaz lo advierte.
- Si basta, se muestra la **probabilidad de conservarla**. Depende de la ventaja enemiga, de si la provincia fue suya y de cuántas otras le tientan más.
- Antes de atacar se anuncia también si lo tomado se podrá **conservar el turno siguiente**, con refuerzos y sin ellos.

| Medida | A favor | A cambio |
|---|---|---|
| Traer refuerzos | llegan antes del combate y el rival no los ve | salen de otra provincia (la propuesta automática no abre otro hueco) |
| Movilizar reservistas | hasta 3 divisiones al instante | el doble de dinero que un recluta; no en territorio ocupado |
| Resistir a toda costa | +30 % de defensa | esas tropas no se mueven y, si cae, nadie se repliega |
| Replegarse | se salvan las tropas | se entrega la provincia |
| Proponer la paz | puede dejar lo ocupado | hay que aceptar sus condiciones |

La IA usa las mismas medidas, salvo en Principiante. Lo anunciado y lo ocurrido en 52 partidas de comprobación:

| Conservar | Anunciado | Real | Casos |
|---|---|---|---|
| 10–39 % | 23 % | 39 % | 66 |
| 40–59 % | 51 % | 54 % | 69 |
| 60–79 % | 72 % | 67 % | 178 |
| 80–89 % | 86 % | 81 % | 247 |
| 90–99 % | 95 % | 98 % | 495 |
| A salvo | 100 % | 100 % | 2.215 |

Por debajo del 40 % el juego es pesimista: hay pocos casos y conviene más avisar de más que de menos.

## 7. Diplomacia

Fase 1: alianza, pacto de no agresión, tratado comercial, ayuda económica, guerra, paz (blanca o con cesión de lo ocupado) y ruptura.

- **Confianza** entre cada par y **reputación** mundial. Atacar sin declarar guerra antes, romper un pacto o traicionar a un aliado cuestan cada vez más.
- Un aliado atacado pide ayuda. No acudir enfría la alianza y al final la rompe.
- Hay un máximo de tres alianzas y tres pactos por país, para que no se formen bloques invencibles.

## 8. Inteligencia artificial

Cada IA repite cuatro pasos: **leer** el tablero (amenazas, debilidades, líder), **elegir postura** (desarrollar, defender, expandir, contener al líder), **repartir** el presupuesto y **dar órdenes**. Las ocho personalidades cambian los pesos de todos los pasos. La memoria (plan de guerra, agravios) viaja en el estado.

La dificultad cambia **cómo razona**, no cuánto recibe: umbral de riesgo, ofensivas e inversiones por turno, dinero que deja parado, flanqueo, concentración previa de tropas, búsqueda de puntos y coordinación contra el líder. Ninguna recibe recursos extra.

## 9. Interfaz

Mapa a pantalla completa. Arriba, recursos, turno y reloj. A un lado (abajo en el móvil), un único panel que cambia según lo que tocas. Los avisos son visibles siempre y llevan sus respuestas incorporadas. Dos capas de color: política y de relaciones.

**Identidad**: el mapa escolar de papelería («división política, con nombres») llevado a un tablero de guerra. Los acontecimientos se cuentan como titulares de prensa.

| Situación | En el mapa |
|---|---|
| Nacional | color del país |
| Ocupada | color del ocupante con rayas del color del dueño legal |
| Anexionada | color sólido del nuevo dueño; la frontera histórica queda punteada |
| Disputada | cerco rojo por dentro de la provincia y frente activo en la frontera |

**Peligro a la vista.** Una provincia que puede caer se señala en cuatro sitios: en el mapa, con su probabilidad bajo las tropas; en lo alto de los titulares; en una franja junto a «Terminar turno», y en el panel de la provincia, donde están las medidas con su efecto. La primera vez, además, el reloj se detiene y se explica. Si aun así se pierde, el titular dice cuántas divisiones faltaron.

## 10. Victoria

**Puntos de Hegemonía (PH)**, recalculados cada turno a partir del estado: se ganan y también se pierden.

- Seis objetivos con tres niveles cada uno. Milagro económico y Expansión se miden **contra el propio punto de partida**; Vanguardia e Influencia, **contra la media del continente**; Llaves cuenta las provincias clave conquistadas, y Coalición, los aliados duraderos. Un país pequeño puede cumplirlos todos.
- Liderazgos absolutos: primera economía, primer ejército, primera tecnología, primera influencia.
- Penalización por provincias nacionales perdidas y por la capital.

Gana quien alcance la meta de 70 PH **y la sostenga dos turnos más** (cada país lleva su propia cuenta y los demás pueden impedirlo), quien domine el 40 % de la riqueza del mapa, o quien tenga más PH en el último turno.

**Alerta de hegemonía.** Cuando un país llega a la meta, el reloj se detiene y aparece quién es, cuánto le sobra, de dónde sale cada punto y cómo quitárselo. Mientras se sostenga queda una franja con la cuenta atrás, y al empezar el último turno se avisa otra vez. Si quien llega es el jugador, le dice qué debe proteger.

## Riesgos de balance que se vigilan

| Riesgo | Freno |
|---|---|
| Bola de nieve del conquistador | coste de ocupación, guarniciones, sobreextensión, coaliciones contra el líder |
| Grandes contra pequeños | valores comprimidos (4 a 1, no 60 a 1), costes a escala, objetivos relativos |
| Encerrarse y no jugar | sin expansión ni diplomacia no se llega a la meta |
| Asalto oportunista en el último turno | lo ocupado puntúa la mitad que lo anexionado |
| Bloques imbatibles | máximo de alianzas y obligación de acudir |

`npm run simular` juega partidas completas solo con IA y mide victorias, supervivencia y duración por país. `npm run dificultad` mide si cada nivel es más duro que el anterior para un jugador corriente.

### Lo que miden las simulaciones con 25 países

72 partidas (los nueve repartos de personalidades, con recursos normales y abundantes, en las cuatro dificultades):

- **Duración**: 19 turnos de media, unos 28 minutos si se agota siempre el reloj de 90 s. Dos partidas acabaron antes del turno 12.
- **Alertas**: una por partida; la mitad se frena. 20 partidas acabaron por hegemonía y 52 por puntos en el último turno.
- **Países**: 21 de 25 ganan alguna vez; los máximos son Surinam y El Salvador con el 11 %. Ecuador, República Dominicana, Guatemala y la Guayana Francesa no ganaron ninguna. **La Guayana Francesa es la más débil** (puesto medio 18 de 25) y Paraguay desaparece en una de cada ocho.
- **Colombia** empieza con el segundo ejército, solo por debajo de Brasil: 31 divisiones frente a 32, y más nivel militar. En manos de la IA queda en mitad de la tabla (12,9): el ejército no gana solo.
- **Guerra**: 19 guerras, 17 asaltos ganados y 7 rechazados por partida, 3,6 anexiones y 0,4 países que desaparecen.
- **Dificultad** (puesto medio de un jugador que invierte sin plan y nunca ataca, de 25): Principiante 6,1 · Normal 8,7 · Experto 10,5 · Extremo 12,8. Con 20 países, a quien atacaba siempre no se le hacía más fácil Principiante que Normal; queda por ajustar.

Una corrección: las simulaciones anteriores decían que Venezuela era la más débil, y era un error de medida. En las partidas sin jugador, el último país de la lista se quedaba siempre «neutral», y era ella. Con la medición arreglada tiene uno de los mejores puestos medios (8,1).

Tres cambios nacieron de estas mediciones: Vanguardia e Influencia pasaron a medirse contra la media (con umbrales fijos todos hacían lo mismo), la meta se sostiene dos turnos y no uno (hay tiempo de frenar al líder), y Principiante dejó de invertir tan bien (era más difícil que Normal).

## Decisiones del director creativo

1. **Qué es América Latina.** Decidido: entran los 20 Estados de lengua española, portuguesa y francesa y también Belice, Guyana, Surinam, Puerto Rico y la Guayana Francesa.
2. **Territorios en disputa real** (Malvinas, Esequibo). Decidido: quedan fuera del juego. Guyana se juega sin el Esequibo, que se dibuja neutral.
3. **Repositorio.** Decidido: el juego vive en este repositorio propio.
4. **Servidor para la Fase 5.** Pendiente; no condiciona nada de lo anterior.

## Plan de implementación de la Fase 1 (completado)

1. Geometría real de provincias, arcos y vecindades.
2. Motor con pruebas automáticas.
3. IA que juega partidas completas contra sí misma; ajuste de balance con simulaciones.
4. Interfaz, reloj, avisos y guardado.
5. Verificación en navegador de los ocho pasos obligatorios del sistema territorial y de partidas completas en ordenador y móvil (`npm run navegador`).
