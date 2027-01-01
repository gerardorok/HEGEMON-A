/* Textos: convierte cada acontecimiento del motor en un titular. El humor va en la segunda línea; el dato, en la primera. */
import { B } from './balance.js';
import { COUNTRIES } from './paises.js';
import { PROVINCES } from './provincias.js';
import { PRODUCT } from './productos.js';
import { NATIONS } from './naciones.js';
import { TECHS } from './tecnologias.js';
import { SECRETS } from './secretos.js';
import { MERCS } from './mercenarios.js';

export const N = id => COUNTRIES[id]?.name ?? id;
const P = id => PROVINCES[id]?.name ?? id;
const pick = (e, list) => list[e.id % list.length];

const cn = v => String(v).replace('.', ','), many = l => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} y ${l.at(-1)}`);
export const TREATY = { alianza: 'alianza', pacto: 'pacto de no agresión', comercio: 'tratado comercial', paz: 'paz', prestamo: 'préstamo', credito: 'préstamo', secreto: 'acuerdo secreto', coalicion: 'coalición', ultimatum: 'ultimátum' };
export const AREA = {
  eco: { name: 'Economía', does: '+12 % de ingresos por nivel', joke: 'Menos discursos, más facturas.' },
  mil: { name: 'Ejército', does: '+7 % de combate, −5 % de mantenimiento', joke: 'Las botas nuevas también desfilan.' },
  tec: { name: 'Tecnología', does: '+5 % de ingresos y de combate, +6 % de producción', joke: 'Ahora el trámite se cae en línea.' },
  inf: { name: 'Infraestructura', does: '+12 % de capacidad, +1 de alcance, mejor defensa', joke: 'La autopista se inaugura por cuarta vez.' },
  dip: { name: 'Diplomacia', does: '+0,7 de influencia por turno, +1 tratado comercial a pleno rendimiento, más confianza', joke: 'Más embajadas, más canapés.' },
  int: { name: 'Inteligencia', does: '+1 en espionaje y +1 en contraespionaje', joke: 'El presupuesto es secreto. También para el ministro.' }
};

/* Modificadores: cada uno sabe contarse solo. pct = porcentaje · n = cantidad · good = signo que beneficia */
const pct = v => `${v > 0 ? '+' : '−'}${String(Math.round(Math.abs(v) * 1000) / 10).replace('.', ',')} %`, num = v => `${v > 0 ? '+' : '−'}${String(Math.round(Math.abs(v) * 10) / 10).replace('.', ',')}`;
const md = (text, good = 1, f = pct) => ({ text: v => `${f(v)} ${text}`, good });
export const MODS = {
  income: md('de ingresos propios'), incomePeace: md('de ingresos mientras estés en paz'), incomeWar: md('de ingresos si estás en guerra'), trade: md('en lo que dejan los tratados comerciales'),
  toll: { text: v => `cobras ${String(Math.round(v * 100) / 100).replace('.', ',')} de dinero por cada tratado comercial del continente`, good: 1 }, slots: md('tratado comercial por turno y a pleno rendimiento', 1, num), alliance: md('alianza por turno y sin que pese a las demás', 1, num),
  capacity: md('de capacidad industrial'), resources: md('de producción de recursos'), sell: md('en el precio al vender recursos'), stability: md('de estabilidad', 1, num), influence: md('de influencia por turno'),
  upkeep: md('de mantenimiento militar', -1), recruit: md('en el coste de reclutar', -1), hardware: md('en el coste de aviones y barcos', -1), invest: md('en el coste de invertir', -1), research: md('en el coste de investigar', -1), annex: md('en el coste de anexionar', -1),
  trust: md('en la rapidez para ganarte confianzas'), shame: md('de reputación perdida al faltar a tu palabra', -1), support: md('de apoyo entre aliados al defender'),
  attack: md('de fuerza al atacar'), defense: md('de fuerza al defender'), combat: md('de fuerza en todos los combates'), militia: md('de milicia local'), fort: md('de eficacia de las fortificaciones'), flank: md('por cada lado extra al atacar'),
  def_montana: md('al defender en la montaña'), def_selva: md('al defender en la selva'), coast: md('al defenderse de un desembarco'), landing: md('de eficacia al desembarcar'), range: md('de alcance al mover tropas', 1, num),
  air: md('de fuerza aérea'), navy: md('de fuerza naval'), bomb: md('de daño al bombardear'), spy: md('en espionaje', 1, num), counter: md('en contraespionaje', 1, num), opcost: md('en el coste de las operaciones', -1)
};
/* [{text, good}] · scale = lo que las hace crecer o menguar el sello nacional */
export const describe = (mods, scale = 1) => Object.entries(mods || {}).map(([k, v]) => ({ text: MODS[k].text(k === 'slots' || k === 'range' || k === 'spy' || k === 'counter' || k === 'alliance' ? Math.round(v * scale) || v : v * scale), good: v * MODS[k].good > 0 }));
export const ARM = { air: { name: 'Aviación', one: 'escuadrón', many: 'escuadrones' }, navy: { name: 'Flota', one: 'flota', many: 'flotas' } };
export const armText = (arm, n) => `${n} ${n === 1 ? ARM[arm].one : ARM[arm].many}`;

/* Habilidad nacional: condición y efecto con todas sus cifras */
export const NEED = { comercio: n => `${n} ${n === 1 ? 'tratado comercial' : 'tratados comerciales'}`, paz: () => 'estar en paz', guerra: () => 'estar en guerra', guerras: n => `${n} guerras ajenas en curso`, limpio: () => 'no ocupar territorio ajeno' };
export function powerText(c) {
  const p = NATIONS[c].power, n = p.now || {}, t = p.trust || {}, out = [], turns = p.turns === 1 ? 'este turno' : `durante ${p.turns} turnos`;
  if (n.income) out.push(`cobras de golpe ${Math.round(n.income * 100)} % de tus ingresos de un turno`); if (n.partner) out.push(`cobras ${String(n.partner).replace('.', ',')} de dinero por cada socio comercial`); if (n.wars) out.push(`cobras ${String(n.wars).replace('.', ',')} de dinero por cada guerra ajena, hasta seis`);
  if (n.res) out.push(`+${n.res} recursos`); if (n.influence) out.push(`+${n.influence} de influencia`);
  if (p.mods) out.push(`${describe(p.mods).map(x => x.text).join(', ')} ${turns}`);
  if (p.curse) out.push(`al país que elijas, ${describe(p.curse).map(x => x.text).join(' y ')} ${turns}`);
  if (p.calm) out.push('se borra el cansancio de guerra'); if (p.reveal) out.push(`ves los secretos de todos durante ${p.reveal} turnos`);
  for (const [k, who] of [['all', 'todos'], ['partners', 'tus socios comerciales'], ['neighbors', 'tus vecinos'], ['target', 'el país que elijas']]) if (t[k]) out.push(`${num(t[k])} de confianza con ${who}`);
  const s = out.join('; '); return s[0].toUpperCase() + s.slice(1) + '.';
}
export const BOND = ['Enemistad', 'Recelo', 'Trato cordial', 'Confianza', 'Hermandad'];
export const REQUEST = {
  guerra: { name: 'Que entre en la guerra', verb: 'que entres en guerra contra' }, tropas: { name: 'Tropas', verb: 'tropas' }, dinero: { name: 'Dinero', verb: 'dinero' }, recursos: { name: 'Recursos', verb: 'recursos' }
};
export const OP = {
  informe: { name: 'Informe secreto', does: 'Descubre su caja, su investigación, su objetivo secreto y lo que planea para este turno.', done: 'Ya sabes lo que esconde.' },
  discordia: { name: 'Sembrar discordia', does: 'Baja 20 la confianza entre ese país y su mejor socio.', done: 'Sus socios empiezan a mirarlo raro.' },
  sabotaje: { name: 'Sabotaje', does: 'Dos turnos con la mitad de capacidad industrial y −12 % de ingresos. Retrasa 2 turnos su investigación.', done: 'Se fue la luz en tres fábricas.' },
  robo: { name: 'Vaciar una cuenta', does: 'Le quita hasta el 30 % de la caja y te la trae.', done: 'El dinero llegó en una caja de zapatos.' },
  rebeldes: { name: 'Armar rebeldes', does: `Destruye hasta ${B.ops.rebeldes.kill} divisiones en la provincia ajena que peor guarda y la acerca a sublevarse.`, done: 'El cargamento decía «repuestos agrícolas».' }
};
/* Cumbre continental: qué se vota y qué pasa si sale */
const S = B.summit;
export const MOTION = {
  sancion: { name: t => `Sancionar a ${N(t)}`, does: `Durante ${S.sancion.turns} turnos tendría ${describe(S.sancion.mods).map(x => x.text).join(' y ')}. Además, pierde ${S.sancion.reputation} de reputación.` },
  tregua: { name: () => 'Tregua continental', does: `Nadie podría declarar guerras nuevas durante ${S.tregua.turns} turnos. Las que ya hay siguen.` },
  fondo: { name: () => 'Fondo común', does: `Los ${S.fondo.n} países con más ingresos pondrían el ${Math.round(S.fondo.share * 100)} % de su caja para los ${S.fondo.n} con menos. Quien paga gana ${S.fondo.reputation} de reputación.` },
  comercio: { name: () => 'Feria continental', does: `Todos los tratados comerciales rendirían ×${cn(S.comercio.factor)} durante ${S.comercio.turns} turnos.` }
};
/* Motivo para sancionar sin quedar mal */
export const WHY = { amenaza: 'Está demasiado cerca de ganar', reputacion: 'Tiene mala reputación', ocupacion: 'Ocupa tierra ajena', guerra: 'Está en guerra contigo o con un aliado tuyo' };
/* Lo que se exige en un ultimátum. you = te lo exigen a ti */
export const demand = (want, x, n, you = false) => ({ tributo: `${you ? 'le pagues' : 'le pague'} ${n ? `${cn(n)} de dinero` : 'un tributo'}`, paz: `${you ? 'firmes' : 'firme'} la paz con ${N(x)}`, ruptura: `${you ? 'rompas tu' : 'rompa su'} tratado con ${N(x)}` })[want];
/* Historia entre dos países, del punto de vista de quien la hizo */
export const PAST = {
  guerra: by => `${N(by)} declaró la guerra`, traicion: by => `${N(by)} traicionó un tratado`, ruptura: by => `${N(by)} rompió un tratado`, paz: by => (by ? `Paz a favor de ${N(by)}` : 'Paz blanca'), abandono: by => `${N(by)} no acudió en auxilio`,
  impago: by => `${N(by)} no pagó una deuda`, espias: by => `Atraparon espías de ${N(by)}`, plantado: by => `${N(by)} faltó a un acuerdo secreto`, ultimatum: by => `Ultimátum de ${N(by)}`, sancion: by => `Sanciones de ${N(by)}`, coalicion: by => `${N(by)} levantó una coalición`, cumplido: () => 'Cumplieron un acuerdo secreto'
};
export const STANCE = {
  crecer: { name: 'Crecer', does: () => 'Quiere dinero y fábricas, no problemas.' }, modernizar: { name: 'Modernizarse', does: () => 'Apuesta por la ciencia para no quedarse atrás.' },
  defender: { name: 'Defenderse', does: x => (x ? `Teme a ${N(x)} y guarnece la frontera.` : 'Guarnece la frontera.') }, conquistar: { name: 'Conquistar', does: x => (x ? `Mira a ${N(x)} con hambre.` : 'Busca a quién quitarle tierra.') },
  frenar: { name: 'Frenar al primero', does: x => (x ? `No quiere que gane ${N(x)}.` : 'No quiere que gane el que va primero.') }, rematar: { name: 'Ir por la victoria', does: () => 'Se ve cerca de la meta y protege lo ganado.' }
};
export const RESULT = { limpio: 'Saldrá bien y sin huellas', descubierto: 'Saldrá bien, pero sabrán que fuiste tú', fallido: 'Fracasará y te descubrirán' };

/* Negocios: o = oferta con sus cifras ya calculadas */
const cash = o => `Pones ${o.money} y cobras ${o.pay} en ${o.turns} turnos`;
export const DEAL = {
  mina: { name: o => `Concesión en ${P(o.prov)}`, does: o => `${cash(o)}, si sigue siendo tuya y nadie combate allí.`, joke: 'La maquinaria llega mañana. El permiso, algún día.' },
  turismo: { name: () => 'Temporada turística', does: o => `${cash(o)}, si para entonces estás en paz.`, joke: 'Playa, sombrilla y ningún misil a la vista.' },
  contrato: { name: o => `Contrato de exportación con ${N(o.with)}`, does: o => `Entregas ${o.res} recursos y cobras ${o.pay} en ${o.turns} turnos, si el tratado comercial sigue en pie.`, joke: 'Firmado en una servilleta, con testigos.' },
  obra: { name: o => `Obra binacional con ${N(o.with)}`, does: o => `${cash(o)}, si hay confianza entre los dos al inaugurarla. Tu socio cobra la mitad.`, joke: 'Un puente con dos primeras piedras.' },
  armas: { name: o => `Vender armas a ${N(o.with)}`, does: o => `Entregas ${o.res} recursos y cobras ${o.now} ahora. ${o.against ? `${N(o.against)} se enfada: −12 de confianza.` : ''}`, joke: 'Usadas, pero con cariño.' },
  contrabando: { name: () => 'Aduana distraída', does: o => `Cobras ${o.now} ahora y pierdes ${o.reputation} de reputación.`, joke: 'El inspector miraba un pájaro muy bonito.' },
  bonos: { name: () => 'Emitir deuda', does: o => `Cobras ${o.now} ahora y pagas ${-o.pay} en ${o.turns} turnos. Si no alcanza, −${o.reputation} de reputación.`, joke: 'Dinero de hoy, dolor de cabeza del próximo ministro.' },
  feria: { name: () => 'Cobrar favores en la feria', does: o => `Gastas ${o.influence} de influencia y cobras ${o.now} ahora.`, joke: 'Mucho canapé y algún cheque.' },
  cosecha: { name: () => 'Cosecha récord', does: o => `Pagas ${o.money} y recibes ${o.resNow} recursos ahora.`, joke: 'No caben en el silo. Ni en la foto.' },
  privatizar: { name: () => 'Privatizar el correo', does: o => `Cobras ${o.now} ahora y pierdes ${-o.stability} de estabilidad durante ${o.turns} turnos.`, joke: 'Las cartas llegarán igual de tarde, pero con logotipo.' }
};
export const secretText = x => (x ? SECRETS[x.id].does({ ...x, t: N(x.t), p: P(x.p) }) : '');
/* Obras de provincia. La explotación toma el nombre de lo que da la tierra */
export const WORK = {
  ext: { name: 'Explotación', of: p => PRODUCT[p].works, gives: 'recursos', does: 'Saca más recursos de la tierra' },
  fab: { name: 'Fábrica', of: () => 'Fábrica', gives: 'dinero', does: 'Convierte 1 recurso en dinero cada turno' },
  pol: { name: 'Polígono industrial', of: () => 'Polígono industrial', gives: 'industria', does: 'Más capacidad para construir, invertir y reclutar' }
};
export const TERRAIN = { llano: 'Llanura', desierto: 'Desierto', selva: 'Selva', montana: 'Montaña', urbano: 'Urbano' };
export const TAG = { capital: 'Capital', puerto: 'Puerto', industria: 'Centro industrial', mina: 'Zona minera', corredor: 'Corredor de transporte' };
export const STATUS = {
  nacional: { name: 'Territorio nacional', does: 'Rinde al 100 %.' },
  ocupado: { name: 'Territorio ocupado', does: 'Rinde el 35 %, cuesta dinero cada turno y exige guarnición.' },
  anexionado: { name: 'Territorio anexionado', does: 'Incorporado formalmente. Rinde el 80 %, sin coste de ocupación.' },
  disputado: { name: 'Territorio disputado', does: 'Hubo combate reciente: rinde la mitad.' }
};
export const HOW = { ocupada: 'Ocupada por', recuperada: 'Recuperada por', liberada: 'Liberada por', anexionada: 'Anexionada por', cedida: 'Cedida en la paz a', devuelta: 'Devuelta en la paz por', sublevada: 'Se sublevó y volvió a', rendida: 'Rendida ante' };
export const OBJECTIVE = {
  crecimiento: { name: 'Milagro económico', does: 'Multiplica tus ingresos iniciales', fmt: v => '×' + v.toFixed(2).replace('.', ',') },
  vanguardia: { name: 'Vanguardia tecnológica', does: 'Tu nivel de tecnología y tus avances frente a la media continental', fmt: v => (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(1).replace('.', ',') },
  expansion: { name: 'Expansión territorial', does: 'Valor de tierra extranjera frente a la tuya. Lo ocupado cuenta la mitad', fmt: v => Math.round(v * 100) + ' %' },
  llaves: { name: 'Llaves del continente', does: 'Controla llaves (rombos dorados) que no eran tuyas', fmt: v => String(v) },
  influencia: { name: 'Influencia regional', does: 'Tu influencia frente a la media continental', fmt: v => '×' + v.toFixed(2).replace('.', ',') },
  coalicion: { name: 'Gran coalición', does: 'Alianzas de 4 turnos o más con nivel de confianza alto', fmt: v => String(v) },
  secreto: { name: 'Objetivo secreto cumplido' },
  lider_ingresos: { name: 'Primera economía' }, lider_ejercito: { name: 'Primer ejército' }, lider_tecnologia: { name: 'Primera en tecnología' }, lider_influencia: { name: 'Primera en influencia' },
  perdidas: { name: 'Territorio nacional perdido' }, tierra: { name: 'Riqueza que controla' }
};
/* Cómo se le quita cada fuente de puntos a quien está por ganar */
export const STOP = {
  crecimiento: 'Ocúpale provincias ricas o corta tu comercio con él.', vanguardia: 'Investiga tú también: puntúa su ventaja sobre la media. Un sabotaje lo retrasa.',
  tierra: 'Quítale provincias, mejor las ricas.', expansion: 'Recupera o libera lo que conquistó.', llaves: 'Quítale una de las llaves del mapa.', influencia: 'Baja si pierde tratados o reputación.',
  coalicion: 'Siembra discordia entre él y sus aliados.', secreto: 'Eso ya no se lo quita nadie. Ve por lo demás.', lider_ingresos: 'Gana más que él, o hazle ganar menos.',
  lider_ejercito: 'Ten más fuerza por tierra, mar y aire, o destrúyele la suya.', lider_tecnologia: 'Iguálalo: con empate, nadie puntúa.', lider_influencia: 'Supera su influencia con tratados y diplomacia.'
};
export const ENDING = {
  hegemonia: 'Alcanzó la meta de hegemonía y la sostuvo.', dominacion: 'Controla tanta riqueza del continente que ya no queda nada que discutir.', tiempo: 'Iba por delante cuando se acabaron los turnos.',
  ultimo: 'No queda nadie más en pie.', derrota: 'Tu país se quedó sin territorio.', retiro: 'Siguió jugando y terminó cuando quiso, que es otra forma de mandar.'
};

/* Reglas de cada nivel, con sus números */
const few = n => ['ninguna', 'una', 'dos', 'tres', 'cuatro', 'cinco'][n] ?? n;
/* r = reglas de la partida: lo que no pinta nada en ella no se cuenta */
export function levelHelp(d, r = { victory: 'puntos', war: true }) {
  const race = r.victory !== 'conquista', more = race && d.margin ? r.victory === 'dominio' ? `tus rivales tienen que controlar un ${Math.round(d.margin * r.share / 4)} % más que tú para ganar` : `tus rivales necesitan ${d.margin} puntos más que tú para ganar` : '';
  const calm = r.war && d.calm ? `no te declaran la guerra en los ${d.calm} primeros turnos` : '', cap = r.war && d.foes ? `no la empiezan si ya tienes ${few(d.foes)}${d.foes > 1 ? ' abiertas' : ' abierta'}` : '', list = [more, calm, calm ? cap : cap.replace('no la empiezan', 'no te declaran la guerra')].filter(Boolean);
  const rush = `hasta ${few(d.rally.max).replace('una', 'uno')} más ${d.rally.max > 1 ? 'pueden' : 'puede'} atacarte si no se ${d.rally.max > 1 ? 'fían' : 'fía'} de ti`;
    const aid = d.boon ? `ingresas un ${Math.round(100 * d.boon.income)} % más${r.war ? ` y tus tropas defienden un ${Math.round(100 * d.boon.defense)} % mejor` : ''}. ` : '', says = list.length ? list.slice(0, -1).join(', ') + (list.length > 1 ? ' y ' : '') + list.at(-1) : aid ? '' : 'nadie te da ventaja';
  return `${aid}${says && (aid ? says[0].toUpperCase() + says.slice(1) : says) + '.'}${race ? ` Se inquietan cuando llevas el ${Math.round(d.wary * 100)} % de tu meta${r.war ? ` y, si estás a punto de ganar, ${rush}` : ''}.` : ''}`;
}
/* Condiciones de paz desde el punto de vista de quien lee */
export function peaceTerms(terms, me, other) {
  const by = terms?.by ? `Media ${N(terms.by)}. ` : ''; if (!terms?.winner) return `${by}Paz blanca: cada uno devuelve lo que ocupa.`;
  const mine = terms.winner === me, T = B.tribute, pay = `${Math.round(T.share * 100)} % de ${mine ? 'sus' : 'tus'} ingresos durante ${T.turns} turnos`, O = N(other);
  if (terms.mode === 'tributo') return mine ? `Devuelves lo que le ocupas a ${O} y te paga el ${pay}.` : `${O} te devuelve lo que te ocupa y tú le pagas el ${pay}.`;
  const more = terms.mode === 'todo' ? (mine ? ` Además, te paga el ${pay}.` : ` Además, le pagas el ${pay}.`) : '';
  return (mine ? `Te quedas las provincias que le ocupas a ${O}.` : `${O} se queda las provincias que te ocupa.`) + more;
}

/* Devuelve { title, body } */
export function headline(e, me) {
  const [a, b, c] = e.who ?? [];
  switch (e.kind) {
    case 'inicio': return { title: a ? `${N(a)} estrena gobierno` : 'América Latina estrena gobiernos', body: 'El gabinete promete soberanía, prosperidad y puntualidad. Se aceptan dos de tres.' };
    case 'guerra': return { title: `${N(a)} declara la guerra a ${N(b)}`, body: e.helping ? 'Acude en auxilio de su aliado.' : e.warned ? pick(e, ['El ultimátum iba en serio.', 'Avisó, esperó y cumplió. Lo de cumplir no lo vio venir nadie.']) : e.stop ? pick(e, ['Estaba por ganar la partida y alguien tenía que hacer algo.', 'Motivo oficial: principios. Motivo real: la tabla de posiciones.', 'No piensa aplaudir la victoria ajena desde la tribuna.']) : e.surprise ? pick(e, ['Ataque sorpresa: el embajador se enteró por la radio.', 'Atacó primero y mandó la carta después.', 'Las tropas cruzaron antes que el comunicado.']) : pick(e, ['Las cancillerías ensayan caras de sorpresa.', 'Se suspenden los asados binacionales.', 'Los mapas escolares piden paciencia.']) };
    case 'traicion': return { title: `Traición: ${N(a)} ataca a su socio ${N(b)}`, body: pick(e, [`La ${TREATY[e.treaty] ?? 'alianza'} duró lo que un discurso.`, 'La foto del abrazo ya se vende como antigüedad.', 'El continente toma nota, y con tinta.']) };
    case 'batalla': {
      const where = P(e.prov), lossA = e.sent - e.attackersLeft, lossD = e.held - e.defendersLeft, nums = `${e.star?.c === me ? `Decidió ${MERCS[e.star.id].short ?? MERCS[e.star.id].name}: sin su ayuda, el resultado era el contrario. ` : ''}Bajas: ${N(e.attacker)} ${lossA}, ${N(e.defender)} ${lossD}.`;
      const num = v => String(v).replace('.', ',');
      /* A quien pierde le importa el porqué */
      if (e.win && e.defender === me) return { title: `Perdiste ${where}`, body: `${N(e.attacker)} atacó con ${num(e.A)} y defendías con ${num(e.D)}: ${e.lack === 1 ? 'faltó 1 división' : `faltaron ${e.lack} divisiones`}. ${e.stand ? 'Nadie se replegó. ' : ''}${nums}` };
      if (!e.win) return { title: `${N(e.defender)} resiste en ${where}`, body: `${e.stand ? 'Había orden de no ceder un metro. ' : ''}${N(e.attacker)} se retira. ${nums}` };
      if (e.change === 'recuperada') return { title: `${N(e.attacker)} recupera ${where}`, body: `Campanas, cohetes y tres feriados. ${nums}` };
      if (e.change === 'liberada') return { title: `${N(e.attacker)} libera ${where}`, body: `Y la devuelve a su dueño, para asombro general. ${nums}` };
      return { title: `${N(e.attacker)} ocupa ${where}`, body: `${e.loot && (e.attacker === me || e.defender === me) ? `Botín: ${String(e.loot).replace('.', ',')} de dinero. ` : ''}${e.band && e.attacker === me ? `${e.band} divisiones de la zona se suman a Villa. ` : ''}${pick(e, ['Cambió la bandera; el precio del pan, no.', 'Los vecinos preguntan a quién se paga ahora la luz.', 'Primer decreto: aprender el himno nuevo.', 'La plaza central ya estrena estatua.'])} ${nums}` };
    }
    case 'choque': return { title: `Choque de frente entre ${N(a)} y ${N(b)}`, body: `Los dos avanzaban a la vez. ${N(b)} tuvo que replegarse en ${P(e.prov)}.` };
    case 'anexion': return { title: `${N(a)} anexiona ${P(e.prov)}`, body: `${N(b)} no lo reconoce, pero ya imprimieron los mapas.` };
    case 'sublevacion': return { title: `${P(e.prov)} se subleva`, body: `Expulsa a ${N(b)} y vuelve a ${N(a)}. Faltaba guarnición y sobraban cacerolas.` };
    case 'resistencia': return { title: `Resistencia en ${P(e.prov)}`, body: `Hacen falta ${e.need} divisiones o se sublevará el próximo turno.` };
    case 'rendicion': return { title: `${N(a)} se rinde ante ${N(b)}`, body: `${e.n ? `Entrega ${e.n === 1 ? 'la provincia que le quedaba' : `las ${e.n} provincias que le quedaban`}. ` : ''}La bandera la recogió el mismo que la izaba.` };
    case 'colapso': return { title: `${N(a)} colapsa`, body: 'Se queda sin territorio. El gobierno en el exilio busca un local con wifi.' };
    case 'renacer': return { title: `${N(a)} renace`, body: 'Vuelve al mapa con una provincia y muchísima memoria.' };
    case 'habilidad': { const p = NATIONS[a].power; return { title: b ? `${N(a)}: ${p.name}, y va por ${N(b)}` : `${N(a)}: ${p.name}`, body: `${p.joke}${a === me && e.money ? ` Entran ${String(e.money).replace('.', ',')} de dinero.` : ''}` }; }
    case 'contrato': return { title: a === me ? `Contratas a ${MERCS[e.merc].name}` : `${N(a)} contrata a ${MERCS[e.merc].name}`, body: `Peleará contra ${N(b)}. ${MERCS[e.merc].hire}` };
    case 'hazana': { const [title, body] = MERCS[e.merc].act(e); return { title, body }; }
    case 'despedida': return { title: `${MERCS[e.merc].name} se va`, body: { fin: `Terminó la guerra con ${N(b)}. Cobró, saludó y no dejó dirección.`, waterloo: 'Perdió un asalto y él mismo lo llamó Waterloo. No devuelve el dinero.', traicion: 'Le diste la espalda a un aliado. Dijo que a la familia no se le hace eso y se llevó el auto.' }[e.why] };
    case 'avance': return { title: `${N(a)} estrena ${TECHS[e.tech].name}`, body: TECHS[e.tech].joke };
    case 'bombardeo': return e.hit ? { title: `${N(a)} bombardea ${P(e.prov)}`, body: `${e.kill ? `Destruye ${e.kill} ${e.kill === 1 ? 'división' : 'divisiones'}. ` : ''}La provincia produce la mitad este turno.${e.lost ? ` Pierde ${armText('air', e.lost)}.` : ''}` } : { title: `${N(b)} rechaza un bombardeo en ${P(e.prov)}`, body: `Sus cazas llegaron primero.${e.lost ? ` ${N(a)} pierde ${armText('air', e.lost)}.` : ''}` };
    case 'bloqueo': return e.works ? { title: `${N(a)} bloquea los puertos de ${N(b)}`, body: 'Este turno no entra ni sale nada. Las gaviotas también protestan.' } : { title: `${N(b)} rompe el bloqueo de ${N(a)}`, body: `Su flota era mayor.${e.lost ? ` ${N(a)} pierde ${armText('navy', e.lost)}.` : ''}` };
    case 'bajas': return { title: `Pierdes ${armText(e.arm, e.n)}`, body: e.arm === 'air' ? 'Se encontraron con la aviación rival.' : 'Se encontraron con la flota rival.' };
    case 'operacion': return { title: `${OP[e.op].name} en ${N(b)}: sin huellas`, body: `${OP[e.op].done}${e.n ? ` Botín: ${String(e.n).replace('.', ',')}.` : ''}` };
    case 'misterio': return { title: e.op === 'rebeldes' ? `Aparecen rebeldes armados en ${P(e.prov)}` : e.op === 'robo' ? `Alguien te vació una cuenta` : e.op === 'sabotaje' ? 'Sabotaje en tus fábricas' : `Rumores entre ${N(a)} y ${N(e.friend)}`, body: `${e.op === 'rebeldes' ? 'Alguien los armó. ' : e.op === 'robo' ? `Faltan ${String(e.n).replace('.', ',')} de dinero. ` : e.op === 'sabotaje' ? 'Dos turnos a media máquina. ' : 'La confianza entre los dos cae. '}Nadie sabe quién fue. Más inteligencia ayudaría a saberlo.` };
    case 'escandalo': return e.result === 'fallido' ? { title: `${N(b)} atrapa a espías de ${N(a)}`, body: 'Llevaban gabardina, bigote postizo y credencial. La operación fracasa.' } : { title: `Escándalo: ${N(a)} detrás de ${{ informe: 'un robo de documentos', discordia: 'los rumores', sabotaje: 'un sabotaje', robo: 'un robo de fondos', rebeldes: 'los rebeldes armados' }[e.op]} en ${N(b)}`, body: 'Lo consiguió, pero dejó el pasaporte sobre la mesa.' };
    case 'negocio': return { title: `Firmas un negocio: ${DEAL[e.deal].name({ prov: e.prov, with: b })}`, body: DEAL[e.deal].joke };
    case 'cobro': { const name = DEAL[e.deal].name({ prov: e.prov, with: b }); return e.deal === 'bonos' ? (e.ok ? { title: `Pagas ${e.n} de deuda`, body: 'Los acreedores mandan bombones.' } : { title: 'No alcanzó para pagar la deuda', body: 'Se llevaron lo que había en la caja y tu reputación cae.' }) : e.ok ? { title: `Cobras ${e.n}: ${name}`, body: 'Salió bien, y hasta con factura.' } : { title: `Negocio fallido: ${name}`, body: 'No se cumplió la condición y lo invertido se perdió.' }; }
    case 'favor': return { title: a === me ? `Ayudas a ${N(b)} con ${REQUEST[e.what].verb}` : `${N(a)} ayuda a ${N(b)} con ${REQUEST[e.what].verb}`, body: e.what === 'tropas' ? `${e.n} ${e.n === 1 ? 'división llega' : 'divisiones llegan'} a ${P(e.prov)}. ${N(b)} queda en deuda.` : `${String(e.n).replace('.', ',')} de ${e.what}. ${N(b)} queda en deuda.` };
    case 'promesa': return { title: a === me ? `Prometiste entrar en la guerra contra ${N(c)}` : `${N(a)} promete entrar en la guerra contra ${N(c)}`, body: a === me ? `Tienes hasta el turno ${e.until}. Si no cumples, la alianza con ${N(b)} se rompe y pierdes reputación.` : `Se lo pidió ${N(b)}, su aliado. Tiene hasta el turno ${e.until} para cumplir.` };
    case 'negativa': return { title: a === me ? `Le dices que no a ${N(b)}` : `${N(a)} no te ayuda`, body: `${e.debt ? 'Era un favor pendiente: la confianza cae. ' : ''}${e.reason ? `Lo que más pesó: ${e.reason.toLowerCase()}.` : 'Prometen pensarlo en otra vida.'}` };
    case 'secreto': return { title: a === me ? `Objetivo secreto cumplido: ${SECRETS[e.secret.id].name}` : `${N(a)} cumple su objetivo secreto`, body: `${secretText(e.secret)}. Suma ${B.secret} puntos para siempre.` };
    case 'meta_baja': return { title: 'El continente se impacienta', body: `Desde ahora la meta baja ${B.fall.step} punto cada turno. Alguien va a ganar, y pronto.` };
    case 'paz': return { title: `${N(a)} y ${N(b)} firman la paz`, body: e.mode === 'tributo' || e.mode === 'todo' ? `${N(e.winner === a ? b : a)} pagará reparaciones durante ${B.tribute.turns} turnos${e.moved?.length ? ` y ${N(e.winner)} se queda con ${e.moved.map(P).join(', ')}` : ''}.` : e.winner && e.moved?.length ? `${N(e.winner)} se queda con ${e.moved.map(P).join(', ')}.` : 'Cada uno vuelve a sus fronteras. Hay tregua por cinco turnos.' };
    case 'tratado': return { title: `${N(a)} y ${N(b)}: ${TREATY[e.treaty]}`, body: e.treaty === 'alianza' ? 'Si atacan a uno, el otro debe acudir si puede llegar. La confianza crecerá cada turno que cumplan.' : e.treaty === 'comercio' ? 'Los dos ganan dinero cada turno. La aduana no opina.' : 'Prometen no atacarse. Hay testigos.' };
    case 'ruptura': return { title: `${N(a)} rompe su ${TREATY[e.treaty]} con ${N(b)}`, body: pick(e, ['«No eres tú, es mi política exterior».', 'Devolvieron hasta los imanes de la nevera.']) };
    case 'abandono': return { title: `${N(a)} deja solo a ${N(b)}`, body: `No acudió contra ${N(c)}. La alianza queda rota.` };
    case 'auxilio': return { title: `${N(a)} acude en auxilio de ${N(b)}`, body: `Entra en guerra contra ${N(c)}. Hay palabras que sí se cumplen.` };
    case 'llamada': return { title: `${N(e.by)} te pide auxilio`, body: `${N(e.against)} le declaró la guerra a tu aliado y tú puedes llegar hasta allí. Si no acudes antes del turno ${e.until}, perderás la alianza y reputación.` };
    case 'oferta': return REQUEST[e.treaty] ? { title: `${N(a)} te pide ${REQUEST[e.treaty].verb}${e.treaty === 'guerra' ? ' ' + N(e.terms.against) : ''}`, body: e.treaty === 'guerra' ? 'Si aceptas y luego no vas, se rompe la alianza.' : pick(e, ['Dice que te lo devolverá. Quedará en deuda contigo.', 'Lo pide con educación y una caja de alfajores. Te deberá un favor.']) }
      : e.treaty === 'prestamo' ? { title: `${N(a)} te pide un préstamo`, body: 'Lo devuelve con intereses, si le alcanza.' }
      : e.treaty === 'credito' ? { title: `${N(a)} te ofrece un préstamo`, body: 'Dinero hoy, intereses mañana.' }
      : e.treaty === 'coalicion' ? { title: `${N(a)} te invita a una coalición`, body: 'Sanciones juntos, defensa mutua y nombre de restaurante.' }
      : e.treaty === 'secreto' ? { title: `${N(a)} te propone un acuerdo secreto`, body: `Atacar juntos a ${N(e.terms.against)}. Nadie más lo sabe.` }
      : e.treaty === 'ultimatum' ? { title: `Ultimátum de ${N(a)}`, body: `Exige que ${demand(e.terms.want, e.terms.against, e.n, true)}. Si te niegas o no contestas, puede atacarte.` }
      : e.treaty === 'paz' ? { title: e.terms.by ? `${N(e.terms.by)} propone la paz entre ${N(a)} y tú` : `${N(a)} propone la paz`, body: peaceTerms(e.terms, me, a) }
      : { title: `${N(a)} te propone ${e.treaty === 'alianza' ? 'una alianza' : e.treaty === 'pacto' ? 'un pacto de no agresión' : 'un tratado comercial'}`, body: pick(e, ['Manda flores, café y un borrador de doce páginas.', 'La oferta viene con foto y apretón de manos.', 'Su canciller asegura que esta vez va en serio.']) };
    case 'rechazo': return { title: a === me ? `Rechazaste la oferta de ${N(b)}` : e.treaty === 'coalicion' ? `${N(a)} no se suma a tu coalición` : `${N(a)} rechaza tu oferta de ${TREATY[e.treaty]}`, body: e.reason ? `Lo que más pesó: ${e.reason.toLowerCase()}.` : 'Agradecen el interés y piden no insistir.' };
    case 'ayuda': return { title: `${N(a)} envía ayuda a ${N(b)}`, body: e.what === 'tropas' ? `${e.n} ${e.n === 1 ? 'división llega' : 'divisiones llegan'} a ${P(e.prov)} con bandera prestada.` : `${cn(e.n)} de ${e.what || 'dinero'} y un cargamento de buena voluntad.` };
    case 'sancion': return { title: `${N(a)} sanciona a ${N(b)}`, body: e.why ? `${{ amenaza: 'Va demasiado cerca de ganar', reputacion: 'Su reputación no ayuda', ocupacion: 'Ocupa tierra ajena', guerra: 'Hay una guerra de por medio' }[e.why]}. Se acabó el comercio entre los dos.` : 'Sin motivo claro: el continente lo anota como capricho.' };
    case 'levanta': return { title: `${N(a)} levanta sus sanciones a ${N(b)}`, body: 'Los exportadores brindan; los contrabandistas, no.' };
    case 'coalicion': return { title: `Nace «${e.name}» contra ${N(b)}`, body: `La forman ${many(e.members.map(N))}. El nombre se votó con hambre.` };
    case 'adhesion': return { title: `${N(a)} se suma a «${e.name}»`, body: `Ya son uno más contra ${N(b)}.` };
    case 'sale': return { title: `${N(a)} abandona «${e.name}»`, body: 'Alega diferencias irreconciliables con el menú.' };
    case 'disuelta': return { title: `Se disuelve «${e.name}»`, body: { cae: `${N(a)} ya no es problema de nadie.`, calma: `${N(a)} dejó de dar miedo.`, solos: 'Una coalición de uno es solo un país enojado.' }[e.why] };
    case 'ultimatum': {
      const what = demand(e.want, c, e.n); if (e.ok) return { title: `${N(b)} cede ante ${N(a)}`, body: { tributo: `Paga ${cn(e.n)} de dinero para evitar la guerra.`, paz: `Firma la paz con ${N(c)}, como le exigían.`, ruptura: `Rompe su tratado con ${N(c)}, como le exigían.` }[e.want] };
      return { title: `${N(b)} desafía el ultimátum de ${N(a)}`, body: `Le exigía que ${what}. ${N(a)} tiene hasta el turno ${e.until} para atacar o quedar como fanfarrón.` };
    }
    case 'farol': return { title: `${N(a)} no cumple su amenaza`, body: `${N(b)} sigue donde estaba. ${N(a)} pierde reputación, influencia y la próxima discusión.` };
    case 'prestamo': return { title: `${N(a)} le presta ${cn(e.n)} a ${N(b)}`, body: `Devolverá ${cn(e.pay)} en el turno ${e.until}. Hay apretón de manos y letra pequeña.` };
    case 'vence': return e.ok ? { title: `${N(a)} le paga ${cn(e.due)} a ${N(b)}`, body: 'Deuda saldada. El notario lloró un poco.' } : { title: `${N(a)} no paga su deuda con ${N(b)}`, body: `Debía ${cn(e.due)} y entregó ${cn(e.n)}. Su reputación cae y la confianza también.` };
    case 'complot': return { title: a === me || b === me ? `Acuerdo secreto con ${N(a === me ? b : a)}` : `Acuerdo secreto entre ${N(a)} y ${N(b)}`, body: `Atacar juntos a ${N(c)} antes de que acabe el turno ${e.until}. Este papel se come después de leerlo.` };
    case 'cumplido': return { title: `Acuerdo cumplido contra ${N(c)}`, body: `${N(a)} y ${N(b)} entraron juntos en la guerra. La confianza sube mucho.` };
    case 'enfriado': return { title: `El acuerdo contra ${N(c)} se enfría`, body: 'Nadie atacó a tiempo. Nadie se lo reprocha a nadie.' };
    case 'plantado': return { title: a === me ? `Dejaste plantado a ${N(b)}` : `${N(a)} dejó plantado a ${N(b)}`, body: `Solo uno de los dos atacó a ${N(c)}. La confianza se hunde.` };
    case 'filtracion': return { title: `Se filtra un pacto contra ${N(a)}`, body: `${N(b)} y ${N(c)} planeaban atacar juntos. Lo planeaban por escrito.` };
    case 'mediacion': return { title: `${N(a)} logra la paz entre ${N(b)} y ${N(c)}`, body: 'Gana influencia, reputación y una foto entre dos señores que no se miran.' };
    case 'convocatoria': return { title: `Cumbre continental: ${MOTION[e.motion].name(e.target)}`, body: `${MOTION[e.motion].does} Se vota este turno.` };
    case 'cumbre': return { title: `La cumbre ${e.ok ? 'aprueba' : 'rechaza'}: ${MOTION[e.motion].name(a).replace(/^./, x => x.toLowerCase())}`, body: `${e.yes} a favor y ${e.no} en contra. ${!e.ok ? 'Hubo más canapés que acuerdos.' : e.motion === 'fondo' ? `Se reparten ${cn(e.n)} de dinero entre ${many(e.poor.map(N))}.` : e.motion === 'tregua' ? `Nadie empieza una guerra hasta el turno ${e.until}.` : MOTION[e.motion].does}` };
    case 'desercion': return { title: `Desertan ${e.n} divisiones de ${N(a)}`, body: 'No había con qué pagarles. El patriotismo tampoco acepta vales.' };
    case 'inversion': return { title: `${AREA[e.area].name} sube al nivel ${e.level}`, body: AREA[e.area].joke };
    case 'aspirante': return { title: `${a === me ? 'Llegaste' : `${N(a)} llega`} a la meta con ${e.land ? `el ${e.ph} % del continente` : `${e.ph} puntos`}`, body: (n => (a === me ? `Si aguantas ${n}, ganas la partida. El continente acaba de aprenderse tu nombre.` : `Si aguanta ${n}, gana la partida. Las embajadas no duermen.`))((e.hold ?? B.hold) === 1 ? 'un turno más' : `${e.hold ?? B.hold} turnos`) };
    case 'aspirante_cae': return { title: a === me ? 'Bajaste de la meta' : `${N(a)} baja de la meta`, body: a === me ? 'La cuenta vuelve a empezar cuando la alcances otra vez.' : 'Su cuenta atrás se detiene. El continente respira y vuelve a conspirar.' };
    case 'sigue': return a === me ? { title: `${N(a)} ganó y no piensa irse`, body: 'Ya no hay meta de puntos. El resto del continente cancela el brindis y revisa sus fronteras.' } : { title: `${N(a)} ganó, pero nadie se va a su casa`, body: 'Ya no hay meta de puntos. El trofeo está entregado; el continente, no.' };
    case 'final': return { title: e.who.length > 1 ? `${e.who.slice(0, -1).map(N).join(', ')} y ${N(e.who.at(-1))} ganan la partida juntos` : `${N(a)} gana la partida`, body: ENDING[e.how] };
    default: return { title: e.kind, body: '' };
  }
}
/* Consejos del primer gobierno: aparecen como avisos en los primeros turnos */
export const TIPS = [
  { title: 'Tu primer turno', body: 'Construye algo en Producción e invierte en Desarrollo. No alcanza para todo: ahí empieza la estrategia.', go: 'produccion' },
  { title: 'Nadie gobierna solo', body: 'En Cancillería ves qué países aceptarían un trato hoy. Cada turno que lo cumplan sube la confianza, y con ella lo que rinde.', go: 'cancilleria' },
  { title: 'Tres negocios nuevos cada turno', body: 'Están en Hacienda. Casi todos cobran más tarde y con una condición: el turismo, por ejemplo, exige paz.', go: 'hacienda' },
  { title: 'Tu país no es como los demás', body: 'Toca tu bandera: ahí están tu ventaja, tu desventaja, tu habilidad y tu objetivo secreto.', go: 'nacion' },
  { title: '¿Guerra? Primero la cuenta', body: 'Toca una provincia extranjera junto a tu frontera. Verás tu porcentaje de éxito y si podrías conservarla el turno siguiente.', go: 'defensa' },
  { title: 'Elige dos o tres objetivos', body: 'Nadie llega a la meta haciendo de todo. Toca la carrera de banderas para ver qué puntúa y cuánto te falta.', go: 'hegemonia', k: 'puntos' }
];
