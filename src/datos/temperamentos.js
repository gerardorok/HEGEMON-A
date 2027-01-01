/* Temperamento nacional: lo que un país trae de fábrica gobierne quien gobierne. Cambia cómo negocia su IA, nunca lo que recibe, y se ve en su ficha.
   Añadir uno: una fila en TEMPERS con los números que usa la IA (ia/diplomatico.js y ia/analisis.js). */
export const TEMPERS = {
  orgulloso: { name: 'Orgulloso', does: 'Cede poco ante un ultimátum y le cuesta aceptar una paz en la que pierde.', threat: -16, lose: -4 },
  memorioso: { name: 'Memorioso', does: 'Los agravios le pesan el doble al negociar.', grudge: 2 },
  mercader: { name: 'Mercader', does: 'Firma comercio y préstamos con facilidad y detesta las sanciones.', comercio: 8, prestamo: 8, sancion: -8 },
  solidario: { name: 'Solidario', does: 'Ayuda a quien se lo pide y se apunta a las causas comunes.', favor: 9, coalicion: 7, call: 9 },
  legalista: { name: 'Amigo del reglamento', does: 'Mira la reputación con lupa: con buena fama es fácil; con mala, casi imposible.', fame: 0.45 },
  audaz: { name: 'Lanzado', does: 'Se arriesga algo más al atacar.', agg: 1.08, risk: 0.97, threat: -5 },
  cauto: { name: 'Precavido', does: 'Guarnece más sus fronteras, evita líos y prefiere ceder a pelear.', risk: 1.04, army: 1.06, coalicion: -5, threat: 7 },
  discreto: { name: 'Discreto', does: 'Le gustan los acuerdos que no salen en la foto.', secreto: 10, spy: 0.2 },
  vecinal: { name: 'Buen vecino', does: 'Se entiende mejor con los países de su región.', region: 8 }
};
const ROWS = {
  MEX: ['orgulloso', 'norte', 'Pacto del Mole'], GTM: ['memorioso', 'norte', 'Liga del Pepián'], BLZ: ['cauto', 'norte', 'Acuerdo del Arrecife'], SLV: ['audaz', 'norte', 'Frente de la Pupusa'], HND: ['vecinal', 'norte', 'Liga de la Baleada'],
  NIC: ['orgulloso', 'norte', 'Pacto del Gallo Pinto'], CRI: ['legalista', 'norte', 'Acuerdo del Casado'], PAN: ['mercader', 'norte', 'Liga del Sancocho'], CUB: ['solidario', 'caribe', 'Pacto del Congrí'], HTI: ['memorioso', 'caribe', 'Liga del Griot'],
  DOM: ['mercader', 'caribe', 'Frente del Mangú'], PRI: ['vecinal', 'caribe', 'Liga del Mofongo'], COL: ['audaz', 'andes', 'Pacto del Tinto'], VEN: ['orgulloso', 'andes', 'Frente de la Hallaca'], GUY: ['cauto', 'guayanas', 'Liga del Pepperpot'],
  SUR: ['discreto', 'guayanas', 'Pacto del Pom'], GUF: ['legalista', 'guayanas', 'Acuerdo del Awara'], ECU: ['vecinal', 'andes', 'Liga del Encebollado'], PER: ['memorioso', 'andes', 'Pacto del Ceviche'], BOL: ['solidario', 'andes', 'Frente de la Salteña'],
  BRA: ['mercader', 'sur', 'Liga de la Feijoada'], PRY: ['discreto', 'sur', 'Pacto del Tereré'], URY: ['legalista', 'sur', 'Acuerdo del Chivito'], ARG: ['orgulloso', 'sur', 'Liga del Asado'], CHL: ['cauto', 'sur', 'Pacto de la Empanada']
};
export const temperOf = c => TEMPERS[ROWS[c][0]];
export const regionOf = c => ROWS[c][1];
export const blocName = c => ROWS[c][2];
