# HEGEMONÍA · Diseño, Fases 1 y 2

> No gana necesariamente el país más fuerte. Gana el que mejor entiende el tablero.

Este documento responde a los diez puntos del prompt maestro (sección 24). Se escribió antes de programar y se corrigió al terminar cada fase con lo que enseñaron las simulaciones. Las cifras viven en un solo sitio, [`src/datos/balance.js`](../src/datos/balance.js); aquí se explican las reglas.

## Contradicciones detectadas y cómo se resuelven

| # | Contradicción | Resolución |
|---|---|---|
| 1 | Partidas de 10–15 minutos, 25 países y hasta 12 humanos. Con turnos por orden, cada jugador esperaría más de lo que juega. | **Turnos simultáneos.** Todos planifican a la vez con el mismo reloj y el motor resuelve todo junto. Los turnos empezaron en 40 s; tras probarlo, el director pidió más tiempo y son de 90 s, menos si se pulsa «Terminar turno». |
| 2 | La guerra territorial está en la Fase 2, pero el anexo la declara «fundamental e irrenunciable». | **Se adelanta a la Fase 1**: provincias, guerra, ocupación, anexión y fronteras vivas. Aire, mar y espionaje llegaron en la Fase 2. |
| 3 | «Impredecible» y «completamente determinista». | La incertidumbre sale de las **órdenes ocultas y simultáneas** de los demás, nunca de un dado. El combate es exacto; el porcentaje de éxito mide si el rival refuerza a tiempo (sección 6). |
| 4 | Un juego sin azar con IA determinista repite la partida si repites las decisiones. | La **variante de personalidades** se elige y se ve antes de empezar. Es configuración inicial, no azar (permitido en la sección 15). |
| 5 | «Mayor tolerancia a errores» de la IA principiante sin azar. | La IA principiante **razona peor** (ataca por un solo lado, desarrolla una cosa a la vez, tarda en firmar negocios e investigar y deja dinero sin gastar), no tira dados para fallar. |
| 6 | Inteligencia es una de las seis áreas de inversión, pero el espionaje llega en la Fase 2, y no puede haber botones sin efecto. | En la Fase 1 hubo **cinco áreas**. Inteligencia apareció en la Fase 2, cuando ya hacía algo. Tropas y fronteras son públicas; la caja, la investigación, el objetivo secreto y los planes, no. |
| 7 | «El color cambia de inmediato» y turnos simultáneos. | Cambia en el instante de la resolución. La animación se dibuja encima de un estado ya definitivo: no retrasa nada. |
| 8 | Partidas de duración acotada y «no quiero que haya un límite de turnos». | **Sin límite**: solo acaba cuando alguien gana. Para que siempre acabe, desde el turno 31 la meta baja un punto por turno. |
| 9 | Ocupar debe dar ventajas, pero no ser riqueza gratis. | Ocupar rinde poco, cuesta dinero y exige guarnición. Solo **anexionar** convierte la conquista en economía. |

## 1. Arquitectura técnica

```
src/datos/     países, carácter nacional, tecnologías, objetivos secretos, provincias, geometría, balance, textos   (solo datos)
src/motor/     reglas: turno, economía, negocios, militar, territorio, diplomacia, habilidades, investigación, inteligencia, objetivos   (sin DOM, sin reloj, sin azar)
src/ia/        decide órdenes leyendo el mismo estado que un humano; usa las mismas órdenes
src/partida/   anfitrión: reúne órdenes, llama a la IA, resuelve, guarda. En multijugador, esto es el servidor
src/ui/        mapa en canvas, paneles y avisos. Lee el estado y envía órdenes; nunca calcula resultados
```

- JavaScript con módulos ES, **sin dependencias en ejecución**. Funciona en ordenador y móvil.
- El estado es un objeto JSON. Mismo estado + mismas órdenes = mismo resultado, siempre. De ahí salen gratis el guardado, las repeticiones, las pruebas automáticas y el multijugador.
- Virtudes, defectos, habilidades, avances y sabotajes son **modificadores con nombre** que se suman en un solo sitio (`src/motor/modificadores.js`). El texto que ve el jugador se escribe a partir de esas mismas cifras, así que no puede contradecirlas.
- El motor valida todo dos veces: al recibir la orden y al resolverla. La interfaz no puede hacer trampas.

**Camino al multijugador (Fase 5).** El anfitrión pasa a ejecutarse en un servidor. Los clientes envían órdenes, el servidor resuelve y reparte el estado con su huella (`stateHash`) para detectar desincronizaciones. Reconectar es volver a pedir el estado.

## 2. Mecánicas principales

