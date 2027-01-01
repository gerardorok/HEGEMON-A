# HEGEMONÍA · Diseño, Fases 1 a 4, versión 0.6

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
src/datos/     países, banderas, carácter nacional, temperamentos, tecnologías, mercenarios, objetivos secretos, provincias, productos, geometría, balance, reglas que se pueden cambiar, textos   (solo datos)
src/motor/     reglas: turno, economía, obras, negocios, militar, territorio, diplomacia, sanciones y ultimátums, coaliciones, compromisos, cumbre, habilidades, mercenarios, investigación, inteligencia, objetivos   (sin DOM, sin reloj, sin azar)
src/ia/        decide órdenes leyendo el mismo estado que un humano; usa las mismas órdenes. El asesor propone jugadas a la persona con ese mismo criterio
src/partida/   anfitrión: reúne órdenes, llama a la IA, resuelve, guarda. También los ajustes guardados y sus códigos. En multijugador, esto es el servidor
src/ui/        mapa en canvas y un archivo por ministerio. Lee el estado y envía órdenes; nunca calcula resultados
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
- **Industria**: cuánto se puede construir **o** reclutar por turno. No se acumula.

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
 ├ config        segundos, meta, dificultad, variante, rivales activos, rules{…}, ajustes por país…
 ├ turn, over
 ├ countries[id] money, res, dev{eco,mil,tec,inf,dip,int}, air, navy, techs[], study, deals[], curses[], intel{}, secret, reputation, influence, ai{…}
 ├ provinces[id] owner, occupier, troops, works[], fort, entrench, battleTurn, resistance, history[]
 ├ relations[a|b] trust, base, treaty (alianza | pacto | nada), since, trade, favor, asked, war, truceUntil, sanc{}, past[]
 ├ proposals[]   ofertas y peticiones pendientes de respuesta
 ├ calls[]       llamadas a los aliados y promesas de entrar en guerra
 ├ blocs[]       coaliciones con nombre: miembros, señalado, turno
 ├ threats[]     ultimátums rechazados, con su plazo
 ├ loans[], tributes[], plots[]   préstamos, reparaciones de guerra y acuerdos secretos
 ├ summit        propuesta que se vota este turno, si hay cumbre
 ├ market        precio de los recursos
 ├ claims[id]    turno en que cada país llegó a la meta y desde entonces la sostiene
 └ log[]         acontecimientos (categoría, importancia, país, provincia, respuestas)
