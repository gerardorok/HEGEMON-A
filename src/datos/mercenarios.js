/* Mercenarios: personajes que se contratan para una guerra concreta. Cobran solo dinero, pelean solo en esa guerra y se van cuando acaba.
   Cada efecto es un dato con nombre; qué hace cada uno lo sabe motor/mercenarios.js. price = lo que cobra a un país del tamaño de Colombia.
   skill, does y but son lo que se lee antes de pagar; hire, lo que cuentan los diarios; act, el titular cuando actúa por su cuenta. */
import { PROVINCES } from './provincias.js';
import { COUNTRIES } from './paises.js';

const P = id => PROVINCES[id].name, N = id => COUNTRIES[id].name, pc = v => `${Math.round(Math.abs(v) * 100)}\u00a0%`, divs = n => `${n} ${n === 1 ? 'división' : 'divisiones'}`;

export const MERCS = {
  chapulin: { name: 'El Chapulín Colorado', short: 'el Chapulín', price: 30, shield: 0.5, guard: 3,
    skill: 'No contaban con mi astucia', does: m => `+${pc(m.shield)} de defensa en tus ${m.guard} provincias más amenazadas.`, but: () => 'Él elige cuáles, y no ayuda a atacar.', hire: '«¡Síganme los buenos!». Lo siguieron, y chocaron con una puerta.' },
  villa: { name: 'Pancho Villa', short: 'Villa', price: 35, bring: 5, loot: 2, band: 2,
    skill: 'División del Norte', does: m => `Llega con ${divs(m.bring)}. Cada provincia que conquistes te da el triple de botín y suma ${divs(m.band)} a tu ejército.`, but: () => 'Si no conquistas, ya no aporta nada más.', hire: 'Llegó a caballo, tarde y preguntando dónde venden helado.' },
  pola: { name: 'La Pola', price: 35, reveal: true, open: true,
    skill: 'La costurera lo oyó todo', does: () => 'Ves las órdenes del enemigo antes de dar las tuyas, y sus fuertes y trincheras no te frenan: alguien deja la puerta abierta.', but: () => 'Las órdenes llegan desde el turno siguiente, y no ayuda a defender.', hire: 'Cose uniformes ajenos y escucha conversaciones ajenas.' },
  zapata: { name: 'Emiliano Zapata', short: 'Zapata', price: 40, home: 0.4, levy: 1,
    skill: 'La tierra es de quien la trabaja', does: m => `+${pc(m.home)} de fuerza al defender o recuperar las provincias de tu país. Cada turno se alza ${divs(m.levy)} campesina donde más peligras.`, but: () => 'Fuera de tu país no aporta nada.', hire: 'Puso una sola condición: el bigote no se toca.',
    act: e => [`Se alza ${divs(e.n)} campesina en ${P(e.prov)}`, 'Trajeron machete, sombrero y su propio almuerzo.'] },
  che: { name: 'Che Guevara', short: 'el Che', price: 45, ambush: { n: 1, max: 3, terrain: ['selva', 'montana'], never: 'BOL' },
    skill: 'Foco guerrillero', does: m => `Cada turno, hasta ${m.ambush.max} provincias enemigas de selva o montaña pierden ${divs(m.ambush.n)} cada una.`, but: () => 'En Bolivia no funciona.', hire: 'Firmó el contrato y pidió que no impriman más camisetas.',
    act: e => [e.provs.length > 1 ? `El Che abre ${e.provs.length} focos contra ${N(e.who[1])}` : `El foco del Che golpea en ${P(e.prov)}`, `${N(e.who[1])} pierde ${divs(e.n)} y duerme con un ojo abierto.`] },
  morgan: { name: 'Henry Morgan', short: 'Morgan', price: 50, landing: 0.6, corsair: 0.25,
    skill: 'Saqueo de Panamá', does: m => `Cada turno te quedas con el ${pc(m.corsair)} de lo que ingresa tu enemigo, y tus desembarcos pegan un ${pc(m.landing)} más.`, but: () => 'Solo contra países con costa. En tierra firme no suma fuerza.', hire: 'Cobra en doblones y no da factura.',
    act: e => [`Morgan aborda los barcos de ${N(e.who[1])}`, `Te manda ${String(e.money).replace('.', ',')} de dinero, menos el ron.`] },
  sanmartin: { name: 'José de San Martín', short: 'San Martín', price: 55, strike: 0.15, flat: true, range: 1, feud: 'bolivar',
    skill: 'Cruce de los Andes', does: m => `+${pc(m.strike)} de fuerza al atacar, y ningún terreno protege al enemigo: ni montaña, ni selva, ni ciudad. Tus tropas se mueven 1 provincia más lejos.`, but: () => 'No trabaja si tienes a Bolívar en otra guerra.', hire: 'Pidió mulas, mantas y que nadie invite a Bolívar.' },
  tupac: { name: 'Túpac Amaru II', short: 'Túpac Amaru', price: 55, revolt: 3, unrest: 0.4,
    skill: 'Rebelión de Tinta', does: m => `Los pueblos del enemigo dejan de trabajarle: ingresa un ${pc(m.unrest)} menos. Y lo que te ocupe se rebela: pierde ${divs(m.revolt)} por turno en cada provincia y, vacía, vuelve a ser tuya.`, but: () => 'No suma fuerza en los combates.', hire: 'El corregidor de Tinta pidió vacaciones.',
    act: e => [e.provs.length === 1 ? `${P(e.provs[0])} se rebela contra ${N(e.who[1])}` : `Tus provincias ocupadas se rebelan contra ${N(e.who[1])}`, `Pierde ${divs(e.n)}${e.freed?.length ? ` y ${e.freed.length === 1 ? `${P(e.freed[0])} vuelve a ser tuya` : `${e.freed.length} provincias vuelven a ser tuyas`}` : ''}. Nadie les vende pan.`] },
  rambo: { name: 'Rambo', price: 60, raid: { max: 4, bonus: 1 },
    skill: 'Ejército de uno', does: m => `Tus ataques con ${m.raid.max} divisiones o menos pegan el doble y nadie los ve venir: los refuerzos del enemigo llegan tarde.`, but: () => 'En ataques más grandes no participa.', hire: 'Vino solo. Dice que sobra gente.' },
  juana: { name: 'Juana de Arco', price: 60, streak: { base: 0.2, step: 0.1, max: 0.5 },
    skill: 'Las voces', does: m => `+${pc(m.streak.base)} de fuerza al atacar y defender, y +${pc(m.streak.step)} más por cada combate ganado, hasta +${pc(m.streak.max)}.`, but: () => 'Si pierdes uno, vuelve a empezar.', hire: 'Oye voces. Todas piden presupuesto militar.' },
  bolivar: { name: 'Simón Bolívar', short: 'Bolívar', price: 65, strike: 0.2, annex: 1, free: true, half: 0.5,
    skill: 'Gran Colombia', does: m => `+${pc(m.strike)} de fuerza al atacar. Lo que conquistas lo anexionas al turno siguiente, a mitad de precio, sin guarnición y sin perder reputación.`, but: () => 'Defender no es lo suyo, y no trabaja si tienes a San Martín en otra guerra.', hire: 'Ya dibujó un país nuevo en una servilleta.' },
  escobar: { name: 'Pablo Escobar', short: 'Escobar', price: 65, bribe: 2, defect: true, shame: { hire: 12, turn: 2 },
    skill: 'Plata o plomo', does: m => `Cada turno, ${divs(m.bribe)} de una provincia enemiga en tu frontera se pasan a tu ejército.`, but: m => `Pierdes ${m.shame.hire} de reputación al contratarlo y ${m.shame.turn} más cada turno.`, hire: 'Nadie quiso salir en la foto. El hipopótamo tampoco.',
    act: e => [`${e.n === 1 ? '1 división' : `${e.n} divisiones`} de ${P(e.prov)} ${e.n === 1 ? 'se pasa' : 'se pasan'} a tu bando`, 'Les ofrecieron plata o plomo. Pidieron recibo.'] },
  toretto: { name: 'Dominic Toretto', short: 'Toretto', price: 70, family: { step: 0.1, max: 0.3 }, summon: 200,
    skill: 'La familia es lo primero', does: m => `+${pc(m.family.step)} de fuerza por cada aliado tuyo, hasta +${pc(m.family.max)}. Y ningún aliado se niega si le pides entrar en esta guerra.`, but: () => 'Sin aliados no arranca, y si traicionas a uno, se va.', hire: 'Llegó en un Charger negro, con parrilla y catorce primos.' },
  suntzu: { name: 'Sun Tzu', price: 75, calm: { step: 0.08, max: 0.32 }, yield: 16,
    skill: 'Ganar sin pelear', does: m => `Cada turno que no lo atacas, tu enemigo pierde un ${pc(m.calm.step)} de fuerza contra ti, hasta un ${pc(m.calm.max)}. Y firma antes la paz.`, but: () => 'Los turnos en que atacas no cuentan.', hire: 'Su primer consejo fue no haberlo necesitado.' },
  napoleon: { name: 'Napoleón', price: 85, strike: 0.2, pincer: { from: 2, bonus: 0.3 }, waterloo: true,
    skill: 'Sol de Austerlitz', does: m => `+${pc(m.strike)} de fuerza al atacar, y +${pc(m.strike + m.pincer.bonus)} si atacas desde dos provincias o más.`, but: () => 'Si pierdes un asalto, es su Waterloo y se va.', hire: 'Pidió un mapa, un caballo blanco y un banquito.' },
  terminator: { name: 'Terminator', price: 90, back: 1, nopeace: 4,
    skill: 'Volveré', does: () => 'Todas las divisiones que pierdas en combate, al atacar o al defender, regresan a tu capital al turno siguiente.', but: m => `No puedes firmar la paz en los ${m.nopeace} primeros turnos.`, hire: 'Pidió ropa, botas y motocicleta. En ese orden.',
    act: e => [e.n === 1 ? 'Regresa 1 división' : `Regresan ${e.n} divisiones`, `Dijeron que volverían, y volvieron a ${P(e.prov)}. Con lentes oscuros.`] }
};
export const MERC_IDS = Object.keys(MERCS);
/* Nombre para una frase corta */
export const mercName = id => MERCS[id].short ?? MERCS[id].name;