Cada turno se reparten tres bienes escasos entre fines que compiten:

- **Dinero**: inversiones, tropas, mantenimiento, ayuda exterior y anexiones.
- **Recursos**: reclutar, fortificar y atacar. Una guerra larga los agota.
- **Capacidad industrial**: cuánto se puede construir **o** reclutar por turno. No se acumula.

Seis áreas de inversión: Economía, Ejército, Tecnología, Infraestructura, Diplomacia e Inteligencia. El coste se escala al tamaño del país para que desarrollarse cueste a todos un esfuerzo parecido.

### Carácter nacional

Los 25 países tienen especialidad, virtud, defecto y habilidad activa propias (`src/datos/naciones.js`), además de una aviación, una flota y un servicio secreto de partida distintos.

- El **sello nacional** hace que las pasivas pesen: con 3 avances la virtud rinde ×1,4 y con 6, ×1,8, mientras el defecto baja a ×0,75 y ×0,5. Quien pierde la capital se queda sin virtud y su defecto empeora.
- La **habilidad** cuesta dinero o recursos, dura pocos turnos y tarda en repetirse. Algunas exigen una condición: estar en paz, estar en guerra, tener socios. Surte efecto en el mismo turno, antes del combate, y el porcentaje de éxito ya la incluye.

### Árbol tecnológico

Ocho ramas: economía, industria, ejército terrestre, fuerza aérea, armada, inteligencia, infraestructura y diplomacia. En cada una hay un avance de base y **dos especializaciones que se excluyen**: blindados o defensa en profundidad, zona franca o marca país. Se investiga un solo avance a la vez y cada uno exige haber invertido antes en su área.

## 3. Modelo de datos

```
estado
 ├ config        segundos, meta, dificultad, variante, rivales activos…
 ├ turn, over
 ├ countries[id] money, res, dev{eco,mil,tec,inf,dip,int}, air, navy, techs[], study, deals[], curses[], intel{}, secret, reputation, influence, ai{…}
 ├ provinces[id] owner, occupier, troops, fort, entrench, battleTurn, resistance, history[]
 ├ relations[a|b] trust, base, treaty (alianza | pacto | nada), since, trade, favor, asked, war, truceUntil
 ├ proposals[]   ofertas y peticiones pendientes de respuesta
 ├ calls[]       llamadas a los aliados y promesas de entrar en guerra
 ├ market        precio de los recursos
 ├ claims[id]    turno en que cada país llegó a la meta y desde entonces la sostiene
 └ log[]         acontecimientos (categoría, importancia, país, provincia, respuestas)
```

Lo fijo de cada provincia (nombre, geometría, país de origen, terreno, valores, puertos, minas) está en los datos y **no se copia** al estado. La situación de una provincia (nacional, ocupada, anexionada o disputada) **se calcula** a partir de propietario, ocupante y último combate; no se guarda aparte, así que no puede contradecirse.

25 países y 138 provincias: agrupaciones de estados y departamentos reales (en Puerto Rico y la Guayana Francesa, de municipios). La geometría se guarda como arcos compartidos entre provincias vecinas. Una frontera nacional es, literalmente, un arco cuyos dos lados tienen distinto dueño: cuando cambia el dueño, cambia la frontera.

## 4. Turnos

Durante el turno se planifican órdenes (se pueden cancelar) y se negocia (con efecto inmediato). Al pulsar «Terminar turno» o agotarse el reloj, el motor resuelve en este orden fijo:

1. Rupturas de tratados y declaraciones de guerra. Habilidades nacionales.
2. Mercado, negocios, investigación, inversiones, fortificaciones y pago de reclutas.
3. Movimientos propios, reservistas y órdenes de resistir (todo llega **antes** del combate).
4. Combates, de mayor a menor fuerza atacante, con la aviación y la flota asignadas. Si dos ejércitos se atacan mutuamente, avanza solo el más fuerte. Después, bombardeos y bloqueos.
5. Anexiones, resistencia en zonas ocupadas, llegada de reclutas y operaciones secretas.
6. Cobro de negocios, ingresos, mantenimiento y deserciones por impago.
7. Confianza, objetivos, puntos de hegemonía y final de partida.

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

**El dinero se mueve.** Cuatro fuentes piden una decisión cada turno:

| Fuente | Cómo funciona |
|---|---|
| Negocios | Tres ofertas que cambian cada turno; se firma una. Hay concesiones mineras, turismo, contratos, obra pública con un aliado, venta de armas, contrabando, bonos, ferias, cosechas y privatizaciones. Casi todos tienen una condición: si pierdes la provincia o entras en guerra, no cobras. |
| Mercado | El precio de los recursos lo mueven las compras y ventas de todos y sube con cada guerra. |
| Comercio | Rinde según el tamaño de los dos socios y la confianza entre ellos, de ×0,5 a ×1,5. |
| Botín | Quien ocupa una provincia se lleva dinero de la caja de quien la pierde. |

