/* Todas las cifras de equilibrio del juego. Ninguna regla lleva números escondidos en otro sitio. */
export const B = {
  seconds: 90,               // segundos por turno
  startFactor: { escasos: 0.6, normales: 1, abundantes: 1.6, lluvia: 3 },
  edge: 0.15,                // fuerza de más para quien ataca o para quien defiende, si la partida lo pide

  /* ── Inversión ── coste = (base + step·nivel) · escala del país · factor del área */
  areas: ['eco', 'mil', 'tec', 'inf', 'dip', 'int'],
  maxLevel: 5,
  invest: { base: 11, step: 15, factor: { eco: 1, mil: 0.95, tec: 1.15, inf: 0.9, dip: 0.85, int: 0.6 }, sizeRef: 20, sizeMin: 0.55 },
  buildCap: { eco: 0.35, inf: 0.35, mil: 0, tec: 0, dip: 0, int: 0 },   // parte de la capacidad industrial inicial que ocupa la obra

  effects: {
    eco: { income: 0.12 },
    tec: { income: 0.05, production: 0.06, combat: 0.05 },
    mil: { combat: 0.07, upkeep: -0.05 },
    inf: { capacity: 0.12, defense: 0.04, logistics: 0.03, range: 1, production: 0.05 },
    dip: { influence: 0.7, trust: 0.6, tradeSlots: 1, penalty: -0.08 },
    int: { spy: 1, counter: 1 }
  },

  /* ── Economía ── */
  capacityBase: 2,
  yields: { nacional: 1, ocupado: 0.35, anexionado: 0.8 },
  disputed: 0.5,             // multiplicador adicional si hubo combate reciente
  resYield: 0.6,             // recursos por punto de producción de la provincia
  occupyCost: 1.5,           // dinero por provincia ocupada y turno
  overextend: 0.03,          // mantenimiento extra por provincia extranjera
  upkeep: 0.5,               // dinero por división y turno
  desertion: 2,              // dinero impagado que hace desertar a una división
  trade: { flat: 0.45, pair: 0.112, slots: 2, bind: { per: 40, max: 8 } },   // por tratado: flat + pair·√(economía propia · economía del socio)
  /* Mercado de recursos: el precio lo mueven las compras y ventas de todos y sube con las guerras */
  market: { price: 1.5, buy: 2, sell: 0.7, limit: 10, min: 0.8, max: 4, flow: 0.012, swing: 0.3, pull: 0.25, war: 0.03 },
  /* Obras por provincia. Lo que dan cada turno: base + per · (recurso, economía o industria de la provincia). eats = recursos que consume una fábrica */
  works: {
    slots: 2, capital: 1, crowd: 0.5, focus: 1.2,
    ext: { money: 8, res: 0, cap: 2, base: 0.8, per: 0.5 },
    fab: { money: 13, res: 3, cap: 2, base: 2, per: 0.3, eats: 1 },
    pol: { money: 9, res: 2, cap: 1, base: 1, per: 0.35 }
  },
  loot: 1.2,                 // dinero por punto económico que se lleva quien ocupa una provincia, de la caja del que la pierde
  /* Negocios: cifras en unidades u = parte de los ingresos brutos. invest = lo que se pone · pay = lo que se cobra · turns = plazo */
  deals: {
    unit: 0.42, min: 3.5, offers: 3, active: 3,
    mina: { invest: 1, pay: 1.65, turns: 3 }, turismo: { invest: 0.8, pay: 1.25, turns: 2 }, contrato: { res: 5, pay: 0.95, turns: 2 },
    obra: { invest: 1, pay: 1.5, turns: 3, trust: 6, level: 3 }, armas: { res: 4, now: 0.75, trust: -12 }, contrabando: { now: 0.75, reputation: 7 },
    bonos: { now: 1.5, pay: -2, turns: 4, reputation: 10 }, feria: { influence: 5, now: 0.8 }, cosecha: { invest: 0.45, resNow: 7 }, privatizar: { now: 1.1, turns: 5, stability: -10 }
  },
  stability: { capital: 25, province: 6, provinceMax: 30, warFree: 3, warTurn: 2, warMax: 20, floor: 0.5 },

  /* ── Tropas ── */
  recruit: { money: 3, res: 1, cap: 1 },
  fort: { money: 6, res: 2, cap: 2, max: 4, bonus: 0.12 },
  militia: { base: 1, perEco: 0.34 },       // milicia local de las provincias nacionales
  range: 2,                                  // alcance de los movimientos propios, en provincias
  attackSupply: 3,                           // divisiones por unidad de recursos al atacar
  terrain: { llano: 1, desierto: 1.1, selva: 1.25, montana: 1.3, urbano: 1.25 },
  entrench: { bonus: 0.1, max: 2 },
  flank: { bonus: 0.12, max: 3 },
  /* Medidas de emergencia para conservar una provincia. Surten efecto antes del combate */
  stand: 0.3,                                // resistir a toda costa: más defensa; las tropas no se mueven y, si cae, nadie se repliega
  levy: { money: 6, res: 1, cap: 1, max: 3 },// reservistas: cuestan el doble que un recluta, pero llegan a tiempo
  sea: 0.7,                                  // eficacia de un desembarco
  /* Aviación y flota: cuerpos nacionales que cada turno se asignan a una misión. Lo que no se asigna cubre el territorio a medias */
  arms: {
    air: { money: 11, res: 3, cap: 2, upkeep: 0.8, power: 2.4, range: 2 },
    navy: { money: 10, res: 3, cap: 2, upkeep: 0.7, power: 2 },
    cover: 0.5, loss: 0.4, bomb: 0.8, block: { trade: -1, resources: -0.25, income: -0.08 }
  },
  isolated: 0.75,                            // atacar desde una provincia sin conexión con la capital
  noCapital: 0.88,                           // eficacia general sin capital
  attackerRetreat: [0.25, 0.35],             // supervivientes de un ataque fallido: a + b·(ataque/defensa)
  defenderLoss: 0.5,                         // bajas del defensor que resiste: a·(ataque/defensa)²
  defenderRetreat: 0.45,                     // parte de los vencidos que logra replegarse
  /* Porcentaje de éxito de un ataque. No interviene en el combate, que no tiene azar: mide cuántas veces reacciona a tiempo el rival.
     Riesgo de que lleguen los refuerzos justos = first|other · (1 − (faltan − 1) / alcance)^curve, según se esté ya en guerra o no y según
     sea o no su frontera más presionada. Medido con «npm run calibrar» sobre miles de ataques en partidas de IA. */
  /* stand = probabilidad de que, en guerra, ordene además resistir a toda costa: cuenta cuando esa orden, sola o con los refuerzos que le llegan, salvaría la provincia */
  odds: { war: { first: 0.55, other: 0.38 }, peace: { first: 0.23, other: 0.17 }, stand: { first: 0.3, other: 0.06 }, curve: 4.6, luck: 0.07, fade: 0.18, away: 0.42, min: 0.01, max: 0.98 },
  /* Probabilidad de perder una provincia que el peor ataque posible sí tomaría: logística de base + edge·ln(ventaja enemiga), más si fue suya,
     menos por cada una que le tiente más y menos aún contra la IA principiante. alert = por debajo de esto se avisa. Mismo método de medida. */
  loss: { base: -2.35, edge: 2.4, home: 0.4, other: 0.65, calm: 1.5, min: 0.4, alert: 0.85 },

  /* ── Territorio ── */
  garrison: { base: 1, perEco: 0.34 },
  resistLimit: 2,                            // turnos sin guarnición suficiente antes de sublevarse
  disputedTurns: 1,                          // turnos que una provincia sigue disputada tras un combate
  annex: { turns: 2, base: 6, perEco: 4, reputation: 7, trust: 6 },

  /* ── Diplomacia ── */
  trust: { start: 50, rival: -16, friend: 12 },
  /* Niveles de confianza: enemistad, recelo, trato cordial, confianza y hermandad. De ellos depende lo que rinde cada acuerdo */
  bond: {
    levels: [20, 40, 60, 80],
    trade: [0.5, 0.8, 1, 1.25, 1.5],         // multiplica lo que deja un tratado comercial
    support: [0, 0.1, 0.2, 0.3, 0.45],       // parte de las tropas aliadas vecinas que apoya la defensa
    years: { alianza: 1.5, pacto: 0.8, max: 20 }   // cumplir lo firmado sube la meta de confianza cada turno
  },
  /* Favores: lo que se puede pedir a un socio, lo que se le queda debiendo y lo que cuesta negarse a devolverlo */
  favor: { wait: 3, debt: 2, trust: 4, refuse: 8, money: 1.5, res: 6, troops: 0.14, level: { dinero: 2, recursos: 2, tropas: 3 } },
  reputation: { start: 60, recover: 1 },
  /* Lo que cada país puede firmar en un turno. No hay tope por partida, pero lo que se firma de más vale menos: cada aliado por encima de fit enfría a todos los demás (dilute) y
     los socios comerciales por encima de trade.slots, y los aliados y pactos por encima de fit, cuentan solo por rest */
  slots: { alianza: 1, pacto: 2, comercio: 2, fit: 3, dilute: 5, rest: 0.25 },
  truce: 5,
  callTurns: 2,
  drift: 2,
  /* Quien va primero carga con las sospechas de todos los que no son sus aliados */
  pressure: { from: 0.43, trust: 20, share: 0.12 },      // share: sin meta, parte del continente desde la que un país empieza a inquietar
  /* Entre gobiernos de la IA, frenar a quien va a ganar se hace siempre a fondo, sea cual sea el nivel: así ninguna se escapa. Contra una persona decide su nivel (DIFFICULTIES: wary, contain, rally, bloc) */
  rivalry: { at: 0.85, max: 4, busy: 1, trust: 60, dare: 0.86, contain: 1.1, bloc: 0.7 },
  aid: { amount: 10, trust: 9, max: 3 },     // ayuda económica: dinero por envío (a escala), confianza ganada, envíos por turno
  penalties: {
    war: { reputation: 6, trust: 45 },
    surprise: { reputation: 6 },
    pacto: { reputation: 16, trust: 25 },
    alianza: { reputation: 28, trust: 45 },
    comercio: { reputation: 2, trust: 12 },
    abandon: { reputation: 8, trust: 25 },
    witness: 0.35                             // parte de la pérdida de reputación que cada testigo resta en confianza
  },
  grudge: { war: 12, betrayal: 22, help: 8 },  // huella permanente en la confianza de base
  influence: { base: 1, alianza: 1, comercio: 0.4, pacto: 0.2 },

  /* ── Presión ── sanciones: lo que quita cada una es parte de lo que valdría comerciar con ese país; imponerla también cuesta */
  sanction: { hit: 0.4, back: 0.35, cap: 0.3, max: 3, hold: 3, reputation: 4, trust: 14, low: 40, near: 0.65, goal: 16 },      // justificado si su reputación baja de low o su cercanía a la meta pasa de near
  /* Coalición con nombre contra un país: sanciones comunes a mitad de coste, defensa conjunta e informes compartidos */
  bloc: { influence: 3, max: 8, back: 0.5, support: 0.15, trust: 10, war: 0.3, leave: 5, turns: 6, calm: 0.5 },      // calm = cercanía a la victoria por debajo de la que, pasados turns, se disuelve
  /* Ultimátum: o cede o hay que cumplir la amenaza en el plazo. bluff = lo que resta cada farol a la siguiente amenaza */
  ultimatum: { influence: 2, wait: 5, turns: 1, trust: 10, reputation: 6, standing: 3, tribute: 0.4, size: 12, bluff: 0.3, war: 0.5 },

  /* ── Compromisos ── */
  loan: { share: 0.6, size: 3, turns: 5, rate: [null, 0.4, 0.3, 0.2, 0.1], max: 2, trust: 20, reputation: 8 },       // rate = interés según el nivel de confianza
  tribute: { share: 0.15, turns: 6, truce: 3 },                                                                      // reparaciones de guerra: parte de los ingresos y turnos
  plot: { level: 2, turns: 3, trust: 12, help: 4, fail: 25, grudge: 8, leak: { trust: 15, reputation: 5 } },         // acuerdo secreto para atacar a la vez a un tercero
  mediate: { influence: 3, trust: 45, pay: 5, reputation: 4, bond: 8 },

  /* ── Cumbres ── cada tantos turnos se vota una propuesta. Cada país pesa base + su influencia */
  summit: { every: 8, base: 10, push: { influence: 5, weight: 15 }, from: 0.75, urgent: 0.9, wars: 4, gap: 5,      // from y urgent = cercanía a la meta que lleva a votar sanciones (urgent, también cuando toca hablar de dinero); gap = veces que el más rico ingresa lo que el más pobre para votar el fondo
   
    sancion: { turns: 5, mods: { income: -0.15, trade: -0.3 }, reputation: 5 }, tregua: { turns: 3 }, fondo: { n: 3, share: 0.12, reputation: 3 }, comercio: { turns: 5, factor: 1.3 } },

  /* ── Inteligencia ── nivel propio + avances contra nivel ajeno + contraespionaje + alerta. margen ≥ clean: sin huellas; ≥ 0: sale, pero se sabe */
  ops: {
    clean: 1, alert: 2, trust: 18, reputation: 4, knows: 1, rebeldes: { cost: 6, hard: 1, kill: 2 },
    informe: { cost: 3, hard: -1, turns: 4 }, discordia: { cost: 5, hard: 0, trust: 20 }, sabotaje: { cost: 6, hard: 1, turns: 2, study: 2, mods: { capacity: -0.5, income: -0.12 } }, robo: { cost: 4, hard: 1, share: 0.3, max: 12 }
  },

  /* ── Carácter nacional ── la pasiva buena crece y la mala se corrige con los avances tecnológicos. Sin capital, el país pierde su sello */
  pride: { need: [0, 0, 3, 6], good: [0, 1, 1.4, 1.8], bad: [1.3, 1, 0.75, 0.5] },
  study: { fast: 3 },        // desde este nivel de tecnología cada investigación tarda un turno menos

  /* ── Victoria ── */
  goal: 70,                  // PH necesarios
  /* No hay límite de turnos. A partir de cierto turno la meta baja poco a poco: siempre acaba ganando alguien */
  fall: { from: 30, step: 1, min: 10 },
  secret: 15,                // PH del objetivo secreto cumplido
  hold: 2,                   // turnos que hay que sostenerlos
  shared: 5,                 // turnos de alianza para ganar juntos, si se juega con esa regla
  surrender: { turns: 2, home: 0.5 },      // sin meta: turnos sin capital y parte de su tierra de origen por debajo de la que un país se rinde
  archive: 4000,             // titulares que se guardan enteros
  domination: 0.4,           // parte del valor económico del mapa
  objectives: {
    crecimiento: { tiers: [2, 3.4, 5], pts: [10, 20, 30] },
    vanguardia: { tiers: [0.8, 1.7, 2.7], pts: [10, 20, 30], tech: 0.4 },   // niveles por encima de la media; cada avance suma tech
    expansion: { tiers: [0.15, 0.4, 0.75], pts: [12, 25, 40], occupied: 0.5 },
    llaves: { tiers: [1, 2, 3], pts: [10, 20, 30] },                        // solo cuentan las que no eran tuyas
    influencia: { tiers: [1.2, 1.5, 1.9], pts: [8, 16, 25], pad: 10 },   // veces la media continental
    coalicion: { tiers: [1, 2, 3], pts: [3, 6, 10], minTurns: 4, level: 3 }   // solo cuentan los aliados con confianza alta
  },
  leaders: { ingresos: 10, ejercito: 10, tecnologia: 10, influencia: 10 },
  lost: { province: 5, capital: 10 }
};

