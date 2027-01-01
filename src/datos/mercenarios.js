/* Mercenarios: personajes que se contratan para una guerra concreta. Cobran solo dinero, pelean solo en esa guerra y se van cuando acaba.
   Cada efecto es un dato con nombre; qué hace cada uno lo sabe motor/mercenarios.js. price = lo que cobra a un país del tamaño de Colombia.
   skill, does y but son lo que se lee antes de pagar; hire, lo que cuentan los diarios; act, el titular cuando actúa por su cuenta. */
import { PROVINCES } from './provincias.js';
import { COUNTRIES } from './paises.js';

const P = id => PROVINCES[id].name, N = id => COUNTRIES[id].name, pc = v => `${Math.round(Math.abs(v) * 100)}\u00a0%`, divs = n => `${n} ${n === 1 ? 'división' : 'divisiones'}`;

export const MERCS = {
  chapulin: { name: 'El Chapulín Colorado', short: 'el Chapulín', price: 30, shield: 0.25,
    skill: 'No contaban con mi astucia', does: m => `+${pc(m.shield)} de defensa en tu provincia más amenazada.`, but: () => 'Él elige cuál.', hire: '«¡Síganme los buenos!». Lo siguieron, y chocaron con una puerta.' },
  villa: { name: 'Pancho Villa', short: 'Villa', price: 35, loot: 1,
    skill: 'División del Norte', does: () => 'El doble de botín por cada provincia que conquistes.', but: () => 'Si tu enemigo está quebrado, no hay botín.', hire: 'Llegó a caballo, tarde y preguntando dónde venden helado.' },
  pola: { name: 'La Pola', price: 35, reveal: true,
    skill: 'La costurera lo oyó todo', does: () => 'Desde el turno siguiente ves las órdenes del enemigo antes de dar las tuyas.', but: () => 'No suma fuerza.', hire: 'Cose uniformes ajenos y escucha conversaciones ajenas.' },
  zapata: { name: 'Emiliano Zapata', short: 'Zapata', price: 40, home: 0.2,
    skill: 'La tierra es de quien la trabaja', does: m => `+${pc(m.home)} de fuerza al defender o recuperar las provincias de tu país.`, but: () => 'Fuera de tu país no aporta nada.', hire: 'Puso una sola condición: el bigote no se toca.' },
  che: { name: 'Che Guevara', short: 'el Che', price: 45, ambush: { n: 1, terrain: ['selva', 'montana'], never: 'BOL' },
    skill: 'Foco guerrillero', does: m => `Cada turno, una provincia enemiga de selva o montaña pierde ${divs(m.ambush.n)}.`, but: () => 'En Bolivia no funciona.', hire: 'Firmó el contrato y pidió que no impriman más camisetas.',
    act: e => [`El foco del Che golpea en ${P(e.prov)}`, `${N(e.who[1])} pierde ${divs(e.n)} y duerme con un ojo abierto.`] },
  morgan: { name: 'Henry Morgan', short: 'Morgan', price: 50, landing: 0.4, port: 8,
    skill: 'Saqueo de Panamá', does: m => `+${pc(m.landing)} de fuerza al desembarcar y ${m.port} de dinero por cada provincia con costa que tomes.`, but: () => 'Tierra adentro no aporta nada.', hire: 'Cobra en doblones y no da factura.' },
  sanmartin: { name: 'José de San Martín', short: 'San Martín', price: 55, flat: 'montana', range: 1, feud: 'bolivar',
    skill: 'Cruce de los Andes', does: () => 'La montaña no protege al enemigo y tus tropas se mueven 1 provincia más lejos.', but: () => 'No trabaja si tienes a Bolívar en otra guerra.', hire: 'Pidió mulas, mantas y que nadie invite a Bolívar.' },
  tupac: { name: 'Túpac Amaru II', short: 'Túpac Amaru', price: 55, revolt: 2,
    skill: 'Rebelión de Tinta', does: m => `El enemigo pierde ${divs(m.revolt)} por turno en cada provincia de tu país que ocupe.`, but: () => 'Solo sirve si te ocupan algo.', hire: 'El corregidor de Tinta pidió vacaciones.',
    act: e => [e.provs.length === 1 ? `${P(e.provs[0])} se rebela contra ${N(e.who[1])}` : `Tus provincias ocupadas se rebelan contra ${N(e.who[1])}`, `Pierde ${divs(e.n)}. Y nadie les vende pan.`] },
  rambo: { name: 'Rambo', price: 60, raid: { max: 3, bonus: 0.4 },
    skill: 'Ejército de uno', does: m => `+${pc(m.raid.bonus)} de fuerza en los ataques con ${m.raid.max} divisiones o menos.`, but: () => 'En ataques más grandes no participa.', hire: 'Vino solo. Dice que sobra gente.' },
  juana: { name: 'Juana de Arco', price: 60, streak: { step: 0.05, max: 0.25 },
    skill: 'Las voces', does: m => `+${pc(m.streak.step)} de fuerza por cada combate ganado, hasta +${pc(m.streak.max)}.`, but: () => 'Si pierdes uno, vuelve a cero.', hire: 'Oye voces. Todas piden presupuesto militar.' },
  bolivar: { name: 'Simón Bolívar', short: 'Bolívar', price: 65, annex: 1, free: true,
    skill: 'Gran Colombia', does: () => 'Anexionas con un solo turno de ocupación, y lo ocupado no exige guarnición.', but: () => 'La anexión se paga igual.', hire: 'Ya dibujó un país nuevo en una servilleta.' },
  escobar: { name: 'Pablo Escobar', short: 'Escobar', price: 65, bribe: 2, shame: { hire: 12, turn: 2 },
    skill: 'Plata o plomo', does: m => `Cada turno desertan ${divs(m.bribe)} de una provincia enemiga en tu frontera.`, but: m => `Pierdes ${m.shame.hire} de reputación al contratarlo y ${m.shame.turn} más cada turno.`, hire: 'Nadie quiso salir en la foto. El hipopótamo tampoco.',
    act: e => [`${e.n === 1 ? 'Deserta 1 división' : `Desertan ${e.n} divisiones`} en ${P(e.prov)}`, 'Les ofrecieron plata o plomo. Pidieron recibo.'] },
  toretto: { name: 'Dominic Toretto', short: 'Toretto', price: 70, family: { step: 0.08, max: 0.24 },
    skill: 'La familia es lo primero', does: m => `+${pc(m.family.step)} de fuerza por cada aliado tuyo, hasta +${pc(m.family.max)}.`, but: () => 'Sin aliados no arranca, y si traicionas a uno, se va.', hire: 'Llegó en un Charger negro, con parrilla y catorce primos.' },
  suntzu: { name: 'Sun Tzu', price: 75, weary: 1, yield: 8, strike: -0.1,
    skill: 'Ganar sin pelear', does: () => 'El enemigo se cansa de la guerra el doble de rápido y firma antes la paz.', but: m => `−${pc(m.strike)} de fuerza al atacar.`, hire: 'Su primer consejo fue no haberlo necesitado.' },
  napoleon: { name: 'Napoleón', price: 85, pincer: { from: 2, bonus: 0.25 }, waterloo: true,
    skill: 'Sol de Austerlitz', does: m => `+${pc(m.pincer.bonus)} de fuerza al atacar desde dos provincias o más.`, but: () => 'Si pierdes un asalto, es su Waterloo y se va.', hire: 'Pidió un mapa, un caballo blanco y un banquito.' },
  terminator: { name: 'Terminator', price: 90, back: 0.5, nopeace: 4,
    skill: 'Volveré', does: () => 'La mitad de las divisiones que pierdas al atacar regresa al turno siguiente.', but: m => `No puedes firmar la paz en los ${m.nopeace} primeros turnos.`, hire: 'Pidió ropa, botas y motocicleta. En ese orden.',
    act: e => [e.n === 1 ? 'Regresa 1 división' : `Regresan ${e.n} divisiones`, `Dijeron que volverían, y volvieron a ${P(e.prov)}. Con lentes oscuros.`] }
};
export const MERC_IDS = Object.keys(MERCS);
/* Nombre para una frase corta */
export const mercName = id => MERCS[id].short ?? MERCS[id].name;
