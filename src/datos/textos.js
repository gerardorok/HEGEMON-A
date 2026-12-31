/* Textos: convierte cada acontecimiento del motor en un titular. El humor va en la segunda línea; el dato, en la primera. */
import { B } from './balance.js';
import { COUNTRIES } from './paises.js';
import { PROVINCES } from './provincias.js';
import { PRODUCT } from './productos.js';
import { NATIONS } from './naciones.js';
import { TECHS } from './tecnologias.js';
import { SECRETS } from './secretos.js';

export const N = id => COUNTRIES[id]?.name ?? id;
const P = id => PROVINCES[id]?.name ?? id;
const pick = (e, list) => list[e.id % list.length];

export const TREATY = { alianza: 'alianza', pacto: 'pacto de no agresión', comercio: 'tratado comercial', paz: 'paz' };
export const AREA = {
  eco: { name: 'Economía', does: '+12 % de ingresos por nivel', joke: 'Menos discursos, más facturas.' },
  mil: { name: 'Ejército', does: '+7 % de combate, −5 % de mantenimiento', joke: 'Las botas nuevas también desfilan.' },
  tec: { name: 'Tecnología', does: '+5 % de ingresos y de combate, +6 % de producción', joke: 'Ahora el trámite se cae en línea.' },
  inf: { name: 'Infraestructura', does: '+12 % de capacidad, +1 de alcance, mejor defensa', joke: 'La autopista se inaugura por cuarta vez.' },
  dip: { name: 'Diplomacia', does: '+0,7 de influencia por turno, +1 tratado comercial, más confianza', joke: 'Más embajadas, más canapés.' },
  int: { name: 'Inteligencia', does: '+1 en espionaje y +1 en contraespionaje', joke: 'El presupuesto es secreto. También para el ministro.' }
};

/* Modificadores: cada uno sabe contarse solo. pct = porcentaje · n = cantidad · good = signo que beneficia */
const pct = v => `${v > 0 ? '+' : '−'}${String(Math.round(Math.abs(v) * 1000) / 10).replace('.', ',')} %`, num = v => `${v > 0 ? '+' : '−'}${String(Math.round(Math.abs(v) * 10) / 10).replace('.', ',')}`;
const md = (text, good = 1, f = pct) => ({ text: v => `${f(v)} ${text}`, good });
export const MODS = {
  income: md('de ingresos propios'), incomePeace: md('de ingresos mientras estés en paz'), incomeWar: md('de ingresos si estás en guerra'), trade: md('en lo que dejan los tratados comerciales'),
  toll: { text: v => `cobras ${String(Math.round(v * 100) / 100).replace('.', ',')} de dinero por cada tratado comercial del continente`, good: 1 }, slots: md('tratados comerciales', 1, num), alliance: md('alianza a la vez', 1, num),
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
  robo: { name: 'Vaciar una cuenta', does: 'Le quita hasta el 30 % de la caja y te la trae.', done: 'El dinero llegó en una caja de zapatos.' }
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
  perdidas: { name: 'Territorio nacional perdido' }
};
/* Cómo se le quita cada fuente de puntos a quien está por ganar */
export const STOP = {
  crecimiento: 'Ocúpale provincias ricas o corta tu comercio con él.', vanguardia: 'Investiga tú también: puntúa su ventaja sobre la media. Un sabotaje lo retrasa.',
  expansion: 'Recupera o libera lo que conquistó.', llaves: 'Quítale una de las llaves del mapa.', influencia: 'Baja si pierde tratados o reputación.',
  coalicion: 'Siembra discordia entre él y sus aliados.', secreto: 'Eso ya no se lo quita nadie. Ve por lo demás.', lider_ingresos: 'Gana más que él, o hazle ganar menos.',
  lider_ejercito: 'Ten más fuerza por tierra, mar y aire, o destrúyele la suya.', lider_tecnologia: 'Iguálalo: con empate, nadie puntúa.', lider_influencia: 'Supera su influencia con tratados y diplomacia.'
};
export const ENDING = {
  hegemonia: 'Alcanzó la meta de hegemonía y la sostuvo.', dominacion: 'Controla el 40 % de la riqueza del continente.',
  ultimo: 'No queda nadie más en pie.', derrota: 'Tu país se quedó sin territorio.', retiro: 'Ganó, siguió jugando y terminó cuando quiso, que es otra forma de mandar.'
};

/* Condiciones de paz desde el punto de vista de quien lee */
export function peaceTerms(terms, me, other) {
  if (!terms?.winner) return 'Paz blanca: cada uno devuelve lo que ocupa.';
  return terms.winner === me ? `Te quedas las provincias que le ocupas a ${N(other)}.` : `${N(other)} se queda las provincias que te ocupa.`;
}