/* ── Personalidades de la IA: pesos que intervienen en todas sus decisiones ── */
export const PERSONALITIES = {
  expansionista: { name: 'Expansionista', agg: 1.2, risk: 1.04, army: 1.15, eco: 1.25, mil: 1.1, tec: 1, inf: 0.9, dip: 0.9, sociable: -2, loyalty: 0.8, hint: 'Ve fronteras y piensa en sugerencias.' },
  militarista: { name: 'Militarista', agg: 1.15, risk: 1, army: 1.3, eco: 1.25, mil: 1.3, tec: 1, inf: 0.8, dip: 0.8, sociable: -3, loyalty: 1, hint: 'Desfila los martes, por si acaso.' },
  oportunista: { name: 'Oportunista', agg: 1.05, risk: 1, army: 1, eco: 1.1, mil: 0.9, tec: 0.9, inf: 0.9, dip: 0.9, sociable: 3, loyalty: 0.5, hint: 'Amigo de todos hasta nuevo aviso.' },
  diplomatica: { name: 'Diplomática', agg: 0.5, risk: 1.12, army: 0.85, eco: 0.95, mil: 0.7, tec: 0.9, inf: 0.8, dip: 1.15, sociable: 2, loyalty: 1.4, hint: 'Resuelve todo con una cumbre y café.' },
  comercial: { name: 'Comercial', agg: 0.65, risk: 1.08, army: 0.9, eco: 1.4, mil: 0.7, tec: 1.1, inf: 0.9, dip: 1.15, sociable: 6, loyalty: 1, hint: 'Todo tiene precio, y hay descuento por volumen.' },
  tecnologica: { name: 'Tecnológica', agg: 0.65, risk: 1.08, army: 0.9, eco: 1.1, mil: 0.8, tec: 2.2, inf: 0.9, dip: 0.8, sociable: 2, loyalty: 1.1, hint: 'Tiene un plan a veinte años y una aplicación.' },
  aislacionista: { name: 'Aislacionista', agg: 0.45, risk: 1.12, army: 1, eco: 1.35, mil: 0.9, tec: 1.4, inf: 1, dip: 0.9, sociable: -3, loyalty: 1, hint: 'Agradece que no llamen.' },
  defensiva: { name: 'Defensiva', agg: 0.55, risk: 1.12, army: 1.12, eco: 1.1, mil: 1, tec: 1.05, inf: 1.1, dip: 1, sociable: 2, loyalty: 1.2, hint: 'Nadie pasa sin tocar el timbre.' }
};
export const PERSONALITY_ORDER = Object.keys(PERSONALITIES);