Los negocios que se ofrecen salen del turno y del país, no de un sorteo: con las mismas decisiones, las mismas ofertas.

## 6. Militar

Tres fuerzas: terrestre (divisiones en el mapa), aviación y flota (cuerpos nacionales). Poder de cada bando:

- **Ataque**: tropas × doctrina y tecnología × logística (conexión con la capital) × flanqueo (atacar desde varias provincias) × penalización por desembarco.
- **Defensa**: (tropas + milicia local) × doctrina y tecnología × terreno × fortificación × infraestructura × atrincheramiento + apoyo de aliados vecinos.

**Aviación y flota.** Cada turno se asigna cada escuadrón o buque a una misión: apoyar un ataque, cubrir una provincia propia o aliada, bombardear una fortificación o bloquear los puertos de un país (sin comercio, con menos recursos e ingresos). Lo que no se asigna cubre el territorio a medias. Mandarlos a atacar descubre la casa, y ese riesgo entra en el porcentaje de éxito.

Gana el mayor. Las bajas siguen la ley cuadrática de Lanchester: concentrar fuerzas sale mucho mejor que repartirlas. El defensor vencido se retira si tiene adónde; si está rodeado, se rinde.

**Porcentaje de éxito.** Antes de invadir se ve un porcentaje, y no es un dado: el combate no lo usa. Lo incierto es qué hará el rival en ese mismo turno. El motor calcula cuántas divisiones más tendría que llevar a la provincia para salvarla y cuántas tiene a su alcance; de ahí sale el riesgo, mayor en plena guerra que por sorpresa y mayor en la frontera que más se le aprieta. La interfaz lo explica con esas cifras: «Falla si Guatemala lleva ahí 3 divisiones o más».

La fórmula se ajustó con miles de ataques ensayados en partidas de IA y se comprobó en otras distintas (`npm run calibrar`). Por tramos, lo anunciado y lo ocurrido en estas últimas:

| En guerra | Anunciado | Real |
|---|---|---|
| Casi perdidos | 3 % | 3 % |
| 40–49 % | 44 % | 44 % |
| 60–69 % | 65 % | 63 % |
| 70–79 % | 76 % | 67 % |
| 80–89 % | 84 % | 89 % |
| 90–94 % | 93 % | 96 % |
| 95–99 % | 98 % | 93 % |

En los tramos con pocos casos (20–39 % y 50–59 %) la diferencia llega a unos 20 puntos. Un tercio de los ensayos lleva toda la aviación y la flota: ahí lo anunciado también se cumple, con hasta 12 puntos de diferencia. Está medido contra la IA; una persona puede reaccionar de otra forma.

### Defender una provincia

Un ataque solo usa tropas que ya están en una provincia vecina. Por eso el peor ataque posible de un enemigo se conoce con exactitud, y de ahí sale todo lo demás (`src/motor/defensa.js`):

- Si ni ese ataque basta, la provincia está **a salvo** este turno frente a los países con los que ya hay guerra. No es una estimación: en 837 casos ensayados no cayó ninguna. Un tercero que declare la guerra ese mismo turno sí puede sorprender (pasó en 3 ensayos más, contados aparte), y la interfaz lo advierte.
- Si basta, se muestra la **probabilidad de conservarla**. Depende de la ventaja enemiga, de si la provincia fue suya y de cuántas otras le tientan más.
- Antes de atacar se anuncia también si lo tomado se podrá **conservar el turno siguiente**, con refuerzos y sin ellos.

| Medida | A favor | A cambio |
|---|---|---|
| Traer refuerzos | llegan antes del combate y el rival no los ve | salen de otra provincia (la propuesta automática no abre otro hueco) |
| Pedir tropas a un aliado | llegan en el acto, a la provincia que elijas | le debes un favor |
| Cubrir con aviación o flota | frena a la aviación y la flota enemigas y lo que sobra suma defensa | no puede atacar este turno |
| Movilizar reservistas | hasta 3 divisiones al instante | el doble de dinero que un recluta; no en territorio ocupado |
| Resistir a toda costa | +30 % de defensa | esas tropas no se mueven y, si cae, nadie se repliega |
| Replegarse | se salvan las tropas | se entrega la provincia |
| Proponer la paz | puede dejar lo ocupado | hay que aceptar sus condiciones |