/* Devuelve { title, body } */
export function headline(e, me) {
  const [a, b, c] = e.who ?? [];
  switch (e.kind) {
    case 'inicio': return { title: a ? `${N(a)} estrena gobierno` : 'América Latina estrena gobiernos', body: 'El gabinete promete soberanía, prosperidad y puntualidad. Se aceptan dos de tres.' };
    case 'guerra': return { title: `${N(a)} declara la guerra a ${N(b)}`, body: e.helping ? 'Acude en auxilio de su aliado.' : e.stop ? pick(e, ['Estaba por ganar la partida y alguien tenía que hacer algo.', 'Motivo oficial: principios. Motivo real: la tabla de posiciones.', 'No piensa aplaudir la victoria ajena desde la tribuna.']) : e.surprise ? pick(e, ['Ataque sorpresa: el embajador se enteró por la radio.', 'Atacó primero y mandó la carta después.', 'Las tropas cruzaron antes que el comunicado.']) : pick(e, ['Las cancillerías ensayan caras de sorpresa.', 'Se suspenden los asados binacionales.', 'Los mapas escolares piden paciencia.']) };
    case 'traicion': return { title: `Traición: ${N(a)} ataca a su socio ${N(b)}`, body: pick(e, [`La ${TREATY[e.treaty] ?? 'alianza'} duró lo que un discurso.`, 'La foto del abrazo ya se vende como antigüedad.', 'El continente toma nota, y con tinta.']) };
    case 'batalla': {
      const where = P(e.prov), lossA = e.sent - e.attackersLeft, lossD = e.held - e.defendersLeft, nums = `Bajas: ${N(e.attacker)} ${lossA}, ${N(e.defender)} ${lossD}.`;
      const num = v => String(v).replace('.', ',');
      /* A quien pierde le importa el porqué */
      if (e.win && e.defender === me) return { title: `Perdiste ${where}`, body: `${N(e.attacker)} atacó con ${num(e.A)} y defendías con ${num(e.D)}: ${e.lack === 1 ? 'faltó 1 división' : `faltaron ${e.lack} divisiones`}. ${e.stand ? 'Nadie se replegó. ' : ''}${nums}` };
      if (!e.win) return { title: `${N(e.defender)} resiste en ${where}`, body: `${e.stand ? 'Había orden de no ceder un metro. ' : ''}${N(e.attacker)} se retira. ${nums}` };
      if (e.change === 'recuperada') return { title: `${N(e.attacker)} recupera ${where}`, body: `Campanas, cohetes y tres feriados. ${nums}` };
      if (e.change === 'liberada') return { title: `${N(e.attacker)} libera ${where}`, body: `Y la devuelve a su dueño, para asombro general. ${nums}` };
      return { title: `${N(e.attacker)} ocupa ${where}`, body: `${e.loot && (e.attacker === me || e.defender === me) ? `Botín: ${String(e.loot).replace('.', ',')} de dinero. ` : ''}${pick(e, ['Cambió la bandera; el precio del pan, no.', 'Los vecinos preguntan a quién se paga ahora la luz.', 'Primer decreto: aprender el himno nuevo.', 'La plaza central ya estrena estatua.'])} ${nums}` };
    }
    case 'choque': return { title: `Choque de frente entre ${N(a)} y ${N(b)}`, body: `Los dos avanzaban a la vez. ${N(b)} tuvo que replegarse en ${P(e.prov)}.` };
    case 'anexion': return { title: `${N(a)} anexiona ${P(e.prov)}`, body: `${N(b)} no lo reconoce, pero ya imprimieron los mapas.` };
    case 'sublevacion': return { title: `${P(e.prov)} se subleva`, body: `Expulsa a ${N(b)} y vuelve a ${N(a)}. Faltaba guarnición y sobraban cacerolas.` };
    case 'resistencia': return { title: `Resistencia en ${P(e.prov)}`, body: `Hacen falta ${e.need} divisiones o se sublevará el próximo turno.` };
    case 'rendicion': return { title: `${N(a)} se rinde ante ${N(b)}`, body: `${e.n ? `Entrega ${e.n === 1 ? 'la provincia que le quedaba' : `las ${e.n} provincias que le quedaban`}. ` : ''}La bandera la recogió el mismo que la izaba.` };
    case 'colapso': return { title: `${N(a)} colapsa`, body: 'Se queda sin territorio. El gobierno en el exilio busca un local con wifi.' };
    case 'renacer': return { title: `${N(a)} renace`, body: 'Vuelve al mapa con una provincia y muchísima memoria.' };
    case 'habilidad': { const p = NATIONS[a].power; return { title: b ? `${N(a)}: ${p.name}, y va por ${N(b)}` : `${N(a)}: ${p.name}`, body: `${p.joke}${a === me && e.money ? ` Entran ${String(e.money).replace('.', ',')} de dinero.` : ''}` }; }
    case 'avance': return { title: `${N(a)} estrena ${TECHS[e.tech].name}`, body: TECHS[e.tech].joke };
    case 'bombardeo': return e.hit ? { title: `${N(a)} bombardea ${P(e.prov)}`, body: `${e.kill ? `Destruye ${e.kill} ${e.kill === 1 ? 'división' : 'divisiones'}. ` : ''}La provincia produce la mitad este turno.${e.lost ? ` Pierde ${armText('air', e.lost)}.` : ''}` } : { title: `${N(b)} rechaza un bombardeo en ${P(e.prov)}`, body: `Sus cazas llegaron primero.${e.lost ? ` ${N(a)} pierde ${armText('air', e.lost)}.` : ''}` };
    case 'bloqueo': return e.works ? { title: `${N(a)} bloquea los puertos de ${N(b)}`, body: 'Este turno no entra ni sale nada. Las gaviotas también protestan.' } : { title: `${N(b)} rompe el bloqueo de ${N(a)}`, body: `Su flota era mayor.${e.lost ? ` ${N(a)} pierde ${armText('navy', e.lost)}.` : ''}` };
    case 'bajas': return { title: `Pierdes ${armText(e.arm, e.n)}`, body: e.arm === 'air' ? 'Se encontraron con la aviación rival.' : 'Se encontraron con la flota rival.' };
    case 'operacion': return { title: `${OP[e.op].name} en ${N(b)}: sin huellas`, body: `${OP[e.op].done}${e.n ? ` Botín: ${String(e.n).replace('.', ',')}.` : ''}` };
    case 'misterio': return { title: e.op === 'robo' ? `Alguien te vació una cuenta` : e.op === 'sabotaje' ? 'Sabotaje en tus fábricas' : `Rumores entre ${N(a)} y ${N(e.friend)}`, body: `${e.op === 'robo' ? `Faltan ${String(e.n).replace('.', ',')} de dinero. ` : e.op === 'sabotaje' ? 'Dos turnos a media máquina. ' : 'Vuestra confianza cae. '}Nadie sabe quién fue. Más inteligencia ayudaría a saberlo.` };
    case 'escandalo': return e.result === 'fallido' ? { title: `${N(b)} atrapa a espías de ${N(a)}`, body: 'Llevaban gabardina, bigote postizo y credencial. La operación fracasa.' } : { title: `Escándalo: ${N(a)} detrás de ${{ informe: 'un robo de documentos', discordia: 'los rumores', sabotaje: 'un sabotaje', robo: 'un robo de fondos' }[e.op]} en ${N(b)}`, body: 'Lo consiguió, pero dejó el pasaporte sobre la mesa.' };
    case 'negocio': return { title: `Firmas un negocio: ${DEAL[e.deal].name({ prov: e.prov, with: b })}`, body: DEAL[e.deal].joke };
    case 'cobro': { const name = DEAL[e.deal].name({ prov: e.prov, with: b }); return e.deal === 'bonos' ? (e.ok ? { title: `Pagas ${e.n} de deuda`, body: 'Los acreedores mandan bombones.' } : { title: 'No alcanzó para pagar la deuda', body: 'Se llevaron lo que había en la caja y tu reputación cae.' }) : e.ok ? { title: `Cobras ${e.n}: ${name}`, body: 'Salió bien, y hasta con factura.' } : { title: `Negocio fallido: ${name}`, body: 'No se cumplió la condición y lo invertido se perdió.' }; }
    case 'favor': return { title: a === me ? `Ayudas a ${N(b)} con ${REQUEST[e.what].verb}` : `${N(a)} ayuda a ${N(b)} con ${REQUEST[e.what].verb}`, body: e.what === 'tropas' ? `${e.n} ${e.n === 1 ? 'división llega' : 'divisiones llegan'} a ${P(e.prov)}. ${N(b)} queda en deuda.` : `${String(e.n).replace('.', ',')} de ${e.what}. ${N(b)} queda en deuda.` };
    case 'promesa': return { title: a === me ? `Prometiste entrar en la guerra contra ${N(c)}` : `${N(a)} promete entrar en la guerra contra ${N(c)}`, body: a === me ? `Tienes hasta el turno ${e.until}. Si no cumples, la alianza con ${N(b)} se rompe y pierdes reputación.` : `Se lo pidió ${N(b)}, su aliado. Tiene hasta el turno ${e.until} para cumplir.` };
    case 'negativa': return { title: a === me ? `Le dices que no a ${N(b)}` : `${N(a)} no te ayuda`, body: `${e.debt ? 'Era un favor pendiente: la confianza cae. ' : ''}${e.reason ? `Lo que más pesó: ${e.reason.toLowerCase()}.` : 'Prometen pensarlo en otra vida.'}` };
    case 'secreto': return { title: a === me ? `Objetivo secreto cumplido: ${SECRETS[e.secret.id].name}` : `${N(a)} cumple su objetivo secreto`, body: `${secretText(e.secret)}. Suma ${B.secret} puntos para siempre.` };
    case 'meta_baja': return { title: 'El continente se impacienta', body: `Desde ahora la meta baja ${B.fall.step} punto cada turno. Alguien va a ganar, y pronto.` };
    case 'paz': return { title: `${N(a)} y ${N(b)} firman la paz`, body: e.winner && e.moved?.length ? `${N(e.winner)} se queda con ${e.moved.map(P).join(', ')}.` : 'Cada uno vuelve a sus fronteras. Hay tregua por cinco turnos.' };
    case 'tratado': return { title: `${N(a)} y ${N(b)}: ${TREATY[e.treaty]}`, body: e.treaty === 'alianza' ? 'Si atacan a uno, el otro debe acudir si puede llegar. La confianza crecerá cada turno que cumplan.' : e.treaty === 'comercio' ? 'Los dos ganan dinero cada turno. La aduana no opina.' : 'Prometen no atacarse. Hay testigos.' };
    case 'ruptura': return { title: `${N(a)} rompe su ${TREATY[e.treaty]} con ${N(b)}`, body: pick(e, ['«No eres tú, es mi política exterior».', 'Devolvieron hasta los imanes de la nevera.']) };
    case 'abandono': return { title: `${N(a)} deja solo a ${N(b)}`, body: `No acudió contra ${N(c)}. La alianza queda rota.` };
    case 'auxilio': return { title: `${N(a)} acude en auxilio de ${N(b)}`, body: `Entra en guerra contra ${N(c)}. Hay palabras que sí se cumplen.` };
    case 'llamada': return { title: `${N(e.by)} te pide auxilio`, body: `${N(e.against)} le declaró la guerra a tu aliado y tú puedes llegar hasta allí. Si no acudes antes del turno ${e.until}, perderás la alianza y reputación.` };
    case 'oferta': return REQUEST[e.treaty] ? { title: `${N(a)} te pide ${REQUEST[e.treaty].verb}${e.treaty === 'guerra' ? ' ' + N(e.terms.against) : ''}`, body: e.treaty === 'guerra' ? 'Si aceptas y luego no vas, se rompe la alianza.' : pick(e, ['Dice que te lo devolverá. Quedará en deuda contigo.', 'Lo pide con educación y una caja de alfajores. Te deberá un favor.']) }
      : e.treaty === 'paz' ? { title: `${N(a)} propone la paz`, body: peaceTerms(e.terms, me, a) }
      : { title: `${N(a)} te propone ${e.treaty === 'alianza' ? 'una alianza' : e.treaty === 'pacto' ? 'un pacto de no agresión' : 'un tratado comercial'}`, body: pick(e, ['Manda flores, café y un borrador de doce páginas.', 'La oferta viene con foto y apretón de manos.', 'Su canciller asegura que esta vez va en serio.']) };
    case 'rechazo': return { title: a === me ? `Rechazaste la oferta de ${N(b)}` : `${N(a)} rechaza tu oferta de ${TREATY[e.treaty]}`, body: e.reason ? `Lo que más pesó: ${e.reason.toLowerCase()}.` : 'Agradecen el interés y piden no insistir.' };
    case 'ayuda': return { title: `${N(a)} envía ayuda a ${N(b)}`, body: `${e.n} de dinero y un cargamento de buena voluntad.` };
    case 'desercion': return { title: `Desertan ${e.n} divisiones de ${N(a)}`, body: 'No había con qué pagarles. El patriotismo tampoco acepta vales.' };
    case 'inversion': return { title: `${AREA[e.area].name} sube al nivel ${e.level}`, body: AREA[e.area].joke };
    case 'aspirante': return { title: a === me ? `Llegaste a la meta con ${e.ph} puntos` : `${N(a)} llega a la meta con ${e.ph} puntos`, body: a === me ? `Si los mantienes ${B.hold} turnos, ganas la partida. El continente acaba de aprenderse tu nombre.` : `Si los mantiene ${B.hold} turnos, gana la partida. Las embajadas no duermen.` };
    case 'aspirante_cae': return { title: a === me ? 'Bajaste de la meta' : `${N(a)} baja de la meta`, body: a === me ? 'La cuenta vuelve a empezar cuando la alcances otra vez.' : 'Su cuenta atrás se detiene. El continente respira y vuelve a conspirar.' };
    case 'sigue': return { title: `${N(a)} ganó y no piensa irse`, body: 'Ya no hay meta de puntos. El resto del continente cancela el brindis y revisa sus fronteras.' };
    case 'final': return { title: `${N(a)} gana la partida`, body: ENDING[e.how] };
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