/* ── Dificultad: cambia cómo razona la IA, nunca lo que recibe ──
   La ventaja de la persona (boon, margin, calm, foes, wary y rally) se cuenta en la pantalla de inicio con estos mismos números: ver levelHelp en textos.js. Contra otra IA no se aplica nada de esto.
   boon = lo que la persona ingresa y defiende de más
   margin = puntos de más que necesitan los rivales de una persona para ganar · calm = primeros turnos sin que le declaren la guerra · foes = con tantas guerras abiertas, la IA no le declara otra: reglas a la vista en la pantalla de inicio
   wary = parte de su meta desde la que una persona empieza a inquietar a los demás
   rally = coalición contra quien está por ganar: at = desde qué parte de su meta reaccionan · max = cuántos se suman por encima de foes · busy = guerras que pueden tener ya abiertas · trust = confianza con la que se quedan en casa · dare = cuánto rebajan su prudencia
   works = obras que ordena de una vez · advice = la persona tiene gabinete que le sugiere jugadas
   guile = herramientas de presión que usa: 0 solo coaliciones ajenas y préstamos; 1 sanciones, coaliciones y ultimátums; 2 acuerdos secretos y rebeldes · adapt = cuánto cambia de prioridades según cómo le va · bloc = desde qué parte de la meta levanta una coalición
   cabinet = cada cuántos turnos se acuerda de firmar negocios, usar su habilidad y elegir investigación */