```

Lo fijo de cada provincia (nombre, geometría, país de origen, terreno, valores, puertos, minas) está en los datos y **no se copia** al estado. La situación de una provincia (nacional, ocupada, anexionada o disputada) **se calcula** a partir de propietario, ocupante y último combate; no se guarda aparte, así que no puede contradecirse.

25 países y 138 provincias: agrupaciones de estados y departamentos reales (en Puerto Rico y la Guayana Francesa, de municipios). La geometría se guarda como arcos compartidos entre provincias vecinas. Una frontera nacional es, literalmente, un arco cuyos dos lados tienen distinto dueño: cuando cambia el dueño, cambia la frontera.

## 4. Turnos

Durante el turno se planifican órdenes (se pueden cancelar) y se negocia (con efecto inmediato). Al pulsar «Terminar turno» o agotarse el reloj, el motor resuelve en este orden fijo:

1. Rupturas de tratados, sanciones, salidas de coaliciones y declaraciones de guerra. Habilidades nacionales.
2. Mercado, negocios, investigación, inversiones, fortificaciones y pago de reclutas.
3. Movimientos propios, reservistas y órdenes de resistir (todo llega **antes** del combate).
4. Combates, de mayor a menor fuerza atacante, con la aviación y la flota asignadas. Si dos ejércitos se atacan mutuamente, avanza solo el más fuerte. Después, bombardeos y bloqueos.
5. Anexiones, resistencia en zonas ocupadas, llegada de reclutas, obras terminadas y operaciones secretas.
6. Cobro de negocios, ingresos, mantenimiento y deserciones por impago.
7. Préstamos y reparaciones que vencen, amenazas y acuerdos secretos sin cumplir, votación de la cumbre.
8. Confianza, objetivos, puntos de hegemonía y final de partida.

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

### Obras: producir en lugar de esperar

Al principio los recursos llegaban solos y daba igual lo que hicieras. Ahora cada provincia tiene dos huecos (tres en la capital) y en cada uno cabe una obra. La cadena obliga a elegir: la tierra da recursos, las fábricas los gastan para hacer dinero y los polígonos permiten hacer más por turno.

| Obra | Cuesta | Da cada turno | Qué pide pensar |
|---|---|---|---|
| Explotación | 8 dinero, 2 industria | recursos: 0,8 más la mitad de la riqueza natural | rinde mucho más donde la tierra es buena |
| Fábrica | 13 dinero, 3 recursos, 2 industria | dinero: 2 más el 30 % del valor económico | consume 1 recurso |
| Polígono industrial | 9 dinero, 2 recursos, 1 industria | industria: 1 más el 35 % de la industria local | no da dinero, da capacidad de actuar |

- Una provincia con todos los huecos dedicados a lo mismo se especializa y rinde un 20 % más.
- Cada obra encarece las siguientes: con una por provincia de media, cuestan la mitad más. Solo cabe una por provincia y turno.
- Si faltan recursos, las fábricas trabajan a medias.
- Quien conquista una provincia destruye su última obra y se queda el resto. Un bombardeo que daña la fortificación también derriba una.
- Las 138 provincias tienen su producto real (`src/datos/productos.js`): café en Antioquia, cobre en Antofagasta, petróleo en Zulia. Cambia el nombre y el relato, no la cuenta.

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

**Porcentaje de éxito.** Antes de invadir se ve un porcentaje, y no es un dado: el combate no lo usa. Lo incierto es qué hará el rival en ese mismo turno. El motor calcula cuántas divisiones más tendría que llevar a la provincia para salvarla y cuántas tiene a su alcance; de ahí sale el riesgo, mayor en plena guerra que por sorpresa y mayor en la frontera que más se le aprieta. También cuenta la posibilidad de que ordene resistir a toda costa cuando esa orden, sola o sumada a los refuerzos, salvaría la provincia. La interfaz lo explica con esas cifras: «Falla si Guatemala lleva ahí 3 divisiones o más».

La fórmula se ajustó con miles de ataques ensayados en partidas de IA y se comprobó en otras distintas (`npm run calibrar`). Por tramos, lo anunciado y lo ocurrido en estas últimas:

| En guerra | Anunciado | Real | Casos |
|---|---|---|---|
| Casi perdidos | 2 % | 4 % | 1388 |
| 30–39 % | 35 % | 34 % | 105 |
| 40–49 % | 44 % | 36 % | 180 |
| 50–59 % | 56 % | 42 % | 126 |
| 60–69 % | 65 % | 65 % | 165 |
| 70–79 % | 74 % | 79 % | 112 |
| 80–89 % | 85 % | 88 % | 57 |
| 90–94 % | 93 % | 97 % | 34 |
| 95–99 % | 98 % | 94 % | 83 |

El tramo más flojo es el del 50 al 59 %, que peca de optimista. La fórmula se volvió a ajustar en la 0.6, con 2800 ataques, tras recalibrar los niveles: se quedaba corta al contar los refuerzos que la IA manda a provincias que no son su frontera más apretada. Está medido contra la IA; una persona puede reaccionar de otra forma.

### Defender una provincia

Un ataque solo usa tropas que ya están en una provincia vecina. Por eso el peor ataque posible de un enemigo se conoce con exactitud, y de ahí sale todo lo demás (`src/motor/defensa.js`):

- Si ni ese ataque basta, la provincia está **a salvo** este turno frente a los países con los que ya hay guerra. No es una estimación: en 858 casos ensayados no cayó ninguna. Un tercero que declare la guerra ese mismo turno sí puede sorprender (pasó en 4 ensayos más, contados aparte), y la interfaz lo advierte.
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
| 40–49 % | 41 % | 37 % | 158 |
| 50–59 % | 55 % | 66 % | 41 |
| 60–69 % | 66 % | 67 % | 63 |
| 70–79 % | 75 % | 67 % | 126 |
| 80–89 % | 85 % | 81 % | 242 |
| 90–94 % | 93 % | 88 % | 155 |
| 95–99 % | 97 % | 95 % | 171 |
| A salvo | 100 % | 100 % | 1380 |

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

**Reputación** mundial: atacar sin declarar guerra antes, romper un pacto o traicionar a un aliado cuestan cada vez más, y todos los testigos toman nota.

**Cupo por turno.** Cada país firma como mucho una alianza, dos pactos y dos tratados comerciales en un mismo turno, sea quien sea el que proponga. No hay tope en toda la partida; lo que frena los bloques invencibles y el comercio sin fin es que cada tratado de más vale menos:

- **Comercio**: rinden enteros los dos mejores, más uno por cada nivel de Diplomacia y los que añadan avances y carácter. Los demás rinden una cuarta parte. Lo que se anuncia antes de firmar es ya lo que ese tratado sumaría.
- **Alianzas**: quien pasa de tres aliados, más los que permitan sus avances y su carácter, pierde 5 puntos de confianza con cada uno por aliado de más. Y a todos hay que acudir cuando los atacan.

**Contra quien va primero.** La carrera de banderas está siempre en pantalla. Desde el 43 % de su meta, el líder despierta un recelo creciente en todos los que no son sus aliados: la confianza se enfría, la IA le declara más guerras, lo espía, lo bloquea y evita venderle armas, y atacarlo se perdona más. Sus aliados no participan: tenerlos es la mejor defensa de un líder.

**Contra quien está por ganar.** El recelo no bastaba: varios vecinos veían ganar a otro sin moverse. Ahora, cuando un país está a un paso de la victoria, sea una persona o la IA, los que desconfían de él y pueden alcanzarlo le declaran la guerra y atacan de verdad, buscando lo que más puntos le quita: la capital, las provincias conquistadas y las clave. Se quedan en casa los aliados y quienes superan cierto nivel de confianza; un pacto también frena. Todos calculan la misma lista con lo que está a la vista (`src/ia/coalicion.js`), así que el tope se respeta sin azar ni acuerdos ocultos. Si quien va a ganar es una IA, las demás reaccionan siempre a fondo (`rivalry` en `balance.js`). Si es una persona, cada nivel lo modera (`rally`):

| Nivel | Reaccionan desde | Se suman, por encima del tope normal | Guerras que pueden tener ya | Se quedan en casa si confían |
|---|---|---|---|---|
| Principiante | la meta alcanzada | 1 | ninguna | 40 o más |
| Normal | el 97 % de la meta | 2 | ninguna | 45 o más |
| Experto | el 94 % | 3 | ninguna | 48 o más |
| Extremo | el 90 % | 4 | 1 | 52 o más |

La personalidad mueve esa línea de confianza algunos puntos. Declarar la guerra a quien ya está en la meta no cuesta reputación. Desde el 85 % de tu meta, Gabinete dice quién podría venir a por ti, y la alerta de hegemonía lo repite con la confianza de cada uno.

### Presión: doblar a un país sin invadirlo

Todo está en la pestaña Presión del país, con su coste y su efecto antes de pulsar.

- **Sanciones.** Cada una le quita parte de lo que valdría comerciar contigo, corta el comercio entre los dos y a ti te cuesta alrededor de un tercio de ese daño. Entre todas no pasan del 30 % de sus ingresos. Se justifican si tiene mala reputación, si ocupa tierra ajena, si pelea contra ti o contra un aliado tuyo, o si está cerca de ganar; sin motivo, manchan la tuya. Duran tres turnos como mínimo y cada país puede imponer tres.
- **Ultimátum.** Exige un pago, que haga las paces con alguien o que rompa un tratado. Quien se niega abre un plazo: o le declaras la guerra, y entonces atacarlo mancha menos, o quedas como un fanfarrón. Cada farol resta peso a tu siguiente amenaza.
- **Coalición con nombre.** Cuesta influencia y reúne a quienes desconfían del mismo país: lo sancionan todos a mitad de coste, apoyan la defensa de los miembros, comparten informes y no pueden atacarse entre sí. Si él ataca a uno, los demás reciben la llamada. Se disuelve sola cuando deja de ser un peligro. Salirse antes mancha la reputación. Cada país bautiza la suya con un plato propio: *Pacto del Tinto*, *Liga del Asado*.

### Compromisos con fecha

- **Préstamos.** Se recibe hoy y se devuelve a los cinco turnos, con un interés que baja con la confianza. No pagar cuesta reputación y ese país lo recuerda. Una guerra entre los dos borra la deuda.
- **Paz con condiciones.** Además de la paz blanca o de quedarse con lo ocupado, el vencedor puede pedir reparaciones: devuelve la tierra y cobra el 15 % de los ingresos del otro durante seis turnos.
- **Acuerdos secretos.** Dos países se comprometen a atacar a un tercero en tres turnos. Solo ellos lo saben. Cumplirlo une; dejar plantado al otro cuesta la mayor parte de la confianza. Si la víctima espía a uno de los dos, lo destapa ante todo el continente.
- **Mediación.** Un país neutral en quien confían los dos puede proponerles la paz. Si firman, gana influencia, reputación y dos amigos.
- **Regalos.** Dinero, recursos y, a un aliado, tropas.

### Cumbre del continente

Cada ocho turnos se vota una propuesta. Si alguien se escapa, se vota sancionarlo. Si no, una cumbre trata de castigar a quien tiene peor fama o de una tregua general, y la siguiente, de dinero: una feria de comercio o un fondo común que va a los más pobres. El voto pesa 10 más la influencia, y gastando influencia se puede presionar a los indecisos. El panel Mundo enseña qué votaría hoy cada gobierno: es la misma cuenta que hará al votar, así que solo cambia si cambia algo antes.

### Inteligencia y espionaje

Cinco operaciones: informe secreto (caja, investigación, objetivo secreto, acuerdos ocultos y planes para el turno), sembrar discordia, sabotaje, robo y armar rebeldes en una provincia ocupada. **No hay azar**: se compara tu servicio con la vigilancia del otro, y antes de dar la orden se sabe si saldrá sin huellas, si saldrá pero se sabrá, o si fallará. Cada operación pone en guardia a la víctima durante dos turnos.

## 8. Inteligencia artificial

Cada IA repite cuatro pasos: **leer** el tablero (amenazas, debilidades, líder), **elegir postura** (desarrollar, defender, expandir, contener al líder), **repartir** el presupuesto y **dar órdenes**. Las ocho personalidades cambian los pesos de todos los pasos. La memoria (plan de guerra, agravios) viaja en el estado.

**Temperamento, postura y memoria.** Cada país trae un temperamento (orgulloso, memorioso, mercader…) que cambia cómo negocia gobierne quien gobierne. Encima lleva una postura que revisa cada turno: crecer, modernizar, defenderse, conquistar, frenar a alguien o rematar la partida. Un país que pierde batallas se vuelve prudente y uno al que le roban tierra se defiende. Los agravios y favores quedan escritos con su turno y su autor, y pesan al negociar. La Ficha enseña el temperamento y la historia siempre, y la postura solo si confía en ti o lo espiaste.

La dificultad cambia **cómo razona contra una persona**, no cuánto recibe: umbral de riesgo, ofensivas e inversiones por turno, dinero que deja parado, flanqueo, concentración previa de tropas, búsqueda de puntos, frecuencia con que atiende el gabinete (negocios, ciencia y habilidad) y coordinación contra el líder. Ninguna recibe recursos extra.

**Calibrar la escalera.** El director avisó dos veces, y las dos tenía razón. En la versión 0.3, Principiante no se podía ganar sin atacar. En la 0.4 había un abismo entre niveles: de ganar cuatro de cada cinco partidas en Principiante se pasaba a una de cada tres en Normal y a casi ninguna en Experto.

Medir qué acababa con cada partida explicó el salto. Subir de nivel cambiaba tres cosas a la vez: cada IA gobernaba mejor, las ventajas de la persona desaparecían y, sobre todo, las IA dejaban de frenarse entre ellas del mismo modo, así que alguna se escapaba antes. Bajar solo los márgenes no arreglaba los niveles altos. Lo que funcionó:

- Frenar a una IA que va a ganar se hace **siempre a fondo**, sea cual sea el nivel (`rivalry`). Ya no se pierde por una carrera en la que nadie intervino.
- Cada número del nivel sube **un peldaño** y ninguno da la mitad de la escalera de golpe (lo vigila `pruebas/fase3.test.mjs`).
- Las tres ventajas declaradas existen en los cuatro niveles y se reducen poco a poco.
- El recelo contra la persona empieza en una parte de su meta (`wary`) que también baja por peldaños.
- En la 0.6, los tratados sin tope por partida hicieron más ricas a las personas y las victorias subieron unos diez puntos en los niveles suaves. Cada nivel tomó una parte de lo que distingue al siguiente hasta volver a la escalera de la tabla.

| Nivel | margin | calm | foes | wary | Pasivo | Corriente | Aconsejado | Experto | Media | En la 0.4 |
|---|---|---|---|---|---|---|---|---|---|---|
| Principiante | 34 | 6 | 1 | 82,5 % | 60 % | 74 % | 60 % | 80 % | 69 % | 80 % |
| Normal | 32 | 4 | 2 | 78,5 % | 46 % | 36 % | 60 % | 48 % | 48 % | 33 % |
| Experto | 30 | 3 | 2 | 72,5 % | 32 % | 32 % | 40 % | 44 % | 37 % | 3 % |
| Extremo | 29 | 2 | 3 | 67 % | 10 % | 18 % | 22 % | 24 % | 19 % | 0 % |

Porcentaje de victorias en 50 partidas, dos por país (`npm run dificultad`). `margin` son los puntos de más que necesitan los rivales, `calm` los turnos iniciales sin declaraciones de guerra contra la persona, `foes` las guerras abiertas a partir de las que nadie le declara otra y `wary` la parte de su meta desde la que empieza el recelo. *Pasivo* invierte y firma tratados sin atacar, *corriente* además negocia, se defiende cuando le avisan y ataca con un 80 % de éxito o más, *aconsejado* se defiende y negocia igual pero gobierna aplicando todo lo que sugiere el gabinete, y *experto* es la mejor IA en el lugar de la persona. Con 50 partidas, cada cifra puede variar unos 7 puntos; la media, unos 3. Ninguno de los cuatro usa la diplomacia de la Fase 3 como lo haría una persona.

El **asesor** (`src/ia/asesor.js`) propone en Principiante y Normal qué construir, investigar, firmar, reclutar o atacar. Cada consejo se aplica de un toque y se puede cancelar. Nunca empieza una guerra por su cuenta.

## 9. Interfaz

Rehecha por completo en la versión 0.3. Antes había cinco pestañas con todo mezclado, y encontrar una acción exigía saber dónde vivía.

**Identidad**: una calle de casas pintadas. Cada ministerio es una fachada con su color y su tejado, y el panel que abre lleva ese mismo color, así que siempre se sabe dónde se está. El rótulo es Londrina Solid, una letra sacada de los carteles de São Paulo. El panel de un país o de una provincia usa el color con que se ve en el mapa.

- **Gabinete** es el punto de partida de cada turno: lo que espera respuesta (del más al menos urgente), los consejos, las órdenes dadas y los titulares. Cada asunto lleva sus botones.
- **Un botón junto a «Terminar turno»** muestra siempre lo primero que conviene mirar, y va en rojo si puedes perder una provincia.
- **La carrera a la hegemonía** corre arriba: cada bandera, en el punto que le falta para ganar. Los de cabeza y tú, siempre a la vista. Sustituye a la tabla.
- **Banderas** en la carrera, la clasificación, la cancillería, las propuestas, los titulares, las provincias, la pantalla de inicio, el final y sobre cada capital en el mapa. Si una capital cambia de manos, cambia su bandera.
- Con **Producción** abierta, el mapa enseña los huecos de cada provincia y tocar una la prepara para construir.
- Dos capas de color en el mapa: política y de relaciones. En el móvil el panel sube desde abajo y el mapa se vuelve a encuadrar en lo que queda libre.
- Nada mide menos de 13 píxeles y todo se puede tocar con el dedo (`npm run navegador` lo comprueba).

| Situación | En el mapa |
|---|---|
| Nacional | color del país |
| Ocupada | color del ocupante con rayas del color del dueño legal |
| Anexionada | color sólido del nuevo dueño; la frontera histórica queda punteada |
| Disputada | cerco rojo por dentro de la provincia y frente activo en la frontera |

**Peligro a la vista.** Una provincia que puede caer se señala en cuatro sitios: en el mapa, con su probabilidad bajo las tropas; en lo alto de Gabinete, con la mejor defensa a un toque; en el botón junto a «Terminar turno», y en el panel de la provincia, donde están las medidas con su efecto. La primera vez, además, el reloj se detiene y se explica. Si aun así se pierde, el titular dice cuántas divisiones faltaron.

## 10. Victoria

**Puntos de Hegemonía (PH)**, recalculados cada turno a partir del estado: se ganan y también se pierden.

- Seis objetivos con tres niveles cada uno. Milagro económico y Expansión se miden **contra el propio punto de partida**; Vanguardia e Influencia, **contra la media del continente**; Llaves cuenta las provincias clave conquistadas, y Coalición, los aliados duraderos con nivel de confianza alto. Un país pequeño puede cumplirlos todos.
- **Un objetivo secreto** por país, distinto del de los vecinos y conocido solo por su dueño: 15 puntos. Hay 16 tipos, desde pasar 12 turnos en paz hasta hacer que un rival pierda provincias. Una vez cumplido no se pierde. Los espías pueden descubrirlo.
- Liderazgos absolutos: primera economía, primer ejército, primera tecnología, primera influencia.
- Penalización por provincias nacionales perdidas y por la capital.

Gana quien alcance la meta de 70 PH **y la sostenga dos turnos más** (cada país lleva su propia cuenta y los demás pueden impedirlo), o quien domine el 40 % de la riqueza del mapa. **No hay límite de turnos.** Desde el turno 31 la meta baja un punto por turno para que ninguna partida se eternice.

**Alerta de hegemonía.** Cuando un país llega a la meta, el reloj se detiene y aparece quién es, cuánto le sobra, de dónde sale cada punto y cómo quitárselo. Mientras se sostenga queda una franja con la cuenta atrás, y al empezar el último turno se avisa otra vez. Si quien llega es el jugador, le dice qué debe proteger y quién puede atacarlo.

**Seguir cuando alguien gana.** Gane quien gane, la pantalla final ofrece «Seguir jugando» mientras el país de la persona siga en pie. El resultado queda guardado, así que se puede retomar otro día. Desde ahí:

- No hay meta de puntos, ni victoria por dominio, ni alertas de hegemonía. La carrera pasa a contar provincias, de 138.
- Acaba si te quedas solo en el continente, si pierdes tu país o cuando eliges «Terminar la partida» en el menú, y aun entonces se puede retomar.
- El recelo se dirige al país más grande: empieza con el 12 % de la riqueza del mapa y es máximo con el 40 %.
- **Rendición**: un país que pasa dos turnos sin su capital y sin la mitad de sus provincias de origen entrega todo a quien la tenga. Lo que ocupaba a un tercero vuelve a su dueño. Sin esta regla, un jugador de prueba no terminó de conquistar el continente en 270 turnos por perseguir restos de países; con ella lo consiguió. Es la única regla de esta fase que no se aplica a la persona, que resiste hasta su última provincia.
- El registro antiguo se poda y conserva las batallas y lo más importante, para que una partida de cientos de turnos siga cabiendo en el navegador.

## Riesgos de balance que se vigilan

| Riesgo | Freno |
|---|---|
| Bola de nieve del conquistador | coste de ocupación, guarniciones, sobreextensión, coaliciones contra el líder |
| Grandes contra pequeños | valores comprimidos (4 a 1, no 60 a 1), costes a escala, objetivos relativos |
| Encerrarse y no jugar | sin expansión ni diplomacia no se llega a la meta |
| Líder que se escapa | recelo de quienes no son sus aliados, espionaje, bloqueos, alerta general y ataque de quienes no confían en él cuando está por ganar |
| Partida que no acaba | la meta baja desde el turno 31 |
| Pedir ayuda sin parar | cada ayuda es una deuda; tres turnos de espera entre peticiones |
| Bloques imbatibles | una alianza por turno, menos confianza con demasiados aliados y obligación de acudir |
| Mercenarios que ganan solos | uno por guerra, precio de dos y medio a siete y medio turnos de ingresos netos de Colombia, efecto solo en esa guerra y una desventaja cada uno |
| Comerciar con todo el mundo | dos tratados por turno; solo los mejores rinden enteros |

`npm run simular` juega partidas completas solo con IA y mide victorias, supervivencia y duración por país. `npm run dificultad` mide si cada nivel es más duro que el anterior para un jugador corriente.

### Lo que miden las simulaciones con 25 países

32 partidas solo con IA (ocho repartos de personalidades en las cuatro dificultades):

- **Duración**: 23 turnos de media, entre 14 y 42: 35 minutos si se agota siempre el reloj de 90 s. Todas acabaron por hegemonía.
- **Liderato**: el primer puesto cambia de manos 14 veces por partida y quien lo ocupa recibe 5,5 declaraciones de guerra. Hay 4,7 alertas de hegemonía y se frenan 2,8. El ganador termina con 83 puntos y el segundo, con 71.
- **Alianzas**: 81 favores y 8 promesas de entrar en guerra por partida; 4 negativas a devolver un favor. De 49 guerras, 15 se declaran por un aliado.
- **Tratados**, con cupo por turno: 43 alianzas, 26 pactos y 109 tratados comerciales firmados por partida entre los 25 países.
- **Diplomacia avanzada**, por partida: 64 sanciones, de las que se levantan 21; 5 coaliciones, con 18 adhesiones; 7 acuerdos secretos, casi todos cumplidos; 8 préstamos; 1,7 mediaciones con éxito y 3,5 ultimátums, más de la mitad aceptados. De cada tres propuestas que aprueba la cumbre, dos son sanciones; el resto son fondos comunes y ferias.
- **Países**: ganan alguna vez 16 de 25; el máximo son Argentina, con el 19 %, y Uruguay, con el 13 %. Los de peor puesto medio, del 16 al 17 de 25, son Colombia, Perú, Paraguay, Brasil, Guatemala, El Salvador, Nicaragua y Bolivia. Colombia y Brasil tienen ejércitos grandes, pero crecer contra su propio punto de partida les cuesta más que a nadie.
- **Personalidades**: entre 0,3 (defensiva) y 1,5 (tecnológica) veces las victorias esperables. Con 32 partidas la cifra oscila bastante de una tanda a otra; en la 0.5 iba de 0,3 a 2,5.
- **Objetivos secretos**: se cumplen entre el 21 % y el 75 % de las veces, salvo el de aislar a un país, que se queda en el 9 %.
- **Dificultad**: la tabla de victorias por nivel está en la sección 8.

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

## Versión 0.3: dificultad, obras e interfaz

1. Obras por provincia y productos reales, usadas también por la IA.
2. Dificultad medida con cuatro jugadores tipo y corregida; asesor en los niveles suaves.
3. Interfaz nueva por ministerios, con las banderas de los 25 países.

## Fase 2 (completada)

1. Carácter nacional, habilidades, árbol tecnológico y objetivos secretos.
2. Aviación, flota, bombardeos y bloqueos.
3. Inteligencia y espionaje.
4. Confianza por niveles, favores, promesas de guerra y recelo hacia el líder.
5. Negocios, mercado vivo, comercio según la confianza y botín.
6. Partidas sin límite de turnos y clasificación siempre visible.
7. IA que usa todo lo anterior con las mismas reglas que el jugador.

## Fase 3 (completada, versión 0.5)

1. Sanciones, ultimátums y coaliciones con nombre.
2. Préstamos, reparaciones de guerra, regalos y acuerdos secretos.
3. Mediación y cumbre del continente.
4. Armar rebeldes en provincias ocupadas.
5. IA con temperamento nacional, posturas que cambian y memoria de agravios y favores.
6. Escalera de dificultad pareja, medida con 800 partidas, 200 por nivel.
7. Porcentaje de éxito más honesto: ya cuenta con que el rival ordene resistir a toda costa.

## Fase 4 (completada, versión 0.6)

1. **Editor de partidas.** Todas las reglas que se pueden cambiar están descritas en un solo archivo, `src/datos/reglas.js`: nombre, valores, explicación y cuándo tienen sentido. La interfaz dibuja el editor a partir de esa lista y el motor pregunta por cada regla en el sitio donde se aplica, así que añadir una no exige tocar la pantalla.
2. **Condiciones de victoria**: por puntos, por parte del continente o por conquista total, con meta, turnos de espera, bajada y límite de turnos propios. Con límite, al agotarse gana quien esté más cerca de su meta.
3. **Configuración de la IA** país por país: dificultad, temperamento o neutralidad.
4. **Seis partidas listas**, guardado con nombre y códigos para compartir. Un código se limpia al entrar: lo que no reconoce se ignora, y una combinación imposible vuelve a su valor normal.
5. **Avisos, no prohibiciones**: si la meta no se puede alcanzar con los objetivos elegidos, el editor lo dice y deja seguir.
6. Seguir jugando gane quien gane, y tratados con cupo por turno en lugar de tope por partida.

La partida **Clásica** es la que se usa para medir el equilibrio y la dificultad. Las demás se comprueban jugándolas enteras en las pruebas, pero sus porcentajes de victoria no están calibrados.

Elegir varias personas como jugadores humanos queda para la Fase 5, con el servidor.

## Mercenarios (versión 0.7)

Personajes famosos que una persona contrata para una guerra. La lista la aprobó el director. Reglas comunes:

- Uno por guerra, y nadie pelea en dos guerras a la vez. Se contrata con una orden normal, así que se puede cancelar hasta que termina el turno, y surte efecto en los combates de ese mismo turno.
- Cobra una sola vez y solo dinero. El precio de la tabla es el de un país del tamaño de Colombia; los demás pagan en proporción a su tamaño (El Salvador, el 39 %; Brasil, el 171 %).
- Todo lo que aporta vale solo contra el país para el que se le contrató. Se va al acabar la guerra, sin devoluciones.
- La IA no puede contratar, pero sí ve a quién contrataste y lo cuenta en sus cálculos desde el turno siguiente.
- Se pueden quitar en el editor de partidas (Guerra, «Mercenarios históricos»).

| Mercenario | Precio | Pasiva | Desventaja |
|---|---|---|---|
| El Chapulín Colorado | 30 | +25 % de defensa en tu provincia más amenazada | la elige él, al empezar cada turno |
| Pancho Villa | 35 | doble botín por provincia conquistada | si el rival está quebrado, no hay botín |
| La Pola | 35 | ves las órdenes del enemigo, desde el turno siguiente | no suma fuerza |
| Emiliano Zapata | 40 | +20 % al defender o recuperar las provincias de tu país | fuera de él no aporta nada |
| Che Guevara | 45 | cada turno, una provincia enemiga de selva o montaña pierde 1 división | en Bolivia no funciona |
| Henry Morgan | 50 | +40 % al desembarcar y 8 de dinero por provincia con costa tomada | tierra adentro no aporta nada |
| José de San Martín | 55 | la montaña no protege al enemigo y +1 de alcance al mover tropas | no trabaja a la vez que Bolívar |
| Túpac Amaru II | 55 | el enemigo pierde 2 divisiones por turno en cada provincia de tu país que ocupe | solo sirve si te ocupan algo |
| Rambo | 60 | +40 % en ataques de 3 divisiones o menos | en los grandes no participa |
| Juana de Arco | 60 | +5 % por combate ganado, hasta +25 % | una derrota la devuelve a cero |
| Simón Bolívar | 65 | anexionas con un turno de ocupación y sin guarnición | la anexión se paga igual |
| Pablo Escobar | 65 | cada turno desertan 2 divisiones de una provincia enemiga en tu frontera | −12 de reputación al contratarlo y −2 por turno, sin recuperación |
| Dominic Toretto | 70 | +8 % de fuerza por cada aliado, hasta +24 % | sin aliados no arranca, y si traicionas a uno se va |
| Sun Tzu | 75 | el enemigo se cansa el doble y acepta antes la paz | −10 % al atacar |
| Napoleón | 85 | +25 % al atacar desde dos provincias o más | si pierde un asalto, se va |
| Terminator | 90 | la mitad de las divisiones perdidas al atacar regresa al turno siguiente | sin paz posible los 4 primeros turnos |

Los efectos son datos con nombre en `src/datos/mercenarios.js` y su significado vive en `src/motor/mercenarios.js`. Quien actúa por su cuenta (el Che, Escobar, Túpac Amaru, Terminator) lo hace **después** de los combates, y la racha de Juana también cambia al final: así el porcentaje anunciado coincide con el combate que se resuelve. `pruebas/mercenarios.test.mjs` lo comprueba con los dieciséis.

La Pola empieza a escuchar el turno siguiente a propósito. Si fuera al instante, bastaría con contratarla, leer las órdenes y cancelar.

**Efecto en la dificultad.** Jugadores simulados que contratan en cada guerra al más caro que puedan pagar, frente a los mismos sin contratar (`MERCENARIOS=1 npm run dificultad`, 75 partidas por casilla):

| Nivel | Corriente sin / con | Experto sin / con |
|---|---|---|
| Normal | 56 % / 52 % | 56 % / 52 % |
| Extremo | 16 % / 15 % | 23 % / 17 % |

Con 75 partidas, cada cifra puede variar unos 6 puntos, así que las diferencias no son concluyentes. Lo que sí descartan es que contratar regale la partida: hacerlo por costumbre no gana más, porque ese dinero deja de ir a tropas y fábricas. El mercenario rinde cuando encaja con la guerra que se pelea. Por eso los niveles de dificultad no se tocaron.
