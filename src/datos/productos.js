/* Lo que da la tierra en cada provincia y cómo se llama la obra que lo explota. Todos son productos reales de la zona.
   Es solo ambientación: la cantidad la fija el valor «recurso» de provincias.js. */
const KIND = {
  cafe: ['café', 'Cafetales'], azucar: ['azúcar', 'Ingenio azucarero'], banano: ['banano', 'Bananeras'], maiz: ['maíz', 'Maizales y silos'], soja: ['soja', 'Campos de soja'], arroz: ['arroz', 'Arrozales'],
  trigo: ['trigo', 'Trigales'], ganado: ['ganado', 'Haciendas ganaderas'], leche: ['leche y queso', 'Lecherías'], lana: ['lana', 'Estancias ovejeras'], pesca: ['pescado', 'Puerto pesquero'], atun: ['atún', 'Flota atunera'],
  langosta: ['langosta', 'Cooperativa langostera'], camaron: ['camarón', 'Flota camaronera'], salmon: ['salmón', 'Salmoneras'], fruta: ['piña', 'Piñales'], mango: ['mango', 'Huertas de mango'], naranja: ['naranjas', 'Naranjales'],
  aguacate: ['aguacate', 'Huertas de aguacate'], uva: ['uva', 'Parrales'], arandano: ['arándanos', 'Campos de arándanos'], hortaliza: ['hortalizas', 'Huertas de riego'], vino: ['vino', 'Viñedos'], ron: ['ron', 'Destilería de ron'],
  tabaco: ['tabaco', 'Vegas de tabaco'], cacao: ['cacao', 'Cacaotales'], flores: ['flores', 'Invernaderos de flores'], palma: ['aceite de palma', 'Extractora de aceite'], vetiver: ['vetiver', 'Destilería de vetiver'], yerba: ['yerba mate', 'Yerbales'],
  algodon: ['algodón', 'Algodonales'], mani: ['maní', 'Campos de maní'], sesamo: ['sésamo', 'Campos de sésamo'], castana: ['castaña amazónica', 'Recolección de castaña'], caucho: ['caucho', 'Siringales'], madera: ['madera', 'Aserradero'], celulosa: ['celulosa', 'Planta de celulosa'],
  cobre: ['cobre', 'Minas de cobre'], oro: ['oro', 'Minas de oro'], plata: ['plata', 'Minas de plata'], hierro: ['hierro', 'Minas de hierro'], litio: ['litio', 'Salares de litio'], bauxita: ['bauxita', 'Minas de bauxita'], niquel: ['níquel', 'Minas de níquel'],
  carbon: ['carbón', 'Minas de carbón'], zinc: ['zinc', 'Minas de zinc'], larimar: ['larimar', 'Minas de larimar'],
  petroleo: ['petróleo', 'Pozos petroleros'], gas: ['gas', 'Campos de gas'], hidro: ['energía hidroeléctrica', 'Represa'], geotermia: ['energía geotérmica', 'Campo geotérmico'], eolica: ['energía eólica', 'Parque eólico']
};
const OF = {
  mex: 'centro maiz noroeste cobre norte plata noreste gas bajio hortaliza occidente aguacate golfo petroleo sur oro chiapas hidro yucatan petroleo',
  gtm: 'centro azucar altiplano cafe verapaces niquel peten petroleo', blz: 'cayo maiz costa langosta norte azucar sur hidro',
  slv: 'centro maiz occidente cafe oriente geotermia', hnd: 'centro plata sula banano atlantida palma mosquitia hidro',
  nic: 'pacifico azucar norte cafe centro leche caribe oro', cri: 'valle cafe pacifico geotermia caribe banano',
  pan: 'canal hidro azuero ganado chiriqui cafe darien madera', cub: 'habana ron occidente tabaco centro azucar camaguey ganado oriente niquel',
  hti: 'principe mango norte cacao artibonito arroz sur vetiver', dom: 'ozama cacao cibao tabaco este azucar sur larimar', pri: 'sanjuan ron arecibo fruta ponce mango mayaguez cafe',
  col: 'bogota flores antioquia cafe caribe ganado guajira carbon santander petroleo pacifico azucar llanos petroleo amazonia caucho',
  ven: 'caracas cacao zulia petroleo andes cafe occidente petroleo llanos ganado oriente petroleo guayana hierro amazonas madera',
  guy: 'georgetown petroleo demerara arroz linden bauxita berbice azucar', sur: 'paramaribo petroleo nickerie arroz marowijne bauxita sipaliwini oro',
  guf: 'cayena camaron kourou hidro maroni oro oyapock madera', ecu: 'quito flores guayas banano manabi atun austro oro oriente petroleo',
  per: 'lima uva norte arandano nororiente oro loreto petroleo sierra zinc selva castana cusco gas sur cobre',
  bol: 'lapaz oro altiplano litio cochabamba maiz santacruz soja chaco gas amazonia castana',
  bra: 'brasilia ganado saopaulo naranja rio petroleo minas hierro parana hidro gaucho arroz bahia cacao nordeste azucar meionorte soja para hierro amazonas gas acre caucho matogrosso soja pantanal ganado',
  pry: 'asuncion azucar este hidro norte sesamo chaco ganado', ury: 'montevideo vino litoral leche norte ganado este eolica',
  arg: 'bsas trigo cordoba mani santafe soja mesopotamia yerba chaco algodon noa litio cuyo vino comahue petroleo patagonia petroleo',
  chl: 'santiago vino nortegrande cobre nortechico hierro valparaiso aguacate biobio celulosa lagos salmon austral gas'
};
/* { id de provincia: { kind, name, works } } */
export const PRODUCT = Object.fromEntries(Object.entries(OF).flatMap(([c, line]) => { const w = line.split(' '), out = []; for (let i = 0; i < w.length; i += 2) out.push([`${c}-${w[i]}`, { kind: w[i + 1], name: KIND[w[i + 1]][0], works: KIND[w[i + 1]][1] }]); return out; }));