export const DIFFICULTIES = {
  principiante: { name: 'Principiante', margin: 40, calm: 8, foes: 1, wary: 0.85, boon: { income: 0.25, defense: 0.2 }, rally: { at: 1, max: 1, busy: 0, trust: 40, dare: 0.8 }, advice: true, offers: 2, projects: 1, cabinet: 4, works: 1, ratio: 1.9, maxAttacks: 1, flank: false, mass: false, reserve: 1.3, spend: 0.4, score: 0.2, contain: 0.45, coordinate: false, stand: 0, warDesire: 0.55, guile: 0, adapt: 0.3, bloc: 0.94, hint: 'Prudente y despistada: ataca poco y deja dinero sin gastar.' },
  normal: { name: 'Normal', margin: 38, calm: 7, foes: 1, wary: 0.82, boon: { income: 0.19, defense: 0.16 }, rally: { at: 0.97, max: 2, busy: 0, trust: 44, dare: 0.82 }, advice: true, offers: 2, projects: 1, cabinet: 3, works: 1, ratio: 1.72, maxAttacks: 2, flank: true, mass: false, reserve: 1.18, spend: 0.5, score: 0.39, contain: 0.53, coordinate: false, stand: 1, warDesire: 0.68, guile: 1, adapt: 0.6, bloc: 0.88, hint: 'Juega con sentido común, sanciona y convoca coaliciones, y casi siempre cumple lo que firma.' },
  experto: { name: 'Experto', margin: 35, calm: 5, foes: 2, wary: 0.78, boon: { income: 0.14, defense: 0.12 }, rally: { at: 0.94, max: 3, busy: 0, trust: 48, dare: 0.84 }, offers: 3, projects: 2, cabinet: 2, works: 1, ratio: 1.57, maxAttacks: 3, flank: true, mass: true, reserve: 1.09, spend: 0.56, score: 0.54, contain: 0.59, coordinate: false, stand: 2, warDesire: 0.78, guile: 2, adapt: 0.95, bloc: 0.82, hint: 'Concentra tropas, amenaza con fundamento y conspira si le conviene.' },
  extremo: { name: 'Extremo', margin: 32, calm: 3, foes: 3, wary: 0.71, boon: { income: 0.06, defense: 0.05 }, rally: { at: 0.9, max: 4, busy: 1, trust: 52, dare: 0.86 }, offers: 4, projects: 3, cabinet: 2, works: 1, ratio: 1.32, maxAttacks: 4, flank: true, mass: true, reserve: 0.94, spend: 0.74, score: 0.8, contain: 0.73, coordinate: true, stand: 3, warDesire: 1, guile: 3, adapt: 1.3, bloc: 0.75, hint: 'Coordina a sus aliados y huele la debilidad a tres fronteras.' }
};
/* Cómo razona cada gobierno de la IA. «gabinete» no es un nivel: es el equipo que aconseja a una persona, siempre igual de bueno juegue donde juegue */
export const LEVELS = { ...DIFFICULTIES, gabinete: { ...DIFFICULTIES.extremo, spend: 1, projects: 5, cabinet: 1, works: 2, ratio: 1.22, maxAttacks: 4, reserve: 0.85, score: 1, warDesire: 1, adapt: 1 } };