La IA usa las mismas medidas, salvo en Principiante. Lo anunciado y lo ocurrido en 16 partidas de comprobación:

| Conservar | Anunciado | Real | Casos |
|---|---|---|---|
| 40–49 % | 41 % | 35 % | 106 |
| 50–59 % | 55 % | 71 % | 28 |
| 60–69 % | 66 % | 67 % | 39 |
| 70–79 % | 75 % | 65 % | 57 |
| 80–89 % | 86 % | 85 % | 143 |
| 90–94 % | 93 % | 95 % | 101 |
| 95–99 % | 97 % | 95 % | 99 |
| A salvo | 100 % | 100 % | 837 |

## 7. Diplomacia

Alianza, pacto de no agresión, tratado comercial, ayuda, peticiones, guerra, paz (blanca o con cesión de lo ocupado) y ruptura.

**Confianza.** Va de 0 a 100 en cinco niveles: enemistad, recelo, trato cordial, confianza y hermandad. Al firmar un acuerdo empieza a subir cada turno que se cumple, y el panel del país enseña hacia dónde va y cada razón con su peso. De ella depende lo que rinde lo firmado:

| Nivel | Comercio | Tropas aliadas vecinas que apoyan tu defensa | Se le puede pedir |
|---|---|---|---|
| Enemistad | ×0,5 | — | — |
| Recelo | ×0,8 | 10 % | — |
| Trato cordial | ×1 | 20 % | dinero y recursos |
| Confianza | ×1,25 | 30 % | y además tropas; la alianza empieza a dar puntos |
| Hermandad | ×1,5 | 45 % | lo mismo, y acepta con más facilidad |

Entrar en la guerra se le puede pedir a cualquier aliado; que acepte es otra cosa.

**Favores.** Dinero y recursos se piden a quien tenga alianza o pacto; tropas y apoyo en la guerra, solo a un aliado. Antes de pedir se ve si aceptaría y qué lo frena. Cada ayuda deja un favor pendiente que el otro puede reclamar: negarse baja la confianza, y con dos favores sin devolver no se puede pedir más. Quien promete entrar en una guerra tiene dos turnos para cumplir, o pierde reputación y la confianza del aliado.

**Reputación** mundial: atacar sin declarar guerra antes, romper un pacto o traicionar a un aliado cuestan cada vez más, y todos los testigos toman nota. Hay un máximo de tres alianzas y tres pactos por país, para que no se formen bloques invencibles.

**Contra quien va primero.** La clasificación está siempre en pantalla. Desde los 30 puntos, el líder despierta un recelo creciente en todos los que no son sus aliados: la confianza se enfría, la IA le declara más guerras, lo espía, lo bloquea y evita venderle armas, y atacarlo se perdona más. Sus aliados no participan: tenerlos es la mejor defensa de un líder.

### Inteligencia y espionaje

Cuatro operaciones: informe secreto (caja, investigación, objetivo secreto y planes para el turno), sembrar discordia, sabotaje y robo. **No hay azar**: se compara tu servicio con la vigilancia del otro, y antes de dar la orden se sabe si saldrá sin huellas, si saldrá pero se sabrá, o si fallará. Cada operación pone en guardia a la víctima durante dos turnos.

## 8. Inteligencia artificial

Cada IA repite cuatro pasos: **leer** el tablero (amenazas, debilidades, líder), **elegir postura** (desarrollar, defender, expandir, contener al líder), **repartir** el presupuesto y **dar órdenes**. Las ocho personalidades cambian los pesos de todos los pasos. La memoria (plan de guerra, agravios) viaja en el estado.

La dificultad cambia **cómo razona**, no cuánto recibe: umbral de riesgo, ofensivas e inversiones por turno, dinero que deja parado, flanqueo, concentración previa de tropas, búsqueda de puntos, frecuencia con que atiende el gabinete (negocios, ciencia y habilidad) y coordinación contra el líder. Ninguna recibe recursos extra.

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

- Seis objetivos con tres niveles cada uno. Milagro económico y Expansión se miden **contra el propio punto de partida**; Vanguardia e Influencia, **contra la media del continente**; Llaves cuenta las provincias clave conquistadas, y Coalición, los aliados duraderos con nivel de confianza alto. Un país pequeño puede cumplirlos todos.
- **Un objetivo secreto** por país, distinto del de los vecinos y conocido solo por su dueño: 15 puntos. Hay 16 tipos, desde pasar 12 turnos en paz hasta hacer que un rival pierda provincias. Una vez cumplido no se pierde. Los espías pueden descubrirlo.
- Liderazgos absolutos: primera economía, primer ejército, primera tecnología, primera influencia.
- Penalización por provincias nacionales perdidas y por la capital.

Gana quien alcance la meta de 70 PH **y la sostenga dos turnos más** (cada país lleva su propia cuenta y los demás pueden impedirlo), o quien domine el 40 % de la riqueza del mapa. **No hay límite de turnos.** Desde el turno 31 la meta baja un punto por turno para que ninguna partida se eternice.

**Alerta de hegemonía.** Cuando un país llega a la meta, el reloj se detiene y aparece quién es, cuánto le sobra, de dónde sale cada punto y cómo quitárselo. Mientras se sostenga queda una franja con la cuenta atrás, y al empezar el último turno se avisa otra vez. Si quien llega es el jugador, le dice qué debe proteger.

## Riesgos de balance que se vigilan

| Riesgo | Freno |
|---|---|
| Bola de nieve del conquistador | coste de ocupación, guarniciones, sobreextensión, coaliciones contra el líder |
| Grandes contra pequeños | valores comprimidos (4 a 1, no 60 a 1), costes a escala, objetivos relativos |
| Encerrarse y no jugar | sin expansión ni diplomacia no se llega a la meta |
| Líder que se escapa | recelo de quienes no son sus aliados, espionaje, bloqueos y alerta general |
| Partida que no acaba | la meta baja desde el turno 31 |
| Pedir ayuda sin parar | cada ayuda es una deuda; tres turnos de espera entre peticiones |
| Bloques imbatibles | máximo de alianzas y obligación de acudir |

`npm run simular` juega partidas completas solo con IA y mide victorias, supervivencia y duración por país. `npm run dificultad` mide si cada nivel es más duro que el anterior para un jugador corriente.

### Lo que miden las simulaciones con 25 países

36 partidas solo con IA (los nueve repartos de personalidades en las cuatro dificultades):

- **Duración**: 17,7 turnos de media, entre 13 y 27: unos 27 minutos si se agota siempre el reloj de 90 s. Todas acabaron por hegemonía.
- **Liderato**: el primer puesto cambia de manos 10 veces por partida y quien lo ocupa recibe 3,7 declaraciones de guerra. Hay 3,6 alertas de hegemonía y casi la mitad se frena. El ganador termina con 83 puntos y el segundo, con 74.
- **Alianzas**: 37 favores y 6,5 promesas de entrar en guerra por partida; 3,4 negativas a devolver un favor. De 28 guerras, 11 se declaran por un aliado.
- **Países**: ganan alguna vez 19 de 25; el máximo es Argentina, con el 17 %. Chile, Honduras, Brasil, Guayana Francesa, Guatemala y Guyana no ganaron ninguna, y las tres últimas son las más débiles (puesto medio 18 de 25). Brasil tiene el mayor ejército, pero crecer contra su propio punto de partida le cuesta más que a nadie.
- **Personalidades**: entre 0,4 (comercial) y 1,8 (aislacionista) veces las victorias esperables. Con 36 partidas, la cifra oscila bastante de una tanda a otra.
- **Objetivos secretos**: se cumplen entre el 23 % y el 66 % de las veces. Los más fáciles son mantener alianzas y espiar sin huellas; los más difíciles, el ejército disuasorio y las investigaciones.
- **Dificultad** (puesto medio, de 25, de un jugador que invierte sin plan y nunca ataca): Principiante 10,6 · Normal 14,9 · Experto 16,4 · Extremo 17,3. Uno que juega tan bien como la IA extrema gana 16 de 25 partidas en Principiante, 7 de 50 en Normal y 1 de 25 en Experto y en Extremo.

Una corrección de la Fase 1: las primeras simulaciones decían que Venezuela era la más débil, y era un error de medida. En las partidas sin jugador, el último país de la lista se quedaba siempre «neutral», y era ella.

Tres cambios nacieron de las mediciones de la Fase 1: Vanguardia e Influencia pasaron a medirse contra la media (con umbrales fijos todos hacían lo mismo), la meta se sostiene dos turnos y no uno (hay tiempo de frenar al líder), y Principiante dejó de invertir tan bien (era más difícil que Normal).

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

## Fase 2 (completada)

1. Carácter nacional, habilidades, árbol tecnológico y objetivos secretos.
2. Aviación, flota, bombardeos y bloqueos.
3. Inteligencia y espionaje.
4. Confianza por niveles, favores, promesas de guerra y recelo hacia el líder.
5. Negocios, mercado vivo, comercio según la confianza y botín.
6. Partidas sin límite de turnos y clasificación siempre visible.
7. IA que usa todo lo anterior con las mismas reglas que el jugador.
