// ================================================================
// DATA
// ================================================================
// El personal se gestiona desde el boton "Personal" y viaja en los datos,
// no en el codigo: este archivo es publico.
var ENC = [];
var COC = [];
var CAM = [];

var MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'];
var DC    = ['Dom','Lun','Mar','Mie','Jue','Vie','Sab'];
var DC_FULL = ['Domingo','Lunes','Martes','Miercoles','Jueves','Viernes','Sabado'];
var RCOL  = {enc:'var(--enc)', coc:'var(--coc)', cam:'var(--cam)'};
var RLBL  = {enc:'ENC', coc:'COC', cam:'CAM'};
var EICO  = {trabajo:'OK', festivo:'F', vacaciones:'V', baja:'B', ausencia:'A', libre:'-'};
var ECLS  = {trabajo:'et', festivo:'ef', vacaciones:'ev', baja:'eb', ausencia:'ea', libre:'el'};
var VERANO = [5,6,7,8,9,10];
var SCFG  = {
  verano:   {lbl:'Verano',   h:'8-9h',  eH:9,  rH:8},
  invierno: {lbl:'Invierno', h:'9-10h', eH:10, rH:9}
};
// Las horas que se miran en el cuadro de quien esta trabajando: de las
// siete de la manana a las dos de la madrugada, en verano y en invierno
// igual. Se cierra a las tres, y la ultima hora que se trabaja es la de
// las dos: el que sale a las 03:00 no esta trabajando en la hora de las
// tres, asi que esa fila no existe. Las de despues de medianoche van al
// final, marcadas con una L, porque son de la madrugada del dia
// siguiente aunque el turno empezara el dia de antes.
var SLOTS = [];
for (var _h = 7; _h <= 23; _h++) SLOTS.push(_h);
SLOTS.push(0); SLOTS.push(1); SLOTS.push(2);

// ================================================================
// STATE
// ================================================================
var curM = new Date().getMonth(), curY = 2026, curS = 'verano';
// Los años que se pueden elegir: del 2025 hasta cinco por delante. Se
// ponen desde aqui y no en el HTML, que el navegador guarda el HTML un
// rato y los años nuevos tardaban en salir.
(function ponerAnos(){
  var hasta = Math.max(2030, new Date().getFullYear() + 4);
  ['yr', 'hours-year-sel'].forEach(function(id){
    var sel = document.getElementById(id); if (!sel) return;
    var elegido = sel.value || String(curY);
    var html = '';
    for (var y = 2025; y <= hasta; y++)
      html += '<option value="' + y + '"' + (String(y) === elegido ? ' selected' : '') + '>' + y + '</option>';
    sel.innerHTML = html;
  });
})();
var sched = {};
// El cajon viejo del cuadrante de vacaciones, de cuando iba por su
// cuenta. Ya no se escribe en el: ahora el cuadrante guarda en `sched`,
// igual que los turnos. Se sigue leyendo solo para pasar al horario lo
// que quedara apuntado ahi. vac[año][mes][id][dia]
var vac   = {};
var active = null;
var clip   = null;
var hidden = {};
var weekMode  = false;
var weekStart = null;

// ================================================================
// HELPERS
// ================================================================
function staff()        { return ENC.concat(COC).concat(CAM); }
/* El dia que entra a trabajar cada uno (alta: 'AAAA-MM-DD'). Antes de
   ese dia no se le pone turno al hacer el horario. Los dos camareros
   nuevos (xxx1 y xxx2) entran el 1 de diciembre de 2026 mientras no se
   cambie en Personal. Vacio = desde siempre. */
function altaDe(s){
  if (!s) return '';
  if (s.alta != null) return s.alta || '';
  return /^xxx\s*[12]$/i.test(String(s.name || '').trim()) ? '2026-12-01' : '';
}
/* ¿Trabaja ya en alguno de estos días? (sirve con {y,m,d} y con Date).
   Quien aún no ha entrado no sale en el cuadrante de ese mes o semana. */
function enPeriodo(s, dias){
  return dias.some(function(x){
    var d = x instanceof Date ? {y:x.getFullYear(), m:x.getMonth(), d:x.getDate()} : x;
    return !antesDeAlta(s, d);
  });
}
function antesDeAlta(s, dia){
  var a = altaDe(typeof s === 'string' ? staff().filter(function(x){ return x.id === s; })[0] : s);
  if (!a) return false;
  var t = a.split('-');
  return new Date(dia.y, dia.m, dia.d) < new Date(+t[0], +t[1] - 1, +t[2]);
}
/* Los dos camareros nuevos (xxx1 y xxx2): entran el 1/12/2026 y van
   siempre de noche, de 17:00 a 01:00, en verano y en invierno. Se les
   deja puesto una sola vez en sus datos, asi al cambiarles el nombre lo
   conservan y se puede tocar en Personal como el de cualquiera. */
function nuevosDiciembre(){
  var cambio = false;
  CAM.forEach(function(x){
    if (x._nuevosDic || !/^xxx\s*[12]$/i.test(String(x.name || '').trim())) return;
    if (x.alta == null) x.alta = '2026-12-01';
    var lib = x.fijo && x.fijo.libra != null ? x.fijo.libra : '';
    x.fijo = {ini:'17:00', fin:'01:00', libra:lib, exacto:true};
    x._nuevosDic = 1; cambio = true;
  });
  /* Los de noche cierran con el encargado: su turno acaba al cierre (la 1
     en verano, las 3 en invierno) y empieza sus horas antes. */
  CAM.forEach(function(x){
    if (x._cierraNoche || !x._nuevosDic || !x.fijo) return;
    x.fijo.cierra = true; x._cierraNoche = 1; cambio = true;
  });
  if (cambio) try { localStorage.setItem('rcam', JSON.stringify({enc:ENC, coc:COC, cam:CAM})); } catch(e){}
}
/* El turno fijo de un día. Si «cierra», acaba a la hora de cierre de la
   temporada y empieza sus horas antes: en verano 17-1, en invierno 18-3. */
function fijoDelDia(s, est){
  var f = s && s.fijo; if (!f) return null;
  if (f.cierra) {
    var e = est || curS, cierre = e === 'invierno' ? 27 : 25, H = horasDe(s, e);
    return {ini: dosD((cierre - H) % 24) + ':00', fin: dosD(cierre % 24) + ':00'};
  }
  return f.ini && f.fin ? {ini:f.ini, fin:f.fin} : null;
}
function ponerNombre(id, v){
  v = String(v || '').trim(); if (!v) { renderCamList(); return; }
  staff().forEach(function(x){
    if (x.id !== id) return;
    if (x.alta == null) x.alta = altaDe(x);
    x.name = v;
  });
  save(); renderCamList(); renderAll(); toast('Nombre cambiado: ' + v);
}
function ponerAlta(id, v){
  staff().forEach(function(x){ if (x.id === id) x.alta = v || ''; });
  save(); renderCamList(); renderAll();
  if (v) { var t = v.split('-'); toast('Entra el ' + parseInt(t[2]) + '/' + parseInt(t[1]) + '/' + t[0]); }
  else toast('Sin fecha de entrada');
}
function visibleStaff() { return staff().filter(function(s){ return !hidden[s.id]; }); }

// ----------------------------------------------------------------
// EL MES EMPIEZA EL PRIMER LUNES
// ----------------------------------------------------------------
// El mes del horario no es el del calendario: va del PRIMER LUNES al
// domingo de antes del primer lunes del mes siguiente, para que todas
// las semanas esten enteras y las horas semanales signifiquen algo.
//
// Los dias sueltos del principio (del 1 al primer lunes) son del mes
// anterior, que termina en ellos. Asi los meses encajan uno detras de
// otro sin huecos: ningun dia se queda fuera ni sale en dos sitios.
//
// Los turnos se siguen guardando por su fecha real (sched[ano][mes][dia]),
// asi que esto solo cambia como se agrupan y se enseñan: no hay que tocar
// ni un dato de los que ya estan.
function primerLunes(y, m) {
  var dow = new Date(y, m, 1).getDay();          // 0 domingo ... 6 sabado
  return new Date(y, m, 1 + (dow === 1 ? 0 : (8 - dow) % 7));
}
function diasDelMes(y, m) {
  var fin = primerLunes(m === 11 ? y + 1 : y, (m + 1) % 12);
  var lista = [], d = primerLunes(y, m);
  while (d < fin) {
    lista.push({y:d.getFullYear(), m:d.getMonth(), d:d.getDate(), dow:d.getDay()});
    d.setDate(d.getDate() + 1);
  }
  return lista;
}
// A que mes del horario pertenece una fecha: al suyo si ya paso su primer
// lunes y, si no, al anterior.
function mesDeFecha(fecha) {
  var y = fecha.getFullYear(), m = fecha.getMonth();
  if (fecha < primerLunes(y, m)) { m--; if (m < 0) { m = 11; y--; } }
  return {y:y, m:m};
}
// La celda de un dia cualquiera, sea del mes que sea.
function gcAt(sid, dia) {
  var sM = curM, sY = curY;
  curM = dia.m; curY = dia.y;
  var c = gc(sid, dia.d);
  curM = sM; curY = sY;
  return c;
}
function esHoy(dia, hoy) {
  return hoy.getDate() === dia.d && hoy.getMonth() === dia.m && hoy.getFullYear() === dia.y;
}
// "7" si el dia es del mes, "4/10" si ya es del siguiente.
function etiquetaDia(dia, m) {
  return dia.m === m ? String(dia.d) : dia.d + '/' + (dia.m + 1);
}
// "7 oct - 3 nov", para que se vea de un vistazo donde empieza y acaba.
function rangoDelMes(y, m) {
  var dd = diasDelMes(y, m);
  if (!dd.length) return '';
  var a = dd[0], b = dd[dd.length - 1];
  var cor = function(x){ return x.d + ' ' + MESES[x.m].substring(0,3).toLowerCase(); };
  return cor(a) + ' - ' + cor(b);
}
function autoS(m)       { return VERANO.indexOf(m) >= 0 ? 'verano' : 'invierno'; }
/* La temporada de un día va por el MES DEL HORARIO al que pertenece, no
   por el del calendario: el horario de noviembre llega hasta el primer
   lunes de diciembre, y esos días de diciembre siguen siendo de verano
   (se cierra a la 1, nadie hasta las 3). Acepta Date o {y,m,d}. */
function temporadaDia(f){
  var d = f instanceof Date ? f : new Date(f.y, f.m, f.d);
  var x = temporadaPorFecha(d); if (x) return x;
  var mh = mesDeFecha(d);
  return temporadaMes(mh.y, mh.m);
}
/* Cambios de temporada a mitad de un mes del horario: se guardan en
   temporadas como 'd:AAAA-MM-DD'. Mandan desde ese dia hasta el final de
   ese mes del horario; el mes siguiente ya lleva la suya. El invierno
   2026-27 empieza el sabado 5 de diciembre de 2026. */
/* El rotulo de la temporada de unos dias: «Invierno», o si cambia por
   medio «Verano hasta vie 4 · Invierno desde sab 5». */
function textoTemporada(d0, d1){
  var partes = [], ant = null, ini = null, fin = null;
  var cor = function(f){ return DC[f.getDay()].toLowerCase() + ' ' + f.getDate() + '/' + (f.getMonth() + 1); };
  for (var f = new Date(d0); f <= d1; f.setDate(f.getDate() + 1)) {
    var t = temporadaDia(f);
    if (t !== ant) { if (ant) partes.push({t:ant, a:ini, b:fin}); ant = t; ini = new Date(f); }
    fin = new Date(f);
  }
  if (ant) partes.push({t:ant, a:ini, b:fin});
  if (partes.length === 1) return SCFG[partes[0].t].lbl + ' · ' + SCFG[partes[0].t].h;
  return partes.map(function(x, i){
    return SCFG[x.t].lbl + (i === 0 ? ' hasta ' + cor(x.b) : ' desde ' + cor(x.a));
  }).join(' · ');
}
function temporadaPorFecha(d){
  var mh = mesDeFecha(d), mejor = null, mejorF = null;
  Object.keys(temporadas).forEach(function(k){
    if (k.indexOf('d:') !== 0) return;
    var t = k.slice(2).split('-'), fk = new Date(+t[0], +t[1] - 1, +t[2]);
    if (fk > d) return;
    var mk = mesDeFecha(fk); if (mk.y !== mh.y || mk.m !== mh.m) return;
    if (!mejorF || fk > mejorF) { mejorF = fk; mejor = temporadas[k]; }
  });
  return (mejor === 'verano' || mejor === 'invierno') ? mejor : null;
}
/* La temporada la pone Lito con los botones Verano / Invierno, y se
   queda guardada para ese mes del horario. Un mes en el que no la ha
   tocado sigue con la del último mes en que sí la puso (si puso verano
   en noviembre, diciembre sigue en verano hasta que pulse Invierno). Si
   nunca ha puesto ninguna antes, se usa la de siempre por meses. */
var temporadas = {};
try { var _t = localStorage.getItem('rtemp'); if (_t) { var _p = JSON.parse(_t); if (_p && typeof _p === 'object') temporadas = _p; } } catch(e){}
/* Invierno desde el sabado 5/12/2026 (y el mes de diciembre entero). Una sola vez. */
if (!temporadas._inv2026) {
  temporadas['d:2026-12-05'] = 'invierno';
  temporadas['2026-11'] = 'invierno';
  temporadas._inv2026 = 1;
  try { localStorage.setItem('rtemp', JSON.stringify(temporadas)); } catch(e){}
}
function temporadaMes(y, m){
  var yy = y, mm = m;
  for (var i = 0; i < 36; i++) {
    var t = temporadas[yy + '-' + mm];
    if (t === 'verano' || t === 'invierno') return t;
    mm--; if (mm < 0) { mm = 11; yy--; }
  }
  return autoS(m);
}
function esc(t)         { return String(t==null?'':t).replace(/[&<>"']/g, function(c){
                            return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
function fmtH(t)        { if (!t) return '?'; return t; }
/* La hora de salir. Las 12 de la noche se escriben 24, no 0: un turno
   que pone «16-0» se lee fatal, y «16-24» es lo que es, de 4 de la
   tarde a 12 de la noche. */
function fmtF(t)        { return (t === '00:00' || t === '24:00') ? '24' : fmtC(t); }
function fmtHF(t)       { return (t === '00:00' || t === '24:00') ? '24:00' : fmtH(t); }
/* La hora en corto, solo para el cuadrante del mes, donde el sitio esta
   contado: las horas en punto pierden los minutos (09:00 -> 9) y asi el
   turno cabe en una celda estrecha. En el horario de WhatsApp, en la
   semana y en la ventana de editar, las horas van enteras. */
function fmtC(t) {
  if (!t) return '?';
  return t.slice(-3) === ':00' ? String(parseInt(t.slice(0,2), 10)) : t;
}

// ----------------------------------------------------------------
// TURNO PARTIDO
// ----------------------------------------------------------------
// Un dia puede llevar dos tramos: el del mediodia y el de la noche, que
// en un restaurante es lo corriente. El segundo es optativo y vive en
// inicio2/fin2. Sin el, un turno es exactamente lo que era antes: los
// dias ya apuntados no se enteran de que esto existe.
function minutosDe(ini, fin) {
  if (!ini || !fin) return 0;
  var a = parseInt(ini.split(':')[0])*60 + parseInt(ini.split(':')[1]);
  var b = parseInt(fin.split(':')[0])*60 + parseInt(fin.split(':')[1]);
  var d = b - a; if (d < 0) d += 1440;      // el que sale de madrugada
  return d;
}
function esPartido(c) { return !!(c && c.inicio2 && c.fin2); }
// Las horas del dia son las de los dos tramos juntos.
function horasDeCelda(c) {
  if (!c) return 0;
  return (minutosDe(c.inicio, c.fin) + minutosDe(c.inicio2, c.fin2)) / 60;
}

function textoTurno(c) {
  if (!c || !c.inicio) return '';
  return fmtH(c.inicio)+'-'+fmtHF(c.fin) + (esPartido(c) ? ' / '+fmtH(c.inicio2)+'-'+fmtHF(c.fin2) : '');
}

function tgtH(sid, dia) {
  var s = staff().find(function(x){ return x.id === sid; });
  if (!s) return 8;
  var t = SCFG[dia ? temporadaDia(dia) : curS] || SCFG[curS];
  return s.role === 'enc' ? t.eH : t.rH;
}

function cssVar(name, fallback) {
  var v = document.documentElement.style.getPropertyValue(name).trim();
  if (!v) v = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return v || fallback;
}

/* La letra que se lee sobre un fondo: negra si el fondo es claro,
   blanca si es oscuro. Los bloques de los turnos los pinta cada uno a
   su gusto en Colores, asi que el color de la letra no puede estar
   escrito a fuego: con un verde menta y una letra casi blanca no se lee
   nada. */
function letraSobre(fondo) {
  return claridad(fondo) > .55 ? '#141414' : '#f4f4f0';
}
/* La segunda linea -la hora de salida, el segundo tramo, la nota- va del
   mismo color pero mas floja. */
function letraFloja(fondo) {
  return conAlfa(letraSobre(fondo), .72);
}

function shiftBg(align) {
  if (align === 'flex-start') return cssVar('--shift-l','#1a4a2e');
  if (align === 'flex-end')   return cssVar('--shift-r','#2a1a0a');
  return cssVar('--shift-c','#1a1814');
}

// ================================================================
// STORAGE
// ================================================================
function save() {
  try { localStorage.setItem('rsch', JSON.stringify(sched)); } catch(e){}
  try { localStorage.setItem('rcam', JSON.stringify({enc:ENC, coc:COC, cam:CAM})); } catch(e){}
  try { localStorage.setItem('rhid', JSON.stringify(hidden));} catch(e){}
  try { localStorage.setItem('rvac', JSON.stringify(vac));   } catch(e){}
}
function load() {
  try { var d=localStorage.getItem('rsch');   if(d){var p=JSON.parse(d);if(typeof p==='object')sched=p;} } catch(e){}
  try {
    var d=localStorage.getItem('rcam');
    if(d){
      var p=JSON.parse(d);
      if(Array.isArray(p)){ CAM=p; }                       // formato antiguo: solo camareros
      else if(p && typeof p==='object'){
        ENC = Array.isArray(p.enc) ? p.enc : ENC;
        COC = Array.isArray(p.coc) ? p.coc : COC;
        CAM = Array.isArray(p.cam) ? p.cam : CAM;
      }
    }
  } catch(e){}
  try { nuevosDiciembre(); } catch(e){}
  try { var d=localStorage.getItem('rhid');   if(d){var p=JSON.parse(d);if(typeof p==='object')hidden=p;}} catch(e){}
  try { var d=localStorage.getItem('rvac');   if(d){var p=JSON.parse(d);if(typeof p==='object')vac=p;}   } catch(e){}
  try { var d=localStorage.getItem('rancho');
        if (d && ANCHOS.some(function(x){ return x.id === d; })) anchoDia = d; } catch(e){}
  try { var d2=localStorage.getItem('ralto');
        if (d2 && ALTOS.some(function(x){ return x.id === d2; })) altoFila = d2; } catch(e){}
}

// ================================================================
// SCHEDULE DATA
// ================================================================
function gc(sid, day) {
  if (!sched[curY]) sched[curY] = {};
  if (!sched[curY][curM]) sched[curY][curM] = {};
  if (!sched[curY][curM][sid]) sched[curY][curM][sid] = {};
  return sched[curY][curM][sid][day] || null;
}
function sc(sid, day, data) {
  if (!sched[curY]) sched[curY] = {};
  if (!sched[curY][curM]) sched[curY][curM] = {};
  if (!sched[curY][curM][sid]) sched[curY][curM][sid] = {};
  sched[curY][curM][sid][day] = data;
  save();
}

// ================================================================
// LO ANCHO QUE ES CADA DIA
// ================================================================
// Cuanto mas ancho, mas se nota si el turno esta a la izquierda, al
// medio o a la derecha; cuanto mas estrecho, mas dias caben de una vez.
// El boton de arriba va pasando por los cuatro anchos y se queda con el
// que se deje puesto.
var ANCHOS = [
  {id:'justo',   lbl:'Justo',   px:64},
  {id:'normal',  lbl:'Normal',  px:82},
  {id:'ancho',   lbl:'Ancho',   px:98},
  {id:'deveras', lbl:'Muy ancho', px:126}
];
var anchoDia = 'ancho';

// Lo alto que es cada fila. Con doce empleados, el cuadrante del mes no
// cabe en la pantalla y hay que subir y bajar todo el rato perdiendo de
// vista quien es quien. Apretando la fila caben los doce de una vez: el
// turno sigue viendose, solo que en pequeno.
var ALTOS = [
  {id:'normal',   lbl:'Normal',   px:34, fs:'.73rem'},
  {id:'justo',    lbl:'Justo',    px:25, fs:'.68rem'},
  {id:'apretado', lbl:'Apretado', px:19, fs:'.61rem'}
];
var altoFila = 'normal';
function aplicarAlto() {
  var a = ALTOS.filter(function(x){ return x.id === altoFila; })[0] || ALTOS[0];
  document.documentElement.style.setProperty('--fila-alto', a.px + 'px');
  document.documentElement.style.setProperty('--fila-letra', a.fs);
  document.documentElement.setAttribute('data-alto', a.id);
  var b = document.getElementById('balto');
  if (b) b.innerHTML = '\u2195 ' + a.lbl;
}
function cambiarAlto() {
  var i = 0;
  ALTOS.forEach(function(x, k){ if (x.id === altoFila) i = k; });
  altoFila = ALTOS[(i + 1) % ALTOS.length].id;
  try { localStorage.setItem('ralto', altoFila); } catch(e){}
  aplicarAlto();
  renderTable();
  renderCov();
}
function aplicarAncho() {
  var a = ANCHOS.filter(function(x){ return x.id === anchoDia; })[0] || ANCHOS[2];
  document.documentElement.style.setProperty('--dia-ancho', a.px + 'px');
  var b = document.getElementById('banch');
  if (b) b.innerHTML = '\u2194 ' + a.lbl;
}
function cambiarAncho() {
  var i = 0;
  ANCHOS.forEach(function(x, k){ if (x.id === anchoDia) i = k; });
  anchoDia = ANCHOS[(i + 1) % ANCHOS.length].id;
  try { localStorage.setItem('rancho', anchoDia); } catch(e){}
  aplicarAncho();
  toast('Dias ' + (ANCHOS.filter(function(x){ return x.id===anchoDia; })[0].lbl).toLowerCase());
}

// ================================================================
// SEASON / MONTH
// ================================================================
function setSeason(s) {
  curS = s;
  temporadas[curY + '-' + curM] = s;
  try { localStorage.setItem('rtemp', JSON.stringify(temporadas)); } catch(e){}
  if (typeof toast === 'function') toast((s === 'verano' ? 'Verano' : 'Invierno') + ' para ' + rotuloMes(curY, curM) + ' y los meses siguientes, hasta que lo cambies');
  var bv = document.getElementById('bv'), bi = document.getElementById('bi');
  if (bv) { bv.classList.toggle('on', s==='verano'); }
  if (bi) { bi.classList.toggle('on', s==='invierno'); }
  renderAll();
}
function selMonth(m) {
  curM = m; curS = temporadaMes(curY, m);
  var bv = document.getElementById('bv'), bi = document.getElementById('bi');
  if (bv) bv.classList.toggle('on', curS==='verano');
  if (bi) bi.classList.toggle('on', curS==='invierno');
  renderAll();
  irASemanaActual();
}

// ================================================================
// WEEK MODE
// ================================================================
function getMondayOf(date) {
  var d = new Date(date);
  var day = d.getDay();
  var diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  d.setHours(0,0,0,0);
  return d;
}
function toggleWeekMode() {
  weekMode = !weekMode;
  var bwk = document.getElementById('bwk');
  if (weekMode) {
    weekStart = getMondayOf(new Date());
    if (bwk) { bwk.style.background='#27ae60'; bwk.style.color='#0f0e0b'; }
  } else {
    if (bwk) { bwk.style.background='transparent'; bwk.style.color='#27ae60'; }
  }
  var wb   = document.getElementById('week-bar');
  var cov  = document.getElementById('cov');
  var sb   = document.getElementById('statsbar');
  var cb   = document.getElementById('clip-banner');
  var mn   = document.getElementById('mnav');
  if (wb)  wb.classList.toggle('show', weekMode);
  if (cov) cov.style.display  = weekMode ? 'none' : 'block';
  var aus = document.getElementById('ausencias-section');
  if (aus) aus.style.display = weekMode ? 'none' : 'block';
  if (sb)  sb.style.display   = weekMode ? 'none' : 'flex';
  if (cb && !weekMode) cb.style.display = '';
  if (mn)  mn.style.display   = weekMode ? 'none' : 'flex';
  renderAll();
}
function prevWeek() { weekStart.setDate(weekStart.getDate()-7); syncWeekMonth(); renderAll(); }
function nextWeek() { weekStart.setDate(weekStart.getDate()+7); syncWeekMonth(); renderAll(); }
function syncWeekMonth() {
  var mhS = mesDeFecha(weekStart); curM = mhS.m; curY = mhS.y; curS = temporadaMes(curY, curM);
  var bv=document.getElementById('bv'), bi=document.getElementById('bi'), yr=document.getElementById('yr');
  if (bv) bv.classList.toggle('on', curS==='verano');
  if (bi) bi.classList.toggle('on', curS==='invierno');
  if (yr) yr.value = curY;
}
function updateWeekLabel() {
  var end = new Date(weekStart); end.setDate(end.getDate()+6);
  var fmt = function(d){ return d.getDate()+'/'+(d.getMonth()+1)+'/'+d.getFullYear(); };
  var wl  = document.getElementById('week-label');
  var ws  = document.getElementById('wk-season');
  if (wl) wl.textContent = fmt(weekStart)+' - '+fmt(end);
  if (ws) ws.textContent = textoTemporada(weekStart, end);
}

// ================================================================
// LAS CABECERAS, PEGADAS
// ================================================================
// Cada cuadrante de abajo lleva su barra con el titulo y el mes. Al
// subir la tabla se iba y ya no sabias en que mes estabas. Ahora se
// queda pegada arriba del cuerpo mientras estas en ese cuadrante, y la
// siguiente la empuja al llegar. (La fila de los dias no se puede pegar
// aqui: cada tabla vive dentro de su caja de desplazamiento lateral, y
// pegarla ahi la dejaria flotando encima de sus propias filas. En el
// cuadrante del mes, que tiene su propio desplazamiento, si se pega.)
var SECCIONES_PEGADAS = ['cov','hours-section','ausencias-section','vac-section'];
function pegarCabeceras() {
  SECCIONES_PEGADAS.forEach(function(id){
    var sec = document.getElementById(id); if (!sec) return;
    var barra = sec.firstElementChild; if (!barra) return;
    barra.style.position = 'sticky';
    barra.style.top      = '0';
    barra.style.zIndex   = '30';
  });
}

// ================================================================
// RENDER ALL
// ================================================================
// El mes que se esta mirando, tal cual se escribe en la chapa de cada
// cuadrante. Los cuadrantes quedan lejos de la barra de arriba, y al
// bajar la pantalla hay que poder ver en que mes se esta sin subir.
function rotuloMes(y, m) {
  return MESES[m] + ' ' + y + ' \u00b7 ' + rangoDelMes(y, m);
}
function ponerChapa(id, texto) {
  var el = document.getElementById(id);
  if (el) el.textContent = texto;
}


/* ── Abrir y cerrar los bloques ───────────────────────────────────────
   La pagina es larga: el cuadrante, la cobertura, las horas, las
   ausencias y las vacaciones, uno debajo de otro. Con esto se pliegan
   desde una barra de arriba y se deja abierto solo lo que se esta
   mirando, sin subir y bajar todo el rato. Cada uno recuerda como se
   dejo en este aparato. */
var BLOQUES = [
  {id:'sarea',              nom:'Cuadrante',  ico:'📅'},
  {id:'cov',                nom:'Cobertura',  ico:'👥'},
  {id:'hours-section',      nom:'Horas',      ico:'🕒'},
  {id:'ausencias-section',  nom:'Ausencias',  ico:'🏖️'},
  {id:'vac-section',        nom:'Vacaciones', ico:'📝'}
];
var plegados = {};

function cargarPlegados(){
  try { var d = localStorage.getItem('rplg'); if (d) plegados = JSON.parse(d) || {}; }
  catch(e){ plegados = {}; }
}
function guardarPlegados(){
  try { localStorage.setItem('rplg', JSON.stringify(plegados)); } catch(e){}
}

/* Los cerrados, abajo del todo. Asi lo que esta abierto queda arriba y
   se ve entero aunque el cuadrante tenga a toda la plantilla. */
function ordenarBloques(){
  var cuerpo = document.getElementById('cuerpo');
  if (!cuerpo) return;
  var abiertos = BLOQUES.filter(function(b){ return !plegados[b.id]; });
  var cerrados = BLOQUES.filter(function(b){ return  plegados[b.id]; });
  abiertos.concat(cerrados).forEach(function(b){
    var el = document.getElementById(b.id);
    if (el) cuerpo.appendChild(el);
    if (b.id === 'sarea') {
      var st = document.getElementById('statsbar');
      if (st) { cuerpo.appendChild(st); st.style.display = plegados.sarea ? 'none' : ''; }
    }
  });
  var clip = document.getElementById('clip-banner');
  if (clip) cuerpo.appendChild(clip);   /* el aviso de copiar, siempre el último */
}

function aplicarPlegado(id){
  var bloque = document.getElementById(id);
  if (!bloque) return;
  var cerrado = !!plegados[id];
  /* El cuadrante no tiene cabecera propia: se esconde entero */
  if (id === 'sarea') bloque.style.display = cerrado ? 'none' : '';
  else bloque.classList.toggle('plegado', cerrado);

  var chip = document.getElementById('plg-' + id);
  if (chip) {
    chip.setAttribute('aria-pressed', String(!cerrado));
    chip.querySelector('.plg-fl').textContent = cerrado ? '▸' : '▾';
  }
}

function plegar(id){
  plegados[id] = !plegados[id];
  guardarPlegados();
  aplicarPlegado(id);
  ordenarBloques();
  /* Al abrir uno, ponerlo a la vista sin tener que buscarlo */
  if (!plegados[id]) {
    var b = document.getElementById(id);
    if (b && b.scrollIntoView) b.scrollIntoView({behavior:'smooth', block:'start'});
  }
}

function soloEsto(id){
  BLOQUES.forEach(function(b){ plegados[b.id] = (b.id !== id); });
  guardarPlegados();
  BLOQUES.forEach(function(b){ aplicarPlegado(b.id); });
  ordenarBloques();
  var b = document.getElementById(id);
  if (b && b.scrollIntoView) b.scrollIntoView({behavior:'smooth', block:'start'});
}

/* Por si el arranque falla en otro sitio: cuando la pagina esta lista,
   la barra se pone igual. */
document.addEventListener('DOMContentLoaded', function(){
  setTimeout(function(){ try { montarBarraBloques(); } catch(e){} }, 1200);
});

function montarBarraBloques(){
  if (document.getElementById('barra-bloques')) return;
  var ancla = document.getElementById('mnav');
  if (!ancla) return;
  cargarPlegados();

  var barra = document.createElement('div');
  barra.id = 'barra-bloques';
  barra.innerHTML = BLOQUES.map(function(b){
    return '<button class="plg-chip" id="plg-'+b.id+'" data-bloque="'+b.id+'" '+
           'title="Abrir o cerrar &middot; con doble clic, solo este">'+
           b.ico+' '+b.nom+' <span class="plg-fl">▾</span></button>';
  }).join('');
  ancla.parentNode.insertBefore(barra, ancla.nextSibling);

  barra.querySelectorAll('[data-bloque]').forEach(function(ch){
    ch.addEventListener('click', function(){ plegar(ch.dataset.bloque); });
    ch.addEventListener('dblclick', function(e){ e.preventDefault(); soloEsto(ch.dataset.bloque); });
  });
  BLOQUES.forEach(function(b){ aplicarPlegado(b.id); });
  ordenarBloques();
}

/* El año del cuadro de vacaciones se cambia aqui mismo, con un solo
   desplegable al lado de «Año» con todos los años (hasta 2030). Mueve el
   selector de año de arriba, asi que todo el horario pasa al mismo año. */
function flechasAnoVac(){
  var sel = document.getElementById('yr');
  if (!sel) return '';
  var ops = Array.prototype.map.call(sel.options, function(o){
    return '<option value="' + o.value + '"' + (+o.value === curY ? ' selected' : '') + '>' + o.value + '</option>';
  }).join('');
  return '<select onchange="ponerAnoVac(this.value)" title="Elegir el a&ntilde;o" ' +
    'style="cursor:pointer;font-family:inherit;font-size:.78rem;font-weight:700;padding:4px 10px;' +
    'border-radius:14px;border:1px solid var(--gold);background:var(--surface);color:var(--gold2);' +
    'margin-left:10px">' + ops + '</select>';
}
function ponerAnoVac(y){
  var sel = document.getElementById('yr');
  if (!sel || !sel.querySelector('option[value="' + y + '"]')) return;
  sel.value = String(y);
  renderAll();
}
window.ponerAnoVac = ponerAnoVac;

/* ── Fiestas de España, Cataluña y la Comunidad Valenciana ─────────
   Solo para verlas en el calendario: no ponen ni quitan turnos. De ahí
   viene la gente, así que conviene saber qué días tienen fiesta.
   2025 y 2026 van con el calendario oficial publicado. De 2027 en
   adelante todavía no hay calendario oficial: se ponen las de siempre y
   se avisa de que son previstas. Los festivos locales no entran. */
var FIESTA_ZONAS = {
  ES:  {nombre:'España',              corto:'ES',  bg:'#c8102e', col:'#fff'},
  CAT: {nombre:'Cataluña',            corto:'CAT', bg:'#f2c200', col:'#3a2a00'},
  CV:  {nombre:'Comunidad Valenciana',corto:'CV',  bg:'#2a6fdb', col:'#fff'}
};
function pascuaDe(y){
  var a=y%19, b=Math.floor(y/100), c=y%100, d=Math.floor(b/4), e=b%4,
      f=Math.floor((b+8)/25), g=Math.floor((b-f+1)/3), h=(19*a+b-d-g+15)%30,
      i=Math.floor(c/4), k=c%4, l=(32+2*e+2*i-h-k)%7, m=Math.floor((a+11*h+22*l)/451);
  return new Date(y, Math.floor((h+l-7*m+114)/31)-1, ((h+l-7*m+114)%31)+1);
}
var _fiestasCache = {};
function fiestasDelAno(y){
  if (_fiestasCache[y]) return _fiestasCache[y];
  var t = {}, previsto = y >= 2027;
  var pon = function(m, d, z, nombre){
    var k = m + '-' + d;
    (t[k] = t[k] || []).push({z:z, nombre:nombre + (previsto ? ' (previsto)' : '')});
  };
  var pas = pascuaDe(y);
  var vs = new Date(pas); vs.setDate(vs.getDate() - 2);
  var lp = new Date(pas); lp.setDate(lp.getDate() + 1);
  // España: los nacionales, que son de todos.
  pon(0,1,'ES','Año Nuevo'); pon(0,6,'ES','Reyes');
  pon(vs.getMonth(), vs.getDate(), 'ES', 'Viernes Santo');
  pon(4,1,'ES','Fiesta del Trabajo'); pon(7,15,'ES','La Asunción');
  pon(9,12,'ES','Fiesta Nacional'); pon(10,1,'ES','Todos los Santos');
  pon(11,6,'ES','Constitución'); pon(11,8,'ES','Inmaculada'); pon(11,25,'ES','Navidad');
  // Cataluña: las suyas, todos los años igual.
  pon(lp.getMonth(), lp.getDate(), 'CAT', 'Lunes de Pascua');
  pon(5,24,'CAT','Sant Joan'); pon(8,11,'CAT','Diada'); pon(11,26,'CAT','Sant Esteve');
  // Comunidad Valenciana: cambian cada año.
  if (y === 2026) {
    pon(lp.getMonth(), lp.getDate(), 'CV', 'Lunes de Pascua');
    pon(5,24,'CV','San Juan'); pon(9,9,'CV','Día de la Comunitat');
    pon(10,2,'CV','Todos los Santos (trasladado)'); pon(11,7,'CV','Constitución (trasladado)');
  } else {
    pon(2,19,'CV','San José');
    pon(lp.getMonth(), lp.getDate(), 'CV', 'Lunes de Pascua');
    pon(5,24,'CV','San Juan'); pon(9,9,'CV','Día de la Comunitat');
  }
  return (_fiestasCache[y] = t);
}
function fiestasDe(y, m, d){ return fiestasDelAno(y)[m + '-' + d] || []; }
function textoFiestas(f){
  return f.map(function(x){ return FIESTA_ZONAS[x.z].corto + ': ' + x.nombre; }).join(' · ');
}
/* La marca: chapitas con ES / CAT / CV; en el cuadro del año, que va
   muy estrecho, sólo una rayita de color por zona. */
function marcaFiestas(y, m, d, estrecho){
  var f = fiestasDe(y, m, d);
  if (!f.length) return '';
  var zs = [];
  f.forEach(function(x){ if (zs.indexOf(x.z) < 0) zs.push(x.z); });
  if (estrecho) return '<div style="display:flex;gap:1px;margin-top:1px">' + zs.map(function(z){
    return '<i style="flex:1;height:3px;background:' + FIESTA_ZONAS[z].bg + ';display:block"></i>'; }).join('') + '</div>';
  return '<div style="display:flex;flex-direction:column;gap:1px;margin-top:2px;align-items:center">' + zs.map(function(z){
    var e = FIESTA_ZONAS[z];
    return '<span style="font-size:.5rem;font-weight:800;line-height:1.25;padding:0 3px;border-radius:3px;' +
      'background:' + e.bg + ';color:' + e.col + '">' + e.corto + '</span>'; }).join('') + '</div>';
}
function leyendaFiestas(){
  return '<span style="display:inline-flex;align-items:center;gap:6px;font-size:.7rem;color:var(--text2)">Fiestas:' +
    ['ES','CAT','CV'].map(function(z){ var e = FIESTA_ZONAS[z];
      return '<span title="' + e.nombre + '" style="font-size:.6rem;font-weight:800;padding:1px 5px;border-radius:3px;' +
        'background:' + e.bg + ';color:' + e.col + '">' + e.corto + '</span>'; }).join('') + '</span>';
}

function renderAll() {
  try { nuevosDiciembre(); } catch(e){}
  try { cierre24seis(); } catch(e){}
  try { cierre31seis(); } catch(e){}
  var yr = document.getElementById('yr');
  if (yr) {
    var yNuevo = parseInt(yr.value);
    /* Al cambiar de año, la temporada es la que toque a ese mes */
    if (yNuevo !== curY) {
      curY = yNuevo; curS = temporadaMes(curY, curM);
      var bv0 = document.getElementById('bv'), bi0 = document.getElementById('bi');
      if (bv0) bv0.classList.toggle('on', curS==='verano');
      if (bi0) bi0.classList.toggle('on', curS==='invierno');
    }
  }
  // Sync hours year selector
  var hyr = document.getElementById('hours-year-sel');
  if (hyr) hyr.value = curY;
  /* La barra de bloques, lo primero: así sale aunque algo de abajo
     falle al pintarse. */
  montarBarraBloques();
  autoFestivos(curY, curM);
  festivosAdelante();
  renderNav(); renderTable(); renderStats(); renderCov(); renderHours(); renderAusencias(); renderVacaciones();
  BLOQUES.forEach(function(b){ aplicarPlegado(b.id); });
  ordenarBloques();
  pegarCabeceras();
}

// ================================================================
// HOURS SUMMARY TABLE
// ================================================================
// Las horas de un mes son las de SUS dias, que es lo que ahora va del
// primer lunes al domingo de antes del primer lunes siguiente. Antes se
// vaciaba el cajon sched[ano][mes] entero, y con los meses corridos eso
// dejaba fuera la ultima semana y colaba los dias sueltos del principio.
// ================================================================
// DESDE CUANDO CUENTAN LAS HORAS Y LOS DIAS TRABAJADOS
// ================================================================
// Los dias de antes de esa fecha no se suman ni se ven en la tabla (los
// turnos del cuadrante no se tocan). Se elige en "Contar desde" y se
// guarda con los ocultos (rhid) para que llegue a los demas
// dispositivos. Vacio = contar desde siempre.
var HORAS_DESDE_DEF = '2026-11-01';
function horasDesde() {
  var v = hidden && hidden._horasDesde;
  if (v === 'todo') return null;
  var t = String(v || HORAS_DESDE_DEF).split('-');
  var d = new Date(parseInt(t[0]), parseInt(t[1]) - 1, parseInt(t[2]));
  return isNaN(d) ? null : d;
}
function diaCuenta(dia) {
  var d = horasDesde();
  return !d || new Date(dia.y, dia.m, dia.d) >= d;
}
function montarHorasDesde() {
  var inp = document.getElementById('hours-desde');
  if (!inp) {
    var hyr = document.getElementById('hours-year-sel'); if (!hyr) return;
    var lbl = document.createElement('span');
    lbl.textContent = 'Contar desde';
    lbl.style.cssText = 'font-size:.72rem;color:var(--text2);white-space:nowrap';
    inp = document.createElement('input');
    inp.type = 'date'; inp.id = 'hours-desde';
    inp.title = 'Vacio = contar desde siempre';
    inp.style.cssText = 'font-size:.75rem;padding:3px 7px;background:var(--surface2);border:1px solid var(--border);color:var(--text);border-radius:5px;font-family:inherit;color-scheme:dark light';
    inp.onchange = function(){
      hidden._horasDesde = inp.value || 'todo';
      save(); renderHours();
      if (inp.value) { var t = inp.value.split('-'); toast('Contando desde el ' + parseInt(t[2]) + '/' + parseInt(t[1]) + '/' + t[0]); }
      else toast('Contando desde siempre');
    };
    hyr.parentNode.appendChild(lbl);
    hyr.parentNode.appendChild(inp);
  }
  var d = horasDesde();
  var v = d ? d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') : '';
  if (document.activeElement !== inp && inp.value !== v) inp.value = v;
}

function calcStaffHours(sid, y, m) {
  var totalH = 0, totalD = 0;
  diasDelMes(y, m).forEach(function(dia){
    if (!diaCuenta(dia)) return;
    var c = ((((sched[dia.y]||{})[dia.m]||{})[sid])||{})[dia.d];
    if (!c) return;
    if (c.estado === 'trabajo') {
      totalD++;
      totalH += horasDeCelda(c);
    }
  });
  return {h: Math.round(totalH*10)/10, d: totalD};
}

function renderHours() {
  var tbl = document.getElementById('hourstbl'); if (!tbl) return;
  montarHorasDesde();
  var hyr = document.getElementById('hours-year-sel');
  var y   = hyr ? parseInt(hyr.value) : curY;
  var view = document.getElementById('hours-view-sel');
  var mode = view ? view.value : 'monthly';
  /* Quien aún no ha entrado no sale: en el año, si entra después del 31
     de diciembre; en las semanas del mes, si entra después del mes. */
  var finP = mode === 'weekly' ? (function(){ var dd = diasDelMes(y, curM); return dd[dd.length-1]; })()
                               : {y:y, m:11, d:31};
  var all = staff().filter(function(s){ return !antesDeAlta(s, finP); });
  ponerChapa('hours-mes',
    mode === 'annual' ? 'Año ' + y :
    mode === 'weekly' ? 'Semanas de ' + y :
    rotuloMes(y, curM));
  if (mode === 'weekly')  { renderHoursWeekly(tbl, y, all); return; }
  if (mode === 'annual')  { renderHoursAnnual(tbl, y, all); return; }
  renderHoursMonthly(tbl, y, all);
}

function cellSt(isCur, bg) {
  return 'background:'+(bg||(isCur?'rgba(201,168,76,.07)':'transparent'))+';padding:7px 6px;border:1px solid var(--border);text-align:center;vertical-align:middle';
}
function hdCell(d, h, hl) {
  if (!d) return '<div style="font-size:.76rem;color:var(--border)">-</div>';
  return '<div style="font-size:.85rem;font-weight:700;color:'+(hl?'var(--gold2)':'var(--est-trabajo)')+'">'+d+'d</div><div style="font-size:.76rem;color:var(--text2)">'+h+'h</div>';
}
function stickyNC(s) {
  return '<td style="background:var(--surface);position:sticky;left:0;z-index:8;padding:7px 11px;border:1px solid var(--border);' +
         'box-shadow:2px 0 0 var(--border);line-height:1.2;white-space:nowrap">'
       + '<span style="color:'+RCOL[s.role]+';font-weight:600;font-size:.8rem">'+s.name+'</span>'
       + '<span class="rt r'+s.role+'" style="margin-left:2px">'+RLBL[s.role]+'</span></td>';
}
function grpSep(cols) {
  return '<tr><td colspan="'+cols+'" style="height:3px;background:var(--border);padding:0;border:none"></td></tr>';
}

function calcStaffWeek(sid, week) {
  var h=0, d=0;
  week.days.forEach(function(day){
    if(!diaCuenta(day)) return;
    var sM=curM, sY=curY; curM=day.m; curY=day.y;
    var cell=gc(sid,day.d);
    curM=sM; curY=sY;
    if(!cell||cell.estado!=='trabajo') return;
    d++;
    h += horasDeCelda(cell);
  });
  return {h:Math.round(h*10)/10, d:d};
}

// Ahora el mes empieza en lunes y acaba en domingo, asi que las semanas
// salen todas de siete dias: no hay ni primera ni ultima semana coja.
function getWeeksOfMonth(y, m) {
  var weeks=[], wk=null;
  diasDelMes(y, m).forEach(function(dia){
    if(!wk || dia.dow===1){
      if(wk) weeks.push(wk);
      var jan1=new Date(dia.y,0,1);
      var doy=Math.floor((new Date(dia.y,dia.m,dia.d)-jan1)/86400000);
      var wn=Math.ceil((doy+jan1.getDay()+1)/7);
      wk={label:'S'+wn, days:[]};
    }
    wk.days.push({y:dia.y, m:dia.m, d:dia.d});
  });
  if(wk&&wk.days.length)weeks.push(wk);
  return weeks;
}

function renderHoursMonthly(tbl, y, all) {
  var th='<thead><tr><th style="background:var(--surface);color:var(--gold);font-family:Playfair Display,serif;font-size:.82rem;padding:8px 11px;border:1px solid var(--border);text-align:left;position:sticky;left:0;z-index:10;white-space:nowrap">Personal</th>';
  MESES.forEach(function(mn,mi){
    var ic=mi===curM&&y===curY;
    th+='<th style="background:'+(ic?'rgba(201,168,76,.18)':'var(--surface)')+';color:'+(ic?'var(--gold2)':'var(--text2)')+';padding:8px 7px;border:1px solid var(--border);text-align:center;font-size:.76rem;font-weight:'+(ic?'700':'500')+'">'+mn.substring(0,3)+'</th>';
  });
  th+='<th style="background:var(--total-bg);color:var(--gold2);padding:8px 10px;border:1px solid var(--border);text-align:center;width:72px;font-size:.78rem;font-weight:700">AÑO</th></tr></thead>';
  var tb='<tbody>'; var lastR=null;
  all.forEach(function(s){
    if(s.role!==lastR){if(lastR!==null)tb+=grpSep(15);lastR=s.role;}
    var yH=0,yD=0; tb+='<tr>'+stickyNC(s);
    MESES.forEach(function(mn,mi){
      var r=calcStaffHours(s.id,y,mi); yH+=r.h; yD+=r.d;
      tb+='<td style="'+cellSt(mi===curM&&y===curY)+'">'+hdCell(r.d,r.h,mi===curM&&y===curY)+'</td>';
    });
    tb+='<td style="background:var(--total-bg);padding:7px 10px;border:1px solid var(--border);text-align:center;vertical-align:middle"><div style="font-size:.9rem;font-weight:900;color:var(--gold2)">'+yD+'d</div><div style="font-size:.8rem;font-weight:700;color:var(--est-trabajo)">'+Math.round(yH*10)/10+'h</div></td></tr>';
  });
  tb+='</tbody>'; tbl.innerHTML=th+tb;
}

function renderHoursWeekly(tbl, y, all) {
  var weeks=getWeeksOfMonth(y,curM);
  var today=new Date();
  var th='<thead><tr><th style="background:var(--surface);color:var(--gold);font-family:Playfair Display,serif;font-size:.82rem;padding:8px 11px;border:1px solid var(--border);text-align:left;position:sticky;left:0;z-index:10;white-space:nowrap">Personal — '+MESES[curM]+' '+y+'</th>';
  weeks.forEach(function(wk){
    var ic=wk.days.some(function(dd){return dd.d===today.getDate()&&dd.m===today.getMonth()&&dd.y===today.getFullYear();});
    var d0=wk.days[0],d1=wk.days[wk.days.length-1];
    th+='<th style="background:'+(ic?'rgba(201,168,76,.18)':'var(--surface)')+';color:'+(ic?'var(--gold2)':'var(--text2)')+';padding:8px 7px;border:1px solid var(--border);text-align:center;font-size:.76rem;font-weight:'+(ic?'700':'500')+'">'+wk.label+'<br><span style="font-size:.62rem;opacity:.7">'+d0.d+'/'+(d0.m+1)+'-'+d1.d+'/'+(d1.m+1)+'</span></th>';
  });
  th+='<th style="background:var(--total-bg);color:var(--gold2);padding:8px 10px;border:1px solid var(--border);text-align:center;width:72px;font-size:.78rem;font-weight:700">MES</th></tr></thead>';
  var tb='<tbody>'; var lastR=null;
  all.forEach(function(s){
    if(s.role!==lastR){if(lastR!==null)tb+=grpSep(weeks.length+2);lastR=s.role;}
    var mRes=calcStaffHours(s.id,y,curM); tb+='<tr>'+stickyNC(s);
    weeks.forEach(function(wk){
      var ic=wk.days.some(function(dd){return dd.d===today.getDate()&&dd.m===today.getMonth()&&dd.y===today.getFullYear();});
      var r=calcStaffWeek(s.id,wk);
      tb+='<td style="'+cellSt(ic)+'">'+hdCell(r.d,r.h,ic)+'</td>';
    });
    tb+='<td style="background:var(--total-bg);padding:7px 10px;border:1px solid var(--border);text-align:center;vertical-align:middle"><div style="font-size:.9rem;font-weight:900;color:var(--gold2)">'+mRes.d+'d</div><div style="font-size:.8rem;font-weight:700;color:var(--est-trabajo)">'+mRes.h+'h</div></td></tr>';
  });
  tb+='</tbody>'; tbl.innerHTML=th+tb;
}

function renderHoursAnnual(tbl, y, all) {
  var th='<thead><tr>'
    +'<th style="background:var(--surface);color:var(--gold);font-family:Playfair Display,serif;font-size:.82rem;padding:8px 11px;border:1px solid var(--border);text-align:left;position:sticky;left:0;z-index:10;white-space:nowrap">Personal — '+y+'</th>'
    +'<th style="background:var(--surface);color:var(--text2);padding:9px 10px;border:1px solid var(--border);text-align:center;font-size:.74rem;min-width:100px">Dias trabajados</th>'
    +'<th style="background:var(--surface);color:var(--text2);padding:9px 10px;border:1px solid var(--border);text-align:center;font-size:.74rem;min-width:100px">Horas totales</th>'
    +'<th style="background:var(--surface);color:var(--text2);padding:9px 10px;border:1px solid var(--border);text-align:center;font-size:.74rem;min-width:100px">Media h/dia</th>'
    +'<th style="background:var(--surface);color:var(--text2);padding:9px 10px;border:1px solid var(--border);text-align:center;font-size:.74rem;min-width:100px">Media h/semana</th>'
    +'</tr></thead>';
  var tb='<tbody>'; var lastR=null;
  all.forEach(function(s){
    if(s.role!==lastR){if(lastR!==null)tb+=grpSep(5);lastR=s.role;}
    var yH=0,yD=0; for(var mi=0;mi<12;mi++){var r=calcStaffHours(s.id,y,mi);yH+=r.h;yD+=r.d;} yH=Math.round(yH*10)/10;
    var avgD=yD>0?Math.round((yH/yD)*10)/10:0, avgW=Math.round((yH/52)*10)/10;
    tb+='<tr>'+stickyNC(s)
      +'<td style="'+cellSt(false)+'"><span style="font-size:.95rem;font-weight:700;color:var(--gold2)">'+yD+'</span></td>'
      +'<td style="'+cellSt(false)+'"><span style="font-size:.95rem;font-weight:700;color:var(--est-trabajo)">'+yH+'h</span></td>'
      +'<td style="'+cellSt(false)+'"><span style="font-size:.88rem;color:var(--text2)">'+avgD+'h</span></td>'
      +'<td style="'+cellSt(false)+'"><span style="font-size:.88rem;color:var(--text2)">'+avgW+'h</span></td>'
      +'</tr>';
  });
  tb+='</tbody>'; tbl.innerHTML=th+tb;
}
// ================================================================
// AUSENCIAS: VACACIONES, FESTIVOS Y BAJAS
// ================================================================
var ausFiltro = null;   /* null = se ven los cuatro tipos */

/* Al pulsar una ficha se ve solo ese tipo; al volver a pulsarla, todos. */
function filtrarAusencias(tipo){
  ausFiltro = (ausFiltro === tipo) ? null : tipo;
  renderAusencias();
}

var AUS_TIPOS = {
  vacaciones: {lbl:'Vacaciones', cls:'ev', ico:'\uD83C\uDFD6\uFE0F'},
  festivo:    {lbl:'Festivos',   cls:'ef', ico:'\uD83C\uDF89'},
  baja:       {lbl:'Bajas',      cls:'eb', ico:'B'},
  ausencia:   {lbl:'Ausencias',  cls:'ea', ico:'A'}
};

/* Agrupa los dias sueltos en tramos: 3,4,5 y 9 -> "3-5" y "9". Asi se
   lee "del 3 al 5" en vez de una lista larga de numeros.

   Cada dia lleva su fecha entera, no solo el numero: como el mes del
   horario puede terminar en el mes de al lado, un 30 y un 1 son dias
   seguidos y tienen que salir como un tramo, no como dos sueltos. */
function serie(dia){ return Date.UTC(dia.y, dia.m, dia.d) / 86400000; }
function tramos(dias){
  if (!dias.length) return [];
  var orden = dias.slice().sort(function(a,b){ return serie(a)-serie(b); });
  var salida = [], ini = orden[0], prev = orden[0];
  for (var i = 1; i < orden.length; i++) {
    if (serie(orden[i]) === serie(prev) + 1) { prev = orden[i]; continue; }
    salida.push([ini, prev]); ini = prev = orden[i];
  }
  salida.push([ini, prev]);
  return salida;
}
function textoTramos(dias, m){
  return tramos(dias).map(function(t){
    var a = etiquetaDia(t[0], m), b = etiquetaDia(t[1], m);
    return a === b ? a : a + '-' + b;
  }).join(', ');
}
/* El dia, con su mes cuando no es el de la fila: «31» o «1 mar». Lo de
   antes, «1/3», habia que descifrarlo. */
function diaConMes(dia, m){
  return dia.m === m ? String(dia.d)
       : dia.d + ' ' + MESES[dia.m].substring(0,3).toLowerCase();
}
/* «del 2 al 31», «del 2 al 1 mar», «el 9» o «los días 11, 18 y 25».
   El mes solo se nombra cuando hace falta: «del 1 al 4 oct», no «del 1
   oct al 4 oct». */
function textoTramosClaro(dias, m){
  var ts = tramos(dias);
  if (!ts.length) return '';
  var todoSueltos = ts.every(function(t){ return t[0].d === t[1].d && t[0].m === t[1].m; });
  var partes = ts.map(function(t){
    var a = t[0], b = t[1];
    if (a.d === b.d && a.m === b.m) return diaConMes(a, m);
    if (a.m === b.m) return 'del ' + a.d + ' al ' + diaConMes(b, m);
    return 'del ' + diaConMes(a, m) + ' al ' + diaConMes(b, m);
  });
  var texto = partes.length === 1 ? partes[0]
            : partes.slice(0, -1).join(', ') + ' y ' + partes[partes.length - 1];
  if (todoSueltos) return (partes.length === 1 ? 'el ' : 'los d\u00edas ') + texto;
  return texto;
}

/* Recoge las ausencias del mes en curso o de todo el año. */
function recogerAusencias(){
  var alcance = (document.getElementById('aus-alcance') || {}).value || 'mes';
  var meses = alcance === 'ano' ? [] : [curM];
  if (alcance === 'ano') for (var m = 0; m < 12; m++) meses.push(m);

  var porPersona = {};   // sid -> mes -> tipo -> [{y,m,d}]
  var totales = {vacaciones:0, festivo:0, baja:0, ausencia:0};

  staff().forEach(function(s){
    meses.forEach(function(m){
      // Los dias del mes del horario, que arranca el primer lunes y puede
      // acabar ya dentro del mes siguiente.
      diasDelMes(curY, m).forEach(function(dia){
        var c = ((((sched[dia.y] || {})[dia.m] || {})[s.id]) || {})[dia.d];
        if (!c || !AUS_TIPOS[c.estado]) return;
        porPersona[s.id] = porPersona[s.id] || {};
        porPersona[s.id][m] = porPersona[s.id][m] || {};
        (porPersona[s.id][m][c.estado] = porPersona[s.id][m][c.estado] || []).push(dia);
        totales[c.estado]++;
      });
    });
  });
  return {porPersona: porPersona, totales: totales, meses: meses, alcance: alcance};
}

function renderAusencias(){
  var tbl = document.getElementById('austbl'); if (!tbl) return;
  var datos = recogerAusencias();
  ponerChapa('aus-mes', datos.alcance === 'ano' ? 'Todo ' + curY : rotuloMes(curY, curM));

  // Fichas de recuento
  var caja = document.getElementById('aus-resumen');
  if (caja) {
    caja.innerHTML = Object.keys(AUS_TIPOS).map(function(k){
      var n = datos.totales[k];
      var elegida = (ausFiltro === k);
      var apagada = (ausFiltro && !elegida);
      return '<div class="tb ' + AUS_TIPOS[k].cls + ' aus-ficha" data-tipo="' + k + '"' +
             ' title="' + (elegida ? 'Quitar el filtro' : 'Ver solo ' + AUS_TIPOS[k].lbl.toLowerCase()) + '"' +
             ' style="cursor:pointer;padding:7px 12px;transition:opacity .15s,box-shadow .15s;' +
             (elegida ? 'box-shadow:0 0 0 2px currentColor;' : '') +
             (apagada ? 'opacity:.4;' : '') + '">' +
             '<span style="font-size:1.05rem;font-weight:700">' + n + '</span>' +
             '<span style="margin-left:5px;font-weight:500">' + AUS_TIPOS[k].lbl + '</span></div>';
    }).join('') +
    (ausFiltro
      ? '<button onclick="filtrarAusencias(null)" style="background:none;border:1px solid var(--border);' +
        'color:var(--text2);border-radius:14px;padding:5px 12px;cursor:pointer;font-family:inherit;' +
        'font-size:.72rem;align-self:center">\u2715 Ver todo</button>'
      : '');
    caja.querySelectorAll('.aus-ficha').forEach(function(f){
      f.addEventListener('click', function(){ filtrarAusencias(f.getAttribute('data-tipo')); });
    });
  }

  /* Con un tipo elegido solo sale esa columna y solo quien lo tenga.
     Sin filtro, la plantilla entera con los cuatro tipos. */
  var tipos = ausFiltro ? [ausFiltro] : Object.keys(AUS_TIPOS);
  var todos = visibleStaff();
  if (ausFiltro) {
    todos = todos.filter(function(s){
      var porMes = datos.porPersona[s.id];
      if (!porMes) return false;
      return Object.keys(porMes).some(function(m){
        return (porMes[m][ausFiltro] || []).length > 0;
      });
    });
    if (!todos.length) {
      tbl.innerHTML = '<tbody><tr><td style="padding:26px 4px;text-align:center;color:var(--text2)">' +
        'Nadie tiene ' + AUS_TIPOS[ausFiltro].lbl.toLowerCase() + ' ' +
        (datos.alcance === 'ano' ? 'en ' + curY : 'en ' + MESES[curM] + ' (' + rangoDelMes(curY, curM) + ')') + '.</td></tr></tbody>';
      return;
    }
  }
  if (!todos.length) {
    tbl.innerHTML = '<tbody><tr><td style="padding:26px 4px;text-align:center;color:var(--text2)">' +
      'Aun no hay personal dado de alta.</td></tr></tbody>';
    return;
  }

  var th = '<thead><tr>' +
    '<th style="background:var(--surface);color:var(--gold);font-family:Playfair Display,serif;font-size:.82rem;' +
    'padding:5px 7px;border:1px solid var(--border);text-align:left;position:sticky;left:0;z-index:10;white-space:nowrap">Personal</th>' +
    (datos.alcance === 'ano'
      ? '<th style="background:var(--surface);color:var(--text2);padding:9px 10px;border:1px solid var(--border);text-align:left;font-size:.74rem;min-width:80px">Mes</th>'
      : '') +
    tipos.map(function(k){
      return '<th style="background:var(--surface);color:var(--text2);padding:9px 10px;border:1px solid var(--border);' +
             'text-align:left;font-size:.74rem;min-width:120px">' + AUS_TIPOS[k].lbl + '</th>';
    }).join('') +
    '<th style="background:var(--total-bg);color:var(--gold2);padding:9px 10px;border:1px solid var(--border);' +
    'text-align:center;font-size:.74rem;min-width:70px">Días</th></tr></thead>';

  var columnas = tipos.length + (datos.alcance === 'ano' ? 2 : 1) + 1;
  var tb = '<tbody>';
  var ultimoRol = null;

  function celdaNombre(s, filas){
    return '<td' + (filas > 1 ? ' rowspan="' + filas + '"' : '') +
           ' style="background:var(--surface);position:sticky;left:0;z-index:5;' +
           'padding:7px 12px;border:1px solid var(--border);vertical-align:top">' +
           '<span style="color:' + RCOL[s.role] + ';font-weight:600;font-size:.8rem">' + s.name + '</span>' +
           '<span class="rt r' + s.role + '" style="margin-left:3px">' + RLBL[s.role] + '</span></td>';
  }
  function celdasTipos(porTipo, mes){
    var total = 0;
    var html = tipos.map(function(k){
      var dias = (porTipo && porTipo[k]) || [];
      total += dias.length;
      return '<td style="padding:8px 12px;border:1px solid var(--border)">' +
             (dias.length
               ? '<span class="tb ' + AUS_TIPOS[k].cls + '" style="cursor:default;font-size:.82rem;padding:4px 9px" ' +
                 'title="' + AUS_TIPOS[k].lbl + ': ' + dias.length + (dias.length===1?' dia':' dias') + '">' +
                 textoTramosClaro(dias, mes) +
                 ' <span style="opacity:.75;margin-left:6px">&middot; ' + dias.length +
                 (dias.length === 1 ? ' d\u00eda' : ' d\u00edas') + '</span></span>'
               : '<span style="color:var(--border)">·</span>') +
             '</td>';
    }).join('');
    html += '<td style="background:var(--total-bg);padding:7px 10px;border:1px solid var(--border);text-align:center">' +
            (total
              ? '<span style="font-size:.9rem;font-weight:700;color:var(--gold2)">' + total + '</span>'
              : '<span style="color:var(--border)">·</span>') + '</td>';
    return html;
  }

  todos.forEach(function(s){
    if (s.role !== ultimoRol) {
      if (ultimoRol !== null) tb += '<tr><td colspan="' + columnas + '" style="height:3px;background:var(--border);padding:0;border:none"></td></tr>';
      ultimoRol = s.role;
    }
    var porMes = datos.porPersona[s.id];
    var mesesConAlgo = porMes ? Object.keys(porMes).map(Number).sort(function(a,b){ return a-b; }) : [];
    if (ausFiltro) {
      mesesConAlgo = mesesConAlgo.filter(function(m){ return (porMes[m][ausFiltro] || []).length > 0; });
    }

    if (!mesesConAlgo.length) {
      // Sin nada: sale igualmente, para tener la plantilla completa
      tb += '<tr>' + celdaNombre(s, 1) +
            (datos.alcance === 'ano'
              ? '<td style="padding:7px 10px;border:1px solid var(--border);color:var(--border)">—</td>'
              : '') +
            celdasTipos(null, curM) + '</tr>';
      return;
    }
    mesesConAlgo.forEach(function(m, idx){
      tb += '<tr>';
      if (idx === 0) tb += celdaNombre(s, mesesConAlgo.length);
      if (datos.alcance === 'ano') {
        tb += '<td style="padding:7px 10px;border:1px solid var(--border);color:var(--text2);white-space:nowrap">' +
              MESES[m] + '</td>';
      }
      tb += celdasTipos(porMes[m], m) + '</tr>';
    });
  });
  tb += '</tbody>';
  tbl.innerHTML = th + tb;
}


// ================================================================
// CUADRANTE DE VACACIONES, FESTIVOS, BAJAS Y AUSENCIAS
// ================================================================
// Un cuadrante de dias sueltos, sin horas ni turnos ni temporada: se
// elige arriba que se esta poniendo (vacaciones, festivo, baja o
// ausencia) y se van pulsando los dias.
//
// Y lo que se marca aqui ES el horario: se guarda en el mismo sitio que
// los turnos (`sched`), asi que el dia sale solo en el cuadrante del
// mes, en el de la semana, en el recuento de ausencias y en el horario
// que se manda por WhatsApp. No hay que apuntarlo dos veces.
var VAC_TIPOS = ['vacaciones','festivo','baja','ausencia'];
var VAC_EST = {
  vacaciones: {letra:'V', lbl:'Vacaciones', uno:'Vacaciones', bg:'var(--est-vacaciones-lleno)', col:'var(--est-vacaciones-txt)', puro:'var(--est-vacaciones)'},
  festivo:    {letra:'F', lbl:'Festivos',   uno:'Festivo',    bg:'var(--est-festivo-lleno)',    col:'var(--est-festivo-txt)',    puro:'var(--est-festivo)'},
  baja:       {letra:'B', lbl:'Bajas',      uno:'Baja',       bg:'var(--est-baja-lleno)',       col:'var(--est-baja-txt)',       puro:'var(--est-baja)'},
  ausencia:   {letra:'A', lbl:'Ausencias',  uno:'Ausencia',   bg:'var(--est-ausencia-lleno)',   col:'var(--est-ausencia-txt)',   puro:'var(--est-ausencia)'}
};
// Lo que se esta poniendo ahora mismo al pulsar un dia.
var vacTipo = 'vacaciones';
function setVacTipo(t){ if (!VAC_EST[t]) return; vacTipo = t; renderVacaciones(); }
// El cuadrante se mira por meses —donde se ponen los dias— o el año
// entero de un vistazo: una fila por persona y una columna por mes.
var vacVista = 'mes';
try { if (localStorage.getItem('rvacvista') === 'ano') vacVista = 'ano'; } catch(e){}
function setVacVista(v){
  vacVista = (v === 'ano') ? 'ano' : 'mes';
  try { localStorage.setItem('rvacvista', vacVista); } catch(e){}
  renderVacaciones();
}
// Los dias de vacaciones que le tocan a cada uno al año. Van en su ficha
// del personal; mientras no se ponga, no se cuenta lo que queda.
function vacDelAno(s){ var n = +s.vacAno; return n > 0 ? n : null; }
function setVacDelAno(sid, val){
  var n = Math.max(0, Math.round(+String(val).replace(',', '.') || 0));
  staff().forEach(function(s){ if (s.id === sid) s.vacAno = n || null; });
  save();
  renderVacaciones();
}
function irAlMesVac(m){
  vacVista = 'mes';
  try { localStorage.setItem('rvacvista', 'mes'); } catch(e){}
  selMonth(m);
}

// La celda del horario de un dia cualquiera, sin tocar el mes en curso.
function celdaDe(sid, dia){
  return ((((sched[dia.y] || {})[dia.m] || {})[sid]) || {})[dia.d] || null;
}
function estadoDe(sid, dia){
  var c = celdaDe(sid, dia);
  return c && c.estado ? c.estado : 'libre';
}
/* Los dias de un tipo que tiene alguien en el mes que se esta viendo,
   dichos en cristiano: «del 4 al 27», «el 9» o «4-10, 15-27». Un numero
   suelto no dice nada; lo que se quiere saber es cuando se va y cuando
   vuelve. Los tramos los arma `tramos()`, el de las ausencias. */
function diasDeTipo(sid, dias, tipo){
  return dias.filter(function(dia){ return estadoDe(sid, dia) === tipo; });
}
function cuandoTexto(suyos, mes){
  return textoTramosClaro(suyos, mes);
}

// Cuantos dias de un tipo tiene alguien en un mes del horario.
function diasTipoMes(sid, y, m, tipo){
  var n = 0;
  diasDelMes(y, m).forEach(function(dia){ if (estadoDe(sid, dia) === tipo) n++; });
  return n;
}
function diasTipoAno(sid, y, tipo){
  var n = 0;
  for (var m = 0; m < 12; m++) n += diasTipoMes(sid, y, m, tipo);
  return n;
}

// Un toque pone el dia del tipo elegido y otro toque, del mismo tipo, lo
// quita. Si el dia tenia un turno con horas, el turno se va: estar de
// vacaciones y trabajar a la vez no puede ser, y se avisa de lo que se
// ha llevado por delante.
/* ── Arrastrar para poner o quitar muchos días de una vez ───────────
   Se pulsa un día y, sin soltar, se corre por la fila: todos los días
   por los que se pasa se ponen (o se quitan, si el primero ya lo tenía).
   Un toque solo sigue siendo un día, como antes. Va sólo por la fila de
   la persona en la que se empieza, para no tocar a otro sin querer.
   Funciona con el ratón y con el dedo. */
var vacArrastre = null;
function vacCeldaEn(x, y){
  var el = document.elementFromPoint(x, y);
  return el && el.closest ? el.closest('td[data-vac]') : null;
}
function vacPartes(td){ var p = td.getAttribute('data-vac').split('|'); return {sid:p[0], y:+p[1], m:+p[2], d:+p[3]}; }
function vacPintarPrevia(td){
  var e = VAC_EST[vacTipo];
  if (vacArrastre.accion === 'poner') {
    td.style.background = e.bg; td.style.color = e.col; td.style.opacity = '1';
    td.textContent = e.letra;
  } else {
    td.style.background = 'transparent'; td.style.color = 'transparent'; td.textContent = '';
  }
  td.style.outline = '2px solid var(--gold)'; td.style.outlineOffset = '-2px';
}
function vacSumar(td){
  if (!vacArrastre || !td) return;
  var p = vacPartes(td);
  if (p.sid !== vacArrastre.sid) return;
  var k = p.y + '-' + p.m + '-' + p.d;
  if (vacArrastre.vistos[k]) return;
  // Del primero al de ahora, sin saltarse ninguno aunque se corra deprisa.
  var fila = td.parentNode;
  var todas = Array.prototype.slice.call(fila.querySelectorAll('td[data-vac]'));
  var a = todas.indexOf(vacArrastre.primera), b = todas.indexOf(td);
  if (a < 0 || b < 0) return;
  var desde = Math.min(a, b), hasta = Math.max(a, b);
  for (var i = desde; i <= hasta; i++) {
    var c = todas[i], q = vacPartes(c), kk = q.y + '-' + q.m + '-' + q.d;
    if (vacArrastre.vistos[kk]) continue;
    vacArrastre.vistos[kk] = q; vacPintarPrevia(c);
  }
}
function vacEmpezar(td){
  var p = vacPartes(td);
  var celda = celdaDe(p.sid, {y:p.y, m:p.m, d:p.d});
  var est = celda && celda.estado ? celda.estado : 'libre';
  vacArrastre = {sid:p.sid, accion:(est === vacTipo ? 'quitar' : 'poner'), vistos:{}, primera:td};
  vacSumar(td);
}
/* Con el dedo, deslizar mueve la tabla y un toque marca un día. Para
   muchos días de golpe está «Varios días»: se toca el primero y el
   último de la misma persona, y se ponen (o se quitan, si el primero ya
   lo tenía) todos los de en medio. */
var vacVarios = false, vacInicio = null;
function vacTd(k){ return document.querySelector('td[data-vac="' + k + '"]'); }
function toggleVacVarios(){
  vacVarios = !vacVarios; vacQuitarInicio();
  renderVacaciones();
  toast(vacVarios ? 'Toca el primer día y luego el último' : 'Varios días: desactivado');
}
function vacQuitarInicio(){
  if (vacInicio) { var t = vacTd(vacInicio); if (t) { t.style.boxShadow = ''; } }
  vacInicio = null;
}
function vacToqueVarios(td){
  var k = td.getAttribute('data-vac');
  if (!vacInicio) {
    vacInicio = k;
    td.style.boxShadow = 'inset 0 0 0 3px var(--gold)';
    toast('Ahora toca el último día');
    return;
  }
  var tdIni = vacTd(vacInicio);
  if (!tdIni || vacPartes(tdIni).sid !== vacPartes(td).sid) {
    vacQuitarInicio(); vacToqueVarios(td);   // otra persona: se empieza de nuevo desde aquí
    return;
  }
  vacInicio = null; vacVarios = false;
  vacEmpezar(tdIni); vacSumar(td); vacTerminar();
}
var vacToque = null;
document.addEventListener('pointerdown', function(ev){
  var td = ev.target && ev.target.closest ? ev.target.closest('td[data-vac]') : null;
  if (!td || (ev.button != null && ev.button > 0)) return;
  if (ev.pointerType === 'touch' || vacVarios) {
    vacToque = {td:td, x:ev.clientX, y:ev.clientY};
    if (ev.pointerType !== 'touch') ev.preventDefault();
    return;
  }
  ev.preventDefault();
  vacEmpezar(td);
});
document.addEventListener('pointermove', function(ev){
  if (vacToque) {
    if (Math.abs(ev.clientX - vacToque.x) > 10 || Math.abs(ev.clientY - vacToque.y) > 10) vacToque = null;
    return;
  }
  if (!vacArrastre) return;
  vacSumar(vacCeldaEn(ev.clientX, ev.clientY));
});
function vacTerminar(){
  if (!vacArrastre) return;
  var a = vacArrastre; vacArrastre = null;
  var lista = Object.keys(a.vistos).map(function(k){ return a.vistos[k]; });
  if (lista.length === 1) { var u = lista[0]; marcarDiaVac(u.sid, u.y, u.m, u.d); return; }
  var savedM = curM, savedY = curY, quitados = 0;
  lista.forEach(function(q){
    var celda = celdaDe(q.sid, {y:q.y, m:q.m, d:q.d});
    var est = celda && celda.estado ? celda.estado : 'libre';
    if (a.accion === 'quitar') {
      if (est !== vacTipo) return;
      var mes = (sched[q.y] || {})[q.m] || {};
      if (mes[q.sid]) delete mes[q.sid][q.d];
    } else {
      if (est === vacTipo) return;
      if (est === 'trabajo' && celda && celda.inicio) quitados++;
      if (!sched[q.y]) sched[q.y] = {};
      if (!sched[q.y][q.m]) sched[q.y][q.m] = {};
      if (!sched[q.y][q.m][q.sid]) sched[q.y][q.m][q.sid] = {};
      sched[q.y][q.m][q.sid][q.d] = {estado: vacTipo, nota: (celda && celda.nota) || ''};
    }
  });
  curM = savedM; curY = savedY;
  save();
  toast(VAC_EST[vacTipo].uno + ': ' + lista.length + ' días ' + (a.accion === 'quitar' ? 'quitados' : 'puestos') +
        (quitados ? ' (se han quitado ' + quitados + (quitados === 1 ? ' turno)' : ' turnos)') : ''));
  renderTable(); renderCov(); renderHours(); renderAusencias(); renderVacaciones(); pegarCabeceras();
}
document.addEventListener('pointerup', function(ev){
  if (vacToque) {
    var t = vacToque; vacToque = null;
    if (vacVarios) { vacToqueVarios(t.td); return; }
    var u = vacPartes(t.td); marcarDiaVac(u.sid, u.y, u.m, u.d);
    return;
  }
  vacTerminar();
});
document.addEventListener('pointercancel', function(){
  if (vacToque) { vacToque = null; return; }
  vacTerminar();
});

function marcarDiaVac(sid, y, m, d){
  var dia = {y:y, m:m, d:d};
  var celda = celdaDe(sid, dia);
  var est   = celda && celda.estado ? celda.estado : 'libre';
  var savedM = curM, savedY = curY;
  curM = m; curY = y;
  if (est === vacTipo) {
    var mes = (sched[y] || {})[m] || {};
    if (mes[sid]) delete mes[sid][d];
    save();
    curM = savedM; curY = savedY;
    toast(VAC_EST[vacTipo].uno + ' quitado - dia ' + etiquetaDia(dia, curM));
  } else {
    var teniaTurno = (est === 'trabajo' && celda && celda.inicio) ? textoTurno(celda) : '';
    sc(sid, d, {estado: vacTipo, nota: (celda && celda.nota) || ''});
    curM = savedM; curY = savedY;
    toast(VAC_EST[vacTipo].uno + ' - dia ' + etiquetaDia(dia, curM) +
          (teniaTurno ? ' (se ha quitado el turno ' + teniaTurno + ')' : ''));
  }
  // Se repinta todo, que esto ya es el horario: el mes, la semana, la
  // cobertura, las horas y el recuento de ausencias.
  renderTable(); renderCov(); renderHours(); renderAusencias(); renderVacaciones(); pegarCabeceras();
}

// ----------------------------------------------------------------
// LO QUE HABIA EN EL CAJON VIEJO
// ----------------------------------------------------------------
// Antes el cuadrante guardaba las vacaciones aparte, en `vac` ('rvac'),
// sin que el horario se enterara. Esas vacaciones se pasan al horario
// una sola vez, y solo a los dias que esten libres: si en un dia ya hay
// algo puesto a mano, manda el horario. El cajon viejo se queda como
// estaba, por si acaso.
function migrarVacacionesViejas(){
  try { if (localStorage.getItem('rvacmig') === '1') return; } catch(e){}
  var pasadas = 0;
  Object.keys(vac || {}).forEach(function(y){
    Object.keys(vac[y] || {}).forEach(function(m){
      Object.keys(vac[y][m] || {}).forEach(function(sid){
        Object.keys(vac[y][m][sid] || {}).forEach(function(d){
          if (!vac[y][m][sid][d]) return;
          if (!sched[y])           sched[y] = {};
          if (!sched[y][m])        sched[y][m] = {};
          if (!sched[y][m][sid])   sched[y][m][sid] = {};
          if (sched[y][m][sid][d]) return;     // en el horario ya hay algo
          sched[y][m][sid][d] = {estado:'vacaciones', nota:''};
          pasadas++;
        });
      });
    });
  });
  if (pasadas) save();
  try { localStorage.setItem('rvacmig', '1'); } catch(e){}
  return pasadas;
}

// ================================================================
// PEGAR EL CUADRO DEL ANO
// ================================================================
// El cuadro de vacaciones de siempre, el de la hoja de calculo: una
// fila por persona, una columna por dia y una V, una B o una A en los
// dias que toque. Se pega tal cual, con sus doce meses, y cada marca
// se pone en el horario donde corresponde.
//
// De la hoja se leen tres cosas: el nombre del mes, la fila de los
// numeros de los dias -que dice que columna es cada dia- y las filas
// de las personas. La fila de abajo, la de cuanta gente queda, se
// deja pasar: son numeros sueltos, no marcas.
var MESES_LARGOS = ['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO',
                    'AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE'];
var MARCAS = {
  'V':'vacaciones', 'VAC':'vacaciones',
  'B':'baja', 'BAJA':'baja',
  'A':'ausencia', 'AUS':'ausencia',
  'F':'festivo', 'FES':'festivo'
};
var pegadoLeido = null;   // lo ultimo que se ha repasado

function sinTildes(t){
  return String(t==null?'':t).toUpperCase()
    .replace(/[ÁÀÄÂ]/g,'A').replace(/[ÉÈËÊ]/g,'E').replace(/[ÍÌÏÎ]/g,'I')
    .replace(/[ÓÒÖÔ]/g,'O').replace(/[ÚÙÜÛ]/g,'U').replace(/Ñ/g,'N')
    .replace(/[^A-Z0-9]/g,'');
}
function quienEs(nombre){
  var n = sinTildes(nombre);
  if (!n) return null;
  var todos = staff();
  for (var i=0;i<todos.length;i++) if (sinTildes(todos[i].name) === n) return todos[i];
  for (var j=0;j<todos.length;j++){             // por si acaso, por el principio
    var m = sinTildes(todos[j].name);
    if (m && (m.indexOf(n)===0 || n.indexOf(m)===0)) return todos[j];
  }
  return null;
}

/* Lee el texto pegado y devuelve lo que ha entendido, sin tocar nada. */
function leerCuadroAno(texto, ano){
  var lineas = String(texto||'').split(/\r?\n/);
  var mesAhora = -1, columnas = null;
  var marcas = [], desconocidos = {}, sueltas = {}, meses = {};

  lineas.forEach(function(linea){
    var celdas = linea.split('\t');
    var limpias = celdas.map(function(c){ return String(c||'').trim(); });
    var conAlgo = limpias.filter(function(c){ return c; });
    if (!conAlgo.length) return;

    // 1. El nombre de un mes en cualquier celda manda: empieza bloque
    for (var i=0;i<limpias.length;i++){
      var idx = MESES_LARGOS.indexOf(sinTildes(limpias[i]));
      if (idx >= 0){ mesAhora = idx; columnas = null; }
    }
    if (mesAhora < 0) return;

    // 2. La fila de los numeros de los dias: 1, 2, 3... hasta el final
    //    del mes. Se cuenta por la posicion, no por lo que ponga en la
    //    celda: en su hoja hay algun 25 escrito como 2, y asi el dia
    //    cae igual donde le toca. Lo que venga despues del ultimo dia
    //    del mes -los totales de la derecha- se queda fuera.
    //    Empieza donde haya un 1 con nada delante -asi no se confunde con
    //    la fila de una persona- y termina en el ultimo dia del mes. Lo
    //    que venga detras (TOTAL, los acumulados) se queda fuera.
    var arranque = -1;
    for (var a=0;a<limpias.length;a++){
      if (!limpias[a]) continue;
      arranque = (limpias[a] === '1') ? a : -1;
      break;
    }
    if (arranque >= 0){
      var cuantosDias = new Date(ano, mesAhora+1, 0).getDate();
      var mapa = {}, toca = 1;
      for (var c=arranque;c<limpias.length && toca<=cuantosDias;c++){
        if (!limpias[c]) continue;                       // hueco: se salta
        if (!/^[0-9]{1,2}$/.test(limpias[c])) break;     // TOTAL y demas: se acabo
        mapa[c] = toca; toca++;
      }
      if (toca > 20){ columnas = mapa; return; }
    }
    if (!columnas) return;

    // 3. Fila de persona: nombre en la primera celda con letras
    var nombre = '';
    for (var k=0;k<limpias.length;k++){
      if (columnas[k] !== undefined) break;
      if (/[A-Za-zÁÉÍÓÚÑ]/.test(limpias[k])){ nombre = limpias[k]; break; }
    }
    if (!nombre) return;                                   // fila de cobertura
    if (MESES_LARGOS.indexOf(sinTildes(nombre)) >= 0) return;
    if (/^(TOTAL|VACACIONES|BAJA|PERSONAL|SEMANA|DIA)/.test(sinTildes(nombre))) return;

    var quien = quienEs(nombre);
    var dellRow = 0;
    Object.keys(columnas).forEach(function(col){
      var marca = sinTildes(limpias[col] || '');
      if (!marca) return;
      var estado = MARCAS[marca];
      if (!estado){
        if (marca.length <= 4) sueltas[marca] = (sueltas[marca]||0) + 1;
        return;
      }
      dellRow++;
      if (!quien){ desconocidos[nombre] = (desconocidos[nombre]||0) + 1; return; }
      marcas.push({sid:quien.id, quien:quien.name, mes:mesAhora,
                   dia:columnas[col], estado:estado});
      meses[mesAhora] = true;
    });
    if (dellRow && !quien) desconocidos[nombre] = desconocidos[nombre] || dellRow;
  });

  // Lo que ya hay puesto en esos dias
  var pisaTurnos = 0, yaIgual = 0, cambian = 0;
  marcas.forEach(function(m){
    var celda = (((sched[ano]||{})[m.mes]||{})[m.sid]||{})[m.dia] || null;
    var est = celda && celda.estado ? celda.estado : (celda && celda.ini ? 'trabajo' : 'libre');
    if (celda && celda.ini) { pisaTurnos++; m.pisa = true; }
    else if (est === m.estado) yaIgual++;
    else cambian++;
  });

  return {marcas:marcas, desconocidos:desconocidos, sueltas:sueltas,
          meses:Object.keys(meses).length, pisaTurnos:pisaTurnos,
          yaIgual:yaIgual, cambian:cambian, ano:ano};
}

/* Cuenta por persona y por tipo, para enseñarlo antes de tocar nada. */
function resumenPegado(leido){
  var por = {};
  leido.marcas.forEach(function(m){
    if (!por[m.quien]) por[m.quien] = {vacaciones:0, baja:0, ausencia:0, festivo:0};
    por[m.quien][m.estado]++;
  });
  return por;
}

function abrirPegarAno(){
  var ta = document.getElementById('pega-texto');
  var an = document.getElementById('pega-ano');
  if (ta) ta.value = '';
  if (an) an.value = curY;
  var res = document.getElementById('pega-resumen');
  if (res) res.innerHTML = '<div style="color:var(--text2);font-size:.74rem">' +
    'Copia el cuadro entero de la hoja de calculo -los doce meses si quieres- y pegalo aqui.</div>';
  pegadoLeido = null;
  var ov = document.getElementById('pegaov'); if (ov) ov.classList.add('show');
  if (ta) setTimeout(function(){ ta.focus(); }, 60);
}
function cerrarPegarAno(){
  var ov = document.getElementById('pegaov'); if (ov) ov.classList.remove('show');
}

function repasarPegado(){
  var ta = document.getElementById('pega-texto');
  var an = document.getElementById('pega-ano');
  var res = document.getElementById('pega-resumen');
  if (!ta || !res) return;
  var ano = parseInt(an && an.value, 10) || curY;
  var leido = leerCuadroAno(ta.value, ano);
  pegadoLeido = leido;

  if (!leido.marcas.length && !Object.keys(leido.desconocidos).length){
    res.innerHTML = '<div style="color:#e87c6f;font-size:.76rem">No he encontrado ningun mes con marcas. ' +
      'Tiene que llevar el nombre del mes, la fila con los numeros de los dias y debajo las filas de la gente.</div>';
    return;
  }

  var por = resumenPegado(leido);
  var filas = Object.keys(por).map(function(n){
    var c = por[n];
    var trozos = [];
    if (c.vacaciones) trozos.push('<span style="color:var(--est-vacaciones-txt,#8fcdf0)">' + c.vacaciones + ' vacaciones</span>');
    if (c.baja)       trozos.push('<span style="color:#c48ae0">' + c.baja + ' de baja</span>');
    if (c.ausencia)   trozos.push('<span style="color:#f0a070">' + c.ausencia + ' ausencias</span>');
    if (c.festivo)    trozos.push('<span style="color:#e87c6f">' + c.festivo + ' festivos</span>');
    return '<tr><td style="padding:3px 10px 3px 0;font-weight:700;white-space:nowrap">' + esc(n) + '</td>' +
           '<td style="padding:3px 0;color:var(--text2)">' + trozos.join(' &middot; ') + '</td></tr>';
  }).join('');

  var extra = '';
  var desc = Object.keys(leido.desconocidos);
  if (desc.length){
    extra += '<div style="margin-top:10px;padding:8px 10px;border:1px solid rgba(232,124,111,.4);border-radius:7px;' +
      'background:rgba(232,124,111,.09);font-size:.72rem;color:#e87c6f">Estos nombres no estan en el personal, ' +
      'asi que sus dias no los pongo: <b>' + desc.map(esc).join(', ') + '</b>. Dalos de alta en Personal y vuelve a pegarlo.</div>';
  }
  var otras = Object.keys(leido.sueltas);
  if (otras.length){
    extra += '<div style="margin-top:8px;font-size:.7rem;color:var(--text2)">Marcas que no entiendo y dejo fuera: ' +
      otras.map(function(x){ return '<b>' + esc(x) + '</b> (' + leido.sueltas[x] + ')'; }).join(', ') + '.</div>';
  }
  if (leido.pisaTurnos){
    extra += '<div style="margin-top:8px;font-size:.7rem;color:#e0b168">Ojo: ' + leido.pisaTurnos +
      ' de esos dias tienen turno puesto. Si sigo, el turno se va: no se puede estar de vacaciones y trabajar.</div>';
  }
  if (leido.yaIgual){
    extra += '<div style="margin-top:8px;font-size:.7rem;color:var(--text2)">' + leido.yaIgual +
      ' dias ya estaban igual; esos se quedan como estan.</div>';
  }

  res.innerHTML =
    '<div style="font-size:.76rem;margin-bottom:8px;color:var(--gold2)">' +
      leido.marcas.length + ' dias en ' + leido.meses + ' meses de ' + leido.ano + '</div>' +
    '<table style="font-size:.74rem;border-collapse:collapse;width:100%">' + filas + '</table>' + extra;
}

function aplicarPegado(){
  if (!pegadoLeido || !pegadoLeido.marcas.length){ repasarPegado(); return; }
  var leido = pegadoLeido, ano = leido.ano, puestos = 0, turnosFuera = 0;

  leido.marcas.forEach(function(m){
    if (!sched[ano]) sched[ano] = {};
    if (!sched[ano][m.mes]) sched[ano][m.mes] = {};
    if (!sched[ano][m.mes][m.sid]) sched[ano][m.mes][m.sid] = {};
    var antes = sched[ano][m.mes][m.sid][m.dia];
    if (antes && antes.ini) turnosFuera++;
    sched[ano][m.mes][m.sid][m.dia] = {estado:m.estado, nota:(antes && antes.nota) || ''};
    puestos++;
  });

  save();
  cerrarPegarAno();
  renderAll();
  toast(puestos + ' dias puestos en el horario de ' + ano +
        (turnosFuera ? ' (' + turnosFuera + ' turnos se han quitado)' : ''));
}

/* Al cambiar algo en las fiestas el cuadro se vuelve a pintar entero.
   Se guarda donde estaba (de lado y de arriba abajo) y se deja igual:
   que no vuelva al principio. */
function renderVacaciones(){
  var tbl = document.getElementById('vactbl'); if (!tbl) return renderVacaciones0();
  var caja = tbl.parentNode, x = caja ? caja.scrollLeft : 0, yv = window.scrollY;
  var clave = vacVista + '|' + curY + '|' + curM, igual = (renderVacaciones._clave === clave);
  if (!igual) vacAnoScroll = null;          /* otra vista o año: a la semana de hoy */
  renderVacaciones0();
  renderVacaciones._clave = clave;
  if (caja && igual) { caja.scrollLeft = x; window.scrollTo(window.scrollX, yv); }
}
function renderVacaciones0(){
  var tbl = document.getElementById('vactbl'); if (!tbl) return;
  var dias = diasDelMes(curY, curM);
  var hoy  = new Date();
  var all  = visibleStaff();

  ponerChapa('vac-rango', rotuloMes(curY, curM));

  // Los botones de que se esta poniendo.
  var barra = document.getElementById('vac-tipos');
  var boton = function(v, txt){
    var on = (vacVista === v);
    return '<button onclick="setVacVista(\'' + v + '\')" ' +
      'style="cursor:pointer;font-family:inherit;font-size:.74rem;font-weight:700;padding:5px 14px;' +
      'border:1px solid ' + (on ? 'var(--gold)' : 'var(--border)') + ';' +
      'background:' + (on ? 'var(--gold)' : 'transparent') + ';color:' + (on ? 'var(--bg)' : 'var(--text2)') + ';' +
      (v === 'mes' ? 'border-radius:14px 0 0 14px;' : 'border-radius:0 14px 14px 0;margin-left:-1px;') + '">' + txt + '</button>';
  };
  if (barra) {
    /* Mes / Año va en la barra del titulo, que se queda pegada arriba
       al bajar: asi se ve siempre. */
    var vista = document.getElementById('vac-vista');
    if (vista) vista.innerHTML = boton('mes', 'Mes') + boton('ano', 'A&ntilde;o ' + curY) + flechasAnoVac();
    barra.innerHTML = (vista ? '' : '<span style="display:inline-flex;margin-right:10px">' +
      boton('mes', 'Mes') + boton('ano', 'A&ntilde;o ' + curY) + '</span>') +
      VAC_TIPOS.map(function(t){
      var e = VAC_EST[t], on = (t === vacTipo);
      return '<button onclick="setVacTipo(\'' + t + '\')" ' +
        'title="Poner ' + e.uno.toLowerCase() + ' al pulsar un dia" ' +
        'style="cursor:pointer;font-family:inherit;font-size:.74rem;font-weight:600;padding:5px 12px;' +
        'border-radius:14px;border:1px solid ' + (on ? e.puro : 'var(--border)') + ';' +
        'background:' + (on ? e.bg : 'transparent') + ';color:' + (on ? e.col : 'var(--text2)') + ';">' +
        '<span style="font-weight:900">' + e.letra + '</span> ' + e.uno + '</button>';
    }).join('') +
      '<button onclick="toggleVacVarios()" title="Toca el primer día y el último: se ponen o se quitan todos los de en medio" ' +
        'style="cursor:pointer;font-family:inherit;font-size:.74rem;font-weight:700;padding:5px 12px;border-radius:14px;' +
        'border:1px ' + (vacVarios ? 'solid var(--gold)' : 'dashed var(--border)') + ';' +
        'background:' + (vacVarios ? 'var(--gold)' : 'transparent') + ';color:' + (vacVarios ? 'var(--bg)' : 'var(--text2)') + ';">' +
        '&#8596; Varios d&iacute;as' + (vacVarios ? ' &middot; activo' : '') + '</button>' +
      '<button onclick="abrirVacas()" title="Repartir las vacaciones del año con tus reglas" ' +
        'style="cursor:pointer;font-family:inherit;font-size:.74rem;font-weight:700;padding:5px 12px;border-radius:14px;' +
        'border:1px solid var(--gold);background:rgba(201,168,76,.12);color:var(--gold2)">&#127958;&#65039; Repartir vacaciones</button>' +
      '<span style="margin-left:auto;align-self:center">' + leyendaFiestas() + '</span>';
  }

  if (!all.length) {
    tbl.innerHTML = '<tbody><tr><td style="padding:26px 4px;text-align:center;color:var(--text2)">' +
      'Aun no hay personal dado de alta.</td></tr></tbody>';
    return;
  }

  var resumenV = document.getElementById('vac-resumen');
  if (resumenV) resumenV.style.display = 'none';
  var leyenda = document.getElementById('vac-leyenda');
  if (leyenda) leyenda.style.display = (vacVista === 'ano') ? 'none' : 'flex';
  // En el año el cuadro va pegado al borde de su caja: con el margen
  // de dentro, los dias que pasan por debajo de los nombres asomaban.
  var cajaV = tbl.parentNode;
  if (cajaV) { cajaV.style.padding = (vacVista === 'ano') ? '12px 0 0' : '12px 20px 0';
               cajaV.style.margin  = (vacVista === 'ano') ? '0 20px' : '0'; }
  if (vacVista === 'ano') { ponerChapa('vac-rango', 'Todo ' + curY); renderVacAno(tbl, all); return; }

  /* El resumen de lo que se esta mirando: si esta elegido vacaciones,
     las vacaciones del mes de todos; si esta elegida la baja, las bajas.
     Asi no hay que ir leyendo fila por fila. */
  var resumen = document.getElementById('vac-resumen');
  if (resumen) {
    var e = VAC_EST[vacTipo];
    var quienes = all.map(function(s){
      return {nombre:s.name,
              mes:diasTipoMes(s.id, curY, curM, vacTipo),
              ano:diasTipoAno(s.id, curY, vacTipo),
              cuando:cuandoTexto(diasDeTipo(s.id, dias, vacTipo), curM)};
    }).filter(function(x){ return x.mes; })
      .sort(function(a,b){ return b.mes - a.mes; });
    var totalMes = quienes.reduce(function(a,x){ return a + x.mes; }, 0);
    var totalAno = all.reduce(function(a,s){ return a + diasTipoAno(s.id, curY, vacTipo); }, 0);

    resumen.innerHTML = quienes.length
      ? '<div><span style="color:' + e.puro + ';font-weight:700">' + e.lbl + ' de ' + MESES[curM] +
          '</span>: ' + totalMes + (totalMes===1?' dia':' dias') + ' entre ' +
          quienes.length + (quienes.length===1?' persona':' personas') + '.</div>' +
        '<div style="margin-top:3px">' + quienes.map(function(x){
            return '<span style="white-space:nowrap"><b style="color:var(--text)">' + esc(x.nombre) + '</b> ' +
                   x.mes + 'd' + (x.cuando ? ' (' + x.cuando + ')' : '') + '</span>';
          }).join(' &nbsp;&middot;&nbsp; ') + '</div>' +
        '<div style="margin-top:3px;opacity:.8">En todo ' + curY + ': ' + totalAno +
          (totalAno===1?' dia':' dias') + '.</div>'
      : '<div>Nadie de <span style="color:' + e.puro + ';font-weight:700">' + e.uno.toLowerCase() +
        '</span> en ' + MESES[curM] + '. En todo ' + curY + ': ' + totalAno +
        (totalAno===1?' dia':' dias') + '.</div>';
  }

  var th = '<thead><tr><th style="background:var(--surface);color:var(--gold);font-family:Playfair Display,serif;' +
    'font-size:.82rem;padding:9px 12px;border:1px solid var(--border);text-align:left;position:sticky;left:0;' +
    'z-index:10;min-width:104px">Personal</th>';
  dias.forEach(function(dia){
    var we  = dia.dow===0||dia.dow===6;
    var tod = esHoy(dia, hoy);
    th += '<th style="background:' + (tod?'rgba(201,168,76,.18)':(we?'#1e1c14':'var(--surface)')) + ';color:' +
          (tod?'var(--gold2)':(we?'var(--gold)':'var(--text2)')) + ';padding:6px 3px;border:1px solid var(--border);' +
          'text-align:center;min-width:34px;font-size:.66rem;white-space:nowrap;vertical-align:top"' +
          (fiestasDe(dia.y, dia.m, dia.d).length ? ' title="' + textoFiestas(fiestasDe(dia.y, dia.m, dia.d)) + '"' : '') + '>' + DC[dia.dow] +
          '<br><span style="font-size:.82rem;font-weight:700">' + etiquetaDia(dia, curM) + '</span>' +
          marcaFiestas(dia.y, dia.m, dia.d) + '</th>';
  });
  th += '<th style="background:var(--total-bg);color:var(--gold2);padding:6px 10px;border:1px solid var(--border);' +
        'text-align:center;min-width:104px;font-size:.72rem;font-weight:700">' + VAC_EST[vacTipo].lbl +
        '<br><span style="font-size:.64rem;font-weight:500;color:var(--text2)">de este mes</span></th></tr></thead>';

  var tb = '<tbody>';
  var ultimoRol = null;
  all.forEach(function(s){
    if (s.role !== ultimoRol) {
      if (ultimoRol !== null) tb += '<tr><td colspan="' + (dias.length+2) + '" style="height:3px;background:var(--border);padding:0;border:none"></td></tr>';
      ultimoRol = s.role;
    }
    var enElMes = 0;
    var cuenta  = {vacaciones:0, festivo:0, baja:0, ausencia:0};
    var celdas = dias.map(function(dia){
      var est = estadoDe(s.id, dia);
      var e   = VAC_EST[est];
      if (e) cuenta[est]++;
      if (est === vacTipo) enElMes++;
      var we    = dia.dow===0||dia.dow===6;
      var trab  = (est === 'trabajo');
      var marca = e ? e.letra : '&middot;';
      var fondo = e ? e.bg : (we ? 'rgba(30,28,20,.5)' : 'transparent');
      var color = e ? e.col : (trab ? 'var(--gold)' : 'var(--border)');
      // El dia que tiene turno se ve, para no borrarlo sin querer.
      var celda = trab ? celdaDe(s.id, dia) : null;
      var pista = e
        ? ' - ' + e.uno + (est === vacTipo ? ' (pulsa para quitarlo)' : ' (pulsa para poner ' + VAC_EST[vacTipo].uno.toLowerCase() + ')')
        : (trab && celda && celda.inicio
            ? ' - turno ' + textoTurno(celda) + ' (pulsa y se cambia por ' + VAC_EST[vacTipo].uno.toLowerCase() + ')'
            : ' - poner ' + VAC_EST[vacTipo].uno.toLowerCase());
      return '<td data-vac="' + s.id + '|' + dia.y + '|' + dia.m + '|' + dia.d + '" ' +
             'title="' + esc(s.name) + ' - ' + etiquetaDia(dia, curM) + pista + '" ' +
             'style="cursor:pointer;touch-action:manipulation;text-align:center;padding:4px 2px;border:1px solid var(--border);' +
             'background:' + fondo + ';color:' + color + ';font-weight:700;font-size:.78rem;user-select:none' +
             /* lo que no es lo que se esta mirando, mas flojo */
             (e && est !== vacTipo ? ';opacity:.4' : '') + '">' +
             (trab ? '&bull;' : marca) + '</td>';
    }).join('');
    var ano = diasTipoAno(s.id, curY, vacTipo);
    var cuando = cuandoTexto(diasDeTipo(s.id, dias, vacTipo), curM);
    /* Si ademas tiene dias de otra cosa en el mes, se dice aparte, para
       que no se mezcle con lo que se esta mirando. */
    var otros = VAC_TIPOS.filter(function(t){ return t !== vacTipo && cuenta[t]; })
      .map(function(t){ return cuenta[t] + ' de ' + VAC_EST[t].uno.toLowerCase(); }).join(', ');
    tb += '<tr><td style="background:var(--surface);position:sticky;left:0;z-index:5;padding:4px 10px;' +
          'border:1px solid var(--border);white-space:nowrap">' +
          '<span style="color:' + RCOL[s.role] + ';font-weight:600;font-size:.8rem">' + esc(s.name) + '</span>' +
          '<span class="rt r' + s.role + '" style="margin-left:3px">' + RLBL[s.role] + '</span></td>' +
          celdas +
          '<td style="background:var(--total-bg);padding:5px 10px;border:1px solid var(--border);text-align:left" ' +
          'title="' + esc(s.name) + ' - ' + enElMes + ' dias de ' + VAC_EST[vacTipo].uno.toLowerCase() +
          ' este mes y ' + ano + ' en todo ' + curY + '">' +
          '<div style="font-size:.88rem;font-weight:900;color:' + VAC_EST[vacTipo].puro + ';line-height:1.2">' +
            (enElMes ? enElMes + (enElMes === 1 ? ' dia' : ' dias') : 'ninguno') + '</div>' +
          (cuando
            ? '<div style="font-size:.7rem;color:var(--text);white-space:nowrap">' + cuando + '</div>'
            : '') +
          '<div style="font-size:.64rem;color:var(--text2);white-space:nowrap">' +
            ano + ' en todo ' + curY + '</div>' +
          (otros
            ? '<div style="font-size:.62rem;color:var(--text2);white-space:nowrap;opacity:.85">y ' +
              otros + '</div>'
            : '') +
          '</td></tr>';
  });
  tb += '</tbody>';
  tbl.innerHTML = th + tb;
}

// ── El año entero ─────────────────────────────────────────────────
// Como el cuadro de la hoja de calculo: una fila por persona y todos
// los dias del año seguidos, de enero a diciembre. Se pulsa un dia y se
// pone o se quita lo elegido arriba, igual que en el mes.
var vacAnoScroll = null;
function renderVacAno(tbl, all){
  var e = VAC_EST[vacTipo];
  var esVac = (vacTipo === 'vacaciones');
  var hoy = new Date();
  var dias = [];
  for (var m = 0; m < 12; m++) {
    var n = new Date(curY, m + 1, 0).getDate();
    for (var d = 1; d <= n; d++) dias.push({y:curY, m:m, d:d, dow:new Date(curY, m, d).getDay()});
  }
  var W = 15;   // ancho de cada dia

  var resumen = document.getElementById('vac-resumen');
  if (resumen) {
    var total = 0;
    all.forEach(function(s){ dias.forEach(function(dia){ if (estadoDe(s.id, dia) === vacTipo) total++; }); });
    resumen.innerHTML = '<div><span style="color:' + e.puro + ';font-weight:700">' + e.lbl + ' de ' + curY +
      '</span>: ' + total + (total === 1 ? ' dia' : ' dias') + ' entre todos. ' +
      'Pulsa un d&iacute;a para poner o quitar ' + e.uno.toLowerCase() + '.</div>';
  }

  var fijo = 'position:sticky;z-index:6;background:var(--surface);border:1px solid var(--border);';
  var colN = 'left:0;min-width:104px;max-width:104px;';
  var colT = 'left:104px;min-width:48px;max-width:48px;';
  var colQ = 'left:152px;min-width:52px;max-width:52px;';
  var izq  = esVac ? 3 : 2;

  // Primera fila: los meses
  var th = '<thead><tr>' +
    '<th rowspan="2" style="' + fijo + colN + 'color:var(--gold);font-family:Playfair Display,serif;font-size:.82rem;text-align:left;padding:6px 10px;z-index:11">Personal</th>' +
    '<th rowspan="2" style="' + fijo + colT + 'background-color:var(--surface);background-image:linear-gradient(var(--total-bg),var(--total-bg));color:var(--gold2);font-size:.66rem;z-index:11">Total</th>' +
    (esVac ? '<th rowspan="2" style="' + fijo + colQ + 'background-color:var(--surface);background-image:linear-gradient(var(--total-bg),var(--total-bg));color:var(--gold2);font-size:.66rem;z-index:11;line-height:1.1" ' +
             'title="Lo que le queda. Pulsa para poner los dias que le tocan al año.">Quedan</th>' : '');
  for (var m = 0; m < 12; m++) {
    var nd = new Date(curY, m + 1, 0).getDate();
    th += '<th colspan="' + nd + '" style="background:var(--surface);color:var(--gold2);font-size:.72rem;font-weight:700;' +
          'padding:5px 0;border:1px solid var(--border);border-left:2px solid var(--gold);text-align:left;padding-left:6px">' +
          MESES[m] + '</th>';
  }
  th += '</tr><tr>';
  // Segunda fila: el numero del dia
  dias.forEach(function(dia){
    var we = dia.dow === 0 || dia.dow === 6, tod = esHoy(dia, hoy);
    th += '<th style="min-width:' + W + 'px;max-width:' + W + 'px;padding:2px 0;font-size:.58rem;font-weight:600;' +
          'border:1px solid var(--border);' + (dia.d === 1 ? 'border-left:2px solid var(--gold);' : '') +
          'background:' + (tod ? 'var(--gold)' : (we ? 'rgba(128,128,128,.12)' : 'var(--surface)')) + ';' +
          'color:' + (tod ? 'var(--bg)' : 'var(--text2)') + ';vertical-align:top" title="' + DC_FULL[dia.dow] + ' ' + dia.d + ' de ' + MESES[dia.m] +
          (fiestasDe(dia.y, dia.m, dia.d).length ? ' — ' + textoFiestas(fiestasDe(dia.y, dia.m, dia.d)) : '') + '">' +
          dia.d + marcaFiestas(dia.y, dia.m, dia.d, true) + '</th>';
  });
  th += '</tr></thead>';

  var fuera = dias.map(function(){ return 0; });
  var tb = '<tbody>', ultimoRol = null;
  all.forEach(function(s){
    if (s.role !== ultimoRol) {
      if (ultimoRol !== null) tb += '<tr><td colspan="' + (dias.length + izq) + '" style="height:3px;background:var(--border);padding:0;border:none"></td></tr>';
      ultimoRol = s.role;
    }
    var tot = 0, celdas = '';
    dias.forEach(function(dia, k){
      var est = estadoDe(s.id, dia), es = VAC_EST[est];
      var we = dia.dow === 0 || dia.dow === 6;
      if (est === vacTipo) { tot++; fuera[k]++; }
      var fondo = es ? es.bg : (we ? 'rgba(128,128,128,.10)' : 'transparent');
      celdas += '<td data-vac="' + s.id + '|' + dia.y + '|' + dia.m + '|' + dia.d + '" ' +
        'title="' + esc(s.name) + ' - ' + DC_FULL[dia.dow] + ' ' + dia.d + ' de ' + MESES[dia.m] +
        (es ? ' - ' + es.uno : '') + '" ' +
        'style="cursor:pointer;touch-action:manipulation;height:24px;padding:0;text-align:center;font-size:.6rem;font-weight:800;user-select:none;' +
        'border:1px solid var(--border);' + (dia.d === 1 ? 'border-left:2px solid var(--gold);' : '') +
        'background:' + fondo + ';color:' + (es ? es.col : 'transparent') +
        (es && est !== vacTipo ? ';opacity:.4' : '') + '">' + (es ? es.letra : '') + '</td>';
    });
    var fila = '<tr>' +
      '<td style="' + fijo + colN + 'padding:3px 8px;white-space:nowrap;overflow:hidden">' +
        '<span style="color:' + RCOL[s.role] + ';font-weight:600;font-size:.78rem">' + esc(s.name) + '</span>' +
        '<span class="rt r' + s.role + '" style="margin-left:3px">' + RLBL[s.role] + '</span></td>' +
      '<td style="' + fijo + colT + 'background-color:var(--surface);background-image:linear-gradient(var(--total-bg),var(--total-bg));text-align:center;font-weight:900;font-size:.86rem;color:' + e.puro + '">' + tot + '</td>';
    if (esVac) {
      var toca = vacDelAno(s);
      var quedan = (toca == null) ? null : toca - tot;
      fila += '<td onclick="pedirVacDelAno(\'' + s.id + '\')" title="' +
        (toca == null ? 'Pulsa para poner los dias que le tocan' : 'Le tocan ' + toca + '. Pulsa para cambiarlo') + '" ' +
        'style="' + fijo + colQ + 'background-color:var(--surface);background-image:linear-gradient(var(--total-bg),var(--total-bg));text-align:center;cursor:pointer;line-height:1.05">' +
        '<div style="font-weight:900;font-size:.86rem;color:' +
          (quedan == null ? 'var(--text2)' : quedan < 0 ? '#e5776a' : quedan === 0 ? 'var(--text2)' : '#4caf7a') + '">' +
          (quedan == null ? '?' : quedan) + '</div>' +
        '<div style="font-size:.56rem;color:var(--text2)">' + (toca == null ? 'poner' : 'de ' + toca) + '</div></td>';
    }
    tb += fila + celdas + '</tr>';
  });

  // Ultima fila: cuanta gente falta cada dia
  tb += '</tbody><tfoot><tr><td colspan="' + izq + '" style="' + fijo + 'left:0;padding:4px 8px;font-size:.7rem;color:var(--text2);white-space:nowrap" ' +
        'title="Cuanta gente tiene ' + e.uno.toLowerCase() + ' ese dia">Fuera ese d&iacute;a</td>';
  dias.forEach(function(dia, k){
    var n = fuera[k];
    tb += '<td style="text-align:center;font-size:.6rem;font-weight:800;border:1px solid var(--border);' +
          (dia.d === 1 ? 'border-left:2px solid var(--gold);' : '') +
          'color:' + (n >= 3 ? '#c9832e' : (n ? 'var(--text)' : 'transparent')) + '">' + (n || '') + '</td>';
  });
  tb += '</tr></tfoot>';
  tbl.innerHTML = th + tb;

  // La primera vez, el cuadro se abre en el mes de hoy, no en enero.
  var caja = tbl.parentNode;
  if (caja && vacAnoScroll !== curY) {
    vacAnoScroll = curY;
    if (hoy.getFullYear() === curY) {
      /* La semana de hoy, desde su lunes, justo al lado de los nombres */
      var lun = lunesDe(hoy); if (lun.getFullYear() !== curY) lun = new Date(curY, 0, 1);
      var antes = Math.round((lun - new Date(curY, 0, 1)) / 86400000);
      caja.scrollLeft = Math.max(0, antes * (W + 1));
    }
  }
}
function pedirVacDelAno(sid){
  var s = staff().filter(function(x){ return x.id === sid; })[0];
  if (!s) return;
  var v = prompt('Dias de vacaciones que le tocan a ' + s.name + ' al año:', vacDelAno(s) || '');
  if (v === null) return;
  setVacDelAno(sid, v);
}

function renderNav() {
  var nav = document.getElementById('mnav');
  if (!nav) return;
  nav.innerHTML = MESES.map(function(n,i){
    var ic = VERANO.indexOf(i) >= 0 ? 'S' : 'I';
    return '<button class="mb'+(i===curM?' on':'')+'" onclick="selMonth('+i+')">'+ic+' '+n+'</button>';
  }).join('');
  var myl = document.getElementById('myl');
  if (myl) myl.textContent = MESES[curM]+' '+curY+' ('+rangoDelMes(curY, curM)+')';
}
function renderStats() {
  var c = SCFG[curS];
  var stm=document.getElementById('stm'), sts=document.getElementById('sts'), sth=document.getElementById('sth');
  if (stm) stm.textContent = MESES[curM]+' - '+rangoDelMes(curY, curM);
  var dm = diasDelMes(curY, curM), d0 = dm[0], d1 = dm[dm.length - 1];
  var tx = textoTemporada(new Date(d0.y, d0.m, d0.d), new Date(d1.y, d1.m, d1.d));
  var mezcla = tx.indexOf(' desde ') >= 0;
  if (sts) sts.textContent = mezcla ? tx : c.lbl;
  if (sth) sth.textContent = mezcla ? '' : c.h;
}

// ================================================================
// LA GOMA: BORRAR VARIOS DIAS DE UNA VEZ
// ================================================================
// Vaciar dia a dia -abrir la ventana, darle a la papelera, cerrar- es
// un suplicio cuando hay que rehacer media semana. Con la goma puesta,
// se pasa el dedo o el raton por encima y los dias se vacian solos.
// Nada se pierde sin remedio: lo ultimo borrado se puede devolver.
var goma = false;
var loBorrado = [];     // para poder devolverlo

function ponerGoma(valor){
  goma = (valor === undefined) ? !goma : !!valor;
  document.documentElement.setAttribute('data-goma', goma ? '1' : '0');
  var b = document.getElementById('bgoma');
  if (b){
    b.innerHTML = goma ? '\u2715 Parar de borrar' : '\uD83E\uDDF9 Borrar';
    b.style.background = goma ? '#c0392b' : 'transparent';
    b.style.color = goma ? '#fff' : '#e87c6f';
    b.style.fontWeight = goma ? '700' : '';
  }
  barraGoma(goma);
  if (goma) toast('Goma puesta: pasa por encima de los dias y se vacian');
  else if (loBorrado.length) loBorrado = [];
}

/* Con la goma puesta, una barra roja grande abajo para pararla (y
   devolver lo borrado), que el boton de arriba se pierde. */
function barraGoma(si){
  var bar = document.getElementById('goma-bar');
  if (!bar){
    bar = document.createElement('div');
    bar.id = 'goma-bar';
    bar.style.cssText = 'position:fixed;left:50%;bottom:18px;transform:translateX(-50%);z-index:9998;display:none;' +
      'align-items:center;gap:10px;justify-content:center;white-space:nowrap;background:#c0392b;color:#fff;' +
      'padding:10px 14px;border-radius:14px;box-shadow:0 8px 30px rgba(0,0,0,.55);font-family:inherit;max-width:calc(100vw - 24px)';
    var st = document.createElement('style');
    st.textContent = '#goma-bar{flex-wrap:nowrap}@media (max-width:480px){#goma-bar .gb-txt{display:none}#goma-bar button{padding:8px 12px !important}}';
    document.head.appendChild(st);
    bar.innerHTML = '<span class="gb-txt" style="font-weight:700;font-size:.9rem;white-space:nowrap">\uD83E\uDDF9 Borrando</span>' +
      '<button type="button" onclick="vaciarMesEntero()" style="cursor:pointer;font-family:inherit;font-size:.85rem;font-weight:700;padding:8px 14px;border-radius:10px;border:1.5px solid #fff;background:#8e2a20;color:#fff">\uD83D\uDDD1 Vaciar el mes</button>' +
      '<button type="button" onclick="devolverBorrado()" style="cursor:pointer;font-family:inherit;font-size:.85rem;font-weight:600;padding:8px 14px;border-radius:10px;border:1.5px solid #fff;background:transparent;color:#fff">\u21A9 Deshacer</button>' +
      '<button type="button" onclick="ponerGoma(false)" style="cursor:pointer;font-family:inherit;font-size:.95rem;font-weight:800;padding:9px 18px;border-radius:10px;border:none;background:#fff;color:#c0392b">\u2715 Parar de borrar</button>';
    document.body.appendChild(bar);
    document.addEventListener('keydown', function(e){ if (e.key === 'Escape' && goma) ponerGoma(false); });
  }
  bar.style.display = si ? 'flex' : 'none';
}

/* Vacia un dia y se guarda lo que habia, por si hay que devolverlo. */
function borrarDia(sid, y, m, d, silencio){
  var mes = ((sched[y] || {})[m] || {});
  var celda = mes[sid] ? mes[sid][d] : null;
  if (!celda) return false;
  loBorrado.push({sid:sid, y:y, m:m, d:d, celda:celda});
  delete mes[sid][d];
  if (!silencio){ save(); repintarTodo(); }
  return true;
}
function devolverBorrado(){
  if (!loBorrado.length){ toast('No hay nada que devolver'); return; }
  loBorrado.forEach(function(x){
    if (!sched[x.y]) sched[x.y] = {};
    if (!sched[x.y][x.m]) sched[x.y][x.m] = {};
    if (!sched[x.y][x.m][x.sid]) sched[x.y][x.m][x.sid] = {};
    sched[x.y][x.m][x.sid][x.d] = x.celda;
  });
  var n = loBorrado.length; loBorrado = [];
  save(); repintarTodo();
  toast(n + (n === 1 ? ' dia devuelto' : ' dias devueltos'));
}
function repintarTodo(){
  renderTable(); renderCov(); renderHours(); renderAusencias(); renderVacaciones(); pegarCabeceras();
}

/* Toda la fila de una persona en el mes que se esta viendo. */
function vaciarMesDe(sid){
  var quien = staff().filter(function(x){ return x.id === sid; })[0];
  if (!quien) return;
  var n = 0;
  loBorrado = [];
  diasDelMes(curY, curM).forEach(function(dia){
    if (borrarDia(sid, dia.y, dia.m, dia.d, true)) n++;
  });
  if (!n){ toast(quien.name + ' no tiene nada ese mes'); return; }
  save(); repintarTodo();
  avisarConDeshacer(n + (n === 1 ? ' dia vaciado de ' : ' dias vaciados de ') + quien.name);
}
/* El mes entero de todos, de una vez, en vez de ir semana a semana. Se
   quitan solo los turnos; las fiestas, vacaciones, bajas y ausencias se
   quedan. Se puede devolver con «Deshacer». */
function vaciarMesEntero(){
  var dias = diasDelMes(curY, curM), n = 0;
  if (!confirm('¿Vaciar todo el horario de ' + rotuloMes(curY, curM) + '?\n\n' +
               'Se quitan los turnos de todo el personal. Las fiestas, vacaciones, bajas y ausencias se quedan.\n' +
               'Si te equivocas, pulsa «Deshacer».')) return;
  loBorrado = [];
  staff().forEach(function(s){
    dias.forEach(function(dia){
      var c = ((sched[dia.y] || {})[dia.m] || {})[s.id];
      c = c ? c[dia.d] : null;
      if (!c || c.estado === 'vacaciones' || c.estado === 'baja' || c.estado === 'ausencia' || c.estado === 'festivo') return;
      if (borrarDia(s.id, dia.y, dia.m, dia.d, true)) n++;
    });
  });
  if (!n){ toast('Ese mes ya estaba vacío'); return; }
  save(); repintarTodo();
  avisarConDeshacer(n + ' turnos quitados de ' + MESES[curM]);
}
/* Un dia entero, de todo el personal. */
function vaciarDia(y, m, d){
  var n = 0;
  loBorrado = [];
  staff().forEach(function(s){ if (borrarDia(s.id, y, m, d, true)) n++; });
  if (!n){ toast('Ese dia ya estaba vacio'); return; }
  save(); repintarTodo();
  avisarConDeshacer(n + (n === 1 ? ' turno quitado' : ' turnos quitados') + ' del dia ' + d);
}

/* El aviso de siempre, pero con un boton para devolverlo. */
function avisarConDeshacer(msg){
  var t = document.getElementById('toast'); if (!t) return toast(msg);
  t.innerHTML = esc(msg) +
    '<button onclick="devolverBorrado()" style="margin-left:10px;background:transparent;' +
    'border:1px solid currentColor;color:inherit;border-radius:5px;padding:2px 8px;cursor:pointer;' +
    'font-family:inherit;font-size:.72rem">Deshacer</button>';
  t.style.opacity = '1';
  clearTimeout(t._t);
  t._t = setTimeout(function(){ t.style.opacity = '0'; }, 6000);
}

/* Pasar el dedo o el raton por encima con la goma puesta. */
var gomeando = false;
function engancharGoma(tabla){
  if (!tabla) return;
  function tdDe(e){
    var td = e.target.closest ? e.target.closest('td[data-sid]') : null;
    return td && td.dataset.sid ? td : null;
  }
  function borrarLaDe(td){
    if (borrarDia(td.dataset.sid, +td.dataset.y, +td.dataset.m, +td.dataset.d, true)) return true;
    return false;
  }
  tabla.addEventListener('pointerdown', function(e){
    if (!goma) return;
    var td = tdDe(e); if (!td) return;
    e.preventDefault();
    gomeando = true; loBorrado = [];
    borrarLaDe(td); save(); pintarVacio(td);
  });
  tabla.addEventListener('pointerover', function(e){
    if (!goma || !gomeando) return;
    var td = tdDe(e); if (!td) return;
    if (borrarLaDe(td)) { save(); pintarVacio(td); }
  });
}
/* Se vacia la celda a mano y el cuadro entero se repinta al soltar: si
   se repintara a cada paso, el raton perderia la tabla de debajo. */
function pintarVacio(td){
  td.innerHTML = '<div class="ci"><span class="tb el">+</span></div>';
  td.style.background = '';
}
function soltarGoma(){
  if (!gomeando) return;
  gomeando = false;
  var n = loBorrado.length;
  repintarTodo();
  if (n) avisarConDeshacer(n + (n === 1 ? ' dia vaciado' : ' dias vaciados'));
}
document.addEventListener('pointerup', soltarGoma);
document.addEventListener('pointercancel', soltarGoma);
document.addEventListener('keydown', function(e){
  if (e.key === 'Escape' && goma) ponerGoma(false);
});

// ================================================================
// MONTH TABLE
// ================================================================
function renderTable() {
  if (weekMode) { renderWeekTable(); return; }
  var area  = document.getElementById('sarea');
  if (!area) return;
  var dias  = diasDelMes(curY, curM);
  var today = new Date();
  var all   = visibleStaff().filter(function(s){ return enPeriodo(s, dias); });

  var th = '<thead><tr><th class="nch" style="position:sticky;left:0;top:0;z-index:20;background:var(--surface);min-width:100px;text-align:center">Personal</th>';
  dias.forEach(function(dia){
    var we  = dia.dow===0||dia.dow===6;
    var tod = esHoy(dia, today);
    th += '<th class="dh'+(we?' we':'')+(tod?' tod':'')+'" data-coly="'+dia.y+'" data-colm="'+dia.m+
          '" data-cold="'+dia.d+'"'+(fiestasDe(dia.y,dia.m,dia.d).length?' title="'+textoFiestas(fiestasDe(dia.y,dia.m,dia.d))+'"':'')+
          '>'+DC[dia.dow]+'<br><span style="font-size:.95rem;font-weight:700">'+
          etiquetaDia(dia, curM)+'</span>'+marcaFiestas(dia.y, dia.m, dia.d)+'</th>';
  });
  th += '</tr></thead>';

  var tb = '<tbody>';
  var lastR = null;
  all.forEach(function(s, si){
    if (s.role !== lastR) {
      if (si > 0) tb += '<tr class="gs"><td colspan="'+(dias.length+1)+'"></td></tr>';
      lastR = s.role;
    }
    tb += '<tr><td class="nc" data-fila="'+s.id+'"'+
       (' title="'+esc(s.name)+'"')+
       '><div style="display:flex;align-items:center;justify-content:center;gap:2px" class="nc-row">'
       +  '<div style="text-align:center;line-height:1.15"><span style="color:'+RCOL[s.role]+';font-weight:600;font-size:.74rem">'+s.name+'</span><span class="rt r'+s.role+'">'+RLBL[s.role]+'</span></div>'
       +  (fijoDe(s.id)
             ? '<button onclick="rellenarMes(\''+s.id+'\')" class="hide-btn" title="Rellenar el mes con su turno fijo">&#9776;</button>'
             : '')
       +  '<button onclick="toggleHide(\''+s.id+'\')" class="hide-btn" title="Ocultar">O</button>'
       +  '</div></td>';
    dias.forEach(function(dia){
      var d    = dia.d;
      var cell = gcAt(s.id, dia);
      var we   = dia.dow===0||dia.dow===6;
      var est  = cell ? cell.estado : 'libre';
      var cls  = ECLS[est]||'el';
      var inn  = '';
      if (est === 'trabajo' && cell && cell.inicio) {
        var hIni = parseInt(cell.inicio.split(':')[0]);
        var autoA = hIni>=7&&hIni<=10 ? 'flex-start' : hIni>=11&&hIni<=14 ? 'center' : 'flex-end';
        var align = autoA === 'center' ? 'center' : (cell.align || autoA);   /* los de 11 a 14, siempre al centro */
        var pad   = align==='flex-start' ? 'margin-left:-2px' : align==='flex-end' ? 'margin-right:-2px' : '';
        var radius= align==='flex-start' ? 'border-radius:0 5px 5px 0' : align==='flex-end' ? 'border-radius:5px 0 0 5px' : 'border-radius:5px';
        var bgCol = shiftBg(align);
        /* El bloque ocupa dos tercios de la celda y se pega al lado que
           le toca, con dos rayas finas partiendo el dia en tres: asi se
           ve de un golpe si es de manana (izquierda), de tarde (centro)
           o de noche (derecha), sin leer la hora. */
        var rayaM = function(x){ return '<div style="position:absolute;top:3px;bottom:3px;left:'+x+
                    '%;width:1px;background:rgba(128,128,128,.16)"></div>'; };
        inn = '<div style="position:relative;width:100%;display:flex;justify-content:'+align+';'+pad+'">'
            + rayaM(33.33) + rayaM(66.66)
            + '<span class="tb '+cls+'" title="'+esc(textoTurno(cell)+(cell.nota?' - '+cell.nota:''))+'" style="position:relative;min-width:62%;justify-content:center;'+radius+';background:'+bgCol+';color:'+letraSobre(bgCol)+'" onclick="openCell(\''+s.id+'\','+d+',event,'+dia.m+','+dia.y+')">'
            + '<span class="th">'+fmtC(cell.inicio)+'-'+fmtF(cell.fin)
            + (esPartido(cell) ? '<br>'+fmtC(cell.inicio2)+'-'+fmtF(cell.fin2) : '')
            + '</span></span></div>';
        if (cell.nota && altoFila === 'normal') inn += '<div style="width:100%;display:flex;justify-content:'+align+';'+pad+'"><span style="font-size:.6rem;color:var(--text2);max-width:90%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+cell.nota+'</span></div>';
      } else if (est !== 'libre') {
        var lbl = est==='baja'?'B':est==='ausencia'?'A':EICO[est]||est;
        inn = '<span class="tb '+cls+'" onclick="openCell(\''+s.id+'\','+d+',event,'+dia.m+','+dia.y+')">'+lbl+'</span>';
      } else if (antesDeAlta(s, dia)) {
        /* Aún no ha entrado: casilla vacía y sin tocar */
        var tA = altaDe(s).split('-');
        inn = '<span title="Entra el '+parseInt(tA[2])+'/'+parseInt(tA[1])+'/'+tA[0]+'" style="display:block;width:100%;height:100%;min-height:22px;'+
              'background:repeating-linear-gradient(45deg,transparent 0 5px,rgba(128,128,128,.10) 5px 7px)"></span>';
      } else {
        inn = '<span class="tb '+cls+'" onclick="openCell(\''+s.id+'\','+d+',event,'+dia.m+','+dia.y+')">+</span>';
      }
      tb += '<td data-sid="'+s.id+'" data-d="'+d+'" data-m="'+dia.m+'" data-y="'+dia.y+'" '+
            'style="'+(we?'background:rgba(30,28,20,.5)':'')+'"><div class="ci">'+inn+'</div></td>';
    });
    tb += '</tr>';
  });

  // Ocultos
  var hiddenStaff = staff().filter(function(s){ return hidden[s.id]; });
  if (hiddenStaff.length > 0) {
    tb += '<tr class="gs"><td colspan="'+(dias.length+1)+'"></td></tr>';
    tb += '<tr><td class="nc" colspan="'+(dias.length+1)+'" style="padding:7px 12px;background:var(--surface2)">'
        + '<span style="font-size:.75rem;font-weight:600;color:var(--text);margin-right:8px">Ocultos:</span>'
        + hiddenStaff.map(function(s){
            return '<button onclick="toggleHide(\''+s.id+'\')" style="background:var(--gold);border:1px solid var(--gold);color:var(--bg);font-weight:600;border-radius:10px;padding:2px 9px;cursor:pointer;font-size:.75rem;font-family:\'DM Sans\',sans-serif;margin-right:4px">'+s.name+' Mostrar</button>';
          }).join('')
        + '</td></tr>';
  }
  tb += '</tbody>';
  area.innerHTML = '<table class="sched">'+th+tb+'</table>';

  /* Con la goma puesta: arrastrar por las celdas las vacia, el nombre
     vacia el mes de esa persona y el dia de arriba lo vacia para todos. */
  var tabla = area.querySelector('table');
  engancharGoma(tabla);
  tabla.querySelectorAll('td.nc[data-fila]').forEach(function(td){
    td.addEventListener('click', function(e){
      if (!goma) return;
      e.stopPropagation();
      vaciarMesDe(td.dataset.fila);
    });
  });
  tabla.querySelectorAll('th.dh[data-cold]').forEach(function(th2){
    th2.addEventListener('click', function(){
      if (!goma) return;
      vaciarDia(+th2.dataset.coly, +th2.dataset.colm, +th2.dataset.cold);
    });
  });
  hueco_final(area, tabla);
}
/* Un hueco invisible después del cuadro, para que la última semana del
   mes también se pueda llevar del todo a la izquierda, pegada a los
   nombres, igual que las demás. Sin él, el cuadro se acaba y la última
   semana se queda a la derecha. */
function hueco_final(area, tabla){
  var viejo = area.querySelector('.hueco-final'); if (viejo) viejo.remove();
  var ths = tabla.querySelectorAll('thead th.dh'); if (ths.length < 7) return;
  var nombres = tabla.querySelector('thead th');
  var ult = ths[ths.length - 1], lunesUlt = null;
  for (var i = ths.length - 1; i >= 0; i--) {
    var d = new Date(+ths[i].dataset.coly, +ths[i].dataset.colm, +ths[i].dataset.cold);
    if (d.getDay() === 1) { lunesUlt = ths[i]; break; }
  }
  if (!lunesUlt) return;
  var anchoSemana = (ult.offsetLeft + ult.offsetWidth) - lunesUlt.offsetLeft;
  var falta = area.clientWidth - (nombres ? nombres.offsetWidth : 0) - anchoSemana;
  if (falta <= 0) return;
  var h = document.createElement('div');
  h.className = 'hueco-final';
  h.style.cssText = 'width:' + (tabla.offsetWidth + falta) + 'px;height:1px';
  area.appendChild(h);
}

// ================================================================
// WEEK TABLE
// ================================================================
function renderWeekTable() {
  updateWeekLabel();
  var area = document.getElementById('sarea');
  if (!area) return;
  var dias = [];
  for (var i = 0; i < 7; i++) {
    var dd = new Date(weekStart);
    dd.setDate(dd.getDate()+i);
    dias.push(dd);
  }
  var all  = visibleStaff().filter(function(s){ return enPeriodo(s, dias); });
  var today = new Date();
  var fmt   = function(d){ return d.getDate()+'/'+(d.getMonth()+1)+'/'+d.getFullYear(); };
  var end   = new Date(weekStart); end.setDate(end.getDate()+6);

  var th = '<thead><tr><th style="background:var(--surface);color:var(--gold);font-size:.72rem;padding:5px 8px;border:1px solid var(--border);text-align:left;width:96px;min-width:96px">Personal</th>';
  dias.forEach(function(dd){
    var dow = dd.getDay(); var we = dow===0||dow===6;
    var tod = dd.toDateString()===today.toDateString();
    var bg  = tod?'rgba(201,168,76,.22)':(we?'var(--surface2)':'var(--surface)');
    var col = tod?'var(--gold2)':(we?'var(--gold)':'var(--text2)');
    th += '<th style="background:'+bg+';color:'+col+';padding:6px 4px;border:1px solid var(--border);border-bottom:3px solid '+(we?'var(--gold)':'var(--border)')+';text-align:center;min-width:140px">'
        + '<div style="font-weight:900;font-size:1rem;letter-spacing:.04em">'+DC_FULL[dow].substring(0,3)+'</div>'
        + '<div style="font-size:.78rem;opacity:.85;margin-top:2px">'+dd.getDate()+'/'+(dd.getMonth()+1)+'</div>'
        + (fiestasDe(dd.getFullYear(),dd.getMonth(),dd.getDate()).length
            ? '<div style="font-size:.62rem;font-weight:600;margin-top:3px;white-space:normal;line-height:1.25">'+
              fiestasDe(dd.getFullYear(),dd.getMonth(),dd.getDate()).map(function(x){
                var e=FIESTA_ZONAS[x.z];
                return '<span style="padding:0 4px;border-radius:3px;background:'+e.bg+';color:'+e.col+'">'+e.corto+'</span> '+x.nombre;
              }).join('<br>')+'</div>' : '')
        + '</th>';
  });
  th += '</tr></thead>';

  var tb = '<tbody>';
  var lastR = null;
  all.forEach(function(s, si){
    if (s.role !== lastR) {
      if (si > 0) tb += '<tr><td colspan="8" style="height:2px;background:var(--border);padding:0;border:none"></td></tr>';
      lastR = s.role;
    }
    tb += '<tr>';
    tb += '<td style="background:var(--surface);position:sticky;left:0;z-index:8;padding:3px 8px;border:1px solid var(--border);width:96px;min-width:96px;box-shadow:2px 0 0 var(--border)">'
        + '<span style="color:'+RCOL[s.role]+';font-weight:700;font-size:.76rem;line-height:1.15;white-space:nowrap">'+s.name+'</span>'
        + '</td>';
    dias.forEach(function(dd){
      var m  = dd.getMonth(), y = dd.getFullYear(), d = dd.getDate();
      var dow = dd.getDay(); var we = dow===0||dow===6;
      var savedM = curM, savedY = curY;
      curM = m; curY = y;
      var cell = gc(s.id, d);
      curM = savedM; curY = savedY;
      var est = cell ? cell.estado : 'libre';
      var inner = '';
      if (est === 'trabajo' && cell && cell.inicio) {
        var hIni = parseInt(cell.inicio.split(':')[0]);
        var autoA = hIni>=7&&hIni<=10 ? 'flex-start' : hIni>=11&&hIni<=14 ? 'center' : 'flex-end';
        var walign  = autoA === 'center' ? 'center' : (cell.align || autoA);
        /* En la semana sobra sitio, asi que el turno se pega del todo al
           lado que le toca: a la izquierda la manana, al medio la tarde
           y a la derecha la noche. Dos rayas finas parten la celda en
           tres, para que la posicion se vea de un golpe sin leer la
           hora. El bloque pierde la esquina por el lado que toca el
           borde, como en el cuadrante del mes. */
        var wradius = walign==='flex-start' ? 'border-radius:0 7px 7px 0' : walign==='flex-end' ? 'border-radius:7px 0 0 7px' : 'border-radius:7px';
        var wbgCol  = shiftBg(walign);
        var raya = function(x){ return '<div style="position:absolute;top:5px;bottom:5px;left:'+x+
                   '%;width:1px;background:rgba(255,255,255,.07)"></div>'; };
        inner = '<div style="position:relative;width:100%;height:40px;display:flex;align-items:center;justify-content:'+walign+'">'
              + raya(33.33) + raya(66.66)
              + '<div title="' + textoTurno(cell) + '" style="position:relative;display:inline-flex;align-items:center;justify-content:center;gap:3px;'
              +   'min-width:42%;'+wradius+';background:'+wbgCol+';padding:4px 9px;box-shadow:0 1px 3px rgba(0,0,0,.35)">'
              + '<div style="font-size:.92rem;font-weight:900;color:'+letraSobre(wbgCol)+';white-space:nowrap">'+fmtC(cell.inicio)+'</div>'
              + '<div style="font-size:.82rem;font-weight:700;color:'+letraFloja(wbgCol)+'">-'+fmtF(cell.fin)+'</div>'
              + (esPartido(cell)
                  ? '<div style="font-size:.82rem;font-weight:700;color:'+letraFloja(wbgCol)+'">/ '+fmtC(cell.inicio2)+'-'+fmtF(cell.fin2)+'</div>'
                  : '')
              + (cell.nota?'<div style="font-size:.62rem;color:'+letraFloja(wbgCol)+';margin-left:2px">'+cell.nota+'</div>':'')
              + '</div>'
              + '</div>';
      } else if (est === 'vacaciones') { inner = 'VAC'; }
      else if (est === 'festivo')      { inner = 'FES'; }
      else if (est === 'baja')         { inner = 'BAJ'; }
      else if (est === 'ausencia')     { inner = 'AUS'; }
      else { inner = '<div style="color:var(--border);font-size:.9rem">-</div>'; }

      var fullCell = '';
      var pinta = function(clave, letra){
        return {fondo:'background:var(--'+clave+'-lleno);',
                dentro:'<div style="font-weight:900;font-size:1rem;color:var(--'+clave+'-txt)">'+letra+'</div>'};
      };
      var p = inner==='VAC' ? pinta('est-vacaciones','V')
            : inner==='FES' ? pinta('est-festivo','F')
            : inner==='BAJ' ? pinta('est-baja','B')
            : inner==='AUS' ? pinta('est-ausencia','A') : null;
      if (p) { fullCell = p.fondo; inner = p.dentro; }

      var wrapAlign = est==='trabajo' ? '' : 'justify-content:center;';
      if (antesDeAlta(s, {y:y, m:m, d:d}) && est === 'libre') {
        var tA2 = altaDe(s).split('-');
        tb += '<td title="Entra el '+parseInt(tA2[2])+'/'+parseInt(tA2[1])+'/'+tA2[0]+'" style="border:1px solid var(--border);border-bottom:2px solid var(--border);padding:0;'+
              'background:repeating-linear-gradient(45deg,transparent 0 6px,rgba(128,128,128,.10) 6px 8px)"><div style="height:40px"></div></td>';
        return;
      }
      tb += '<td data-sid="'+s.id+'" data-d="'+d+'" data-m="'+m+'" data-y="'+y+'" onclick="openCell(\''+s.id+'\','+d+',event,'+m+','+y+')" style="'+fullCell+'border:1px solid var(--border);border-bottom:2px solid var(--border);padding:0;vertical-align:middle;cursor:pointer;text-align:center" onmouseover="this.style.filter=\'brightness(1.3)\'" onmouseout="this.style.filter=\'none\'">'
          + (est==='trabajo' && cell && cell.inicio
              ? inner
              : '<div style="width:100%;height:40px;display:flex;align-items:center;'+wrapAlign+'">'+inner+'</div>')
          + '</td>';
    });
    tb += '</tr>';
  });
  tb += '</tbody>';

  area.innerHTML =
    '<div style="padding:5px 10px;background:var(--surface);display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--border)">'
    + '<span style="font-family:\'Playfair Display\',serif;font-size:.85rem;color:var(--gold2)">Horario - '+MESES[curM]+' '+curY+'</span>'
    + '<span style="font-size:.63rem;color:var(--text2);margin-left:14px">'
    +   '<span style="color:'+cssVar('--shift-l','#1a4a2e')+';font-weight:900">&#9608;</span> izquierda: ma&ntilde;ana &nbsp; '
    +   '<span style="color:'+cssVar('--shift-c','#1a1814')+';font-weight:900">&#9608;</span> centro: mediodía (entran de 11 a 14) &nbsp; '
    +   '<span style="color:'+cssVar('--shift-r','#2a1a0a')+';font-weight:900">&#9608;</span> derecha: noche'
    + '</span>'
    + '<span style="font-size:.65rem;color:var(--text2)">'+fmt(weekStart)+' - '+fmt(end)+' - '+textoTemporada(weekStart, end)+'</span>'
    + '</div>'
    + '<div id="wk-scaler" style="overflow:hidden;width:100%">'
    + '<div id="wk-inner" style="transform-origin:top left">'
    + '<table id="wk-tbl" style="border-collapse:collapse;table-layout:auto;width:100%;font-family:\'DM Sans\',sans-serif;background:var(--bg);white-space:nowrap">'+th+tb+'</table>'
    + '</div></div>';

  engancharGoma(document.getElementById('wk-tbl'));   // la goma tambien en la semana

  setTimeout(function(){
    var sc  = document.getElementById('wk-scaler');
    var tbl = document.getElementById('wk-tbl');
    var inn = document.getElementById('wk-inner');
    if (!sc||!tbl||!inn) return;
    var ratio = sc.offsetWidth / tbl.offsetWidth;
    if (ratio < 1) {
      inn.style.transform = 'scale('+ratio+')';
      sc.style.height = (tbl.offsetHeight * ratio) + 'px';
    }
  }, 50);
}

// ================================================================
// COVERAGE
// ================================================================
/* Si alguien esta trabajando en esa hora del reloj. La hora va de s0 a
   s1 (las 21:00 son de 21:00 a 21:59) y el turno de a a b.

   Con el turno que cruza la medianoche (a mayor que b) se trabaja de a
   a las doce y de las doce a b, y basta con pisar un trozo de la hora:
   antes se pedia la hora entera por los dos lados, asi que el que
   entraba a las 21:30 no salia en las nueve y el que se iba a las 02:30
   no salia en las dos. */
function isW(ini, fin, slot) {
  if (!ini||!fin) return false;
  var a = parseInt(ini.split(':')[0])*60+parseInt(ini.split(':')[1]);
  var b = parseInt(fin.split(':')[0])*60+parseInt(fin.split(':')[1]);
  var s0 = slot*60, s1 = slot*60+59;
  return a < b ? (s0 < b && s1 >= a) : (s1 >= a || s0 < b);
}
/* Cuántos minutos de esa hora cubre el tramo: 13:00-20:30 cubre la hora
   de las 20 solo a medias, y así se cuenta media persona. */
/* Minutos que el tramo cubre entre m0 y m1 (minutos del día; las horas
   de madrugada cuentan también como del día siguiente). */
function minEnRango(ini, fin, m0, m1) {
  if (!ini || !fin) return 0;
  var a = parseInt(ini.split(':')[0])*60 + parseInt(ini.split(':')[1]);
  var b = parseInt(fin.split(':')[0])*60 + parseInt(fin.split(':')[1]);
  if (b <= a) b += 1440;
  var tot = 0;
  [0, 1440].forEach(function(d){ tot += Math.max(0, Math.min(b, m1 + d) - Math.max(a, m0 + d)); });
  return tot;
}
function minEnHora(ini, fin, slot) {
  if (!ini || !fin) return 0;
  var a = parseInt(ini.split(':')[0])*60 + parseInt(ini.split(':')[1]);
  var b = parseInt(fin.split(':')[0])*60 + parseInt(fin.split(':')[1]);
  if (b <= a) b += 1440;                     // el que sale de madrugada
  var tot = 0;
  [slot*60, slot*60 + 1440].forEach(function(s0){
    tot += Math.max(0, Math.min(b, s0 + 60) - Math.max(a, s0));
  });
  return Math.min(60, tot);
}
/* 1,5 personas se escribe 1½; media, ½ */
function personasTxt(n) {
  var e = Math.floor(n + 0.001), r = n - e;
  var medio = r > 0.2 && r < 0.8;
  if (r >= 0.8) { e++; }
  return (e > 0 ? e : '') + (medio ? '&frac12;' : '') || '0';
}
function cbg(n) {
  if (n===0) return {bg:'#16140f',fg:'#3a3530'};
  if (n<=2)  return {bg:'#0d2e14',fg:'#ffffff'};
  if (n<=4)  return {bg:'#0f4a1e',fg:'#ffffff'};
  if (n<=6)  return {bg:'#1a7a32',fg:'#ffffff'};
  return            {bg:'#22a845',fg:'#ffffff'};
}
function renderCov() {
  var tbl  = document.getElementById('covtbl');
  ponerChapa('cov-mes', rotuloMes(curY, curM));
  if (!tbl) return;
  var dias = diasDelMes(curY, curM);
  var all  = visibleStaff();
  var today= new Date();
  // Se indexa por la posicion en el mes, no por el numero del dia: el mes
  // puede llevar un 30 y un 1 y se pisarian entre ellos.
  var cov  = {}, who = {};
  /* Solo se marca lo que falta cuando se han puesto las horas en Hacer horario */
  var NEC_COV = {}; try { var pc = cargarPlan(); if (pc.entradas) { NEC_COV = trabajandoDe(pc.entradas, SCFG[curS].rH); if (pc.split && pc.entEnc) { var ne = trabajandoDe(pc.entEnc, SCFG[curS].eH); Object.keys(ne).forEach(function(h){ NEC_COV[h] = (NEC_COV[h] || 0) + ne[h]; }); } } } catch(e){}
  SLOTS.forEach(function(slot){
    cov[slot] = {}; who[slot] = {};
    dias.forEach(function(dia, i){ cov[slot][i]={a:0, b:0}; who[slot][i]=[]; });
  });
  dias.forEach(function(dia, i){
    all.forEach(function(s){
      var cell = gcAt(s.id, dia);
      if (!cell||cell.estado!=='trabajo') return;
      SLOTS.forEach(function(slot){
        /* Cada hora en sus dos medias: de :00 a :30 y de :30 a :00 */
        var m0 = slot*60;
        var pa = minEnRango(cell.inicio, cell.fin, m0, m0+30) + (esPartido(cell) ? minEnRango(cell.inicio2, cell.fin2, m0, m0+30) : 0);
        var pb = minEnRango(cell.inicio, cell.fin, m0+30, m0+60) + (esPartido(cell) ? minEnRango(cell.inicio2, cell.fin2, m0+30, m0+60) : 0);
        var ea = pa >= 15, eb = pb >= 15;
        if (ea) cov[slot][i].a++;
        if (eb) cov[slot][i].b++;
        if (ea || eb) {
          var hh = (slot<10?'0':'')+slot;
          who[slot][i].push(s.name.split(' ')[0] + (ea && eb ? '' : ea ? ' ('+hh+':00-'+hh+':30)' : ' ('+hh+':30-'+((slot+1)%24<10?'0':'')+((slot+1)%24)+':00)'));
        }
      });
    });
  });
  var html = '<thead><tr><th style="background:var(--surface);color:var(--gold);font-family:Playfair Display,serif;font-size:.82rem;padding:8px 14px;border:1px solid var(--border);text-align:left;position:sticky;left:0;z-index:10;white-space:nowrap">Hora</th>';
  dias.forEach(function(dia){
    var we  = dia.dow===0||dia.dow===6;
    var tod = esHoy(dia, today);
    html += '<th data-cy="'+dia.y+'" data-cm="'+dia.m+'" data-cd="'+dia.d+'" style="background:'+(tod?'rgba(201,168,76,.18)':(we?'#1e1c14':'var(--surface)'))+';color:'+(tod?'var(--gold2)':(we?'var(--gold)':'var(--text2)'))+';padding:7px 4px;border:1px solid var(--border);text-align:center;min-width:38px;font-size:.7rem;white-space:nowrap">'+DC[dia.dow]+'<br><span style="font-size:.88rem;font-weight:700">'+etiquetaDia(dia, curM)+'</span></th>';
  });
  html += '</tr></thead><tbody>';
  SLOTS.forEach(function(slot, si){
    var isMid = slot <= 2;               // de madrugada: 00, 01 y 02
    var lbl   = (slot<10?'0':'')+slot+':00';
    if (slot===12||slot===20) html += '<tr><td colspan="'+(dias.length+1)+'" style="height:3px;background:var(--border);padding:0;border:none"></td></tr>';
    var rbg = isMid?'rgba(142,68,173,.07)':(si%2===0?'rgba(255,255,255,.013)':'transparent');
    /* Con las filas apretadas la rejilla de las horas se aprieta igual:
       si no, se arregla el cuadrante pero esta sigue ocupando media
       pantalla y hay que seguir subiendo y bajando. */
    var apr  = altoFila !== 'normal';
    var pady = altoFila === 'apretado' ? '1px' : altoFila === 'justo' ? '3px' : '6px';
    html += '<tr style="background:'+rbg+'"><td style="position:sticky;left:0;z-index:5;background:'+(isMid?'rgba(142,68,173,.15)':'var(--surface)')+';color:'+(isMid?'#c090e8':'var(--gold)')+';font-weight:700;font-size:'+(apr?'.72rem':'.8rem')+';padding:'+pady+' 14px;border:1px solid var(--border);white-space:nowrap">'+lbl+(isMid?' L':'')+' </td>';
    dias.forEach(function(dia, i){
      var na  = cov[slot][i].a, nb = cov[slot][i].b, n = Math.max(na, nb);
      /* Lo que hace falta a esa hora (Hacer horario). Corto: borde rojo */
      var nec = +(NEC_COV[slot] || 0), corto = nec > 0 && Math.min(na, nb) < nec;
      var marca = corto ? ';box-shadow:inset 0 0 0 2px #e74c3c' : '';
      var col = cbg(n);
      var tip = (!who[slot][i].length?'Nadie':who[slot][i].length+' persona'+(who[slot][i].length>1?'s':'')+': '+who[slot][i].join(', ')) +
                (nec ? ' · hacen falta ' + nec + (corto ? ' (faltan)' : '') : '');
      if (na !== nb) {
        /* Las dos medias horas distintas: la casilla se parte, arriba de
           :00 a :30 y abajo de :30 a :00, cada una con su gente. */
        var ca = cbg(na), cb = cbg(nb), fs = altoFila==='apretado'?'.62rem':apr?'.7rem':'.78rem';
        var mitad = function(v, c, borde){
          var hm = altoFila==='apretado'?'10px':apr?'12px':'15px';
          return '<div style="background:'+c.bg+';color:'+c.fg+';font-size:'+fs+';font-weight:'+(v>0?'900':'400')+';height:'+hm+';line-height:'+hm+';'+
                 (borde?'border-bottom:1px dashed rgba(255,255,255,.28);':'')+'">'+(v>0?v:'.')+'</div>';
        };
        html += '<td title="'+lbl+' Dia '+etiquetaDia(dia, curM)+' - '+tip+'" style="text-align:center;padding:0;background:'+cbg(0).bg+';border:1px solid rgba(46,43,34,.35);cursor:default'+marca+'"><div>'
              + mitad(na, ca, true) + mitad(nb, cb, false) + '</div></td>';
        return;
      }
      /* Solo el numero: el «pers.» debajo de cada celda no decia nada que
         no dijera ya el titulo de la tabla, y hacia la rejilla el doble
         de alta. */
      html += '<td title="'+lbl+' Dia '+etiquetaDia(dia, curM)+' - '+tip+'" style="text-align:center;padding:'+(apr?'0':'3px')+' 2px;background:'+col.bg+';border:1px solid rgba(46,43,34,.35);cursor:default;transition:filter .1s'+marca+'" onmouseover="this.style.filter=\'brightness(1.5)\'" onmouseout="this.style.filter=\'none\'">'
            + '<div style="color:'+col.fg+';font-size:'+(n>0?(altoFila==='apretado'?'.8rem':apr?'.95rem':'1.05rem'):'.75rem')+';font-weight:'+(n>0?'900':'400')+';line-height:1.05">'+(n>0?n:'.') +'</div>'
            + '</td>';
    });
    html += '</tr>';
  });
  html += '</tbody>';
  tbl.innerHTML = html;
}

// ================================================================
// POPUP
// ================================================================
function openCell(sid, day, event, mo, yr) {
  event.stopPropagation();
  if (goma) return;            // con la goma puesta, el clic borra
  var savedM = curM, savedY = curY;
  if (mo !== undefined) { curM = mo; curY = yr; }

  if (clip) {
    // La etiqueta se saca antes de devolver curM a su sitio: es la del dia
    // en el que se ha pegado, que puede ser del mes de al lado.
    var donde = etiquetaDia({y:curY, m:curM, d:day}, savedM);
    sc(sid, day, Object.assign({}, clip));
    curM = savedM; curY = savedY;
    renderTable(); renderCov(); renderHours(); renderAusencias(); renderVacaciones(); pegarCabeceras(); pegarCabeceras();
    toast('Turno pegado en el '+donde);
    return;
  }

  active = {sid:sid, day:day, mo:curM, yr:curY};
  var pop  = document.getElementById('popup');
  var cell = gc(sid, day);
  curM = savedM; curY = savedY;

  var est = cell ? cell.estado : 'libre';
  var s   = staff().find(function(x){ return x.id===sid; });
  var pt  = document.getElementById('ptitle');
  // Con los meses corridos, un "dia 6" puede ser del mes de al lado: se
  // dice cual para no anotar el turno en el dia equivocado.
  if (pt) pt.textContent = s.name+' - Dia '+etiquetaDia({y:active.yr, m:active.mo, d:day}, savedM);

  document.querySelectorAll('.pb').forEach(function(b){ b.classList.remove('on'); });
  var btn = document.querySelector('.pb[onclick*="\''+est+'\'"]');
  if (btn) btn.classList.add('on');
  if (pop) pop._est = est;

  var ta = document.getElementById('ta');
  var ar = document.getElementById('align-row');
  if (ta) {
    if (est === 'trabajo') {
      ta.style.display = 'block';
      var ini = document.getElementById('ini'); if (ini) ini.value = cell&&cell.inicio?cell.inicio:'';
      var fin = document.getElementById('fin'); if (fin) fin.value = cell&&cell.fin?cell.fin:'';
      var i2 = document.getElementById('ini2'); if (i2) i2.value = cell&&cell.inicio2?cell.inicio2:'';
      var f2 = document.getElementById('fin2'); if (f2) f2.value = cell&&cell.fin2?cell.fin2:'';
      togglePartido(esPartido(cell));
      var nota = document.getElementById('nota'); if (nota) nota.value = cell&&cell.nota?cell.nota:'';
      var hl = document.getElementById('hl');
      if (cell&&cell.inicio) calcFin(cell.fin ? 'fin' : undefined); else if (hl) hl.textContent = 'Introduce la hora de entrada';
      if (ar) { ar.style.display='block'; var hIni=cell&&cell.inicio?parseInt(cell.inicio.split(':')[0]):13; var autoA=hIni>=7&&hIni<=10?'flex-start':hIni>=11&&hIni<=14?'center':'flex-end'; selAlign(cell&&cell.align?cell.align:autoA); }
    } else {
      ta.style.display = 'none';
      var nota = document.getElementById('nota'); if (nota) nota.value = cell&&cell.nota?cell.nota:'';
      if (ar) ar.style.display = 'none';
    }
  }

  var conAlgo = !!(cell && cell.estado && cell.estado !== 'libre');
  var cb = document.getElementById('copybtn');
  if (cb) cb.style.display = conAlgo ? 'inline-flex' : 'none';
  var db = document.getElementById('delbtn');
  if (db) db.style.display = conAlgo ? 'inline-flex' : 'none';

  if (pop) {
    pop.style.display = 'block';
    var rect = event.target.closest('td')?event.target.closest('td').getBoundingClientRect():event.target.getBoundingClientRect();
    /* Que quepa entera en la pantalla, con Guardar y Cancelar a la
       vista: se mide de verdad y, si no cabe, se le pone barra. */
    pop.style.maxHeight = (window.innerHeight - 16) + 'px';
    pop.style.overflowY = 'auto';
    var pw = pop.offsetWidth, ph = pop.offsetHeight;
    var top = rect.bottom+5, left = rect.left;
    if (left+pw>window.innerWidth-8) left = window.innerWidth-pw-8;
    if (top+ph>window.innerHeight-8) top = rect.top-ph-5;
    if (top < 8) top = Math.max(8, window.innerHeight-ph-8);
    if (left < 8) left = 8;
    pop.style.top  = top+'px';
    pop.style.left = left+'px';
  }
}

/* La salida media hora antes o después, para los turnos como de 12 a
   16:30. */
function moverFin(min) {
  var felm = document.getElementById('fin'); if (!felm) return;
  var base = felm.value || (document.getElementById('ini')||{}).value;
  if (!base) { var hl = document.getElementById('hl'); if (hl) hl.textContent = 'Pon primero la hora de entrada'; return; }
  var p = base.split(':'), t = (parseInt(p[0])*60 + parseInt(p[1]) + min + 1440) % 1440;
  felm.value = (t<600?'0':'') + Math.floor(t/60) + ':' + (t%60<10?'0':'') + (t%60);
  calcFin('fin');
}
function horasBonitas(min) {
  var h = Math.round(min/6)/10;
  return String(h).replace('.', ',');
}
function calcFin(desde) {
  var ini = document.getElementById('ini');
  if (!ini||!active) return;
  var v = ini.value; if (!v) return;
  var pop = document.getElementById('popup');
  var partido = !!(pop && pop._partido);
  var h = tgtH(active.sid, {y:active.yr, m:active.mo, d:active.day});
  var felm = document.getElementById('fin');
  var fs;
  /* Con turno partido la salida no se puede adivinar: el primer tramo no
     dura la jornada entera. Se escriben los dos a mano y aqui se dice lo
     que suman contra las horas que tocan. */
  if (partido || desde === 'fin') {
    fs = felm ? felm.value : '';
  } else {
    var p = v.split(':');
    var tot = parseInt(p[0])*60+parseInt(p[1])+h*60;
    var fh = Math.floor(tot/60)%24, fm = tot%60;
    fs = (fh<10?'0':'')+fh+':'+(fm<10?'0':'')+fm;
    if (felm) felm.value = fs;
  }
  var s2 = staff().find(function(x){ return x.id===active.sid; });
  var rl = s2.role==='enc'?'Encargado':s2.role==='coc'?'Cocinero':'Camarero';
  var hl = document.getElementById('hl');
  if (!hl) return;
  if (partido) {
    var i2 = (document.getElementById('ini2')||{}).value||'';
    var f2 = (document.getElementById('fin2')||{}).value||'';
    var suma = Math.round(((minutosDe(v,fs)+minutosDe(i2,f2))/60)*10)/10;
    hl.innerHTML = '<span style="color:var(--gold2);font-weight:600">'+suma+'h</span> de '+h+'h - '+rl+
                   ' - partido: '+fmtH(v)+'-'+fmtH(fs)+
                   (i2&&f2 ? ' y '+fmtH(i2)+'-'+fmtH(f2) : ' y falta el segundo tramo');
  } else {
    var real = minutosDe(v, fs);
    hl.innerHTML = '<span style="color:var(--gold2);font-weight:600">'+horasBonitas(real)+'h</span>'+
      (Math.abs(real - h*60) > 0 ? ' de '+h+'h' : '')+' - '+rl+' - '+(curS==='verano'?'Verano':'Invierno')+' - '+fmtH(v)+' a '+fmtH(fs);
  }
}

/* Enseña o esconde el segundo tramo. Con un valor se pone como se le
   diga (al abrir un dia ya guardado); sin el, es el boton. */
function togglePartido(forzar) {
  var pop = document.getElementById('popup'); if (!pop) return;
  var fila = document.getElementById('partido-row');
  var btn  = document.getElementById('partido-btn');
  var on   = (forzar === undefined) ? !pop._partido : !!forzar;
  pop._partido = on;
  if (fila) fila.style.display = on ? 'block' : 'none';
  if (btn) {
    btn.textContent = on ? '- Quitar el segundo turno' : '+ Turno partido';
    btn.style.color = on ? 'var(--gold2)' : 'var(--text2)';
  }
  if (!on) {
    var i2 = document.getElementById('ini2'); if (i2) i2.value = '';
    var f2 = document.getElementById('fin2'); if (f2) f2.value = '';
  }
  /* Al abrirlo a mano se recalcula la pista; al pintar un dia guardado no,
     que ya lo hace quien llama. */
  if (forzar === undefined) calcFin();
}

/* Guarda un estado sin datos extra (festivo, vacaciones, baja, ausencia)
   y cierra. Solo "Trabaja" necesita el paso de Guardar, porque hay que
   escribir las horas. */
function aplicarEstado(est) {
  if (!active) return;
  var dia = active.day;
  var savedM = curM, savedY = curY;
  if (active.mo !== undefined) { curM = active.mo; curY = active.yr; }
  var previo = gc(active.sid, active.day) || {};
  sc(active.sid, active.day, {estado: est, nota: previo.nota || ''});
  curM = savedM; curY = savedY;
  closePopup(); renderTable(); renderCov(); renderHours(); renderAusencias(); renderVacaciones(); pegarCabeceras();
  var comoSeLlama = {festivo:'Festivo', vacaciones:'Vacaciones', baja:'Baja', ausencia:'Ausencia'};
  toast((comoSeLlama[est] || est) + ' · día ' + dia);
}

function selE(est) {
  var pop = document.getElementById('popup'); if (!pop) return;
  /* Marcar "Libre" es querer vaciar el dia: se hace ya, sin Guardar. */
  if (est === 'libre') { borrarCelda(); return; }
  /* Los demas, salvo un turno con horas, tambien se aplican en el acto. */
  if (est !== 'trabajo') { aplicarEstado(est); return; }
  pop._est = est;
  document.querySelectorAll('.pb').forEach(function(b){ b.classList.remove('on'); });
  var bOn = document.querySelector('.pb[onclick="selE(\'' + est + '\')"]');
  if (bOn) bOn.classList.add('on');
  var ta = document.getElementById('ta'); if (!ta) return;
  var ar = document.getElementById('align-row');
  if (est === 'trabajo') {
    ta.style.display = 'block';
    var ini = document.getElementById('ini'); var hl = document.getElementById('hl');
    if (ini&&ini.value) calcFin((document.getElementById('fin')||{}).value ? 'fin' : undefined); else if (hl) hl.textContent = 'Introduce la hora de entrada';
    if (ar) { ar.style.display='block'; selAlign(pop._align||'center'); }
  } else {
    ta.style.display = 'none';
    if (ar) ar.style.display = 'none';
  }
}

function selAlign(a) {
  var pop = document.getElementById('popup'); if (!pop) return;
  pop._align = a;
  var map = {'flex-start':'ab-l','center':'ab-c','flex-end':'ab-r'};
  ['ab-l','ab-c','ab-r'].forEach(function(id){
    var b = document.getElementById(id); if (!b) return;
    var active = id===map[a];
    b.style.background   = active?'var(--gold)':'var(--surface)';
    b.style.color        = active?'#0f0e0b':'var(--text2)';
    b.style.borderColor  = active?'var(--gold)':'var(--border)';
  });
}

function saveCell() {
  if (!active) return;
  var pop = document.getElementById('popup'); if (!pop) return;
  var est = pop._est||'libre';
  var data = {estado:est};
  if (est === 'trabajo') {
    var ini = document.getElementById('ini'); data.inicio = ini?ini.value:'';
    var fin = document.getElementById('fin'); data.fin    = fin?fin.value:'';
    /* El segundo tramo solo se guarda si esta entero: medio turno
       partido no es nada. */
    var i2 = document.getElementById('ini2'), f2 = document.getElementById('fin2');
    if (pop._partido && i2 && f2 && i2.value && f2.value) {
      data.inicio2 = i2.value; data.fin2 = f2.value;
    }
    if (pop._align) data.align = pop._align;
  }
  var nota = document.getElementById('nota'); data.nota = nota?nota.value:'';
  var savedM = curM, savedY = curY;
  if (active.mo !== undefined) { curM = active.mo; curY = active.yr; }
  sc(active.sid, active.day, data);
  curM = savedM; curY = savedY;
  closePopup(); renderTable(); renderCov(); renderHours(); renderAusencias(); renderVacaciones(); pegarCabeceras();
}

/* Vacia el dia y cierra: un solo toque, sin elegir "Libre" ni Guardar. */
function borrarCelda() {
  if (!active) return;
  var savedM = curM, savedY = curY;
  if (active.mo !== undefined) { curM = active.mo; curY = active.yr; }
  var mes = (sched[curY] || {})[curM] || {};
  if (mes[active.sid]) delete mes[active.sid][active.day];
  save();
  curM = savedM; curY = savedY;
  closePopup(); renderTable(); renderCov(); renderHours(); renderAusencias(); renderVacaciones(); pegarCabeceras();
  toast('Día vaciado');
}

function copyCell() {
  if (!active) return;
  var savedM=curM, savedY=curY;
  if (active.mo!==undefined){curM=active.mo;curY=active.yr;}
  var cell = gc(active.sid, active.day);
  curM=savedM; curY=savedY;
  if (!cell) return;
  clip = Object.assign({}, cell);
  var s = staff().find(function(x){ return x.id===active.sid; });
  var desc = cell.estado==='trabajo'&&cell.inicio?textoTurno(cell):cell.estado;
  var ci = document.getElementById('clip-info'); if (ci) ci.textContent = 'Copiado: '+s.name+' - '+desc;
  var cs = document.getElementById('clip-sub'); if (cs) cs.textContent = 'Haz clic en cualquier celda para pegar';
  var banner = document.getElementById('clip-banner'); if (banner) banner.classList.add('show');
  closePopup(); toast('Turno copiado');
}

function clearClip() {
  clip = null;
  var banner = document.getElementById('clip-banner'); if (banner) banner.classList.remove('show');
}

function closePopup() {
  var pop = document.getElementById('popup'); if (pop) pop.style.display='none';
  active = null;
}

document.addEventListener('click', function(e){
  var pop = document.getElementById('popup');
  if (pop&&pop.style.display!=='none'&&!pop.contains(e.target)) closePopup();
});

// ================================================================
// EL HORARIO DE LA SEMANA, PARA MANDARLO
// ================================================================
// De lunes a domingo, que es como se trabaja la semana aqui y como se
// cuentan las horas en toda la app. Sale el mismo cuadrante que se ve en
// pantalla, escrito en corto para que se lea en el movil: cada dia con
// quien entra y a que hora, y al final las horas de cada uno. Se puede
// mandar entero o el de una sola persona, para el que solo quiere saber
// lo suyo.
var waSemanaLunes = null;   // el lunes de la semana que se esta mirando
var waSemanaQuien = '';     // '' = todos; si no, el id de la persona
var waSemanaPara  = '';     // a quien se le manda; '' = elegir el chat a mano
/* La agenda de a quien se le manda el horario: nombre y telefono, tantos
   como quiera. Va aparte del personal porque no siempre coinciden —el
   cuadrante se le manda tambien a quien no sale en el—, y viaja a GitHub
   con el resto del horario. */
var waGente = [];
function cargarWaGente(){
  try { waGente = JSON.parse(localStorage.getItem('rwa')) || []; }
  catch(e){ waGente = []; }
  if (!Array.isArray(waGente)) waGente = [];
}
function guardarWaGente(){
  try { localStorage.setItem('rwa', JSON.stringify(waGente)); } catch(e){}
}
/* WhatsApp quiere el numero sin mas: sin +, ni espacios, ni guiones. */
function telLimpio(t){ return String(t||'').replace(/[^0-9]/g,''); }

/* A quien se le manda el horario: primero todos los que trabajan aqui,
   que son los de siempre y ya estan escritos en Personal, y detras los
   de fuera que se apunten a mano. El telefono de cada persona vive con
   ella en Personal; el de los de fuera, en esta lista. */
function waDestinos(){
  /* Solo los que trabajan: visibleStaff() deja fuera a los que has
     ocultado en el cuadrante, que son los que ya no estan. */
  var lista = visibleStaff().map(function(s){
    return {id:s.id, nombre:s.name, tel:s.tel||'', personal:true};
  });
  return lista.concat(waGente.map(function(g){
    return {id:g.id, nombre:g.nombre, tel:g.tel||'', personal:false};
  }));
}
function waDestinoDe(id){
  return waDestinos().filter(function(d){ return d.id===id; })[0] || null;
}
/* El telefono de alguien del personal se guarda en su ficha, que es
   donde esta su nombre y donde viaja con el resto del horario. */
function ponerTelPersonal(id, tel){
  [ENC, COC, CAM].forEach(function(l){
    l.forEach(function(p){ if (p.id===id) p.tel = telLimpio(tel); });
  });
  save();
}

function lunesDeLaSemana(){
  if (weekMode && weekStart) return new Date(weekStart);
  return getMondayOf(new Date());
}
function diasDeLaSemana(lunes){
  var lista=[];
  for (var i=0;i<7;i++){ var d=new Date(lunes); d.setDate(d.getDate()+i); lista.push(d); }
  return lista;
}
function celdaDeFecha(sid, fecha){
  var sM=curM, sY=curY;
  curM=fecha.getMonth(); curY=fecha.getFullYear();
  var c=gc(sid, fecha.getDate());
  curM=sM; curY=sY;
  return c;
}
function dosCifras(n){ return (n<10?'0':'')+n; }
function rangoSemana(lunes){
  var d=diasDeLaSemana(lunes), a=d[0], z=d[6];
  var m=['enero','febrero','marzo','abril','mayo','junio','julio','agosto',
         'septiembre','octubre','noviembre','diciembre'];
  return a.getMonth()===z.getMonth()
    ? a.getDate()+' - '+z.getDate()+' de '+m[z.getMonth()]
    : a.getDate()+' de '+m[a.getMonth()]+' - '+z.getDate()+' de '+m[z.getMonth()];
}

function textoSemana(lunes, sid){
  var quien = sid ? staff().filter(function(s){ return s.id===sid; }) : visibleStaff();
  var nombres = {festivo:'Festivo', vacaciones:'Vacaciones', baja:'Baja', ausencia:'Ausencia'};
  var l = [];
  l.push('*HORARIO ' + rangoSemana(lunes).toUpperCase() + '*');
  if (sid && quien.length) l.push(quien[0].name);
  l.push('');

  var horas = {};
  diasDeLaSemana(lunes).forEach(function(dd){
    var lineas = [];
    quien.forEach(function(s){
      var c = celdaDeFecha(s.id, dd);
      if (!c || !c.estado || c.estado==='libre') return;
      var txt;
      if (c.estado==='trabajo') {
        txt = c.inicio ? (fmtH(c.inicio)+'-'+fmtHF(c.fin) +
                (esPartido(c) ? ' y '+fmtH(c.inicio2)+'-'+fmtHF(c.fin2) : '')) : 'trabaja';
        horas[s.id] = (horas[s.id]||0) + horasDeCelda(c);
      } else {
        txt = nombres[c.estado] || c.estado;
      }
      lineas.push('  ' + (sid ? '' : s.name + ': ') + txt + (c.nota ? ' ('+c.nota+')' : ''));
    });
    l.push('*'+DC_FULL[dd.getDay()].toUpperCase()+' '+dd.getDate()+'/'+dosCifras(dd.getMonth()+1)+'*');
    l = l.concat(lineas.length ? lineas : ['  -']);
    l.push('');
  });

  var conHoras = quien.filter(function(s){ return horas[s.id]; });
  if (conHoras.length) {
    l.push('*Horas de la semana*');
    conHoras.forEach(function(s){
      l.push('  '+(sid?'':s.name+': ')+(Math.round(horas[s.id]*10)/10)+'h');
    });
  }
  return l.join('\n').trim();
}

function abrirSemanaWA(){
  cargarWaGente();
  waSemanaLunes = lunesDeLaSemana();
  waSemanaQuien = '';
  pintarSemanaWA();
  var ov=document.getElementById('waov'); if (ov) ov.classList.add('show');
}
function cerrarSemanaWA(){
  var ov=document.getElementById('waov'); if (ov) ov.classList.remove('show');
}
function waSemanaMover(pasos){
  waSemanaLunes.setDate(waSemanaLunes.getDate()+pasos*7);
  pintarSemanaWA();
}
function waSemanaDe(sid){ waSemanaQuien=sid||''; pintarSemanaWA(); }
function waSemanaPara_(id){ waSemanaPara=id||''; pintarSemanaWA(); }
/* El mismo formulario vale para apuntar a alguien de fuera y para
   ponerle el telefono a uno del personal: si viene con una persona
   detras, el numero se guarda en su ficha. */
var waEditando = null;
function waNuevaGente(quien){
  waEditando = quien || null;
  var c=document.getElementById('wa-nueva');
  var n=document.getElementById('wa-nombre'), t=document.getElementById('wa-tel');
  if (c) c.style.display='flex';
  if (n) { n.value = waEditando ? waEditando.nombre : ''; n.readOnly = !!waEditando; }
  if (t) { t.value = waEditando ? (waEditando.tel||'') : ''; }
  var foco = waEditando ? t : n; if (foco) foco.focus();
}
function waCerrarNueva(){
  waEditando = null;
  var c=document.getElementById('wa-nueva'); if (c) c.style.display='none';
  var n=document.getElementById('wa-nombre'); if (n) n.readOnly=false;
}
function waGenteGuardar(){
  var n=document.getElementById('wa-nombre'), t=document.getElementById('wa-tel');
  var nombre=(n&&n.value||'').trim(), tel=telLimpio(t&&t.value);
  if (!nombre) { toast('Ponle un nombre'); return; }
  if (!tel)    { toast('Pon el telefono con el pais: +376...'); return; }
  if (waEditando && waEditando.personal) {
    ponerTelPersonal(waEditando.id, tel);
    waSemanaPara = waEditando.id;
    toast('Telefono de '+nombre+' guardado');
  } else if (waEditando) {
    waGente.forEach(function(g){ if (g.id===waEditando.id) g.tel = tel; });
    guardarWaGente();
    waSemanaPara = waEditando.id;
    toast('Telefono de '+nombre+' guardado');
  } else {
    waGente.push({id:'w_'+Date.now(), nombre:nombre, tel:tel});
    guardarWaGente();
    waSemanaPara = waGente[waGente.length-1].id;
    toast(nombre+' añadido');
  }
  if (n) n.value=''; if (t) t.value='';
  waCerrarNueva();
  pintarSemanaWA();
}
/* Al pulsar un nombre: si tiene telefono, queda elegido; si no, se pide
   ahi mismo en vez de mandar a otra pantalla. */
function waElegir(id){
  var d = waDestinoDe(id);
  if (!d) return;
  if (!d.tel) { waNuevaGente(d); return; }
  waSemanaPara = id;
  pintarSemanaWA();
}
function waGenteQuitar(id, ev){
  if (ev) ev.stopPropagation();
  var d = waDestinoDe(id); if (!d) return;
  /* Del personal no se borra a nadie desde aqui —eso es cosa de
     Personal—: se le quita el telefono y en paz. */
  if (d.personal) {
    if (!confirm('Quitarle el telefono a '+d.nombre+'?')) return;
    ponerTelPersonal(id, '');
  } else {
    if (!confirm('Quitar a '+d.nombre+' de la lista?')) return;
    waGente = waGente.filter(function(g){ return g.id!==id; });
    guardarWaGente();
  }
  if (waSemanaPara===id) waSemanaPara='';
  pintarSemanaWA();
}
function pintarSemanaWA(){
  var r=document.getElementById('wa-rango');
  if (r) r.textContent = rangoSemana(waSemanaLunes);
  var caja=document.getElementById('wa-quien');
  if (caja) {
    var botones = [{id:'', name:'Todos'}].concat(visibleStaff());
    caja.innerHTML = botones.map(function(s){
      var on = (waSemanaQuien===s.id);
      return '<button onclick="waSemanaDe(\''+s.id+'\')" style="background:'+(on?'#25d366':'var(--surface)')+
             ';border:1px solid '+(on?'#25d366':'var(--border)')+';color:'+(on?'#06301a':'var(--text2)')+
             ';border-radius:5px;padding:3px 9px;cursor:pointer;font-size:.75rem">'+s.name+'</button>';
    }).join('');
  }
  var caja2=document.getElementById('wa-gente');
  if (caja2) {
    var html = waDestinos().map(function(g){
      var on=(waSemanaPara===g.id);
      var sinTel=!g.tel;
      return '<span style="display:inline-flex;align-items:center;background:'+(on?'#25d366':'var(--surface)')+
             ';border:1px '+(sinTel?'dashed':'solid')+' '+(on?'#25d366':'var(--border)')+
             ';border-radius:5px;overflow:hidden">'+
             '<button onclick="waElegir(\''+g.id+'\')" title="'+
             (sinTel?'Ponle el telefono':'Mandarselo a '+g.nombre)+
             '" style="background:transparent;border:0;color:'+
             (on?'#06301a':(sinTel?'#7a7460':'var(--text2)'))+
             ';padding:3px 7px;cursor:pointer;font-size:.75rem">'+g.nombre+(sinTel?' +tel':'')+'</button>'+
             (sinTel?'':'<button onclick="waGenteQuitar(\''+g.id+'\',event)" title="'+
               (g.personal?'Quitarle el telefono':'Quitarlo de la lista')+'" '+
               'style="background:transparent;border:0;color:'+(on?'#06301a':'#7a3a30')+
               ';padding:3px 6px 3px 0;cursor:pointer;font-size:.7rem">&#10005;</button>')+
             '</span>';
    }).join('');
    var libre=(waSemanaPara==='');
    html += '<button onclick="waSemanaPara_(\'\')" style="background:'+(libre?'#25d366':'var(--surface)')+
            ';border:1px solid '+(libre?'#25d366':'var(--border)')+';color:'+(libre?'#06301a':'var(--text2)')+
            ';border-radius:5px;padding:3px 9px;cursor:pointer;font-size:.75rem">Elegir el chat</button>';
    html += '<button onclick="waNuevaGente()" style="background:transparent;border:1px dashed var(--border);'+
            'color:var(--text2);border-radius:5px;padding:3px 9px;cursor:pointer;font-size:.75rem">+ Otro</button>';
    caja2.innerHTML = html;
  }
  var t=document.getElementById('wa-texto');
  if (t) t.value = textoSemana(waSemanaLunes, waSemanaQuien);
}
function waSemanaEnviar(){
  var t=document.getElementById('wa-texto'); if (!t) return;
  var quien=waDestinoDe(waSemanaPara);
  if (quien && !quien.tel) quien = null;
  /* Con telefono se abre su chat directamente; sin el, WhatsApp pregunta
     a quien —que es lo que hace falta para mandarlo a un grupo, porque a
     los grupos no se llega por el numero. */
  var url = quien ? 'https://wa.me/'+telLimpio(quien.tel)+'?text='+encodeURIComponent(t.value)
                  : 'https://wa.me/?text='+encodeURIComponent(t.value);
  window.open(url, '_blank');
}
function waSemanaCopiar(btn){
  var t=document.getElementById('wa-texto'); if (!t) return;
  t.select();
  var ok=false;
  try { ok=document.execCommand('copy'); } catch(e){ ok=false; }
  if (!ok && navigator.clipboard) navigator.clipboard.writeText(t.value);
  if (btn){ var v=btn.textContent; btn.textContent='Copiado'; setTimeout(function(){ btn.textContent=v; },1500); }
  toast('Horario copiado');
}

// ================================================================
// HIDE/SHOW
// ================================================================
function toggleHide(sid) {
  var s = staff().find(function(x){ return x.id===sid; });
  if (hidden[sid]) { delete hidden[sid]; toast(s.name+' visible'); }
  else             { hidden[sid]=true;   toast(s.name+' oculto'); }
  save(); renderTable(); renderCov(); renderHours(); renderAusencias(); renderVacaciones(); pegarCabeceras();
}

// ================================================================
// ADD CAMARERO
// ================================================================
function openAddModal() {
  var nn = document.getElementById('nn'); if (nn) nn.value = '';
  renderCamList();
  var addov = document.getElementById('addov'); if (addov) addov.classList.add('show');
  setTimeout(function(){ var nn=document.getElementById('nn'); if(nn)nn.focus(); }, 80);
}
function closeAdd() { var addov=document.getElementById('addov'); if(addov)addov.classList.remove('show'); }
function listaDe(rol){ return rol==='enc' ? ENC : rol==='coc' ? COC : CAM; }

function doAdd() {
  var nn = document.getElementById('nn'); if (!nn) return;
  var name = nn.value.trim(); if (!name) return;
  var sel = document.getElementById('nrol');
  var rol = sel ? sel.value : 'cam';
  listaDe(rol).push({id:'p_'+Date.now(), name:name, role:rol});
  save(); renderCamList(); renderAll();
  nn.value = '';
  nn.focus();
}
// El orden del cuadrante es el de estas listas, asi que colocar a
// alguien en su sitio es moverlo dentro de la suya. Cada uno se mueve
// entre los de su oficio: el cuadrante va por grupos (encargados,
// cocina, sala) y sacarlo de ahi lo dejaria en tierra de nadie.
function moverPersona(id, paso) {
  var lista = null;
  [ENC, COC, CAM].forEach(function(l){
    if (l.some(function(c){ return c.id===id; })) lista = l;
  });
  if (!lista) return;
  var i = -1;
  lista.forEach(function(c, k){ if (c.id===id) i = k; });
  var j = i + paso;
  if (i < 0 || j < 0 || j >= lista.length) return;   // ya esta el primero o el ultimo
  var tmp = lista[i]; lista[i] = lista[j]; lista[j] = tmp;
  save(); renderCamList(); renderAll();
}

// ================================================================
// EL TURNO FIJO DE CADA UNO
// ================================================================
// Hay gente que hace siempre lo mismo: Tamara entra a las siete todos
// los dias y libra los viernes. Eso se guarda con la persona
// -fijo:{ini,fin,libra}- y con un boton se vuelca al mes que estes
// mirando. Solo rellena los dias que esten vacios: lo que ya hayas
// puesto a mano no se toca, y luego se puede cambiar dia a dia como
// siempre.
function personaDe(id) {
  return staff().filter(function(x){ return x.id === id; })[0] || null;
}
function fijoDe(id) {
  var p = personaDe(id);
  return (p && p.fijo) || null;
}
/* Guarda un dato del turno fijo. El dia que libra va de 0 (domingo) a 6
   (sabado), o vacio si no libra ninguno en concreto. */
function setFijo(id, campo, valor) {
  var p = personaDe(id); if (!p) return;
  p.fijo = p.fijo || {ini:'', fin:'', libra:''};
  var antes = p.fijo[campo];
  p.fijo[campo] = valor;
  if (campo === 'libra' && String(antes) !== String(valor)) {
    moverLibra(id, antes);
    if (valor !== '') festivosAdelante();
    renderAll();
  }
  /* Al escribir la entrada, la salida se rellena sola con las horas que
     le tocan por su oficio y la temporada, si no habia ninguna. */
  if (campo === 'ini' && valor && !p.fijo.fin) {
    var t = valor.split(':');
    var tot = parseInt(t[0])*60 + parseInt(t[1]) + tgtH(id)*60;
    var h = Math.floor(tot/60) % 24, m = tot % 60;
    p.fijo.fin = (h<10?'0':'')+h+':'+(m<10?'0':'')+m;
  }
  if (!p.fijo.ini && !p.fijo.fin && p.fijo.libra === '' && !Object.keys(p.fijo.festHecho || {}).length) delete p.fijo;
  save(); renderCamList();
}

/* Los festivos se ponen solos: la primera vez que se mira un mes (de
   hoy en adelante), el día que libra cada uno queda como festivo en los
   días vacíos. Se apunta en la persona que ese mes ya está hecho, así lo
   que luego se cambie a mano se queda como se deje. */
function autoFestivos(y, m){
  var dias = diasDelMes(y, m);
  var hoy = new Date(); hoy.setHours(0,0,0,0);
  var ult = dias[dias.length - 1];
  if (new Date(ult.y, ult.m, ult.d) < hoy) return;          // meses pasados, no
  var clave = y + '-' + m, cambios = 0;
  staff().forEach(function(p){
    var f = p.fijo; if (!f || f.libra === '' || f.libra == null) return;
    f.festHecho = f.festHecho || {};
    /* Siempre: el día que libra, si está vacío, sale de fiesta. Lo que se
       haya puesto a mano en ese día (un turno, vacaciones…) se respeta. */
    dias.forEach(function(dia){
      if (dia.dow !== +f.libra) return;
      if (antesDeAlta(p, dia)) return;                              // aún no ha entrado
      if (new Date(dia.y, dia.m, dia.d) < hoy) return;              // días pasados, no
      var mes = ((sched[dia.y] = sched[dia.y] || {})[dia.m] = (sched[dia.y][dia.m] || {}));
      mes[p.id] = mes[p.id] || {};
      var hay = mes[p.id][dia.d];
      if (hay && hay.estado && hay.estado !== 'libre') return;   // ya hay algo
      mes[p.id][dia.d] = {estado:'festivo', nota:''};
      cambios++;
    });
    f.festHecho[clave] = 1;
    cambios++;
  });
  if (cambios) save();
}
/* Las fiestas de cada uno salen siempre: el mes que se mira y los dos
   siguientes (se pueden cambiar a mano; lo cambiado se respeta). */
function festivosAdelante(){
  var h = mesDeFecha(new Date());
  for (var k = 0; k < 3; k++) { var f = new Date(h.y, h.m + k, 1); autoFestivos(f.getFullYear(), f.getMonth()); }
}
/* Cambia el día que libra: los festivos de su día de antes, de este mes
   en adelante, se quitan y se ponen en el nuevo. */
function moverLibra(id, antes){
  var p = personaDe(id); if (!p || !p.fijo) return;
  var hoy = new Date(); hoy.setHours(0,0,0,0);
  var desde = mesDeFecha(hoy);
  /* Los festivos del día de antes, de hoy en adelante, fuera (estén en
     el mes que estén, los haya puesto quien los haya puesto) */
  if (antes !== '' && antes != null) Object.keys(sched).forEach(function(y){
    Object.keys(sched[y] || {}).forEach(function(m){
      var dd = (sched[y][m] || {})[id]; if (!dd) return;
      Object.keys(dd).forEach(function(d){
        var f = new Date(+y, +m, +d);
        if (f >= hoy && f.getDay() === +antes && dd[d] && dd[d].estado === 'festivo') delete dd[d];
      });
    });
  });
  Object.keys(p.fijo.festHecho || {}).forEach(function(k){
    var a = k.split('-'), y = +a[0], m = +a[1];
    if (y < desde.y || (y === desde.y && m < desde.m)) return;
    if (antes !== '' && antes != null) diasDelMes(y, m).forEach(function(dia){
      if (dia.dow !== +antes) return;
      var c = (((sched[dia.y] || {})[dia.m] || {})[id] || {})[dia.d];
      if (c && c.estado === 'festivo') delete sched[dia.y][dia.m][id][dia.d];
    });
    delete p.fijo.festHecho[k];
  });
}

/* Vuelca el turno fijo en los dias vacios del mes que se esta viendo. */
function rellenarMes(id) {
  var f = fijoDe(id); if (!f) return;
  var p = personaDe(id);
  var puestos = 0, libres = 0;
  diasDelMes(curY, curM).forEach(function(dia){
    var hay = ((((sched[dia.y]||{})[dia.m]||{})[id])||{})[dia.d];
    if (hay && hay.estado && hay.estado !== 'libre') return;    // ya hay algo
    if (antesDeAlta(p, dia)) return;                            // aun no ha entrado
    var sM = curM, sY = curY; curM = dia.m; curY = dia.y;
    if (f.libra !== '' && dia.dow === +f.libra) { sc(id, dia.d, {estado:'festivo', nota:''}); libres++; }
    else if (f.ini && f.fin)                    { var fd = fijoDelDia(p, temporadaDia(dia)) || f; sc(id, dia.d, {estado:'trabajo', inicio:fd.ini, fin:fd.fin, nota:''}); puestos++; }
    curM = sM; curY = sY;
  });
  renderAll();
  toast(p.name + ': ' + puestos + ' dias de ' + fmtH(f.ini) + '-' + fmtH(f.fin) +
        (libres ? ' y ' + libres + ' de fiesta' : '') + ' en ' + MESES[curM]);
}

function delCam(id) {
  ENC = ENC.filter(function(c){ return c.id!==id; });
  COC = COC.filter(function(c){ return c.id!==id; });
  CAM = CAM.filter(function(c){ return c.id!==id; });
  save(); renderCamList(); renderAll();
}
function renderCamList() {
  var el = document.getElementById('camlist'); if (!el) return;
  var todos = staff();
  if (todos.length === 0) {
    el.innerHTML = '<div style="font-size:.8rem;color:var(--text2);padding:10px 4px;text-align:center">Aun no hay nadie. Anade la primera persona abajo.</div>';
    return;
  }
  el.innerHTML = todos.map(function(c){
    var suya = listaDe(c.role);
    var pos  = -1;
    suya.forEach(function(x, k){ if (x.id===c.id) pos = k; });
    var esPrimero = pos <= 0, esUltimo = pos >= suya.length-1;
    function flecha(paso, signo, apagada, titulo) {
      return '<button onclick="moverPersona(\''+c.id+'\','+paso+')"'+(apagada?' disabled':'')
           + ' title="'+titulo+'" style="background:var(--surface);border:1px solid var(--border);'
           + 'color:'+(apagada?'#3a3530':'var(--text2)')+';border-radius:5px;padding:3px 7px;'
           + 'cursor:'+(apagada?'default':'pointer')+';font-size:.75rem;line-height:1">'+signo+'</button>';
    }
    var f = c.fijo || {ini:'', fin:'', libra:''};
    var dias = ['Domingo','Lunes','Martes','Miercoles','Jueves','Viernes','Sabado'];
    var opciones = '<option value="">no libra fijo</option>' + dias.map(function(d,i){
      return '<option value="'+i+'"'+(String(f.libra)===String(i)?' selected':'')+'>libra '+d.toLowerCase()+'</option>';
    }).join('');
    var tieneFijo = !!(f.ini && f.fin);
    return '<div style="padding:6px 8px;background:var(--surface2);border-radius:6px;margin-bottom:4px;border:1px solid var(--border)">'
         + '<div style="display:flex;align-items:center;justify-content:space-between;gap:6px">'
         + '<span style="display:flex;align-items:center;gap:5px;min-width:0">'
         + '<input type="text" value="'+esc(c.name)+'" title="Toca para cambiar el nombre" onchange="ponerNombre(\''+c.id+'\',this.value)" style="font-size:.85rem;color:'+RCOL[c.role]+';background:transparent;border:1px solid var(--border);border-radius:5px;padding:2px 6px;width:120px">'
         + '<span class="rt r'+c.role+'">'+RLBL[c.role]+'</span></span>'
         + '<span style="display:flex;gap:4px;align-items:center">'
         + flecha(-1, '&#9650;', esPrimero, 'Subirlo en la lista')
         + flecha( 1, '&#9660;', esUltimo,  'Bajarlo en la lista')
         + '<button onclick="delCam(\''+c.id+'\')" style="background:rgba(192,57,43,.2);border:1px solid rgba(192,57,43,.4);color:#e87c6f;border-radius:5px;padding:3px 8px;cursor:pointer;font-size:.75rem;font-family:\'DM Sans\',sans-serif">X Eliminar</button>'
         + '</span></div>'
         + '<div style="display:flex;gap:4px;align-items:center;flex-wrap:wrap;margin-top:5px;font-size:.7rem;color:var(--text2)">'
         + '<span>Siempre</span>'
         + '<input type="time" value="'+(f.ini||'')+'" onchange="setFijo(\''+c.id+'\',\'ini\',this.value)" style="font-size:.72rem;padding:2px 4px;width:78px">'
         + '<span>a</span>'
         + '<input type="time" value="'+(f.fin||'')+'" onchange="setFijo(\''+c.id+'\',\'fin\',this.value)" style="font-size:.72rem;padding:2px 4px;width:78px">'
         + '<select onchange="setFijo(\''+c.id+'\',\'libra\',this.value)" style="font-size:.72rem;padding:2px 4px">'+opciones+'</select>'
         + '<span style="margin-left:4px">Entra el</span>'
         + '<input type="date" value="'+altaDe(c)+'" onchange="ponerAlta(\''+c.id+'\',this.value)" title="Antes de este dia no se le pone turno. Vacio = desde siempre" style="font-size:.72rem;padding:2px 4px">'
         + (tieneFijo
             ? '<button onclick="rellenarMes(\''+c.id+'\')" title="Poner su turno fijo en los dias vacios del mes que estas viendo" style="background:rgba(39,174,96,.18);border:1px solid rgba(39,174,96,.45);color:var(--est-trabajo);border-radius:5px;padding:2px 8px;cursor:pointer;font-size:.72rem;font-family:\'DM Sans\',sans-serif">Rellenar el mes</button>'
             : '<span style="opacity:.7">pon la hora y saldra el boton de rellenar</span>')
         + '</div></div>';
  }).join('')
    + '<div style="font-size:.7rem;color:var(--text2);padding:6px 4px 0">Las flechas colocan a cada uno '
    + 'donde quieras: el cuadrante sale en este mismo orden. Cada persona se mueve entre las de su '
    + 'oficio.</div>';
}

// ================================================================
// RESET
// ================================================================
/* (La papelera de borrar todo se quitó: lo borraba todo de golpe.) */

// ================================================================
// TOAST
// ================================================================
function toast(msg) {
  var t = document.getElementById('toast'); if (!t) return;
  t.textContent = msg; t.style.opacity='1';
  clearTimeout(t._t);
  t._t = setTimeout(function(){ t.style.opacity='0'; }, 2400);
}

// ================================================================
// COPIA DE SEGURIDAD
// ================================================================
function exportarHorario(){
  var datos = {
    tipo: 'horario', version: 1,
    fecha: new Date().toISOString().slice(0,10),
    rsch: sched,
    rcam: {enc:ENC, coc:COC, cam:CAM},
    rhid: hidden,
    rvac: vac,
    rtheme: getThemeVals(),
    rtemp: temporadas
  };
  var nombre = 'horario-copia-' + datos.fecha + '.json';
  var blob = new Blob([JSON.stringify(datos, null, 2)], {type:'application/json'});
  var url  = URL.createObjectURL(blob);
  var a    = document.createElement('a');
  a.href = url; a.download = nombre;
  document.body.appendChild(a); a.click(); document.body.removeChild(a);
  URL.revokeObjectURL(url);
  toast('Copia descargada');
}

function importarHorario(ev){
  var file = ev.target.files[0];
  if(!file) return;
  var lector = new FileReader();
  lector.onload = function(e){
    try {
      var d = JSON.parse(e.target.result);
      if(!d.rsch && !d.rcam && !d.rvac) throw new Error('El archivo no es una copia del horario');
      if(!confirm('Esto reemplaza el horario que haya ahora. Continuar?')) { ev.target.value=''; return; }
      if(d.rsch)   localStorage.setItem('rsch',   JSON.stringify(d.rsch));
      if(d.rcam)   localStorage.setItem('rcam',   JSON.stringify(d.rcam));
      if(d.rhid)   localStorage.setItem('rhid',   JSON.stringify(d.rhid));
      if(d.rvac)   localStorage.setItem('rvac',   JSON.stringify(d.rvac));
      if(d.rtheme) localStorage.setItem('rtheme', JSON.stringify(d.rtheme));
      if(d.rtemp)  localStorage.setItem('rtemp',  JSON.stringify(d.rtemp));
      location.reload();
    } catch(err){
      alert('No he podido leer ese archivo: ' + err.message);
    }
    ev.target.value = '';
  };
  lector.readAsText(file);
}

// ================================================================
// THEME
// ================================================================
/* Un color por cada cosa que puede pasar un dia. De ese color salen
   solos el fondo y el borde de la etiqueta, asi que se toca uno y
   cambia en todas partes: en el cuadrante del mes, en el de la semana,
   en el de vacaciones, en el recuento y en la ventana de editar. */
var ESTADOS = ['est-trabajo','est-festivo','est-vacaciones','est-baja','est-ausencia'];
var THEME_KEYS = ['bg','surface','surface2','border','text','text2','gold','gold2','mes-bar','mes-txt','enc','coc','cam','shift-l','shift-c','shift-r'].concat(ESTADOS);
var THEME_DEFAULTS = {
  bg:'#0f0e0b', surface:'#1a1814', surface2:'#232017', border:'#2e2b22',
  text:'#f0ece0', text2:'#b0aa98', gold:'#c9a84c', gold2:'#e8c96d',
  'mes-bar':'#14120f', 'mes-txt':'#d8d2c2',
  enc:'#c9a84c', coc:'#e07b39', cam:'#5b9bd5',
  'shift-l':'#1a4a2e', 'shift-c':'#1a1814', 'shift-r':'#2a1a0a',
  'est-trabajo':'#5dca82', 'est-festivo':'#e87c6f', 'est-vacaciones':'#74b3e0',
  'est-baja':'#c48ae0', 'est-ausencia':'#f0a070'
};

/* El color de una etiqueta, con la transparencia que se le pida. */
function conAlfa(hex, a) {
  hex = String(hex || '').trim();
  if (hex.charAt(0) !== '#') return hex;
  if (hex.length === 4) hex = '#' + hex[1]+hex[1] + hex[2]+hex[2] + hex[3]+hex[3];
  if (hex.length !== 7) return hex;
  var r = parseInt(hex.slice(1,3),16), g = parseInt(hex.slice(3,5),16), b = parseInt(hex.slice(5,7),16);
  return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
}
/* Cuanta luz tiene un color, de 0 (negro) a 1 (blanco). */
function claridad(hex) {
  hex = String(hex || '').trim();
  if (hex.charAt(0) !== '#') return 0;
  if (hex.length === 4) hex = '#' + hex[1]+hex[1] + hex[2]+hex[2] + hex[3]+hex[3];
  if (hex.length !== 7) return 0;
  var r = parseInt(hex.slice(1,3),16)/255, g = parseInt(hex.slice(3,5),16)/255, b = parseInt(hex.slice(5,7),16)/255;
  return 0.2126*r + 0.7152*g + 0.0722*b;
}
function oscurecer(hex, cuanto) {
  hex = String(hex || '').trim();
  if (hex.charAt(0) !== '#' || hex.length !== 7) return hex;
  var p = function(i){ return Math.max(0, Math.round(parseInt(hex.slice(i,i+2),16) * (1-cuanto))); };
  var h = function(v){ return (v<16?'0':'') + v.toString(16); };
  return '#' + h(p(1)) + h(p(3)) + h(p(5));
}

/* De cada color de estado salen cuatro: el fondo de la etiqueta, su
   borde, la letra y el relleno de la celda entera en la vista de semana.

   Y depende del tema. Sobre fondo oscuro el color se pone flojito por
   detras y la letra va del color, que es como se leia bien. Sobre fondo
   claro eso no vale: un rojo al 18% sobre blanco sale rosa, y un rojo y
   un salmon acaban iguales. Ahi la etiqueta va del color entero, a
   pelo, con la letra en blanco o en negro segun lo que se lea mejor. */
function derivarEstados() {
  var raiz  = document.documentElement;
  var fondo = cssVar('--bg', THEME_DEFAULTS.bg);
  var temaClaro = claridad(fondo) > .5;
  /* La columna de los totales lleva un velo del color de los titulos
     sobre el fondo de la pagina: en oscuro sale un dorado apagado, en
     claro un crema. Antes era un verde de noche escrito a fuego, y con
     el tema claro los numeros no se veian. */
  raiz.style.setProperty('--total-bg',
    conAlfa(cssVar('--gold', THEME_DEFAULTS.gold), temaClaro ? .22 : .14));
  ESTADOS.forEach(function(k){
    var col = cssVar('--'+k, THEME_DEFAULTS[k]);
    var bg, bd, lleno, txt;
    if (temaClaro) {
      bg = col; lleno = col; bd = oscurecer(col, .25);
      txt = claridad(col) > .6 ? '#141414' : '#ffffff';
    } else {
      bg = conAlfa(col, .18); lleno = conAlfa(col, .30); bd = conAlfa(col, .40);
      txt = col;
    }
    raiz.style.setProperty('--'+k+'-bg',    bg);
    raiz.style.setProperty('--'+k+'-bd',    bd);
    raiz.style.setProperty('--'+k+'-lleno', lleno);
    raiz.style.setProperty('--'+k+'-txt',   txt);
  });
}
/* Los temas rapidos. Cada uno se pone entero -fondos, letras, oficios,
   turnos y los colores de la semana- para que al cambiar de tema no se
   quede nada del anterior descolgado. El nombre y la nota son lo que se
   lee en los botones: dicen cuanto resalta cada uno. */
var PRESETS = {
  dark: {nombre:'Oscuro', nota:'el de siempre',
    bg:'#0f0e0b',surface:'#1a1814',surface2:'#232017',border:'#2e2b22',text:'#f0ece0',text2:'#b0aa98',gold:'#c9a84c',gold2:'#e8c96d','mes-bar':'#14120f','mes-txt':'#d8d2c2',enc:'#c9a84c',coc:'#e07b39',cam:'#5b9bd5',
    'shift-l':'#1a4a2e','shift-c':'#1a1814','shift-r':'#2a1a0a',
    'est-trabajo':'#5dca82','est-festivo':'#e87c6f','est-vacaciones':'#74b3e0','est-baja':'#c48ae0','est-ausencia':'#f0a070'},

  contraste: {nombre:'Contraste', nota:'el que mas resalta',
    bg:'#000000',surface:'#101010',surface2:'#1c1c1c',border:'#4a4a4a',text:'#ffffff',text2:'#d0d0d0',gold:'#ffd400',gold2:'#ffe866','mes-bar':'#000000','mes-txt':'#ffffff',enc:'#ffd400',coc:'#ff8a2b',cam:'#4fc3ff',
    'shift-l':'#0b6b34','shift-c':'#2b2b2b','shift-r':'#6b3a00',
    'est-trabajo':'#39ff88','est-festivo':'#ff6b5a','est-vacaciones':'#4fc3ff','est-baja':'#d98aff','est-ausencia':'#ffb15c'},

  neon: {nombre:'Neon', nota:'colores muy vivos',
    bg:'#0a0a12',surface:'#14142a',surface2:'#1d1d3a',border:'#3a3a6a',text:'#f2f2ff',text2:'#a9a9d8',gold:'#00e5ff',gold2:'#7bf5ff','mes-bar':'#07070f','mes-txt':'#dcdcff',enc:'#00e5ff',coc:'#ff4fd8',cam:'#9dff3c',
    'shift-l':'#0a5a4a','shift-c':'#2a2a4a','shift-r':'#4a1a5a',
    'est-trabajo':'#9dff3c','est-festivo':'#ff4fd8','est-vacaciones':'#00e5ff','est-baja':'#c77dff','est-ausencia':'#ffd24a'},

  pizarra: {nombre:'Pizarra', nota:'gris, sin dorados',
    bg:'#16181a',surface:'#202427',surface2:'#2a2f33',border:'#3c4348',text:'#eef2f4',text2:'#a8b2b8',gold:'#ff9f45',gold2:'#ffc07a','mes-bar':'#101315','mes-txt':'#dbe3e8',enc:'#ff9f45',coc:'#7ad1a0',cam:'#7fb4ff',
    'shift-l':'#1f4d38','shift-c':'#2a2f33','shift-r':'#4a331c',
    'est-trabajo':'#7ad1a0','est-festivo':'#f0968a','est-vacaciones':'#8fcdf0','est-baja':'#c39ae0','est-ausencia':'#f5b985'},

  navy: {nombre:'Marino', nota:'azul oscuro',
    bg:'#060e1a',surface:'#0d1828',surface2:'#142234',border:'#1e3050',text:'#cce0ff',text2:'#7a9ac0',gold:'#5b9bd5',gold2:'#8ac0f0','mes-bar':'#03070f','mes-txt':'#bcd6f5',enc:'#5b9bd5',coc:'#e07b39',cam:'#4caf50',
    'shift-l':'#0a2a4a','shift-c':'#0a1a2a','shift-r':'#1a0a3a',
    'est-trabajo':'#6ad39a','est-festivo':'#f09a8a','est-vacaciones':'#8fcdf0','est-baja':'#b79af0','est-ausencia':'#f0b070'},

  forest: {nombre:'Bosque', nota:'verde oscuro',
    bg:'#070f09',surface:'#0e1e12',surface2:'#162a1a',border:'#1e3a22',text:'#d0f0d8',text2:'#7aaa88',gold:'#4caf50',gold2:'#80d888','mes-bar':'#040804','mes-txt':'#c2e8cb',enc:'#4caf50',coc:'#cddc39',cam:'#26c6da',
    'shift-l':'#0a2a10','shift-c':'#0a1a0a','shift-r':'#1a2a0a',
    'est-trabajo':'#7fe08a','est-festivo':'#e8998a','est-vacaciones':'#86ccdd','est-baja':'#b69ae8','est-ausencia':'#e5c072'},

  vino: {nombre:'Vino', nota:'granate, calido',
    bg:'#140a0c',surface:'#201015',surface2:'#2b171d',border:'#43222b',text:'#f6e7ea',text2:'#c0a0a8',gold:'#e0a33c',gold2:'#f3c76f','mes-bar':'#0d0507','mes-txt':'#ecd9dd',enc:'#e0a33c',coc:'#e8705a',cam:'#c48ae0',
    'shift-l':'#1f4a33','shift-c':'#2b171d','shift-r':'#4a2416',
    'est-trabajo':'#7fd4a0','est-festivo':'#f5998f','est-vacaciones':'#8ccbe8','est-baja':'#cf9be8','est-ausencia':'#f2b97f'},

  light: {nombre:'Claro', nota:'fondo blanco',
    bg:'#f5f0e8',surface:'#ede8dc',surface2:'#e0d8c8',border:'#c8bfa8',text:'#2a2010',text2:'#6a5a3a',gold:'#8a6a1a',gold2:'#6a4a0a','mes-bar':'#ded6c4','mes-txt':'#2a2010',enc:'#7a5500',coc:'#a04010',cam:'#1a5a8a',
    'shift-l':'#c8e8d0','shift-c':'#e8e8d0','shift-r':'#e8d8b0',
    'est-trabajo':'#12703f','est-festivo':'#8a2418','est-vacaciones':'#134a70','est-baja':'#5e2a8a','est-ausencia':'#8a4a10'},

  papel: {nombre:'Papel', nota:'blanco, como la hoja',
    bg:'#ffffff',surface:'#f2f2f2',surface2:'#e7e7e7',border:'#b9b9b9',text:'#111111',text2:'#555555',gold:'#0a58ca',gold2:'#003a99','mes-bar':'#dcdcdc','mes-txt':'#111111',enc:'#0a58ca',coc:'#b3450f',cam:'#0f7a4a',
    'shift-l':'#bfe8cd','shift-c':'#bdbdbd','shift-r':'#ffdfae',
    'est-trabajo':'#0f7a4a','est-festivo':'#8c1d0f','est-vacaciones':'#0a3d6b','est-baja':'#5b2a8c','est-ausencia':'#8c4a0f'}
};

function getThemeVals() {
  var vals = {};
  THEME_KEYS.forEach(function(k){ var el=document.getElementById('c-'+k); if(el)vals[k]=el.value; });
  return vals;
}
function applyTheme() {
  var root = document.documentElement;
  THEME_KEYS.forEach(function(k){
    var el = document.getElementById('c-'+k); if (!el) return;
    var val = el.value;
    root.style.setProperty('--'+k, val);
    var hx = document.getElementById('h-'+k); if (hx) hx.textContent = val.toUpperCase();
  });
  derivarEstados();
  /* Se repinta todo, no solo la semana: los colores de los estados se
     escriben dentro de las celdas, asi que si no se vuelve a pintar el
     cambio no se ve y parece que la app no hace caso. */
  renderTable(); renderCov(); renderAusencias(); renderVacaciones();
}
function syncInputs() {
  THEME_KEYS.forEach(function(k){
    var el = document.getElementById('c-'+k); if (!el) return;
    var v = document.documentElement.style.getPropertyValue('--'+k).trim() || THEME_DEFAULTS[k] || '#000000';
    if (v.startsWith('#')&&v.length===7) el.value=v; else el.value=THEME_DEFAULTS[k]||'#000000';
    var hx = document.getElementById('h-'+k); if (hx) hx.textContent = el.value.toUpperCase();
  });
}
function loadPreset(name) {
  var p = PRESETS[name]; if (!p) return;
  var root = document.documentElement;
  THEME_KEYS.forEach(function(k){ if (p[k]) root.style.setProperty('--'+k, p[k]); });
  derivarEstados();
  syncInputs(); renderTable(); renderCov(); renderAusencias(); renderVacaciones();
  pintarPresets(name);
  toast('Tema ' + p.nombre + ' - pulsa Guardar si te quedas con el');
}

/* Los botones de los temas, con una muestra de sus colores: asi se ve
   cual resalta mas antes de probarlo. */
function pintarPresets(elegido) {
  var caja = document.getElementById('preset-list'); if (!caja) return;
  caja.innerHTML = Object.keys(PRESETS).map(function(k){
    var p = PRESETS[k];
    var puntos = ['gold','enc','coc','cam','shift-l'].map(function(c){
      return '<span style="width:9px;height:9px;border-radius:50%;background:' + p[c] +
             ';display:inline-block;border:1px solid rgba(128,128,128,.45)"></span>';
    }).join('');
    return '<button onclick="loadPreset(\'' + k + '\')" class="preset-btn" title="' + p.nota + '" ' +
      'style="background:' + p.bg + ';color:' + p.gold + ';border-color:' + p.gold +
      (k === elegido ? ';box-shadow:0 0 0 2px ' + p.gold2 : '') + '">' +
      '<span style="display:block">' + p.nombre + '</span>' +
      '<span style="display:flex;gap:3px;justify-content:center;margin-top:3px">' + puntos + '</span>' +
      '<span style="display:block;font-size:.6rem;font-weight:500;opacity:.8;margin-top:2px">' + p.nota + '</span>' +
      '</button>';
  }).join('');
}
function saveTheme() {
  try { localStorage.setItem('rtheme', JSON.stringify(getThemeVals())); } catch(e){}
  toast('Tema guardado');
}
function loadTheme() {
  try {
    var d = localStorage.getItem('rtheme');
    if (d) {
      var vals = JSON.parse(d);
      /* Los que entran a mediodía (11 a 14), en gris que se vea: el gris
         de antes era el mismo que el fondo y no se distinguía. */
      if (vals['shift-c'] === '#e7e7e7') { vals['shift-c'] = '#bdbdbd'; try { localStorage.setItem('rtheme', JSON.stringify(vals)); } catch(e){} }
      var root = document.documentElement;
      Object.keys(vals).forEach(function(k){ root.style.setProperty('--'+k, vals[k]); });
    }
  } catch(e){}
  derivarEstados();
}
function resetTheme() {
  var root = document.documentElement;
  Object.keys(THEME_DEFAULTS).forEach(function(k){ root.style.setProperty('--'+k, THEME_DEFAULTS[k]); });
  derivarEstados();
  syncInputs(); renderAll(); try{localStorage.removeItem('rtheme');}catch(e){} toast('Colores restablecidos');
}
/* Los colores de todos los dias salen arriba; el resto se abre solo si
   se pide, que veintidos casillas de golpe no las quiere nadie. */
function verMasColores() {
  var caja = document.getElementById('mas-colores');
  var btn  = document.getElementById('mas-colores-btn');
  if (!caja) return;
  var abierta = caja.style.display !== 'none';
  caja.style.display = abierta ? 'none' : 'block';
  if (btn) btn.textContent = abierta ? '+ Los demas colores' : '- Esconder los demas';
  if (!abierta) syncInputs();
}
function openTheme()  { syncInputs(); pintarPresets(); var el=document.getElementById('themeov'); if(el)el.classList.add('show'); }
function closeTheme() { var el=document.getElementById('themeov'); if(el)el.classList.remove('show'); }

// ================================================================
// INIT
// ================================================================
function iniciarHorario(){
  load(); loadTheme(); aplicarAncho(); aplicarAlto();
  // Las vacaciones que quedaran en el cajon viejo pasan al horario.
  var pasadas = migrarVacacionesViejas();
  // Se abre por el mes del calendario en que estamos (en diciembre,
  // diciembre), aunque los primeros dias aun sean del horario del mes
  // anterior: ese mes queda a un toque en la barra de los meses.
  var hoyA = new Date(), ahora = {y: hoyA.getFullYear(), m: hoyA.getMonth()};
  curM = ahora.m;
  var yr = document.getElementById('yr');
  if (yr && [].some.call(yr.options, function(o){ return +o.value === ahora.y; })) {
    yr.value = ahora.y;
  }
  curS = temporadaMes(curY, curM);
  var bv=document.getElementById('bv'), bi=document.getElementById('bi');
  if(bv) bv.classList.toggle('on', curS==='verano');
  if(bi) bi.classList.toggle('on', curS==='invierno');
  renderAll();
  irASemanaActual();
  if (pasadas) toast(pasadas + ' dias de vacaciones pasados al horario');
  if (staff().length === 0) openAddModal();
}
/* Al abrir, los cuadros del mes se colocan en la semana de hoy (su
   lunes pegado a la columna de los nombres), en vez de empezar por el
   primer día del mes. Para ver lo de antes, basta con ir hacia atrás. */
function irASemanaActual(){
  if (weekMode) return;
  var hoy = new Date(), mh = mesDeFecha(hoy);
  if (mh.y !== curY || mh.m !== curM) return;
  var lunes = getMondayOf(new Date(hoy));
  var sel = 'th[data-coly="' + lunes.getFullYear() + '"][data-colm="' + lunes.getMonth() + '"][data-cold="' + lunes.getDate() + '"]';
  var hacer = function(){
    document.querySelectorAll(sel).forEach(function(th){
      var caja = th.closest('.schedule-area') || th.parentNode;
      while (caja && caja !== document.body && !(caja.scrollWidth > caja.clientWidth + 2)) caja = caja.parentNode;
      if (!caja || caja === document.body) return;
      var fila = th.parentNode, primera = fila && fila.firstElementChild;
      var ancho = primera && primera !== th ? primera.offsetWidth : 0;
      caja.scrollLeft = Math.max(0, th.offsetLeft - ancho);
    });
  };
  window._irSemana = Date.now();
  hacer(); setTimeout(hacer, 120);   /* otra vez cuando ya ha pintado todo */
}
window.addEventListener('resize', function(){ pegarCabeceras(); });
iniciarHorario();

// ================================================================
// HACER HORARIO
// ================================================================
// Rellena el mes que se esta mirando con turnos rotativos por semanas:
// encargados y cocina alternan mañana / noche, los camareros pasan por
// mañana, mediodia y noche, y quien tiene turno fijo lo hace siempre.
// Cada dia se cuadra para que abran los que tocan, haya los que hacen
// falta a las 9 y en las comidas, cierren los que tocan y nadie vuelva
// a entrar sin las horas de descanso. Solo toca los dias vacios: lo que
// ya esta puesto se respeta y cuenta. Lo que sale es un horario normal,
// que se cambia como cualquier otro, y se puede deshacer de golpe.
// Las reglas se guardan y se editan en la misma ventana.
var PLAN_TIPOS = {man:'Mañana', med:'Mediodía', noc:'Noche'};
var PLAN_TCORTO = {O:'Abre', M:'Mañana', L:'Mediodía', C:'Cierre', K:'Cierre'};
var PLAN_GRUPOS = {enc:'Encargado', coc:'Cocina', enccoc:'Enc. + cocina', cam:'Camarero', fijo:'Fijo', no:'No entra'};
var PLAN_T = ['O','M','L','C','K'];
var PLAN_TNOM = {O:'Apertura', M:'Mañana', L:'Mediodía', C:'Cierre encargado', K:'Cierre'};
var planDeshacer = null;
var planDesdeIdx = null;   /* desde qué semana se rellena (de este mes o de los siguientes) */
var planHastaMes = null;   /* hasta fin de qué mes (0 = el que se ve, 1 = el siguiente...) */
var PLAN_ADELANTE = 12;    /* cuántos meses por delante se pueden ir haciendo */
/* Las semanas de este mes y de los siguientes, cada una con su mes */
function planSemanasLargo(){
  var out = [];
  for (var k = 0; k <= PLAN_ADELANTE; k++) {
    var f = new Date(curY, curM + k, 1);
    planSemanasDe(f.getFullYear(), f.getMonth()).forEach(function(w){ w.k = k; w.y = f.getFullYear(); w.mes = f.getMonth(); out.push(w); });
  }
  return out;
}
function planHasta(){
  var sem = planSemanasLargo(), k0 = sem[planDesde()].k;
  if (planHastaMes === null || planHastaMes < k0) planHastaMes = k0;
  return planHastaMes;
}
/* La jornada de cada día va con la temporada de su mes; la del mes que
   se ve, la que esté puesta arriba. */
function planEstacion(k, mes){ return k === 0 ? curS : autoS(mes); }
/* La temporada de cada día va por el mes del horario al que pertenece:
   del 30/11 al 6/12 todo es del horario de noviembre, o sea de verano.
   En el mes que se está viendo manda lo que esté puesto arriba. */
function planEstDia(d){ var xf = temporadaPorFecha(new Date(d.y, d.m, d.d)); if (xf) return xf; var mh = mesDeFecha(new Date(d.y, d.m, d.d)); return (mh.y === curY && mh.m === curM) ? curS : temporadaMes(mh.y, mh.m); }
/* Por defecto, la primera semana que tiene algún día sin poner. */
function planDesde(){
  var sem = planSemanasLargo();
  if (planDesdeIdx !== null && planDesdeIdx < sem.length) return planDesdeIdx;
  var p = cargarPlan();
  for (var i = 0; i < sem.length; i++) {
    var hueco = sem[i].dias.some(function(dia){
      return visibleStaff().some(function(st){
        var g = p.gente[st.id]; if (g && g.grupo === 'no') return false;
        return !gcAt(st.id, dia);
      });
    });
    if (hueco) return (planDesdeIdx = i);
  }
  return (planDesdeIdx = 0);
}
function planDiasDesde(){
  var sem = planSemanasLargo(), i = planDesde(), hasta = planHasta(), out = [];
  sem.slice(i).forEach(function(w){
    if (w.k > hasta) return;
    w.dias.forEach(function(d){ d.est = planEstDia(d); });
    out = out.concat(w.dias);
  });
  return out;
}
function planCambiarDesde(v){
  guardarPlan(leerPlanDeLaVentana());
  planDesdeIdx = parseInt(v, 10) || 0;
  pintarPlan();
}
function planCambiarBase(){
  guardarPlan(leerPlanDeLaVentana());
  pintarPlan();
}
function planCambiarHasta(v){
  guardarPlan(leerPlanDeLaVentana());
  planHastaMes = parseInt(v, 10) || 0;
  pintarPlan();
}

function planDefecto(){
  return {
    turnos:{O:['07:00','16:00'], M:['09:00','17:00'], L:['12:00','20:00'], C:['16:00','01:00'], K:['17:00','01:00']},
    abren:2, alas9:3, comidas:4, cierran:2, descanso:8,
    base:null, gente:{}
  };
}
/* Cuánta gente hace falta a cada hora, de 7 de la mañana a 2 de la noche.
   Las 0, 1 y 2 son de la madrugada del día siguiente. Si no se ha puesto
   nada, sale de las reglas de antes: abren 2, a las 9 son 3, en las
   comidas 4 y cierran 2. */
var PLAN_HORAS = [7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,0,1,2,3];
function necesitaDefecto(p){
  var n = {};
  PLAN_HORAS.forEach(function(h){
    n[h] = h < 9 && h >= 7 ? +p.abren : h < 13 && h >= 9 ? +p.alas9 : h < 15 && h >= 13 ? +p.comidas : h === 15 ? +p.alas9 :
           h < 20 && h >= 16 ? Math.max(+p.cierran, 3) : (h >= 20 || h === 0) ? +p.cierran : 0;
  });
  return n;
}
function planNecesita(p){
  if (!p.necesita) p.necesita = necesitaDefecto(p);
  PLAN_HORAS.forEach(function(h){ if (p.necesita[h] == null) p.necesita[h] = 0; });
  return p.necesita;
}
/* Cuántos ENTRAN a cada hora. Cada uno, al entrar, hace su jornada
   (la de Personal: encargados y demás, verano o invierno), así que lo
   que hay trabajando a cada hora sale solo. Por defecto, lo de los
   turnos de antes: 2 a las 7 y uno a las 9, 12, 16 y 17. */
var ENT_HORAS = [7,8,9,10,11,12,13,14,15,16,17,18,19,20,21,22,23,0,1,2,3];   /* 0 a 3: de madrugada */
function entradasDefecto(p){
  var e = {};
  PLAN_T.forEach(function(t){
    var h = parseInt(p.turnos[t][0], 10);
    e[h] = (e[h] || 0) + (t === 'O' ? (+p.abren || 2) : 1);
  });
  return e;
}
function planEntradas(p){
  if (!p.entradas) p.entradas = entradasDefecto(p);
  return p.entradas;
}
/* Encargados aparte: cuántos encargados entran a cada hora. Mientras
   no se haya guardado nunca, se saca de lo que hay: uno abre a las 7 y
   otro entra a la hora justa para cerrar con sus horas (verano a la 1). */
function entEncDefecto(p){
  var e = {}, h0 = horasDeEntradaTodas(p.entradas || entradasDefecto(p))[0];
  e[h0 == null ? 7 : h0] = 1;
  var c = 25 - SCFG.verano.eH; e[c] = (e[c] || 0) + 1;
  return e;
}
function planEntEnc(p){
  if (p.split && p.entEnc) return p.entEnc;
  return entEncDefecto(p);
}
/* Lo de los demás: si aún no se ha separado, el total menos los encargados */
function planEntOtros(p){
  var t = planEntradas(p);
  if (p.split) return t;
  var e = planEntEnc(p), o = {};
  Object.keys(t).forEach(function(h){ o[h] = Math.max(0, (+t[h] || 0) - (+e[h] || 0)); });
  return o;
}
function horasDeEntradaTodas(ent){
  return ENT_HORAS.filter(function(h){ return (+ent[h] || 0) > 0; });
}
/* Las horas a las que entra alguien, por orden */
function horasDeEntrada(p){
  if (p.split) {
    var a = p.entEnc || {}, b = p.entradas || {};
    return ENT_HORAS.filter(function(h){ return (+a[h] || 0) + (+b[h] || 0) > 0; });
  }
  var e = planEntradas(p);
  return ENT_HORAS.filter(function(h){ return (+e[h] || 0) > 0; });
}
function dosD(n){ return (n < 10 ? '0' : '') + n; }
/* El turno de una persona si entra a la hora h: sus horas seguidas. Si
   es de los fijos y en Personal tiene su horario, ese. */
/* Las horas que le tocan a uno en esa temporada: verano 8 h y los
   encargados 9; invierno 9 h y los encargados 10. */
function horasDe(s, est){
  var e = (est && SCFG[est]) ? SCFG[est] : SCFG[curS];
  return s.role === 'enc' ? e.eH : e.rH;
}
function turnoDe(s, g, h, est){
  if (g && g.grupo === 'fijo' && s.fijo && s.fijo.cierra) {
    var fc = fijoDelDia(s, est), ac = aMin(fc.ini), bc = aMin(fc.fin); if (bc <= ac) bc += 1440;
    return {h: Math.floor(ac / 60), a:ac, b:bc, ini:fc.ini, fin:fc.fin};
  }
  if (g && g.grupo === 'fijo' && s.fijo && s.fijo.ini && s.fijo.fin) {
    var a = aMin(s.fijo.ini), b = aMin(s.fijo.fin); if (b <= a) b += 1440;
    /* El horario fijo dice a qué hora entra. Si lo que hace es una
       jornada entera, la de la temporada manda: Tamara entra a las 7 y
       sale a las 3 en verano y a las 4 en invierno, no siempre a las 3.
       Media jornada o un horario corto a propósito se respeta tal cual. */
    var Hf = (b - a) / 60, esJornada = Hf === SCFG.verano.rH || Hf === SCFG.verano.eH ||
                                        Hf === SCFG.invierno.rH || Hf === SCFG.invierno.eH;
    if (esJornada && !s.fijo.exacto && !(g && +g.jornada > 0)) {
      var Ht = horasDe(s, est);
      if (Ht !== Hf) { b = a + Ht * 60; return {h: Math.floor(a / 60), a:a, b:b, ini:s.fijo.ini, fin:dosD(Math.floor(b / 60) % 24) + ':' + dosD(b % 60)}; }
    }
    return {h: Math.floor(a / 60), a:a, b:b, ini:s.fijo.ini, fin:s.fijo.fin};
  }
  var H = horasDe(s, est);
  if (g && +g.jornada > 0) H = +g.jornada;   /* su jornada, si se la han puesto */
  var a0 = minHora(h);
  return {h:h, a:a0, b:a0 + H*60, ini:dosD(h) + ':00', fin:dosD((h + H) % 24) + ':00'};
}
/* Cuántos habrá trabajando a cada hora con esas entradas, contando la
   jornada de horas que se diga para cada uno. */
function trabajandoDe(ent, horas){
  var r = {};
  PLAN_HORAS.forEach(function(h){
    var n = 0;
    ENT_HORAS.forEach(function(e){ var k = +ent[e] || 0; if (k && cubreHora(minHora(e), minHora(e) + horas*60, h)) n += k; });
    r[h] = n;
  });
  return r;
}
/* Minuto en que empieza una hora del cuadro (las de madrugada, +24 h) */
function minHora(h){ return (h < 7 ? h + 24 : h) * 60; }
/* ¿Cubre ese tramo la hora? Cuenta si está al menos media hora dentro. */
function cubreHora(a, b, h){ var m0 = minHora(h); return Math.min(b, m0 + 60) - Math.max(a, m0) >= 30; }
function cargarPlan(){
  var p = null;
  try { p = JSON.parse(localStorage.getItem('rplan') || 'null'); } catch(e){}
  var d = planDefecto();
  if (!p || typeof p !== 'object') p = d;
  ['turnos','abren','alas9','comidas','cierran','descanso'].forEach(function(k){ if (p[k] === undefined) p[k] = d[k]; });
  PLAN_T.forEach(function(t){ if (!p.turnos[t]) p.turnos[t] = d.turnos[t]; });
  p.gente = p.gente || {};
  return p;
}
function guardarPlan(p){ try { localStorage.setItem('rplan', JSON.stringify(p)); } catch(e){} }

function aMin(h){ if (!h) return null; var a = h.split(':'); return parseInt(a[0],10)*60 + parseInt(a[1],10); }
function lunesDe(f){ var d = new Date(f.getFullYear(), f.getMonth(), f.getDate()); var w = (d.getDay()+6)%7; d.setDate(d.getDate()-w); return d; }
function isoDe(d){ return d.getFullYear()+'-'+(d.getMonth()<9?'0':'')+(d.getMonth()+1)+'-'+(d.getDate()<10?'0':'')+d.getDate(); }
function deIso(s){ var a = s.split('-'); return new Date(+a[0], +a[1]-1, +a[2]); }
function semanasEntre(a, b){ return Math.round((lunesDe(b) - lunesDe(a)) / 604800000); }

/* Lo que se puede sacar de lo que ya hay apuntado: el dia que suele
   librar cada uno y si siempre entra a la misma hora. */
function planAprender(sid){
  var fest = [0,0,0,0,0,0,0], ent = {}, n = 0;
  Object.keys(sched).forEach(function(y){
    Object.keys(sched[y]||{}).forEach(function(m){
      var dd = (sched[y][m]||{})[sid] || {};
      Object.keys(dd).forEach(function(d){
        var c = dd[d]; if (!c) return;
        var f = new Date(+y, +m, +d);
        if (c.estado === 'festivo') fest[f.getDay()]++;
        if (c.estado === 'trabajo' && c.inicio) { ent[c.inicio] = (ent[c.inicio]||0)+1; n++; }
      });
    });
  });
  var mejor = -1, max = 0;
  fest.forEach(function(v, i){ if (v > max) { max = v; mejor = i; } });
  var fijo = null;
  Object.keys(ent).forEach(function(h){ if (n >= 10 && ent[h] / n >= 0.9) fijo = h; });
  return {fest: max >= 2 ? mejor : -1, entra: fijo};
}

/* Las reglas de cada persona, con lo que falte puesto por defecto. */
function planPersonas(p){
  var lista = visibleStaff(), cuenta = {enc:0, cam:0};
  petPlanRef = p;
  /* Lo que hizo cada uno la semana de antes de empezar: si entraba
     temprano, a mediodía o por la tarde. */
  var d0 = planDiasDesde()[0], ini0 = new Date(d0.y, d0.m, d0.d);
  function previo(sid){
    var n = {man:0, med:0, noc:0};
    for (var i = 1; i <= 7; i++) {
      var f = new Date(ini0.getFullYear(), ini0.getMonth(), ini0.getDate() - i);
      var c = gcAt(sid, {y:f.getFullYear(), m:f.getMonth(), d:f.getDate()});
      if (!c || c.estado !== 'trabajo' || !c.inicio) continue;
      var a = aMin(c.inicio);
      n[a < 11*60 ? 'man' : a < 15*60 ? 'med' : 'noc']++;
    }
    var mejor = null, max = 0;
    Object.keys(n).forEach(function(k){ if (n[k] > max) { max = n[k]; mejor = k; } });
    return mejor;
  }
  function siguiente(t){ return {man:'med', med:'noc', noc:'man'}[t]; }
  lista.forEach(function(s){
    var g = p.gente[s.id];
    if (g) return;
    var ap = planAprender(s.id);
    g = {grupo: s.role === 'enc' ? 'enc' : s.role === 'coc' ? 'coc' : 'cam', fest: ap.fest, ini:'man', fijoT:'O'};
    if (/^valeriano/i.test(s.name)) g.grupo = 'enccoc';
    if (/^(melo|martin)/i.test(s.name)) g.cubreCoc = true;
    if (/^tamara/i.test(s.name)) g.abre = true;

    if (ap.entra && ap.entra === p.turnos.O[0] && g.grupo === 'cam') g.grupo = 'fijo';
    p.gente[s.id] = g;
  });
  /* Quien tiene en Personal un horario que no se toca (los nuevos de
     noche, 17:00 a 01:00) entra siempre a esa hora. */
  lista.forEach(function(s){
    var g = p.gente[s.id];
    if (g && g.grupo !== 'no' && s.fijo && s.fijo.exacto && s.fijo.ini && s.fijo.fin) {
      g.grupo = 'fijo'; g.fijoH = parseInt(s.fijo.ini, 10);
      if (parseInt(s.fijo.ini, 10) >= 12) g.abre = false;   /* el de noche no abre */
    }
  });
  /* El día que libra cada uno manda el de Personal, si lo tiene puesto */
  lista.forEach(function(s){
    var g = p.gente[s.id];
    if (g && s.fijo && s.fijo.libra !== '' && s.fijo.libra != null) g.fest = +s.fijo.libra;
  });
  /* Quien todavía no tiene día de fiesta (los nuevos, que no tienen
     historia de donde aprenderlo) no se queda sin librar: se le da el día
     de entre semana en que libra menos gente, para no dejar el
     restaurante corto. Sábado y domingo no, que es cuando más se trabaja.
     Si alguien está puesto a propósito sin fiesta («—», -1), se respeta. */
  lista.forEach(function(s){
    var g = p.gente[s.id];
    if (!g || g.grupo === 'no' || g.sinFiesta) return;
    if (g.fest != null && g.fest >= 0) return;
    /* Solo a quien no tiene de dónde aprenderlo: los que aún no han
       trabajado nada (los nuevos). A los demás no se les toca. */
    if (planAprender(s.id).entra) return;
    var n = {1:0, 2:0, 3:0, 4:0, 5:0};
    Object.keys(p.gente).forEach(function(id){
      var o = p.gente[id]; if (o && o !== g && o.grupo !== 'no' && n[o.fest] != null) n[o.fest]++;
    });
    var mejor = 1;
    [1,2,3,4,5].forEach(function(d){ if (n[d] < n[mejor]) mejor = d; });
    g.fest = mejor;
  });
  /* Lo que dijo Lito de la cocina y de quién abre (una sola vez: luego
     se cambia en la ventana).
       · A las 7 entra siempre Tamara, con un encargado.
       · Cocina: Valeriano y José Antonio, uno de mañana y otro de tarde.
       · Si falta uno de los dos, la cubren Martín o Melo. */
  if ((p._reglas27 || 0) < 1) {
    lista.forEach(function(s){
      var g = p.gente[s.id]; if (!g) return;
      if (/^tamara/i.test(s.name)) g.abre = true;
      if (/^valeriano/i.test(s.name) && g.grupo !== 'enccoc') g.grupo = 'enccoc';
      if (/^j(os[eé])?\.?\s*ant/i.test(s.name)) { g.grupo = 'coc'; g.cubreCoc = false; }
      if (/^(melo|martin)/i.test(s.name) && g.grupo !== 'coc' && g.grupo !== 'enccoc') g.cubreCoc = true;
    });
    p._reglas27 = 1;
  }
  /* Festivos que dijo Lito (una sola vez: luego se cambian en la ventana) */
  if ((p._fest || 0) < 1) {
    var FEST_DICHOS = [[/^luis/i, 1], [/^martin/i, 2], [/^cris/i, 3]];
    lista.forEach(function(s){
      FEST_DICHOS.forEach(function(f){ if (f[0].test(s.name) && p.gente[s.id]) p.gente[s.id].fest = f[1]; });
    });
    p._fest = 1;
  }
  /* Lo que dijo Lito: Martín no cierra nunca, salvo para cubrir la
     fiesta de Valeriano o de Luis (una sola vez: luego se cambia en
     «Más» → Peticiones). */
  if ((p._martinCierra || 0) < 1) {
    var idDe = function(re){ var x = lista.filter(function(s){ return re.test(s.name); })[0]; return x ? x.id : null; };
    var mId = idDe(/^mart[ií]n/i), salvo = [idDe(/^valeriano/i), idDe(/^luis/i)].filter(Boolean);
    if (mId && p.gente[mId]) {
      var gm = p.gente[mId];
      gm.pet = (gm.pet || []).filter(function(x){ return !(x.t === 'noCierra' && (x.cu || 'siempre') === 'siempre'); });
      gm.pet.push({t:'noCierra', cu:'siempre', salvo:salvo, nota:'solo cierra en la fiesta de Valeriano o Luis'});
      p._martinCierra = 1;
    }
  }
  // Arranque escalonado: que no empiecen todos en el mismo turno
  var encs = lista.filter(function(s){ var g = p.gente[s.id]; return !g._puesto && (g.grupo === 'enc' || g.grupo === 'enccoc'); });
  /* El que es encargado y cocina, de noche; los demás encargados
     alternando, empezando por la mañana, para que haya uno de cada. */
  var libresT = ['man','med','noc'];
  encs.forEach(function(s){ if (p.gente[s.id].grupo === 'enccoc') { p.gente[s.id].ini = 'noc'; libresT.splice(2, 1); } });
  encs.forEach(function(s){
    var g = p.gente[s.id];
    if (g.grupo !== 'enccoc') g.ini = libresT.length ? libresT.shift() : 'man';
    g._puesto = 1;
  });
  var vc = lista.filter(function(s){ var g = p.gente[s.id]; return g.grupo === 'enccoc'; })[0];
  lista.forEach(function(s){
    var g = p.gente[s.id];
    if (g._puesto) return;
    if (g.grupo === 'coc') g.ini = (vc && p.gente[vc.id].ini === 'noc') ? 'man' : 'noc';
    if (g.grupo === 'cam') { g.ini = ['man','med','noc'][cuenta.cam % 3]; cuenta.cam++; }
    g._puesto = 1;
  });
  /* La primera vez: que siga la rotación desde lo que hizo cada uno la
     semana anterior (si se sabe). */
  lista.forEach(function(s){
    var g = p.gente[s.id];
    if (g._previo || g.grupo === 'fijo' || g.grupo === 'no' || g.grupo === 'coc') { g._previo = 1; return; }
    var t = previo(s.id);
    if (t) g.ini = siguiente(t);
    g._previo = 1;
  });
  return lista;
}

/* El turno de la semana de una persona, rotando desde la semana base. */
function planTipo(g, semanas){
  if (g.grupo === 'cam' || g.grupo === 'enc' || g.grupo === 'enccoc') {
    var orden = ['man','med','noc'], i = orden.indexOf(g.ini); if (i < 0) i = 0;
    return orden[(((i + semanas) % 3) + 3) % 3];
  }
  if (g.grupo === 'coc') {
    var par = (((semanas % 2) + 2) % 2) === 1;
    return par ? (g.ini === 'noc' ? 'man' : 'noc') : (g.ini === 'noc' ? 'noc' : 'man');
  }
  return null;
}
/* Por orden de preferencia, qué turno hace cada uno según su semana. */
/* Las horas de entrada, por orden de preferencia, según la semana de
   cada uno: mañana (antes de las 11), mediodía (11 a 15) o noche (de las
   15). El cocinero de mañana, mejor a las 9; el encargado de noche, el
   primero que entra (es el que cierra con sus horas). */
function fijoHora(g, p){
  if (g.fijoH != null && g.fijoH !== '') return +g.fijoH;
  var t = (p.turnos[g.fijoT || 'O'] || p.turnos.O)[0];
  return parseInt(t, 10);
}
function planPrefs(g, tipo, E, p){
  if (g.grupo === 'fijo') return [fijoHora(g, p)];
  var cocina = g.grupo === 'coc' || g.grupo === 'enccoc', enc = g.grupo === 'enc' || g.grupo === 'enccoc';
  var cat = function(h){ return h < 7 ? 'noc' : h < 11 ? 'man' : h < 15 ? 'med' : 'noc'; };
  var de = function(c){
    var l = E.filter(function(h){ return cat(h) === c && h >= 7; });
    if (c === 'man' && cocina) l.reverse();
    if (c === 'noc' && !enc && l.length > 1) l = l.slice(1).concat(l[0]);   /* el primero de la noche es para el encargado */
    if (c === 'noc') l = l.concat(E.filter(function(h){ return h < 7; }));   /* los de madrugada, al final */
    return l;
  };
  var orden = tipo === 'man' ? ['man','med','noc'] : tipo === 'med' ? ['med','man','noc'] : ['noc','med','man'];
  var r = [];
  orden.forEach(function(c){ r = r.concat(de(c)); });
  return r;
}

/* Las horas de cada uno: las de su grupo primero y, si no le cuadran,
   las de los demás detrás. */
function planPrefsGrupo(g, tipo, E, E_E, E_O, p){
  if (E_E === E && E_O === E) return planPrefs(g, tipo, E, p);
  var enc = g.grupo === 'enc' || g.grupo === 'enccoc';
  var suyas = enc ? E_E : E_O, resto = E.filter(function(h){ return suyas.indexOf(h) < 0; });
  if (g.grupo === 'fijo' || !suyas.length) return planPrefs(g, tipo, E, p);
  return planPrefs(g, tipo, suyas, p);
}

/* Rellena el mes que se esta viendo. */
var planModo = 'mes';   /* 'mes': desde la semana elegida hasta fin de mes · 'semana': solo esa semana */
function planPonerModo(m){ guardarPlan(leerPlanDeLaVentana()); planModo = m; pintarPlan(); }
function planRellenar(){
  var p = leerPlanDeLaVentana();
  guardarPlan(p);
  var dias;
  if (planModo === 'semana') {
    var w1 = planSemanasLargo()[planDesde()];
    dias = w1.dias; dias.forEach(function(d){ d.est = planEstDia(d); });
  } else dias = planDiasDesde();
  var lista = planPersonas(p);
  if (!p.base) p.base = isoDe(lunesDe(new Date(dias[0].y, dias[0].m, dias[0].d)));
  var base = deIso(p.base);
  var ENT = planEntradas(p), E = horasDeEntrada(p);
  var SPLIT = !!p.split, ENT_E = SPLIT ? (p.entEnc || {}) : null, ENT_O = SPLIT ? p.entradas : null;
  var E_E = SPLIT ? horasDeEntradaTodas(ENT_E) : E, E_O = SPLIT ? horasDeEntradaTodas(ENT_O) : E;
  if (!E.length) { toast('Pon a qué hora entra la gente'); return; }
  var DESC = (+p.descanso || 0) * 60;
  var DESC_E = (+p.descEnc > 0 && +p.descEnc < +p.descanso) ? +p.descEnc * 60 : 0, excUsada = {};
  planDeshacer = JSON.stringify(sched);
  var avisos = [], puestos = 0, coberturas = [], cubreSem = {};
  /* Reglas de equipo */
  var cierresCnt = {}, NOC = p.noCoinciden || [], JUN = p.juntos || [];
  var MAXSEG = +p.maxSeguidos || 0;
  function trabajaEn(sid, d){ var c = gcAt(sid, d); return !!(c && c.estado === 'trabajo' && c.inicio); }
  function rachaAntes(sid, d){
    var n = 0;
    for (var i = 0; i < 21; i++) {
      var f = new Date(d.y, d.m, d.d - 1); d = {y:f.getFullYear(), m:f.getMonth(), d:f.getDate()};
      if (!trabajaEn(sid, d)) break; n++;
    }
    return n;
  }
  function horasSemanaAntes(sid, fecha){
    var h = 0;
    for (var f = lunesDe(fecha); f < fecha; f.setDate(f.getDate() + 1)) {
      var c = gcAt(sid, {y:f.getFullYear(), m:f.getMonth(), d:f.getDate()});
      if (c && c.estado === 'trabajo') h += horasDeCelda(c);
    }
    return h;
  }
  function catDe(min){ return min < 11*60 ? 'man' : min < 15*60 ? 'med' : 'noc'; }
  function nombreDe(sid){ var x = personaDe(sid); return x ? x.name : '?'; }

  function finDe(c){
    if (!c || c.estado !== 'trabajo' || !c.inicio || !c.fin) return null;
    var a = aMin(c.inicio), b = aMin(c.fin); if (b <= a) b += 1440;
    if (c.inicio2 && c.fin2) { var a2 = aMin(c.inicio2), b2 = aMin(c.fin2); if (b2 <= a2) b2 += 1440; b = Math.max(b, b2); }
    return b;
  }
  function poner(sid, dia, data){
    if (!sched[dia.y]) sched[dia.y] = {};
    if (!sched[dia.y][dia.m]) sched[dia.y][dia.m] = {};
    if (!sched[dia.y][dia.m][sid]) sched[dia.y][dia.m][sid] = {};
    sched[dia.y][dia.m][sid][dia.d] = data;
  }
  function diaAntes(dia){ var f = new Date(dia.y, dia.m, dia.d - 1); return {y:f.getFullYear(), m:f.getMonth(), d:f.getDate()}; }
  function diaDespues(dia){ var f = new Date(dia.y, dia.m, dia.d + 1); return {y:f.getFullYear(), m:f.getMonth(), d:f.getDate()}; }

  /* El turno de cada uno esa semana. Si falta algún encargado toda la
     semana (vacaciones), los que quedan se reparten primero abrir y
     cerrar, y el mediodía solo si hay tres. */
  var tiposSem = {};
  var semIni = semanasEntre(base, new Date(dias[0].y, dias[0].m, dias[0].d));
  /* Lo que hizo de verdad cada uno una semana ya puesta. */
  function tiposReales(lunes){
    var r = {};
    lista.forEach(function(s){
      var n = {man:0, med:0, noc:0}, max = 0;
      for (var i = 0; i < 7; i++) {
        var f = new Date(lunes.getFullYear(), lunes.getMonth(), lunes.getDate() + i);
        var c = gcAt(s.id, {y:f.getFullYear(), m:f.getMonth(), d:f.getDate()});
        if (!c || c.estado !== 'trabajo' || !c.inicio) continue;
        var a = aMin(c.inicio), fin = aMin(c.fin); if (fin <= a) fin += 1440;
        n[fin >= 25*60 - 1 ? 'noc' : a < 11*60 ? 'man' : 'med']++;
      }
      Object.keys(n).forEach(function(k){ if (n[k] > max) { max = n[k]; r[s.id] = k; } });
    });
    return r;
  }
  function tiposDe(sem, lunes){
    if (tiposSem[sem]) return tiposSem[sem];
    var r = {}, encs = [];
    lista.forEach(function(s){
      var g = p.gente[s.id]; if (!g || g.grupo === 'no') return;
      r[s.id] = planTipo(g, sem);
      if (g.grupo === 'enc' || g.grupo === 'enccoc') {
        var dispo = 0;
        for (var i = 0; i < 7; i++) {
          var f = new Date(lunes.getFullYear(), lunes.getMonth(), lunes.getDate() + i);
          var dF = {y:f.getFullYear(), m:f.getMonth(), d:f.getDate()}, c = gcAt(s.id, dF);
          if (antesDeAlta(s, dF)) continue;
          if (!c || c.estado === 'trabajo' || c.estado === 'festivo' || c.estado === 'libre') dispo++;
        }
        if (dispo >= 4) encs.push(s.id);
      }
    });
    /* Dos encargados: alternan. El que cerró la semana anterior, abre. */
    if (encs.length === 2) {
      var ant = (sem > semIni) ? tiposDe(sem - 1, new Date(lunes.getFullYear(), lunes.getMonth(), lunes.getDate() - 7)) : tiposReales(new Date(lunes.getFullYear(), lunes.getMonth(), lunes.getDate() - 7));
      var A = encs[0], B = encs[1];
      if (ant[A] === 'noc' && ant[B] !== 'noc') { r[A] = 'man'; r[B] = 'noc'; }
      else if (ant[B] === 'noc' && ant[A] !== 'noc') { r[B] = 'man'; r[A] = 'noc'; }
      else if (ant[A] === 'man' && ant[B] !== 'man') { r[A] = 'noc'; r[B] = 'man'; }
      else if (ant[B] === 'man' && ant[A] !== 'man') { r[B] = 'noc'; r[A] = 'man'; }
    }
    /* Tres encargados y uno es también cocina (Valeriano): él va una
       semana de mañana y otra de cierre, y el cocinero al revés. Los
       otros dos rotan en lo que queda: en cuatro semanas cada uno
       abre una, cierra otra y hace dos de mediodía. */
    var ec3 = encs.filter(function(id){ return p.gente[id].grupo === 'enccoc'; })[0];
    if (encs.length === 3 && ec3) {
      var k4 = ((sem % 4) + 4) % 4, otros = encs.filter(function(id){ return id !== ec3; });
      r[ec3] = (k4 % 2 === 0) ? 'man' : 'noc';
      r[otros[0]] = ['noc','med','med','man'][k4];
      r[otros[1]] = ['med','man','noc','med'][k4];
    }
    var falta = ['man','noc','med'].slice(0, encs.length);
    var quedan = [];
    encs.forEach(function(id){
      var i = falta.indexOf(r[id]);
      if (i >= 0) falta.splice(i, 1); else quedan.push(id);
    });
    quedan.forEach(function(id){ r[id] = falta.length ? falta.shift() : r[id]; });
    /* El encargado que no cierra (Martín) nunca lleva la semana de
       noche: se la cambia a otro encargado que sí cierra (Luis antes que
       Valeriano, que tiene su vaivén con la cocina). Solo cierra el día
       que cubre la fiesta de Luis o de Valeriano. */
    function noCierraSiempre(id){
      var g = p.gente[id];
      return !!(g && (g.pet || []).some(function(x){ return x.t === 'noCierra' && (x.cu === 'siempre' || !x.cu) && (x.dow == null || x.dow === ''); }));
    }
    encs.forEach(function(id){
      if (r[id] !== 'noc' || !noCierraSiempre(id)) return;
      var otros2 = encs.filter(function(j){ return j !== id && !noCierraSiempre(j) && r[j] !== 'noc'; });
      var o = otros2.filter(function(j){ return p.gente[j].grupo !== 'enccoc'; })[0] || otros2[0];
      if (o) { r[id] = r[o]; r[o] = 'noc'; }
    });
    /* Cocina: si el que es encargado y cocina cierra esa semana, el
       cocinero va de día; si no, de noche. Así siempre hay cocina a
       mediodía y por la noche. */
    var ec = lista.filter(function(s){ var g = p.gente[s.id]; return g && g.grupo === 'enccoc' && encs.indexOf(s.id) >= 0; })[0];
    if (ec) lista.forEach(function(s){
      var g = p.gente[s.id];
      if (g && g.grupo === 'coc') r[s.id] = r[ec.id] === 'noc' ? 'man' : 'noc';
    });
    return (tiposSem[sem] = r);
  }

  /* La hora de entrada de cada camarero y del cocinero en una semana.
     Las horas de entrada de "camareros/cocina" (menos las 7, que son de
     quien abre siempre) se reparten: el cocinero a la primera si va de
     mañana o a la última si va de noche, y los camareros rotan por las
     que quedan, una semana cada una. Así cada uno entra toda la semana
     a la misma hora y cambia de una semana a otra. */
  var horaSem = {};
  function horasDe(sem, lunes){
    if (horaSem[sem]) return horaSem[sem];
    var r = {}, tps = tiposDe(sem, lunes);
    var hs = Object.keys(p.entradas || {}).filter(function(h){ return +p.entradas[h] > 0; }).map(Number).sort(function(a, b){ return a - b; });
    var hayAbre = lista.some(function(s){ var g = p.gente[s.id]; return g && g.abre; });
    if (hayAbre) hs = hs.filter(function(h){ return h !== hs[0]; });
    if (!hs.length) return (horaSem[sem] = r);
    function dispo(id){
      var n = 0;
      for (var i = 0; i < 7; i++) {
        var f = new Date(lunes.getFullYear(), lunes.getMonth(), lunes.getDate() + i);
        var dF = {y:f.getFullYear(), m:f.getMonth(), d:f.getDate()}, c = gcAt(id, dF);
        if (antesDeAlta(id, dF)) continue;
        if (!c || c.estado === 'trabajo' || c.estado === 'festivo' || c.estado === 'libre') n++;
      }
      return n >= 4;
    }
    var quedan = hs.slice();
    lista.forEach(function(s){
      var g = p.gente[s.id];
      if (!g || g.grupo !== 'coc' || !dispo(s.id)) return;
      var h = tps[s.id] === 'noc' ? quedan[quedan.length - 1] : quedan[0];
      r[s.id] = h;
      if (quedan.length > 1) quedan.splice(quedan.indexOf(h), 1);
    });
    var cams = lista.filter(function(s){ var g = p.gente[s.id]; return g && g.grupo === 'cam' && !g.abre && dispo(s.id); });
    /* Si hay gente que va siempre de noche (Jazmín y Kevin), la noche ya
       está hecha con ellos, el encargado y el cocinero: los camareros
       rotan por las horas de día. De noche solo van a cubrir la fiesta
       de uno de los de noche. */
    var hayNoche = lista.some(function(s){ var g = p.gente[s.id]; return g && g.grupo === 'fijo' && !antesDeAlta(s, {y:lunes.getFullYear(), m:lunes.getMonth(), d:lunes.getDate() + 6}) && ((s.fijo && s.fijo.ini) ? parseInt(s.fijo.ini, 10) : fijoHora(g, p)) >= 12; });
    var deDia = hayNoche ? quedan.filter(function(h){ return h < 15; }) : quedan;
    if (!deDia.length) deDia = quedan;
    cams.forEach(function(s, k){
      r[s.id] = deDia[(((k + sem) % deDia.length) + deDia.length) % deDia.length];
    });
    return (horaSem[sem] = r);
  }

  /* Reparto de las fiestas por la semana. El dia de cada uno manda; solo
     se toca cuando se amontonan: si un dia libran dos o mas y otro dia de
     esa misma semana no libra nadie, se pasa una fiesta al dia vacio. */
  var festMov = {};
  /* Las fiestas son fijas: el programa no las mueve nunca. Si alguna
     semana cambia, la cambia Lito a mano. */
  if (false) (function(){
    var sems = {};
    dias.forEach(function(d){
      var f = new Date(d.y, d.m, d.d), k = semanasEntre(base, f);
      (sems[k] = sems[k] || {})[f.getDay()] = d;
    });
    Object.keys(sems).forEach(function(k){
      var dd = sems[k], cuenta = [0,0,0,0,0,0,0], quien = [[],[],[],[],[],[],[]];
      lista.forEach(function(st){
        var g = p.gente[st.id]; if (!g || g.grupo === 'no') return;
        var fd = g.fest; if (!(fd >= 0)) return;
        var dia = dd[fd]; if (!dia) return;                     /* ese dia queda fuera del rango */
        if (antesDeAlta(st, dia)) return;                       /* aun no ha entrado */
        var c = gcAt(st.id, dia);
        if (c && c.estado && c.estado !== 'festivo') return;    /* vacaciones, baja o turno puesto a mano */
        cuenta[fd]++;
        if (!c) quien[fd].push(st);                             /* solo se mueve lo que pone el generador */
      });
      for (var vuelta = 0; vuelta < 14; vuelta++) {
        var lleno = -1, vacio = -1, i;
        for (i = 0; i < 7; i++) {
          if (dd[i] == null) continue;
          if (cuenta[i] === 0 && vacio < 0) vacio = i;
          if (cuenta[i] >= 2 && quien[i].length && (lleno < 0 || cuenta[i] > cuenta[lleno])) lleno = i;
        }
        if (lleno < 0 || vacio < 0) break;
        var movido = null, dDest = dd[vacio];
        for (var j = quien[lleno].length - 1; j >= 0; j--) {
          var cand = quien[lleno][j], g2 = p.gente[cand.id];
          if (gcAt(cand.id, dDest)) continue;                   /* ese dia ya tiene algo puesto */
          if (antesDeAlta(cand, dDest)) continue;               /* aun no ha entrado */
          if (g2.propio && g2.propio[vacio] && !g2.propio[vacio].libre) continue;
          if (fest2Dia(g2, +k) === vacio) continue;             /* ya es su segunda fiesta */
          var fe = new Date(dDest.y, dDest.m, dDest.d);
          if (petActivas(g2, fe).some(function(x){ return x.t === 'libre'; })) continue;
          movido = cand; quien[lleno].splice(j, 1); break;
        }
        if (!movido) { quien[lleno] = []; continue; }            /* no hay a quien mover: se deja */
        festMov[movido.id + '|' + k] = vacio;
        cuenta[lleno]--; cuenta[vacio]++;
        avisos.push(DC_FULL[vacio] + ' ' + etiquetaDia(dDest, curM) + ': ' + movido.name +
          ' libra este día en vez del ' + DC_FULL[lleno] + ', para repartir las fiestas de la semana');
      }
    });
  })();

  /* La rotación sigue a la última semana que está completa, la que hizo
     Lito a mano: se busca en qué punto de la rueda está cada uno esa
     semana (quién abre, quién cierra, a qué hora entra cada camarero) y
     se sigue desde ahí, en vez de contar desde una semana fija. */
  (function(){
    var ini = new Date(dias[0].y, dias[0].m, dias[0].d), L0 = lunesDe(ini), ref = null;
    function cuenta(s){ var g = p.gente[s.id]; return g && g.grupo !== 'no'; }
    for (var k = 1; k <= 4 && !ref; k++) {
      var Lk = new Date(L0.getFullYear(), L0.getMonth(), L0.getDate() - 7 * k), completa = true, alguien = false;
      lista.forEach(function(s){
        if (!cuenta(s)) return;
        for (var i = 0; i < 7; i++) {
          var f = new Date(Lk.getFullYear(), Lk.getMonth(), Lk.getDate() + i), dF = {y:f.getFullYear(), m:f.getMonth(), d:f.getDate()};
          if (antesDeAlta(s, dF)) continue;
          alguien = true;
          if (!gcAt(s.id, dF)) completa = false;
        }
      });
      if (completa && alguien) ref = Lk;
    }
    if (!ref) return;
    var real = tiposReales(ref), horaReal = {};
    lista.forEach(function(s){
      var n = {}, max = 0;
      for (var i = 0; i < 7; i++) {
        var f = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate() + i);
        var c = gcAt(s.id, {y:f.getFullYear(), m:f.getMonth(), d:f.getDate()});
        if (!c || c.estado !== 'trabajo' || !c.inicio) continue;
        var h = parseInt(c.inicio, 10); n[h] = (n[h] || 0) + 1;
      }
      Object.keys(n).forEach(function(h){ if (n[h] > max) { max = n[h]; horaReal[s.id] = +h; } });
    });
    var base0 = new Date(base.getFullYear(), base.getMonth(), base.getDate()), mejor = 0, puntos = -1;
    for (var d = 0; d < 12; d++) {
      base = new Date(base0.getFullYear(), base0.getMonth(), base0.getDate() - 7 * d);
      semIni = semanasEntre(base, ini); tiposSem = {}; horaSem = {};
      var sm = semanasEntre(base, ref), t = tiposDe(sm, ref), h = horasDe(sm, ref), pts = 0;
      lista.forEach(function(s){
        var g = p.gente[s.id]; if (!g || g.grupo === 'no' || g.grupo === 'fijo') return;
        if (real[s.id] && t[s.id] === real[s.id]) pts += 2;
        if (h[s.id] != null && horaReal[s.id] === h[s.id]) pts++;
      });
      if (pts > puntos) { puntos = pts; mejor = d; }
    }
    base = new Date(base0.getFullYear(), base0.getMonth(), base0.getDate() - 7 * mejor);
    semIni = semanasEntre(base, ini); tiposSem = {}; horaSem = {};
    p.base = isoDe(base); guardarPlan(p);
    avisos.push('La rotación sigue a la semana del ' + ref.getDate() + '/' + (ref.getMonth() + 1) + ', la última que está completa: cada uno pasa al turno siguiente al que hizo esa semana.');
  })();
  dias.forEach(function(dia){
    /* La hora de cerrar: en invierno a las 3, en verano a la 1 */
    var CIERRE = (dia.est || curS) === 'invierno' ? 27*60 : 25*60;
    var ceD = cierreEspecial(dia); if (ceD > 0) CIERRE = ceD;   /* ese día se cierra antes (todo el restaurante) */
    var fecha = new Date(dia.y, dia.m, dia.d);
    var sem = semanasEntre(base, fecha);
    var tSem = tiposDe(sem, lunesDe(fecha));
    var hSem = horasDe(sem, lunesDe(fecha));
    var fijos = [], libres = [];
    /* Quién cubre la noche cada semana: el siguiente al que la cubrió la
       semana anterior (lo puesto de verdad, si esa semana ya está hecha). */
    function camsCubreNoche(){
      return lista.filter(function(st){
        var g = p.gente[st.id];
        if (!g || g.grupo !== 'cam' || g.abre) return false;
        /* Quien pidió no cerrar o no hacer noche siempre, no entra en la rueda */
        return !(g.pet || []).some(function(x){ return (x.t === 'noCierra' || x.t === 'noNoc') && (x.cu === 'siempre' || !x.cu) && (x.dow == null || x.dow === ''); });
      });
    }
    function cubreReal(lunes, cams){
      var ids = cams.map(function(c){ return c.id; }), cuenta = {}, mejor = null, max = 0;
      var noche = lista.filter(function(st){
        var g = p.gente[st.id]; if (!g || g.grupo !== 'fijo') return false;
        return ((st.fijo && st.fijo.ini) ? parseInt(st.fijo.ini, 10) : fijoHora(g, p)) >= 12;
      });
      for (var i = 0; i < 7; i++) {
        var f = new Date(lunes.getFullYear(), lunes.getMonth(), lunes.getDate() + i), dF = {y:f.getFullYear(), m:f.getMonth(), d:f.getDate()};
        /* Solo cuentan los días en que libra alguno de los de noche */
        if (!noche.some(function(st){ var c = gcAt(st.id, dF); return c && c.estado && c.estado !== 'trabajo'; })) continue;
        ids.forEach(function(id){
          var c = gcAt(id, dF); if (!c || c.estado !== 'trabajo' || !c.inicio) return;
          var a = aMin(c.inicio), b = aMin(c.fin); if (b <= a) b += 1440;
          if (/^cubre a/i.test(c.nota || '')) cuenta[id] = (cuenta[id] || 0) + 10;
          else if (b >= 25*60 - 1) cuenta[id] = (cuenta[id] || 0) + 1;   /* cerró */
        });
      }
      Object.keys(cuenta).forEach(function(id){ if (cuenta[id] > max) { max = cuenta[id]; mejor = id; } });
      return mejor;
    }
    function cubreDeSemana(sm, lunes, cams){
      cubreSem = cubreSem || {};
      if (cubreSem[sm]) return cubreSem[sm];
      var antL = new Date(lunes.getFullYear(), lunes.getMonth(), lunes.getDate() - 7);
      var ant = cubreSem[sm - 1] || null;
      if (!ant) { var id = cubreReal(antL, cams); ant = id ? cams.filter(function(c){ return c.id === id; })[0] : null; }
      var i = ant ? cams.indexOf(ant) : -1;
      return (cubreSem[sm] = i >= 0 ? cams[(i + 1) % cams.length] : cams[((sm % cams.length) + cams.length) % cams.length]);
    }
    /* Los que van siempre de noche (Jazmín y el otro nuevo): el día que
       libran los cubre un camarero, que ese día hace noche y cierra.
       Cada semana le toca a uno distinto (rotan los camareros). */
    var cubreHoy = {};
    (function(){
      function fuera(st, g){
        if (antesDeAlta(st, dia)) return false;
        var c = gcAt(st.id, dia);
        if (c && c.estado) return c.estado !== 'trabajo';
        var pts = petActivas(g, fecha);
        if (pts.some(function(x){ return x.t === 'libre'; })) return true;
        if (pts.some(function(x){ return x.t === 'trabaja'; })) return false;
        return (g.fest != null && g.fest !== '' && +g.fest === fecha.getDay()) || fest2Dia(g, sem) === fecha.getDay();
      }
      var noche = lista.filter(function(st){
        var g = p.gente[st.id];
        if (!g || g.grupo !== 'fijo') return false;
        var hIni = (st.fijo && st.fijo.ini) ? parseInt(st.fijo.ini, 10) : fijoHora(g, p);
        return hIni >= 12 && fuera(st, g);
      });
      if (!noche.length) return;
      var cams = camsCubreNoche();
      if (!cams.length) return;
      var n = cams.length, k0 = cams.indexOf(cubreDeSemana(sem, lunesDe(fecha), cams)); if (k0 < 0) k0 = 0;
      noche.forEach(function(nt){
        for (var j = 0; j < n; j++) {
          var cs = cams[(k0 + j) % n], g = p.gente[cs.id];
          if (cubreHoy[cs.id] || antesDeAlta(cs, dia) || fuera(cs, g)) continue;
          var c = gcAt(cs.id, dia); if (c && c.estado) continue;      /* ya tiene algo puesto */
          if (petActivas(g, fecha).some(function(x){ return x.t === 'noCierra' || x.t === 'noNoc'; })) continue;
          cubreHoy[cs.id] = nt.name;
          coberturas.push(DC_FULL[fecha.getDay()] + ' ' + etiquetaDia(dia, curM) + ': ' + cs.name + ' cubre la noche de ' + nt.name);
          return;
        }
        avisos.push(DC_FULL[fecha.getDay()] + ' ' + etiquetaDia(dia, curM) + ': no hay camarero libre para cubrir la noche de ' + nt.name);
      });
    })();
    lista.forEach(function(s){
      var g = p.gente[s.id]; if (!g || g.grupo === 'no') return;
      if (antesDeAlta(s, dia)) return;                          /* aun no ha entrado */
      var c = gcAt(s.id, dia);
      if (c && c.estado) { if (c.estado === 'trabajo' && c.inicio) { c._enc = (g.grupo === 'enc' || g.grupo === 'enccoc'); fijos.push(c); } return; }
      var pets = petActivas(g, fecha);
      var petLibre = pets.filter(function(x){ return x.t === 'libre'; })[0];
      if (petLibre) { poner(s.id, dia, {estado:'festivo', nota: petLibre.nota || ''}); return; }
      var fMov = festMov[s.id + '|' + sem];
      /* Si esa semana ya libra otro dia (se la cambiaste a mano), su dia
         de siempre trabaja: nunca dos fiestas. */
      var yaLibra = false;
      for (var q = 0, lu = lunesDe(fecha); q < 7; q++) {
        var fq = new Date(lu.getFullYear(), lu.getMonth(), lu.getDate() + q);
        if (fq.getDay() === fecha.getDay()) continue;
        var cq = gcAt(s.id, {y:fq.getFullYear(), m:fq.getMonth(), d:fq.getDate()});
        if (cq && cq.estado === 'festivo') { yaLibra = true; break; }
      }
      /* «No libra ese día» (vuelve de vacaciones, etc.): ese día trabaja */
      var noLibra = pets.some(function(x){ return x.t === 'trabaja'; });
      if (!yaLibra && !noLibra && (fMov == null ? g.fest : fMov) === fecha.getDay()) { poner(s.id, dia, {estado:'festivo', nota:''}); return; }
      if (fest2Dia(g, sem) === fecha.getDay()) { poner(s.id, dia, {estado:'festivo', nota:''}); return; }
      /* Su horario propio de ese dia de la semana, tal cual */
      var pr = g.propio && g.propio[fecha.getDay()];
      if (pr && pr.libre) { poner(s.id, dia, {estado:'festivo', nota:''}); return; }
      if (pr && pr.ini && pr.fin) {
        var dp = {estado:'trabajo', inicio:pr.ini, fin:pr.fin, nota:''};
        if (pr.ini2 && pr.fin2) { dp.inicio2 = pr.ini2; dp.fin2 = pr.fin2; }
        poner(s.id, dia, dp); fijos.push({inicio:dp.inicio, _enc:(g.grupo === 'enc' || g.grupo === 'enccoc')}); puestos++;
        return;
      }
      /* Maximo de dias seguidos trabajando */
      /* Maximo de dias seguidos: solo se avisa. Nunca se le da otra
         fiesta: cada uno libra un dia a la semana, el suyo. */
      if (MAXSEG && rachaAntes(s.id, dia) >= MAXSEG)
        avisos.push(DC_FULL[fecha.getDay()] + ' ' + etiquetaDia(dia, curM) + ': ' + s.name + ' lleva ' + MAXSEG + ' días seguidos (mira si le cambias la fiesta)');
      var prev = finDe(gcAt(s.id, diaAntes(dia)));
      var sig = gcAt(s.id, diaDespues(dia));
      var sigIni = (sig && sig.estado === 'trabajo' && sig.inicio) ? aMin(sig.inicio) + 1440 : null;
      var tipo = tSem[s.id] || planTipo(g, sem);
      if (cubreHoy[s.id]) tipo = 'noc';                         /* cubre la noche del que libra */
      /* Las horas de su grupo; si con ellas no puede entrar, se prueban todas */
      function armar(horas){
      var cand = horas.map(function(h){ return turnoDe(s, g, h, dia.est); });
      /* Un camarero o cocinero tiene que cerrar con el encargado: si con
         las horas puestas nadie llega al cierre, se le deja entrar a la
         hora justa para salir al cerrar (con sus horas). */
      if (g.grupo !== 'enc' && g.grupo !== 'enccoc' && g.grupo !== 'fijo') {
        var t7 = turnoDe(s, g, 7, dia.est), hc = (CIERRE - (t7.b - t7.a)) / 60;
        if (hc >= 24) hc -= 24;
        if (hc === Math.floor(hc) && horas.indexOf(hc) < 0) { var tc = turnoDe(s, g, hc, dia.est); tc.cierre = true; cand.push(tc); }
      }
      /* Al encargado también: si con las horas puestas solo cierra
         quedándose de más, que pueda entrar a la hora justa. */
      if (g.grupo === 'enc' || g.grupo === 'enccoc') {
        var e7 = turnoDe(s, g, 7, dia.est), he = (CIERRE - (e7.b - e7.a)) / 60;
        if (he >= 24) he -= 24;
        if (he === Math.floor(he) && horas.indexOf(he) < 0) cand.push(turnoDe(s, g, he, dia.est));
      }
      var porTope = false;
      var prefs = cand.filter(function(t){
        if (prev !== null && t.a + 1440 - prev < DESC) {                   // descanso con el dia de antes
          /* Excepción: un encargado, un día a la semana, con menos descanso para cambiar de turno */
          if (esEncD && DESC_E && t.a + 1440 - prev >= DESC_E && !excUsada[semKey]) { t.exc = (t.a + 1440 - prev) / 60; return true; }
          return false;
        }
        if (sigIni !== null && sigIni - t.b < DESC) return false;          // y con el de despues si ya esta puesto
        if (+g.maxSem > 0 && yaH + (t.b - t.a) / 60 > +g.maxSem + 0.01) { porTope = true; return false; }   // tope de horas de la semana
        return true;
      });
      /* Sus peticiones de ese dia */
      var porPet = null;
      if (pets.length) {
        var antes = prefs;
        prefs = prefs.filter(function(t){
          return pets.every(function(x){ return petDeja(x, t, E, CIERRE); });
        });
        if (!prefs.length && antes.length) porPet = pets.filter(function(x){ return !antes.some(function(t){ return petDeja(x, t, E, CIERRE); }); })[0] || pets[0];
      }
      return {prefs:prefs, porTope:porTope, porPet:porPet};
      }
      var yaH = +g.maxSem > 0 ? horasSemanaAntes(s.id, fecha) : 0;
      var esEncD = g.grupo === 'enc' || g.grupo === 'enccoc';
      var semKey = s.id + '|' + isoDe(lunesDe(fecha));
      var arm = armar(planPrefsGrupo(g, tipo, E, E_E, E_O, p));
      if (!arm.prefs.length && SPLIT) { var arm2 = armar(planPrefs(g, tipo, E, p)); if (arm2.prefs.length) arm = arm2; }
      var prefs = arm.prefs, porTope = arm.porTope, porPet = arm.porPet;
      if (cubreHoy[s.id]) {
        var cierran = prefs.filter(function(t){ return t.b >= CIERRE - 1; });
        if (!cierran.length) { var aC = armar(planPrefs(g, 'noc', E, p)); cierran = aC.prefs.filter(function(t){ return t.b >= CIERRE - 1; }); }
        if (cierran.length) prefs = cierran;
      }
      libres.push({s:s, g:g, tipo:tipo, hSem:hSem[s.id], prefs:prefs, porTope:porTope, porPet:porPet});
    });

    /* No coinciden: los dos fuera el mismo dia */
    NOC.forEach(function(par){
      var fuera = par.map(function(sid){ var c = gcAt(sid, dia); return !!(c && c.estado && c.estado !== 'trabajo' && c.estado !== 'libre'); });
      if (fuera[0] && fuera[1]) avisos.push(DC_FULL[fecha.getDay()] + ' ' + etiquetaDia(dia, curM) + ': ' + nombreDe(par[0]) + ' y ' + nombreDe(par[1]) + ' libran a la vez');
    });
    /* Los cocineros de ese día (para que no coincidan) */
    var cocIds = lista.filter(function(s){ var g = p.gente[s.id]; return g && (g.grupo === 'coc' || g.grupo === 'enccoc'); }).map(function(s){ return s.id; });
    /* El turno de los que ya estaban puestos, para «van juntos» */
    var catFijo = {}, horFijo = {};
    lista.forEach(function(s){
      var c = gcAt(s.id, dia); if (!(c && c.estado === 'trabajo' && c.inicio)) return;
      catFijo[s.id] = catDe(aMin(c.inicio));
      var a = aMin(c.inicio), b = aMin(c.fin); if (b <= a) b += 1440; horFijo[s.id] = [a, b];
    });
    /* «No coincide con» / «Coincide con» de las peticiones de ese dia */
    var petNo = [], petSi = [];
    lista.forEach(function(s){
      var g = p.gente[s.id]; if (!g) return;
      petActivas(g, fecha).forEach(function(x){
        if (!x.con || x.con === s.id) return;
        if (x.t === 'noCoincide') petNo.push([s.id, x.con]);
        if (x.t === 'coincide') petSi.push([s.id, x.con]);
      });
    });

    // Los que ya estaban puestos ese dia cuentan en su hora de entrada
    var base0 = {}, base0E = {}, base0O = {};
    E.forEach(function(h){ base0[h] = 0; base0E[h] = 0; base0O[h] = 0; });
    fijos.forEach(function(c){
      var h = Math.floor(aMin(c.inicio) / 60); if (base0[h] == null) return;
      base0[h]++; if (c._enc) base0E[h]++; else base0O[h]++;
      delete c._enc;
    });
    /* ¿Ya cierra algún encargado con lo que estaba puesto? */
    /* ¿Ya abre algún encargado con lo que estaba puesto? */
    var encFijoAbre = lista.some(function(s){
      var g = p.gente[s.id]; if (!g || (g.grupo !== 'enc' && g.grupo !== 'enccoc')) return false;
      var c = gcAt(s.id, dia); if (!c || c.estado !== 'trabajo' || !c.inicio) return false;
      return aMin(c.inicio) <= E[0] * 60;
    });
    var encFijoCierra = lista.some(function(s){
      var g = p.gente[s.id]; if (!g || (g.grupo !== 'enc' && g.grupo !== 'enccoc')) return false;
      var c = gcAt(s.id, dia); if (!c || c.estado !== 'trabajo' || !c.inicio) return false;
      var a = aMin(c.inicio), b = aMin(c.fin); if (b <= a) b += 1440;
      return b >= CIERRE - 1;
    });
    /* ¿Y algún camarero o cocinero que cierre con él? */
    var otroFijoCierra = lista.some(function(s){
      var g = p.gente[s.id]; if (!g || g.grupo === 'enc' || g.grupo === 'enccoc' || g.grupo === 'no') return false;
      var c = gcAt(s.id, dia); if (!c || c.estado !== 'trabajo' || !c.inicio) return false;
      var a = aMin(c.inicio), b = aMin(c.fin); if (b <= a) b += 1440;
      return b >= CIERRE - 1;
    });

    // Se prueban todas las combinaciones (son pocas) y se queda la mejor
    var mejor = null, mejorCoste = Infinity, n = libres.length;
    var elec = new Array(n);
    var encs = libres.map(function(l){ return l.g.grupo === 'enc' || l.g.grupo === 'enccoc'; });
    var cocs = libres.map(function(l){ return l.g.grupo === 'coc' || l.g.grupo === 'enccoc'; });
    var cubre = libres.map(function(l){ return !!l.g.cubreCoc && l.g.grupo !== 'coc' && l.g.grupo !== 'enccoc'; });
    var abreS = libres.map(function(l){ return !!l.g.abre; });
    /* ¿Alguno de los que abren siempre ya está puesto a la primera hora?
       ¿Y cuántos hay ya puestos para abrir? */
    var abreFijo = false, abrenFijo = 0;
    lista.forEach(function(s){
      var g = p.gente[s.id]; if (!g || g.grupo === 'no') return;
      var c = gcAt(s.id, dia); if (!c || c.estado !== 'trabajo' || !c.inicio) return;
      if (aMin(c.inicio) > E[0] * 60) return;
      abrenFijo++;
      if (g.abre) abreFijo = true;
    });
    /* Nunca abre uno solo: dos a la primera hora. Si él ha puesto más en
       «cuántos entran a cada hora», manda lo suyo. */
    var MIN_ABREN = Math.max(2, SPLIT ? (+ENT_E[E[0]] || 0) + (+ENT_O[E[0]] || 0) : (+ENT[E[0]] || 0));
    /* La mañana no se queda corta. Si falta gente se quita de otro sitio:
       de dos no baja, aunque ese día haya vacaciones o fiestas. */
    var MIN_MAN = p.minMan == null ? 3 : (+p.minMan || 0);
    /* Lo que pide la tabla de entradas manda: si a las 7, 8 y 9 entran
       en total 4, por la mañana tiene que haber 4 */
    var entMan = 0;
    E.forEach(function(h){ if (h < 11) entMan += SPLIT ? (+ENT_E[h] || 0) + (+ENT_O[h] || 0) : (+ENT[h] || 0); });
    MIN_MAN = Math.max(MIN_MAN, entMan);
    var manFijos = 0, nocFijos = 0;
    lista.forEach(function(s){
      var g = p.gente[s.id]; if (!g || g.grupo === 'no') return;
      var c = gcAt(s.id, dia); if (!c || c.estado !== 'trabajo' || !c.inicio) return;
      if (aMin(c.inicio) < 11 * 60) manFijos++;
      var a0 = aMin(c.inicio), b0 = aMin(c.fin); if (b0 <= a0) b0 += 1440;
      if (a0 <= 22*60 && b0 > 22*60) nocFijos++;
    });
    /* Y la noche tampoco: a las 22 h, al menos 3 (el encargado y dos más) */
    var MIN_NOC = p.minNoc == null ? 3 : (+p.minNoc || 0);
    var MAX_NOC = Math.max(MIN_NOC, +p.maxNoc > 0 ? +p.maxNoc : 4);
    /* Las comidas, de 13 a 15. Esto no es cuantos entran, es cuantos hay
       a la vez: uno que entra a las 8 y otro que entra a las 12 estan los
       dos dentro a las 13. Se mira a las 13 y a las 14 y manda la peor. */
    var COMIDAS = p.comidas == null ? 4 : (+p.comidas || 0);
    var comFijos = [0, 0];
    lista.forEach(function(s){
      var g = p.gente[s.id]; if (!g || g.grupo === 'no') return;
      var c = gcAt(s.id, dia); if (!c || c.estado !== 'trabajo' || !c.inicio) return;
      var tramos = [[aMin(c.inicio), aMin(c.fin)]];
      if (c.inicio2 && c.fin2) tramos.push([aMin(c.inicio2), aMin(c.fin2)]);
      var d13 = false, d14 = false;
      tramos.forEach(function(t){
        var a = t[0], b = t[1]; if (b <= a) b += 1440;
        if (a <= 13*60 && b > 13*60) d13 = true;
        if (a <= 14*60 && b > 14*60) d14 = true;
      });
      if (d13) comFijos[0]++;
      if (d14) comFijos[1]++;
    });
    /* Cocina con lo que ya estaba puesto ese día */
    var cocFijoD = false, cocFijoN = false;
    lista.forEach(function(s){
      var g = p.gente[s.id]; if (!g || (g.grupo !== 'coc' && g.grupo !== 'enccoc')) return;
      var c = gcAt(s.id, dia); if (!c || c.estado !== 'trabajo' || !c.inicio) return;
      var a = aMin(c.inicio), b = aMin(c.fin); if (b <= a) b += 1440;
      if (a <= 13*60 && b >= 15*60) cocFijoD = true;
      if (b >= 23*60) cocFijoN = true;
    });
    function evaluar(){
      var cov = {}, covE = {}, covO = {}, coste = 0;
      E.forEach(function(h){ cov[h] = base0[h]; covE[h] = base0E[h]; covO[h] = base0O[h]; });
      var encCierra = false, encAbre = false, cocDia = cocFijoD, cocNoche = cocFijoN;
      var cubD = false, cubN = false, encCierran = 0, cubNenc = false;
      var abreQuienDebe = abreFijo, abren = abrenFijo, encUnicoAbre = false, deMan = manFijos, deNoc = nocFijos;
      var com13 = comFijos[0], com14 = comFijos[1];
      var otroCierra = otroFijoCierra, alCierre = 0, cats = {}, hors = {};
      for (var i = 0; i < n; i++) {
        var r = elec[i], tt = libres[i].prefs[r];
        coste += r * 4;
        if (tt.exc) coste += 10;                                            /* menos descanso: solo para cambiar de turno */
        if (encs[i] && tt.b > CIERRE + 30) coste += (tt.b - CIERRE) / 60 * 30;   /* encargado que se queda de más */
        /* La cocina no se queda hasta el cierre de invierno: a las 3 cierra
           el encargado con los camareros de noche. El cocinero, como mucho
           hasta la 1. */
        if (cocs[i] && !encs[i] && tt.b > 25*60) coste += (tt.b - 25*60) / 60 * 400;
        cats[libres[i].s.id] = catDe(tt.a);
        /* El turno de su semana (rota cada semana): salirse de él cuesta.
           Menos que dejar sin cubrir la apertura, las comidas o el
           cierre, pero lo bastante para que no hagan siempre lo mismo. */
        var tSemI = libres[i].tipo, grI = libres[i].g.grupo;
        /* Antes salirse costaba poco (150-900) y, en cuanto faltaba
           alguien por la mañana, todos repetían la semana anterior. Ahora
           el turno de la semana manda: solo se rompe si no hay otra. */
        if (libres[i].hSem != null && !libres[i].g.abre && (grI === 'cam' || grI === 'coc')) {
          var hCat = catDe(libres[i].hSem * 60), tCat = catDe(tt.a);
          if (tt.b >= CIERRE - 1 && libres[i].hSem >= 15) tCat = 'noc';
          if (tCat !== hCat) coste += (grI === 'coc' && hCat === 'man' && tCat === 'med') ? 200 : 1400;
          else if (tt.h !== libres[i].hSem) coste += 60;
        } else if (tSemI && !libres[i].g.abre && (grI === 'cam' || grI === 'enc' || grI === 'enccoc' || grI === 'coc')) {
          var catI = (encs[i] && tt.b >= CIERRE - 1) ? 'noc' : catDe(tt.a);
          if (catI !== tSemI) coste += (grI === 'coc' && tSemI === 'man' && catI === 'med') ? 200 : ((grI === 'enc' || grI === 'enccoc') ? ((tSemI === 'man' && catI === 'noc') || (tSemI === 'noc' && catI === 'man') ? 3000 : 1400) : 1400);
        }
        /* Y dentro de la semana, a la misma hora que el día anterior:
           el turno cambia de una semana a otra, no de un día a otro. */
        var cAntI = fecha.getDay() !== 1 ? gcAt(libres[i].s.id, diaAntes(dia)) : null;
        if (libres[i].hSem != null) {
          /* Si tiene que moverse de su hora, mejor como ayer: que el que cubre sea siempre el mismo */
          if (cAntI && cAntI.estado === 'trabajo' && cAntI.inicio && Math.floor(aMin(cAntI.inicio) / 60) !== tt.h && tt.h !== libres[i].hSem) coste += 30;
        } else if (cAntI && cAntI.estado === 'trabajo' && cAntI.inicio && Math.floor(aMin(cAntI.inicio) / 60) !== tt.h && (!libres[i].tipo || catDe(aMin(cAntI.inicio)) === libres[i].tipo)) coste += 60;
        hors[libres[i].s.id] = [tt.a, tt.b];
        if (p.justo && tt.b >= CIERRE - 1) coste += (cierresCnt[libres[i].s.id] || 0) * 6;   /* reparto de cierres */
        if (cov[tt.h] != null) { cov[tt.h]++; if (encs[i]) covE[tt.h]++; else covO[tt.h]++; }
        if (tt.cierre) alCierre++;
        if (!encs[i] && tt.b >= CIERRE - 1) otroCierra = true;
        if (encs[i] && tt.b >= CIERRE - 1) { encCierra = true; encCierran++; }
        if (cubre[i] && tt.a <= 13*60 && tt.b >= 15*60) cubD = true;
        if (cubre[i] && tt.b >= 23*60) { if (encs[i] && tt.b >= CIERRE - 1) cubNenc = true; else cubN = true; }
        if (tt.a < 11*60) deMan++;
        if (tt.a <= 22*60 && tt.b > 22*60) deNoc++;
        if (tt.a <= 13*60 && tt.b > 13*60) com13++;
        if (tt.a <= 14*60 && tt.b > 14*60) com14++;
        if (tt.a <= E[0]*60) {
          abren++;
          if (abreS[i]) abreQuienDebe = true;
          if (encs[i]) { encAbre = true; if (encsLibres < 2) encUnicoAbre = true; }
        }
        /* El que abre siempre, puesto a otra hora teniendo la primera */
        if (abreS[i] && tt.a > E[0]*60 &&
            libres[i].prefs.some(function(x){ return x.a <= E[0]*60; })) coste += 400;
        if (cocs[i] && tt.a <= 13*60 && tt.b >= 15*60) cocDia = true;
        if (cocs[i] && tt.b >= 23*60) cocNoche = true;
      }
      /* Cada hora, los que tienen que entrar. Cuando no da para todos hay
         que dejar algun hueco, y no da igual cual: el que se queda sin
         cubrir tiene que ser el del mediodia. La mañana y la noche son
         las que sacan el trabajo adelante; el mediodia es el que aguanta
         con menos. Antes todas las horas del medio costaban lo mismo, asi
         que el hueco caia donde cayera y lo normal era que le tocase a
         la mañana. */
      if (!SPLIT) for (var k = 0; k < E.length; k++) {
        var h = E[k], need = +ENT[h] || 0, c = cov[h];
        var punta = k === 0 || k === E.length - 1;
        if (c < need) coste += (need - c) * (punta ? 340 : costeHueco(h, p));
        else if (c > need) coste += (c - need) * (punta ? 40 : 3);
      }
      /* Encargados y los demás, cada uno con sus horas */
      else for (var k2 = 0; k2 < E.length; k2++) {
        var h2 = E[k2], nE = +ENT_E[h2] || 0, nO = +ENT_O[h2] || 0;
        var pO = E_O.length && (h2 === E_O[0] || h2 === E_O[E_O.length - 1]);
        if (covE[h2] < nE) coste += (nE - covE[h2]) * costeHueco(h2, p);
        else if (covE[h2] > nE) coste += (covE[h2] - nE) * 20;
        if (covO[h2] < nO) coste += (nO - covO[h2]) * (pO ? 340 : costeHueco(h2, p));
        else if (covO[h2] > nO) coste += (covO[h2] - nO) * (pO ? 40 : 3);
      }
      JUN.forEach(function(par){
        var a = cats[par[0]] || catFijo[par[0]], b = cats[par[1]] || catFijo[par[1]];
        if (a && b && a !== b) coste += 150;            /* van juntos: mismo turno */
      });
      petSi.forEach(function(par){
        var a = cats[par[0]] || catFijo[par[0]], b = cats[par[1]] || catFijo[par[1]];
        if (a && b && a !== b) coste += 180;            /* peticion: coincide con */
      });
      petNo.forEach(function(par){
        var a = hors[par[0]] || horFijo[par[0]], b = hors[par[1]] || horFijo[par[1]];
        if (a && b && Math.min(a[1], b[1]) - Math.max(a[0], b[0]) >= 60) coste += 220;   /* peticion: no coincide con */
      });
      /* Los cocineros (Valeriano y José Antonio) no coinciden: uno de
         mañana y el otro de tarde. Son los dos que hay; si están juntos,
         la otra mitad del día se queda sin cocina. */
      for (var ci = 0; ci < cocIds.length; ci++) for (var cj = ci + 1; cj < cocIds.length; cj++) {
        var ca = hors[cocIds[ci]] || horFijo[cocIds[ci]], cb = hors[cocIds[cj]] || horFijo[cocIds[cj]];
        if (ca && cb) { var sola = Math.min(ca[1], cb[1]) - Math.max(ca[0], cb[0]); if (sola > 120) coste += 6000 + sola; }   /* nunca juntos */
      }
      /* La mañana, lo primero después del cierre: sale más caro dejarla
         corta que dejar un hueco a cualquier otra hora, así que si falta
         gente la quita de la noche o del mediodía, no de la mañana. */
      /* Mañana y noche igual de importantes: ninguna se queda con dos
         si en la otra sobra gente */
      if (deMan < MIN_MAN) coste += (MIN_MAN - deMan) * 2000;   /* la mañana va por delante de la rotación de camareros */
      if (deNoc < MIN_NOC) coste += (MIN_NOC - deNoc) * 800;
      /* Y de noche no se amontona: con el encargado, el cocinero y los dos
         de noche ya está. El que sobra, de día. */
      if (deNoc > MAX_NOC) coste += (deNoc - MAX_NOC) * 1600;
      /* En las comidas no se puede estar corto: va por delante de dejar
         un hueco a cualquier hora, y solo cede ante abrir y cerrar. */
      var comN = Math.min(com13, com14);
      if (COMIDAS && comN < COMIDAS) coste += (COMIDAS - comN) * 370;
      if (!encCierra && !encFijoCierra) coste += 8000;   /* siempre cierra un encargado */
      if (!otroCierra) coste += 280;                    /* y con él, un camarero o cocinero */
      if (alCierre > 1) coste += (alCierre - 1) * 200;  /* uno solo de más para cerrar */
      /* A la primera hora entra siempre el que abre (Tamara) */
      if (!abreQuienDebe && hayQuienAbre) coste += 500;
      /* Y nunca se abre solo: dos, esté ella o no. Si no está, uno es el
         encargado y con él entra otro. */
      if (abren < MIN_ABREN) coste += (MIN_ABREN - abren) * 320;
      /* Y con él un encargado. Si sólo queda uno libre, ese tiene que
         cerrar: entonces no abre él, abre otro, y eso no cuesta nada. */
      if (!encAbre && !encFijoAbre) coste += encsLibres >= 2 ? 4000 : 0;   /* Tamara nunca abre sin encargado */
      if (encUnicoAbre) coste += 1500;                   /* el único encargado del día cierra, no abre */
      /* Cocina: el cocinero, o si no, uno de los que pueden cubrirla. Un
         encargado que cubre la cocina no cuenta como el que cierra. */
      if (cubNenc && encCierran >= 2) cubN = true;
      /* Sin cocinero en un turno lo cubre Martín o Melo; que no quede sin nadie */
      if (!cocDia) coste += cubD ? 6 : 6000;      /* la cocina nunca se queda sin nadie */
      if (!cocNoche) coste += cubN ? 6 : (CIERRE < 23*60 ? 0 : 6000);
      return {coste:coste, cov:cov, covE:covE, covO:covO};
    }
    function probar(i){
      if (i === n) {
        var e = evaluar();
        if (e.coste < mejorCoste) { mejorCoste = e.coste; mejor = {elec:elec.slice(), e:e}; }
        return;
      }
      var ps = libres[i].prefs;
      if (!ps.length) { elec[i] = null; return; }
      for (var k = 0; k < ps.length; k++) { elec[i] = k; probar(i + 1); }
    }
    libres = libres.filter(function(l){
      if (!l.prefs.length && l.porTope) {
        poner(l.s.id, dia, {estado:'festivo', nota:'Tope horas'});
        avisos.push(DC_FULL[fecha.getDay()] + ' ' + etiquetaDia(dia, curM) + ': ' + l.s.name + ' libra porque llega a su tope de ' + l.g.maxSem + ' h a la semana');
        return false;
      }
      if (!l.prefs.length && l.porPet) { avisos.push(DC_FULL[fecha.getDay()] + ' ' + etiquetaDia(dia, curM) + ': ' + l.s.name + ' no tiene ningún turno que cumpla «' + petTexto(l.porPet) + '» (lo dejo vacío)'); return false; }
      if (!l.prefs.length) { avisos.push(etiquetaDia(dia, curM) + ': ' + l.s.name + ' no puede entrar por el descanso'); return false; }
      return true;
    });
    n = libres.length;
    encs = libres.map(function(l){ return l.g.grupo === 'enc' || l.g.grupo === 'enccoc'; });
    cocs = libres.map(function(l){ return l.g.grupo === 'coc' || l.g.grupo === 'enccoc'; });
    cubre = libres.map(function(l){ return !!l.g.cubreCoc && l.g.grupo !== 'coc' && l.g.grupo !== 'enccoc'; });
    abreS = libres.map(function(l){ return !!l.g.abre; });
    elec = new Array(n);
    var encsLibres = encs.filter(Boolean).length + lista.filter(function(s){
      var g = p.gente[s.id]; if (!g || (g.grupo !== 'enc' && g.grupo !== 'enccoc')) return false;
      var c = gcAt(s.id, dia); return !!(c && c.estado === 'trabajo' && c.inicio);
    }).length;
    /* ¿Hay alguien marcado «abre» que ese día pueda hacerlo? Si libra o
       está de vacaciones no se le puede exigir, y abre quien toque. */
    var hayQuienAbre = abreFijo || libres.some(function(l){
      return l.g.abre && l.prefs.some(function(t){ return t.a <= E[0]*60; });
    });
    probar(0);
    if (!mejor) return;
    libres.forEach(function(l, i){
      var t = l.prefs[mejor.elec[i]];
      poner(l.s.id, dia, {estado:'trabajo', inicio:t.ini, fin:t.fin, nota: cubreHoy[l.s.id] ? 'Cubre a ' + cubreHoy[l.s.id] : ''});
      if (t.exc) {
        excUsada[l.s.id + '|' + isoDe(lunesDe(fecha))] = 1;
        avisos.push(DC_FULL[fecha.getDay()] + ' ' + etiquetaDia(dia, curM) + ': ' + l.s.name + ' descansa solo ' + (Math.round(t.exc * 10) / 10) + ' h (cambio de turno)');
      }
      puestos++;
    });
    lista.forEach(function(s){
      var c = gcAt(s.id, dia); if (!c || c.estado !== 'trabajo' || !c.inicio) return;
      var a = aMin(c.inicio), b = aMin(c.fin); if (b <= a) b += 1440;
      if (b >= CIERRE - 1) cierresCnt[s.id] = (cierresCnt[s.id] || 0) + 1;
    });
    var e = mejor.e, falta = [];
    E.forEach(function(h){
      if (SPLIT) {
        var nO = +ENT_O[h] || 0;
        if (e.covO[h] < nO) falta.push('a las ' + h + ' h entran ' + e.covO[h] + ' de ' + nO + ' (camareros/cocina)');
        return;
      }
      var need = +ENT[h] || 0;
      if (e.cov[h] < need) falta.push('a las ' + h + ' h entran ' + e.cov[h] + ' de ' + need);
    });
    /* Lo que no es una cuenta pero conviene saber: que cierre un
       encargado y que haya cocina a mediodía y por la noche. */
    var encC = false, cocD = false, cocN = false, otroC = false, encA = false, encHoy = 0;
    var abreOk = false, abrenN = 0, abreDebe = [];
    lista.forEach(function(s){
      var g = p.gente[s.id]; if (!g) return;
      if (g.abre && g.grupo !== 'no') abreDebe.push(s);
      var c = gcAt(s.id, dia); if (!c || c.estado !== 'trabajo' || !c.inicio) return;
      var a = aMin(c.inicio), b = aMin(c.fin); if (b <= a) b += 1440;
      var esEnc = g.grupo === 'enc' || g.grupo === 'enccoc', esCoc = g.grupo === 'coc' || g.grupo === 'enccoc';
      if (a <= E[0] * 60) { abrenN++; if (g.abre) abreOk = true; }
      if (esEnc && b >= CIERRE - 1) encC = true;
      if (esEnc) encHoy++;
      if (esEnc && a <= E[0] * 60) encA = true;
      if (!esEnc && g.grupo !== 'no' && b >= CIERRE - 1) otroC = true;
      if (esCoc && a <= 13*60 && b >= 15*60) cocD = true;
      if (esCoc && b >= 23*60) cocN = true;
    });
    /* Sin cocinero en un turno: lo cubre un camarero que ya esté en
       ese turno ese día, y se le apunta «Cocina» en la nota. */
    function cubrirCocina(deNoche){
      var cand = libres.filter(function(l){ return l.g.cubreCoc && l.g.grupo !== 'coc' && l.g.grupo !== 'enccoc'; }).map(function(l){
        var c = gcAt(l.s.id, dia), a = aMin(c.inicio), b = aMin(c.fin); if (b <= a) b += 1440;
        var vale = deNoche ? b >= 23*60 : (a <= 13*60 && b >= 15*60);
        var esEnc = l.g.grupo === 'enc';
        return vale ? {l:l, c:c, rank: (esEnc ? 2 : 0) + (deNoche ? 0 : (a >= 9*60 ? 0 : 1))} : null;
      }).filter(Boolean).sort(function(x, y){ return x.rank - y.rank; });
      if (!cand.length) return null;
      cand[0].c.nota = 'Cocina';
      coberturas.push(DC_FULL[fecha.getDay()] + ' ' + etiquetaDia(dia, curM) + ': ' + cand[0].l.s.name + ' cubre la cocina ' + (deNoche ? 'por la noche' : 'a mediodía'));
      cand.forEach(function(x){ x.usado = true; });
      return cand[0].l.s.name;
    }
    if (libres.length) {
      if (!encC) falta.push('no cierra ningún encargado');
      /* Quien abre siempre, y con él un encargado. Con un solo encargado
         ese día no se le pide: tiene que cerrar, y abre otro. */
      if (!abrenN) falta.push('no abre nadie a las ' + E[0] + ' h');
      else if (abrenN < MIN_ABREN) falta.push('a las ' + E[0] + ' h abre' + (abrenN === 1 ? ' uno solo' : 'n ' + abrenN) + ' (hacen falta ' + MIN_ABREN + ')');
      if (abrenN && !abreOk && abreDebe.length) {
        var pend = abreDebe.filter(function(s){
          var c = gcAt(s.id, dia); return c && c.estado === 'trabajo';
        });
        if (pend.length) falta.push(pend.map(function(s){ return s.name; }).join(' y ') + ' no abre');
      }
      if (!encA && encHoy >= 2) falta.push('no abre ningún encargado');
      if (!encA && encHoy === 1) coberturas.push(DC_FULL[fecha.getDay()] + ' ' + etiquetaDia(dia, curM) + ': sólo hay un encargado y cierra, así que abre otro');
      if (!otroC) falta.push('el encargado cierra solo (sin camarero ni cocinero)');
      if (!cocD && !cubrirCocina(false)) falta.push('sin cocina a mediodía');
      if (!cocN && !cubrirCocina(true)) falta.push('sin cocina por la noche');
    }
    function horDe(sid){ var c = gcAt(sid, dia); if (!c || c.estado !== 'trabajo' || !c.inicio) return null; var a = aMin(c.inicio), b = aMin(c.fin); if (b <= a) b += 1440; return [a, b]; }
    petNo.forEach(function(par){
      var a = horDe(par[0]), b = horDe(par[1]);
      if (a && b && Math.min(a[1], b[1]) - Math.max(a[0], b[0]) >= 60) falta.push(nombreDe(par[0]) + ' coincide con ' + nombreDe(par[1]) + ' (pidió que no)');
    });
    petSi.forEach(function(par){
      var a = horDe(par[0]), b = horDe(par[1]);
      if (a && b && catDe(a[0]) !== catDe(b[0])) falta.push(nombreDe(par[0]) + ' no coincide con ' + nombreDe(par[1]) + ' (pidió que sí)');
    });
    if (falta.length && libres.length) avisos.push(DC_FULL[fecha.getDay()] + ' ' + etiquetaDia(dia, curM) + ': ' + falta.join(', '));
  });

  /* Los días que se cierra antes con horas fijas (el 24: 6 h cada uno) */
  (p.cierres || []).forEach(function(c){
    if (+c.horas > 0 && dias.some(function(d){ return isoDe(new Date(d.y, d.m, d.d)) === c.d; })) aplicarCierre(c, true);
  });
  var resumen = planResumen(p, lista, dias, avisos);
  guardarPlan(p);
  save();
  renderAll();
  var caja = document.getElementById('plan-res');
  if (caja) {
    caja.innerHTML = '<b style="color:var(--gold2)">Hecho: ' + puestos + ' turnos puestos.</b> Revísalo y cambia lo que quieras tocando el día.' + resumen +
      (coberturas.length ? '<div style="margin-top:6px;color:var(--text2)">Cocina cubierta (llevan la nota «Cocina»):<br>' + coberturas.map(esc).join('<br>') + '</div>' : '') +
      (avisos.length ? '<div style="margin-top:6px;color:#e8a020">Para que lo mires:<br>' + avisos.map(esc).join('<br>') + '</div>' : '');
    /* que se vea lo que ha salido, sin tener que bajar */
    try { caja.scrollIntoView({block:'start', behavior:'smooth'}); } catch(e){}
  }
  var bd = document.getElementById('plan-deshacer'); if (bd) bd.style.display = '';
  toast(puestos + ' turnos puestos' + (avisos.length ? ' · revisa los avisos' : ''));
}

function planDeshacerYa(){
  if (!planDeshacer) return;
  try { sched = JSON.parse(planDeshacer); } catch(e){ return; }
  planDeshacer = null;
  save(); renderAll();
  var bd = document.getElementById('plan-deshacer'); if (bd) bd.style.display = 'none';
  var caja = document.getElementById('plan-res'); if (caja) caja.innerHTML = 'Deshecho: el mes está como antes.';
  toast('Deshecho');
}

/* ── La ventana ─────────────────────────────────────────────────── */
function abrirPlan(){
  /* Cada vez que se abre, desde el mes que se está viendo */
  if (abrirPlan._mes !== curY * 12 + curM) { planDesdeIdx = null; planHastaMes = null; abrirPlan._mes = curY * 12 + curM; }
  var ov = document.getElementById('planov');
  if (!ov) {
    ov = document.createElement('div'); ov.className = 'ov'; ov.id = 'planov';
    ov.innerHTML = '<div class="modal" style="max-width:640px;width:96vw"><div id="plan-cuerpo"></div></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', function(e){ if (e.target === ov) ov.classList.remove('show'); });
  }
  pintarPlan();
  ov.classList.add('show');
  planLadoAplicar();
}
function cerrarPlan(){ var ov = document.getElementById('planov'); if (ov) ov.classList.remove('show'); document.body.classList.remove('plan-lado'); }
/* A un lado / en medio: se recuerda */
function planLadoAplicar(){
  var ov = document.getElementById('planov'), lado = false;
  try { lado = localStorage.getItem('planLado') === '1'; } catch(e){}
  if (ov) ov.classList.toggle('lado', lado);
  document.body.classList.toggle('plan-lado', lado && !!(ov && ov.classList.contains('show')));
  var b = document.getElementById('plan-lado-btn'); if (b) b.textContent = lado ? '⤢ En medio' : '⇥ A un lado';
}
function planLadoCambiar(){
  var lado = false; try { lado = localStorage.getItem('planLado') === '1'; } catch(e){}
  try { localStorage.setItem('planLado', lado ? '0' : '1'); } catch(e){}
  planLadoAplicar();
}

function pintarPlan(){
  var p = cargarPlan();
  var lista = planPersonas(p);
  var dias = planDiasDesde();
  var primero = new Date(dias[0].y, dias[0].m, dias[0].d);
  if (!p.base) p.base = isoDe(lunesDe(primero));
  var baseL = deIso(p.base), sem0 = 0;
  var estrecho = window.innerWidth < 520, pd = '3px';
  var inp = 'background:var(--surface2);border:1px solid var(--border);color:var(--text);border-radius:6px;padding:' + (estrecho ? '4px 2px' : '5px 6px') + ';font-family:inherit;font-size:' + (estrecho ? '.72rem' : '.8rem');
  var tit = 'font-size:.66rem;color:var(--gold);text-transform:uppercase;letter-spacing:.07em;margin:14px 0 6px;font-weight:700';
  var dsel = function(v){
    var o = '<option value="-1"' + (v === -1 ? ' selected' : '') + '>—</option>';
    [1,2,3,4,5,6,0].forEach(function(i){ o += '<option value="' + i + '"' + (v === i ? ' selected' : '') + '>' + DC[i] + '</option>'; });
    return o;
  };
  var h = '<div style="display:flex;align-items:center;gap:10px"><h3 style="margin:0;flex:1">Hacer horario</h3>' +
      '<button type="button" id="plan-lado-btn" onclick="planLadoCambiar()" title="Ponerlo a un lado para ver el horario a la vez" style="cursor:pointer;font-family:inherit;font-size:.75rem;font-weight:700;padding:5px 12px;border-radius:14px;border:1px solid var(--gold);background:transparent;color:var(--gold)">⇥ A un lado</button>' +
      '<button type="button" onclick="cerrarPlan()" title="Cerrar" style="cursor:pointer;font-family:inherit;font-size:1rem;padding:2px 10px;border-radius:14px;border:1px solid var(--border);background:transparent;color:var(--text2)">✕</button></div>' +
    '<div style="font-size:.8rem;color:var(--text2);line-height:1.5">Rellena desde la semana que elijas (de este mes o de los siguientes) ' +
      'con turnos que rotan cada semana. Solo toca los días vacíos: lo que ya tengas puesto se queda. Luego cambias lo que quieras tocando el día.</div>' +
    /* Mensual o semanal */
    '<div role="group" aria-label="Qué rellenar" style="display:inline-flex;margin-top:12px">' +
      ['mes','semana'].map(function(m, i){
        var on = planModo === m;
        return '<button type="button" onclick="planPonerModo(\'' + m + '\')" aria-pressed="' + on + '" style="cursor:pointer;font-family:inherit;font-size:.78rem;font-weight:700;padding:6px 14px;' +
          'border:1px solid ' + (on ? 'var(--gold)' : 'var(--border)') + ';background:' + (on ? 'var(--gold)' : 'transparent') + ';color:' + (on ? 'var(--bg)' : 'var(--text2)') + ';' +
          (i === 0 ? 'border-radius:14px 0 0 14px' : 'border-radius:0 14px 14px 0;margin-left:-1px') + '">' + (m === 'mes' ? 'Mensual' : 'Semanal') + '</button>';
      }).join('') + '</div>' +
    '<label style="display:flex;align-items:center;gap:8px;margin-top:10px;font-size:.8rem;color:var(--text2)">' + (planModo === 'semana' ? 'La semana del ' : 'Desde la semana del ') +
      (function(){
        var sem = planSemanasLargo(), sel = planDesde(), o = '', k = -1;
        sem.forEach(function(w, i){
          if (w.k !== k) { if (k >= 0) o += '</optgroup>'; k = w.k; o += '<optgroup label="' + MESES[w.mes] + ' ' + w.y + '">'; }
          o += '<option value="' + i + '"' + (i === sel ? ' selected' : '') + '>' + esc(w.txt) + '</option>';
        });
        return '<select onchange="planCambiarDesde(this.value)" style="' + inp + '">' + o + '</optgroup></select>';
      })() + '</label>' +
    (planModo === 'semana' ? '' : (function(){
      var sem = planSemanasLargo(), k0 = sem[planDesde()].k, hk = planHasta(), o = '';
      for (var k = k0; k <= PLAN_ADELANTE; k++) {
        var f = new Date(curY, curM + k, 1);
        o += '<option value="' + k + '"' + (k === hk ? ' selected' : '') + '>' + MESES[f.getMonth()] + ' ' + f.getFullYear() + '</option>';
      }
      return '<label style="display:flex;align-items:center;gap:8px;margin-top:8px;font-size:.8rem;color:var(--text2)">Hasta fin de ' +
        '<select onchange="planCambiarHasta(this.value)" style="' + inp + '">' + o + '</select></label>';
    })()) +

    '<div style="' + tit + '">Reglas y excepciones</div>' +
    planReglasHtml(p, lista, inp) +
    '<div style="' + tit + '">Personas</div>' +
    planPetResumen(p, lista, dias) +
    /* Cuál es la «1ª semana»: la elige el usuario, y desde ahí rota. */
    (function(){
      var sem = planSemanasLargo(), o = '', k = -1, hay = false, vistas = {};
      sem.forEach(function(w){
        var l = isoDe(lunesDe(new Date(w.dias[0].y, w.dias[0].m, w.dias[0].d)));
        if (vistas[l]) return; vistas[l] = 1;
        if (w.k !== k) { if (k >= 0) o += '</optgroup>'; k = w.k; o += '<optgroup label="' + MESES[w.mes] + ' ' + w.y + '">'; }
        var sel = l === p.base; if (sel) hay = true;
        o += '<option value="' + l + '"' + (sel ? ' selected' : '') + '>' + esc(w.txt) + '</option>';
      });
      o += '</optgroup>';
      if (!hay) o = '<option value="' + p.base + '" selected>' + baseL.getDate() + '/' + (baseL.getMonth() + 1) + '/' + baseL.getFullYear() + '</option>' + o;
      return '<label style="display:flex;align-items:center;gap:8px;margin:0 0 8px;font-size:.8rem;color:var(--text2)">La «1ª semana» es la del ' +
        '<select data-k="base" onchange="planCambiarBase()" style="' + inp + '">' + o + '</select></label>';
    })() +
    '<div style="font-size:.72rem;color:var(--text2);margin-bottom:6px">«1ª semana» es el turno que hace cada uno esa semana; a partir de ahí rota solo. Encargados: abre → mediodía → cierra. Camareros: mañana → mediodía → noche. Cocina: mañana / noche. «Cocina» marca quién puede cubrirla cuando falta cocinero. ' +
      '«Abre» es quien entra siempre a la primera hora. Nunca se abre de uno en uno: con él entra un encargado, y si ese día él no está, abre el encargado con otro. Si sólo queda un encargado libre, ese cierra y abren dos de los demás.</div>' +
    (function(){ pd = estrecho ? '2px 1px' : '3px'; return ''; })() +
    '<div style="overflow-x:auto"><table style="border-collapse:collapse;width:100%;font-size:.8rem">' +
    '<tr style="color:var(--text2);font-size:.68rem;text-align:left"><th style="padding:' + pd + '">Nombre</th><th style="padding:' + pd + '">Grupo</th><th style="padding:' + pd + '">Festivo</th><th style="padding:' + pd + '">1ª semana</th><th style="padding:' + pd + '" title="Puede cubrir la cocina cuando falta cocinero">Cocina</th><th style="padding:' + pd + '" title="Siempre que trabaje, entra a la primera hora">Abre</th><th style="padding:' + pd + '"></th></tr>';
  lista.forEach(function(s){
    var g = p.gente[s.id];
    var tipo0 = planTipo(g, sem0) || 'man';
    h += '<tr data-pid="' + s.id + '"><td style="padding:' + pd + ';white-space:nowrap;color:' + RCOL[s.role] + ';font-weight:600;font-size:' + (estrecho ? '.72rem' : '.8rem') + ';max-width:' + (estrecho ? '62px' : 'none') + ';overflow:hidden;text-overflow:ellipsis">' + esc(s.name) + '</td>' +
      '<td style="padding:' + pd + '"><select data-k="grupo" style="' + inp + '">' + Object.keys(PLAN_GRUPOS).map(function(k){
        return '<option value="' + k + '"' + (g.grupo === k ? ' selected' : '') + '>' + PLAN_GRUPOS[k] + '</option>'; }).join('') + '</select></td>' +
      '<td style="padding:' + pd + '"><select data-k="fest" style="' + inp + '">' + dsel(g.fest) + '</select></td>' +
      '<td style="padding:' + pd + '">' +
        '<select data-k="ini" style="' + inp + (g.grupo === 'fijo' || g.grupo === 'no' ? ';display:none' : '') + '">' + Object.keys(PLAN_TIPOS).map(function(k){
          if (g.grupo === 'coc' && k === 'med') return '';
          return '<option value="' + k + '"' + (tipo0 === k ? ' selected' : '') + '>' + PLAN_TIPOS[k] + '</option>'; }).join('') + '</select>' +
        (s.fijo && s.fijo.ini && s.fijo.fin
          ? '<span data-k="fijoTxt" style="font-size:.74rem;color:var(--text2);white-space:nowrap' + (g.grupo === 'fijo' ? '' : ';display:none') + '" title="El de Personal">' + esc(s.fijo.ini) + '–' + esc(s.fijo.fin) + '</span>'
          : '<select data-k="fijoH" style="' + inp + (g.grupo === 'fijo' ? '' : ';display:none') + '">' + ENT_HORAS.map(function(hh){
              return '<option value="' + hh + '"' + (fijoHora(g, p) === hh ? ' selected' : '') + '>Entra ' + dosD(hh) + ':00</option>'; }).join('') + '</select>') +
      '</td>' +
      '<td style="padding:' + pd + ';text-align:center"><input type="checkbox" data-k="cubreCoc" title="Puede cubrir la cocina"' +
        (g.cubreCoc ? ' checked' : '') + ((g.grupo === 'coc' || g.grupo === 'enccoc') ? ' disabled' : '') + ' style="width:18px;height:18px;accent-color:#c9a84c"></td>' +
      '<td style="padding:' + pd + ';text-align:center"><input type="checkbox" data-k="abre" title="Siempre que trabaje, entra a la primera hora"' +
        (g.abre ? ' checked' : '') + ' style="width:18px;height:18px;accent-color:#5dca82"></td>' +
      '<td style="padding:' + pd + ';text-align:center"><button type="button" class="bs" title="Festivo 2, jornada, horas a la semana y horario propio" onclick="planVerMas(\'' + s.id + '\')" style="padding:3px 8px;font-size:.74rem' + (planTieneMas(g) ? ';color:var(--gold2);border-color:var(--gold)' : '') + '">Más' + (g.pet && g.pet.length ? ' · ' + g.pet.length : '') + '</button></td></tr>' +
      planFilaMas(s, g, inp);
  });
  h += '</table></div>' +

    '<div style="' + tit + '">Cuántos entran a cada hora</div>' +
    '<div style="font-size:.72rem;color:var(--text2);margin-bottom:6px">Pon cuántos entran a cada hora, los encargados aparte. Cada uno hace sus horas seguidas (encargados ' + SCFG[curS].eH + ' h, los demás ' + SCFG[curS].rH + ' h, ' + SCFG[curS].lbl.toLowerCase() + '). ' +
      'Siempre cierra un encargado: si su hora no le deja salir justo al cierre (' + (curS === 'invierno' ? 'las 3' : 'la 1') + '), entra a la hora que haga falta. ' +
      'Debajo sale cuántos habrá trabajando. En «Personal trabajando» se marcan en rojo las horas que se quedan cortas.</div>' +
    (function(){
      var rej = function(attr, ent, color, titulo){
        return '<div style="font-size:.7rem;font-weight:700;color:' + color + ';margin:8px 0 4px">' + titulo + '</div>' +
          '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(52px,1fr));gap:5px">' +
          ENT_HORAS.map(function(h){
            var cede = (p.ceden || {})[h];
            return '<label style="display:flex;flex-direction:column;align-items:center;gap:2px;font-size:.66rem;color:' + (h < 7 ? '#c090e8' : 'var(--text2)') + '">' + dosD(h) + ':00' +
              '<input type="number" min="0" max="20" ' + attr + '="' + h + '" value="' + (+ent[h] || 0) + '" style="' + inp + ';width:100%;text-align:center' + ((+ent[h] || 0) ? ';border-color:' + color : '') + '">' +
              (attr === 'data-e'
                ? '<span title="Si un día falta gente, el hueco se deja en las horas marcadas así. Las demás se cubren siempre." ' +
                    'title="Si falta gente, a esta hora puede quedarse uno menos: el hueco se deja aquí antes que en otra hora" ' +
                    'style="font-size:.6rem;color:' + (cede ? '#e8a84c' : 'var(--border)') + '">' +
                    '<input type="checkbox" data-cede="' + h + '"' + (cede ? ' checked' : '') + ' onchange="this.parentNode.style.color=this.checked?\'#e8a84c\':\'var(--border)\'" style="width:13px;height:13px;accent-color:#e8a84c;vertical-align:-2px"> cede</span>'
                : '') + '</label>';
          }).join('') + '</div>';
      };
      return rej('data-ee', planEntEnc(p), 'var(--enc)', 'Encargados') + rej('data-e', planEntOtros(p), 'var(--cam)', 'Camareros y cocina');
    })() +
    '<div style="font-size:.66rem;color:var(--gold);text-transform:uppercase;letter-spacing:.07em;margin:10px 0 4px;font-weight:700">Habrá trabajando</div>' +
    '<div id="plan-habra" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(40px,1fr));gap:4px"></div>' +
    '<label style="display:flex;align-items:center;gap:6px;color:var(--text2);font-size:.78rem;margin-top:10px">Descanso mínimo entre turnos (h)' +
      '<input type="number" min="0" max="16" data-n="descanso" value="' + p.descanso + '" style="' + inp + ';width:56px"></label>' +

    planReglasHtml(p, lista, inp, tit) +
    planHerramientasHtml(lista, inp, tit) +
    '<div style="' + tit + '">Borrar una semana</div>' +
    '<div style="font-size:.72rem;color:var(--text2);margin-bottom:6px">Quita los turnos y festivos de todos esa semana. Las vacaciones, bajas y ausencias se quedan.</div>' +
    '<div style="display:flex;gap:6px;flex-wrap:wrap">' + planSemanas().map(function(w, i){
      return '<button class="bs" style="color:#e87c6f;border-color:#e87c6f;padding:6px 10px;font-size:.76rem" onclick="planBorrarSemana(' + i + ')">&#128465; ' + esc(w.txt) + '</button>';
    }).join('') + '</div>' +
    '<div style="margin-top:8px"><button class="bs" style="background:#c0392b;border-color:#c0392b;color:#fff;font-weight:700;padding:8px 14px;font-size:.8rem" ' +
      'onclick="vaciarMesEntero()" title="Quita los turnos de todo el mes. Las fiestas, vacaciones, bajas y ausencias se quedan">&#128465; Vaciar todo el mes</button>' +
      ' <span style="font-size:.7rem;color:var(--text2)">solo los turnos: fiestas, vacaciones, bajas y ausencias se quedan</span></div>' +
    '<div id="plan-res" style="margin-top:12px;font-size:.78rem;line-height:1.5"></div>' +
    '<div class="mact" style="margin-top:12px;flex-wrap:wrap">' +
      '<button class="bp" onclick="planRellenar()">&#129668; ' + (planModo === 'semana'
          ? 'Rellenar la semana del ' + esc(planSemanasLargo()[planDesde()].txt)
          : 'Rellenar desde el ' + dias[0].d + ' ' + MESES[dias[0].m].slice(0,3).toLowerCase() + ' hasta fin de ' + MESES[new Date(curY, curM + planHasta(), 1).getMonth()].toLowerCase()) + '</button>' +
      '<button class="bs" id="plan-deshacer" onclick="planDeshacerYa()"' + (planDeshacer ? '' : ' style="display:none"') + '>Deshacer</button>' +
      '<button class="bs" onclick="guardarPlan(leerPlanDeLaVentana());toast(\'Reglas guardadas\')">Guardar reglas</button>' +
      '<button class="bs" onclick="cerrarPlan()">Cerrar</button>' +
    '</div>';
  document.getElementById('plan-cuerpo').innerHTML = h;
  if (typeof planLadoAplicar === 'function') planLadoAplicar();
  planPintarHabra();
  document.querySelectorAll('#plan-cuerpo input[data-e], #plan-cuerpo input[data-ee]').forEach(function(i){ i.addEventListener('input', planPintarHabra); });
  document.querySelectorAll('#plan-cuerpo select[data-k="grupo"]').forEach(function(sel){
    sel.addEventListener('change', function(){
      var tr = sel.closest('tr');
      tr.querySelector('[data-k="ini"]').style.display = (sel.value === 'fijo' || sel.value === 'no') ? 'none' : '';
      var fx = tr.querySelector('[data-k="fijoH"]') || tr.querySelector('[data-k="fijoTxt"]');
      if (fx) fx.style.display = sel.value === 'fijo' ? '' : 'none';
    });
  });
  guardarPlan(p);
}

/* Debajo de las entradas: cuántos habrá a cada hora, contando la
   jornada de los camareros (los encargados hacen una hora más). */
function planPintarHabra(){
  var caja = document.getElementById('plan-habra'); if (!caja) return;
  var ent = {}, entE = {};
  document.querySelectorAll('#plan-cuerpo input[data-e]').forEach(function(i){ ent[i.dataset.e] = Math.max(0, parseInt(i.value, 10) || 0); });
  document.querySelectorAll('#plan-cuerpo input[data-ee]').forEach(function(i){ entE[i.dataset.ee] = Math.max(0, parseInt(i.value, 10) || 0); });
  var t1 = trabajandoDe(ent, SCFG[curS].rH), t2 = trabajandoDe(entE, SCFG[curS].eH), t = {};
  PLAN_HORAS.forEach(function(h){ t[h] = (t1[h] || 0) + (t2[h] || 0); });
  caja.innerHTML = PLAN_HORAS.map(function(h){
    var n = t[h], mad = h <= 3;
    return '<div style="text-align:center;font-size:.62rem;color:' + (mad ? '#c090e8' : 'var(--text2)') + '">' + dosD(h) +
      '<div style="font-size:.86rem;font-weight:700;padding:3px 0;border-radius:6px;background:' + (n ? 'rgba(201,168,76,' + Math.min(.12 + n * .1, .6) + ')' : 'var(--surface2)') + ';color:' + (n ? 'var(--text)' : 'var(--text2)') + '">' + n + '</div></div>';
  }).join('');
}

/* Lee la ventana. La «primera semana» se guarda como la del lunes en
   que empieza el mes que se está viendo, y desde ahí se rota. */
function leerPlanDeLaVentana(){
  var p = cargarPlan();
  var cuerpo = document.getElementById('plan-cuerpo');
  if (!cuerpo) return p;
  cuerpo.querySelectorAll('input[data-n]').forEach(function(i){ p[i.dataset.n] = Math.max(0, parseInt(i.value, 10) || 0); });
  planEntradas(p);
  if (cuerpo.querySelector('input[data-ee]')) {
    p.entradas = {}; p.entEnc = {}; p.split = true;
    cuerpo.querySelectorAll('input[data-ee]').forEach(function(i){ var v = Math.max(0, parseInt(i.value, 10) || 0); if (v) p.entEnc[i.dataset.ee] = v; });
  }
  cuerpo.querySelectorAll('input[data-e]').forEach(function(i){ p.entradas[i.dataset.e] = Math.max(0, parseInt(i.value, 10) || 0); });
  /* Las horas que pueden quedarse cortas cuando falta gente */
  if (cuerpo.querySelector('input[data-cede]')) {
    p.ceden = {};
    cuerpo.querySelectorAll('input[data-cede]').forEach(function(i){ if (i.checked) p.ceden[i.dataset.cede] = 1; });
  }
  /* La «1ª semana» es la que el usuario elija; si no ha elegido ninguna,
     la primera del rango. */
  var selb = cuerpo.querySelector('[data-k="base"]');
  if (selb && selb.value) p.base = selb.value;
  else if (!p.base) { var dias = planDiasDesde(); p.base = isoDe(lunesDe(new Date(dias[0].y, dias[0].m, dias[0].d))); }
  planLeerReglas(cuerpo, p);
  cuerpo.querySelectorAll('tr[data-pid]').forEach(function(tr){
    var sid = tr.dataset.pid, g = p.gente[sid] || {};
    g.grupo = tr.querySelector('[data-k="grupo"]').value;
    g.fest = parseInt(tr.querySelector('[data-k="fest"]').value, 10);
    g.sinFiesta = g.fest < 0;   /* «—» puesto a mano: sin fiesta a propósito */
    /* y se queda también en Personal, que es de donde salen los festivos solos */
    var per = personaDe(sid);
    if (per) {
      per.fijo = per.fijo || {ini:'', fin:'', libra:''};
      var nuevo = g.fest >= 0 ? String(g.fest) : '';
      if (String(per.fijo.libra) !== nuevo) { var ant = per.fijo.libra; per.fijo.libra = nuevo; moverLibra(sid, ant); festivosAdelante(); }
    }
    g.ini = tr.querySelector('[data-k="ini"]').value || 'man';
    if (g.grupo === 'coc' && g.ini === 'med') g.ini = 'man';
    var fh = tr.querySelector('[data-k="fijoH"]'); if (fh) g.fijoH = parseInt(fh.value, 10);
    g.cubreCoc = !!tr.querySelector('[data-k="cubreCoc"]').checked;
    var ab = tr.querySelector('[data-k="abre"]'); g.abre = !!(ab && ab.checked);
    planLeerMas(cuerpo, sid, g);
    g._puesto = 1; g._previo = 1;
    p.gente[sid] = g;
  });
  return p;
}

/* ── Herramientas: copiar semanas, cambiar turnos y revisar ─────── */
/* Semanas desde dos meses antes del que se ve hasta los que se pueden
   rellenar, cada una con su lunes. */
function planSemanasTodas(){
  var out = [], vistos = {};
  for (var k = -2; k <= PLAN_ADELANTE; k++) {
    var f = new Date(curY, curM + k, 1);
    planSemanasDe(f.getFullYear(), f.getMonth()).forEach(function(w){
      var l = isoDe(new Date(w.dias[0].y, w.dias[0].m, w.dias[0].d));
      if (vistos[l]) return; vistos[l] = 1;
      w.lunes = l; w.mes = f.getMonth(); w.y = f.getFullYear(); out.push(w);
    });
  }
  return out;
}
function planHerramientasHtml(lista, inp, tit){
  var sem = planSemanasTodas();
  var hoyL = isoDe(lunesDe(new Date()));
  var actual = sem.findIndex ? sem.findIndex(function(w){ return w.lunes === hoyL; }) : -1;
  if (actual < 0) actual = 0;
  var opts = function(sel){
    var o = '', mes = -1;
    sem.forEach(function(w, i){
      if (w.mes !== mes) { if (mes >= 0) o += '</optgroup>'; mes = w.mes; o += '<optgroup label="' + MESES[w.mes] + ' ' + w.y + '">'; }
      o += '<option value="' + i + '"' + (i === sel ? ' selected' : '') + '>' + esc(w.txt) + '</option>';
    });
    return o + '</optgroup>';
  };
  /* Con «—» delante se puede dejar la herramienta sin nadie puesto,
     como las parejas de No coinciden. */
  var gente = '<option value="">—</option>' +
    lista.map(function(s){ return '<option value="' + s.id + '">' + esc(s.name) + '</option>'; }).join('');
  var fila = 'display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-top:6px;font-size:.78rem;color:var(--text2)';
  var btn = 'padding:6px 12px;font-size:.76rem;color:var(--gold2);border-color:var(--gold)';
  return '<div style="' + tit + '">Herramientas</div>' +
    /* Copiar una semana */
    '<div style="font-size:.78rem;color:var(--text);margin-top:4px">📋 Copiar una semana</div>' +
    '<div style="font-size:.7rem;color:var(--text2)">Pone los turnos y festivos de una semana en otra (o en varias seguidas). Las vacaciones, bajas y ausencias no se copian ni se pisan.</div>' +
    '<div style="' + fila + '">De la semana del <select id="hc-de" style="' + inp + ';width:auto">' + opts(Math.max(0, actual - 1)) + '</select>' +
      'a la del <select id="hc-a" style="' + inp + ';width:auto">' + opts(actual + 1 < sem.length ? actual + 1 : actual) + '</select>' +
      'y <input id="hc-n" type="number" min="1" max="12" value="1" style="' + inp + ';width:52px"> semana(s)</div>' +
    '<div style="' + fila + '"><label style="display:flex;align-items:center;gap:5px"><input type="checkbox" id="hc-pisar" style="width:16px;height:16px;accent-color:#c9a84c">Cambiar también los días que ya tienen turno</label>' +
      '<button type="button" class="bs" style="' + btn + '" onclick="planCopiarSemana()">Copiar</button></div>' +
    /* Cambiar turnos */
    '<div style="font-size:.78rem;color:var(--text);margin-top:14px">🔄 Cambiar turnos entre dos</div>' +
    '<div style="font-size:.7rem;color:var(--text2)">Para cuando se cambian el turno entre ellos: el turno de uno pasa al otro, ese día o entre dos fechas. Solo cambia el turno: si uno libra o tiene vacaciones, baja o ausencia, ese día se queda como está.</div>' +
    '<div style="' + fila + '"><select id="hx-a" style="' + inp + ';width:auto">' + gente + '</select> y ' +
      '<select id="hx-b" style="' + inp + ';width:auto">' + gente + '</select></div>' +
    '<div style="' + fila + '">del <input id="hx-d1" type="date" value="' + isoDe(new Date()) + '" style="' + inp + ';width:auto"> al ' +
      '<input id="hx-d2" type="date" style="' + inp + ';width:auto"> <span style="font-size:.68rem">(vacío = solo ese día)</span>' +
      '<button type="button" class="bs" style="' + btn + '" onclick="planCambiarTurnos()">Cambiar</button></div>' +
    /* Revisar */
    '<div style="font-size:.78rem;color:var(--text);margin-top:14px">🔍 Revisar el horario</div>' +
    '<div style="font-size:.7rem;color:var(--text2)">Repasa lo que ya está puesto (también lo que has tocado a mano) desde la semana elegida arriba hasta fin del mes elegido, con las reglas y peticiones de esta ventana, sin cambiar nada.</div>' +
    '<div style="' + fila + '"><button type="button" class="bs" style="' + btn + '" onclick="planRevisar()">Revisar</button></div>';
}
function planHerrResultado(html, deshacer){
  var caja = document.getElementById('plan-res'); if (caja) { caja.innerHTML = html; caja.scrollIntoView({block:'nearest'}); }
  var bd = document.getElementById('plan-deshacer'); if (bd && deshacer) bd.style.display = '';
}
var PLAN_PERSONALES = {vacaciones:1, baja:1, ausencia:1};
function planCopiarSemana(){
  var sem = planSemanasTodas();
  var de = sem[+document.getElementById('hc-de').value], a0 = +document.getElementById('hc-a').value;
  var n = Math.max(1, Math.min(12, parseInt(document.getElementById('hc-n').value, 10) || 1));
  var pisar = document.getElementById('hc-pisar').checked;
  if (!de || !sem[a0]) return;
  planDeshacer = JSON.stringify(sched);
  var gente = visibleStaff(), puestos = 0, dest = [];
  var l0 = deIso(de.lunes);
  for (var k = 0; k < n; k++) {
    var la = deIso(sem[a0].lunes); la.setDate(la.getDate() + 7 * k);
    if (isoDe(la) === de.lunes) continue;
    dest.push(la.getDate() + '/' + (la.getMonth() + 1));
    for (var i = 0; i < 7; i++) {
      var fo = new Date(l0.getFullYear(), l0.getMonth(), l0.getDate() + i);
      var fd = new Date(la.getFullYear(), la.getMonth(), la.getDate() + i);
      var dO = {y:fo.getFullYear(), m:fo.getMonth(), d:fo.getDate()}, dD = {y:fd.getFullYear(), m:fd.getMonth(), d:fd.getDate()};
      gente.forEach(function(s){
        var co = celdaDe(s.id, dO), cd = celdaDe(s.id, dD);
        if (!co || PLAN_PERSONALES[co.estado]) return;
        if (cd && (PLAN_PERSONALES[cd.estado] || !pisar)) return;
        if (!sched[dD.y]) sched[dD.y] = {};
        if (!sched[dD.y][dD.m]) sched[dD.y][dD.m] = {};
        if (!sched[dD.y][dD.m][s.id]) sched[dD.y][dD.m][s.id] = {};
        sched[dD.y][dD.m][s.id][dD.d] = JSON.parse(JSON.stringify(co));
        puestos++;
      });
    }
  }
  save(); renderAll();
  planHerrResultado('<b style="color:var(--gold2)">Copiada la semana del ' + esc(de.txt) + '</b> a la' + (dest.length > 1 ? 's' : '') + ' del ' + dest.join(', ') + ': ' + puestos + ' días puestos.' +
    (pisar ? '' : ' Los días que ya tenían algo se han dejado como estaban.') + ' Si no es lo que querías, dale a Deshacer.', true);
  toast(puestos + ' días copiados');
}
function planCambiarTurnos(){
  var a = document.getElementById('hx-a').value, b = document.getElementById('hx-b').value;
  var d1 = document.getElementById('hx-d1').value, d2 = document.getElementById('hx-d2').value || d1;
  if (!a || !b) { toast('Elige las dos personas'); return; }
  if (!d1) { toast('Pon el día'); return; }
  if (a === b) { toast('Elige dos personas distintas'); return; }
  var f1 = deIso(d1), f2 = deIso(d2); if (f2 < f1) { var t = f1; f1 = f2; f2 = t; }
  planDeshacer = JSON.stringify(sched);
  var n = 0, lineas = [], saltados = [];
  function ponerC(sid, dia, c){
    if (!sched[dia.y]) sched[dia.y] = {};
    if (!sched[dia.y][dia.m]) sched[dia.y][dia.m] = {};
    if (!sched[dia.y][dia.m][sid]) sched[dia.y][dia.m][sid] = {};
    if (c) sched[dia.y][dia.m][sid][dia.d] = c; else delete sched[dia.y][dia.m][sid][dia.d];
  }
  var txt = function(c){ return !c ? 'nada' : c.estado === 'trabajo' && c.inicio ? textoTurno(c) : c.estado; };
  for (var f = new Date(f1); f <= f2; f.setDate(f.getDate() + 1)) {
    var dia = {y:f.getFullYear(), m:f.getMonth(), d:f.getDate()};
    var ca = celdaDe(a, dia), cb = celdaDe(b, dia);
    if (!ca && !cb) continue;
    var et2 = DC_FULL[f.getDay()] + ' ' + f.getDate() + '/' + (f.getMonth() + 1) + ': ';
    /* Se cambia el turno, no la fiesta. Si uno de los dos libra, tiene
       vacaciones, baja o ausencia, ese día se queda como está: el día
       libre es suyo y no se le pasa a nadie. */
    var trabA = ca && ca.estado === 'trabajo' && ca.inicio, trabB = cb && cb.estado === 'trabajo' && cb.inicio;
    if (!trabA || !trabB) {
      var quien = !trabA && !trabB ? 'ninguno de los dos trabaja'
                : !trabA ? nombrePet(a) + ' ' + txt(ca)
                : nombrePet(b) + ' ' + txt(cb);
      saltados.push(et2 + 'sin cambiar, ' + quien);
      continue;
    }
    ponerC(a, dia, JSON.parse(JSON.stringify(cb)));
    ponerC(b, dia, JSON.parse(JSON.stringify(ca)));
    n++;
    lineas.push(et2 + nombrePet(a) + ' → ' + txt(cb) + ', ' + nombrePet(b) + ' → ' + txt(ca));
  }
  save(); renderAll();
  var cola = saltados.length ? '<div style="color:var(--text2);margin-top:6px">' + saltados.map(esc).join('<br>') + '</div>' : '';
  planHerrResultado(n ? '<b style="color:var(--gold2)">Turnos cambiados</b> entre ' + esc(nombrePet(a)) + ' y ' + esc(nombrePet(b)) + ':<br>' + lineas.map(esc).join('<br>') + cola + '<br>Si no es lo que querías, dale a Deshacer.'
                      : 'No he cambiado nada: hace falta que los dos trabajen ese día.' + cola, n > 0);
  if (n) toast('Turnos cambiados');
}
/* Repasa lo que hay puesto con las reglas y peticiones, sin tocar nada. */
function planRevisar(){
  var p = leerPlanDeLaVentana();
  var lista = planPersonas(p);
  var dias = planDiasDesde();
  var E = horasDeEntrada(p); if (!E.length) E = [7];
  var DESC = (+p.descanso || 0) * 60, MAXSEG = +p.maxSeguidos || 0;
  var av = [];
  function cel(sid, d){ var c = celdaDe(sid, d); return c && c.estado === 'trabajo' && c.inicio && c.fin ? c : null; }
  function tramo(c){ var a = aMin(c.inicio), b = aMin(c.fin); if (b <= a) b += 1440; if (c.inicio2 && c.fin2) { var a2 = aMin(c.inicio2), b2 = aMin(c.fin2); if (b2 <= a2) b2 += 1440; b = Math.max(b, b2); } return [a, b]; }
  function otro(d, k){ var f = new Date(d.y, d.m, d.d + k); return {y:f.getFullYear(), m:f.getMonth(), d:f.getDate()}; }
  dias.forEach(function(dia){
    var fecha = new Date(dia.y, dia.m, dia.d), et = DC_FULL[fecha.getDay()] + ' ' + fecha.getDate() + '/' + (fecha.getMonth() + 1) + ': ';
    var CIERRE = temporadaDia(dia) === 'invierno' ? 27*60 : 25*60;
    var ceR = cierreEspecial(dia); if (ceR > 0) CIERRE = ceR;
    var encT = 0, encA = false, encC = false, otroC = false, cocD = false, cocN = false, hayAlguien = false, hor = {};
    var abreOk = false, abrenN = 0, abreFalla = [], manN = 0, com13 = 0, com14 = 0;
    var MIN_MAN = p.minMan == null ? 3 : (+p.minMan || 0);
    var COMIDAS = p.comidas == null ? 4 : (+p.comidas || 0);
    lista.forEach(function(s){
      var g = p.gente[s.id] || {}; if (g.grupo === 'no') return;
      var c = cel(s.id, dia);
      /* descanso con el día de antes */
      var ant = cel(s.id, otro(dia, -1));
      if (c && ant && aMin(c.inicio) + 1440 - tramo(ant)[1] < DESC) av.push(et + s.name + ' descansa menos de ' + p.descanso + ' h desde el día anterior');
      /* días seguidos */
      if (c && MAXSEG) { var r = 1; for (var k = 1; k <= 31; k++) { if (cel(s.id, otro(dia, -k))) r++; else break; } if (r === MAXSEG + 1) av.push(et + s.name + ' lleva más de ' + MAXSEG + ' días seguidos'); }
      /* peticiones */
      var pets = petActivas(g, fecha);
      pets.forEach(function(x){
        if (x.t === 'libre') { if (c) av.push(et + s.name + ' trabaja y pidió librar' + (x.nota ? ' (' + x.nota + ')' : '')); return; }
        if (!c) return;
        var t = tramo(c);
        if (!petDeja(x, {a:t[0], b:t[1]}, E, CIERRE)) av.push(et + s.name + ' no cumple «' + petTexto(x) + '»');
      });
      if (!c) return;
      hayAlguien = true;
      var t2 = tramo(c); hor[s.id] = t2;
      /* Las horas de la temporada: verano 8 y 9 los encargados,
         invierno 9 y 10. Se salta a quien tenga jornada propia puesta. */
      if (!(+g.jornada > 0) && g.grupo !== 'fijo') {
        var Ht = horasDe(s, temporadaDia(dia)), Hr = Math.round((t2[1] - t2[0]) / 6) / 10;
        if (Math.abs(Hr - Ht) > 0.01) av.push(et + s.name + ' hace ' + Hr + ' h y le tocan ' + Ht);
      }
      var esEnc = g.grupo === 'enc' || g.grupo === 'enccoc', esCoc = g.grupo === 'coc' || g.grupo === 'enccoc';
      if (t2[0] < 11 * 60) manN++;
      if (t2[0] <= 13*60 && t2[1] > 13*60) com13++;
      if (t2[0] <= 14*60 && t2[1] > 14*60) com14++;
      if (t2[0] <= E[0] * 60) { abrenN++; if (g.abre) abreOk = true; }
      else if (g.abre) abreFalla.push(s.name);
      if (esEnc) { encT++; if (t2[0] <= E[0] * 60) encA = true; if (t2[1] >= CIERRE - 1) encC = true; }
      else if (t2[1] >= CIERRE - 1) otroC = true;
      if ((esCoc || (g.cubreCoc && c.nota === 'Cocina')) && t2[0] <= 13*60 && t2[1] >= 15*60) cocD = true;
      if ((esCoc || (g.cubreCoc && c.nota === 'Cocina')) && t2[1] >= 23*60) cocN = true;
    });
    if (!hayAlguien) return;
    var f = [];
    if (!encC) f.push('no cierra ningún encargado');
    if (!abrenN) f.push('no abre nadie a las ' + E[0] + ' h');
    if (MIN_MAN && manN < MIN_MAN) f.push('por la mañana solo hay ' + manN + ' y tienen que ser ' + MIN_MAN);
    if (COMIDAS && Math.min(com13, com14) < COMIDAS) f.push('en las comidas solo hay ' + Math.min(com13, com14) + ' y tienen que ser ' + COMIDAS);
    else if (abrenN < 2) f.push('a las ' + E[0] + ' h abre uno solo');
    if (abrenN && !abreOk && abreFalla.length) f.push(abreFalla.join(' y ') + ' no abre');
    if (encT >= 2 && !encA) f.push('no abre ningún encargado');
    if (!otroC) f.push('el encargado cierra solo');
    if (!cocD) f.push('sin cocina a mediodía');
    if (!cocN) f.push('sin cocina por la noche');
    (p.noCoinciden || []).forEach(function(par){
      var fuera = par.map(function(sid){ var c = celdaDe(sid, dia); return !!(c && c.estado && c.estado !== 'trabajo' && c.estado !== 'libre'); });
      if (fuera[0] && fuera[1]) f.push(nombrePet(par[0]) + ' y ' + nombrePet(par[1]) + ' libran a la vez');
    });
    var cocH = lista.filter(function(s){ var g = p.gente && p.gente[s.id]; return g && (g.grupo === 'coc' || g.grupo === 'enccoc') && hor[s.id]; });
    for (var q1 = 0; q1 < cocH.length; q1++) for (var q2 = q1 + 1; q2 < cocH.length; q2++) {
      var H1 = hor[cocH[q1].id], H2 = hor[cocH[q2].id];
      if (Math.min(H1[1], H2[1]) - Math.max(H1[0], H2[0]) > 120) f.push(cocH[q1].name + ' y ' + cocH[q2].name + ' coinciden en cocina');
    }
    lista.forEach(function(s){
      petActivas(p.gente[s.id], fecha).forEach(function(x){
        if (x.t !== 'noCoincide' || !hor[s.id] || !hor[x.con]) return;
        var A = hor[s.id], B = hor[x.con];
        if (Math.min(A[1], B[1]) - Math.max(A[0], B[0]) >= 60) f.push(s.name + ' coincide con ' + nombrePet(x.con) + ' (pidió que no)');
      });
    });
    if (f.length) av.push(et + f.join(', '));
  });
  var res = planResumen(p, lista, dias, av);
  var d0 = dias[0], d9 = dias[dias.length - 1];
  planHerrResultado('<b style="color:var(--gold2)">Revisado del ' + d0.d + '/' + (d0.m + 1) + ' al ' + d9.d + '/' + (d9.m + 1) + '</b>' +
    (av.length ? ' · ' + av.length + ' cosas para mirar' : ' · todo en orden ✓') + res +
    (av.length ? '<div style="margin-top:6px;color:#e8a020">' + av.map(esc).join('<br>') + '</div>' : ''), false);
}

/* ── Peticiones de cada persona ─────────────────────────────────── */
/* Lo que pide cada uno, siempre o para unos días: que no abra, que no
   haga noche, que salga antes por el médico, que libre un día, que no
   coincida con alguien... Solo cuentan en los días que se rellenan
   (lo que ya está puesto no se toca). */
var PET_TIPOS = {
  libre:'Libra ese día', trabaja:'No libra ese día', noAbre:'No abre', noCierra:'No cierra',
  noMan:'No de mañana', noMed:'No de mediodía', noNoc:'No de noche',
  desde:'No entra antes de las', hasta:'Sale como tarde a las',
  entra:'Entra a las', noEntra:'No entra a las',
  noCoincide:'No coincide con', coincide:'Coincide con',
  otra:'Otra (solo nota)'
};
function petConHora(t){ return t === 'desde' || t === 'hasta' || t === 'entra' || t === 'noEntra'; }
var PET_CUANDO = {siempre:'Siempre', dia:'Un día', semana:'Esa semana', rango:'Entre fechas'};
/* «No cierra, salvo si libra…»: ese día sí puede cerrar si alguno de
   los de la lista libra (su fiesta). Se mira lo puesto en el horario y,
   si aún no hay nada, su día de fiesta de la ventana. */
var petPlanRef = null;
function petSalvoLibra(ids, fecha){
  var dia = {y:fecha.getFullYear(), m:fecha.getMonth(), d:fecha.getDate()};
  return ids.some(function(id){
    var c = gcAt(id, dia);
    if (c && c.estado) return c.estado === 'festivo' || c.estado === 'libre';
    var g = petPlanRef && petPlanRef.gente && petPlanRef.gente[id];
    return !!(g && g.fest != null && g.fest !== '' && +g.fest === fecha.getDay());
  });
}
function petActivas(g, fecha){
  return (g && g.pet || []).filter(function(x){
    if (!x || !x.t) return false;
    if (x.t === 'noCierra' && x.salvo && x.salvo.length && petSalvoLibra(x.salvo, fecha)) return false;
    if (x.dow != null && x.dow !== '' && +x.dow !== fecha.getDay()) return false;   /* solo ese día de la semana */
    if (x.cu === 'siempre' || !x.cu) return true;
    if (!x.d1) return false;
    var d1 = deIso(x.d1);
    if (x.cu === 'dia') return isoDe(fecha) === x.d1;
    if (x.cu === 'semana') return isoDe(lunesDe(fecha)) === isoDe(lunesDe(d1));
    if (x.cu === 'rango') { var d2 = x.d2 ? deIso(x.d2) : d1; return fecha >= d1 && fecha <= d2; }
    return false;
  });
}
/* ¿Le vale ese turno con esa petición? */
function petDeja(x, t, E, CIERRE){
  var cat = t.a < 11*60 ? 'man' : t.a < 15*60 ? 'med' : 'noc';
  if (x.t === 'noAbre')   return t.a > E[0] * 60;
  /* Ni cerrar ni quedarse de noche pasada la medianoche */
  /* Puede quedarse tarde; lo que no hace es cerrar (salvo que libre otro encargado) */
  if (x.t === 'noCierra') return t.b < CIERRE - 1;
  if (x.t === 'noMan')    return cat !== 'man';
  if (x.t === 'noMed')    return cat !== 'med';
  if (x.t === 'noNoc')    return cat !== 'noc';
  if (x.t === 'desde' && x.h) { var m = aMin(x.h); if (m < 7*60) m += 1440; return t.a >= m; }
  if (x.t === 'entra' && x.h) { var m3 = aMin(x.h); if (m3 < 7*60) m3 += 1440; return t.a === m3; }
  if (x.t === 'noEntra' && x.h) { var m4 = aMin(x.h); if (m4 < 7*60) m4 += 1440; return t.a !== m4; }
  if (x.t === 'hasta' && x.h) { var m2 = aMin(x.h); if (m2 < 7*60) m2 += 1440; return t.b <= m2; }
  return true;
}
function petFecha(iso){ if (!iso) return '?'; var d = deIso(iso); return d.getDate() + '/' + (d.getMonth() + 1); }
function petTexto(x){
  var t = x.t === 'libre' ? 'Libra' : x.t === 'trabaja' ? 'No libra' : (PET_TIPOS[x.t] || x.t);
  if (petConHora(x.t)) t += ' ' + (x.h || '?');
  if (x.t === 'otra') t = 'Nota';
  if (x.t === 'noCoincide' || x.t === 'coincide') t += ' ' + nombrePet(x.con);
  if (x.t === 'noCierra' && x.salvo && x.salvo.length) t += ' (salvo si libra ' + x.salvo.map(nombrePet).join(' o ') + ')';
  var c = x.cu === 'dia' ? ' el ' + petFecha(x.d1) :
          x.cu === 'semana' ? ' la semana del ' + petFecha(isoDe(lunesDe(deIso(x.d1 || isoDe(new Date()))))) :
          x.cu === 'rango' ? ' del ' + petFecha(x.d1) + ' al ' + petFecha(x.d2 || x.d1) : ' siempre';
  if (x.dow != null && x.dow !== '') c = ' los ' + ['domingos','lunes','martes','miércoles','jueves','viernes','sábados'][+x.dow] + (x.cu === 'siempre' || !x.cu ? '' : ',' + c);
  return t + c + (x.nota ? ' (' + x.nota + ')' : '');
}
function nombrePet(id){ var x = personaDe(id); return x ? x.name : '?'; }
function petPasada(x){
  if (!x.cu || x.cu === 'siempre' || !x.d1) return false;
  var fin = x.cu === 'rango' ? deIso(x.d2 || x.d1) : x.cu === 'semana' ? new Date(lunesDe(deIso(x.d1)).getTime() + 6 * 86400000) : deIso(x.d1);
  var hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  return fin < hoy;
}
function planPetFila(sid, x, i, inp){
  var tipos = Object.keys(PET_TIPOS).map(function(k){ return '<option value="' + k + '"' + (x.t === k ? ' selected' : '') + '>' + PET_TIPOS[k] + '</option>'; }).join('');
  var cuando = Object.keys(PET_CUANDO).map(function(k){ return '<option value="' + k + '"' + ((x.cu || 'siempre') === k ? ' selected' : '') + '>' + PET_CUANDO[k] + '</option>'; }).join('');
  var gente = visibleStaff().filter(function(s){ return s.id !== sid; }).map(function(s){
    return '<option value="' + s.id + '"' + (x.con === s.id ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('');
  var conHora = petConHora(x.t), conQuien = x.t === 'noCoincide' || x.t === 'coincide';
  var cu = x.cu || 'siempre';
  return '<div data-pet="' + i + '" style="display:flex;gap:5px;flex-wrap:wrap;align-items:center;margin-top:5px;padding:5px;border-radius:6px;border:1px solid var(--border)' + (petPasada(x) ? ';opacity:.5' : '') + '">' +
    '<select data-p="t" onchange="planPetVer(this)" style="' + inp + ';width:auto">' + tipos + '</select>' +
    '<input type="time" step="900" data-p="h" value="' + esc(x.h || '') + '" style="' + inp + ';width:92px' + (conHora ? '' : ';display:none') + '">' +
    '<select data-p="con" style="' + inp + ';width:auto' + (conQuien ? '' : ';display:none') + '">' + gente + '</select>' +
    '<span data-p="salvo" style="font-size:.72rem;color:var(--text2);display:' + (x.t === 'noCierra' ? 'inline-flex' : 'none') + ';gap:6px;flex-wrap:wrap;align-items:center">salvo si libra: ' +
      visibleStaff().filter(function(s){ return s.id !== sid; }).map(function(s){
        return '<label style="white-space:nowrap"><input type="checkbox" value="' + s.id + '"' + ((x.salvo || []).indexOf(s.id) >= 0 ? ' checked' : '') + '> ' + esc(s.name) + '</label>'; }).join('') + '</span>' +
    '<select data-p="dow" title="Solo ese día de la semana" style="' + inp + ';width:auto"><option value="">cualquier día</option>' +
      [1,2,3,4,5,6,0].map(function(i){ return '<option value="' + i + '"' + (x.dow != null && x.dow !== '' && +x.dow === i ? ' selected' : '') + '>los ' + ['domingos','lunes','martes','miércoles','jueves','viernes','sábados'][i] + '</option>'; }).join('') + '</select>' +
    '<select data-p="cu" onchange="planPetVer(this)" style="' + inp + ';width:auto">' + cuando + '</select>' +
    '<input type="date" data-p="d1" value="' + esc(x.d1 || '') + '" style="' + inp + ';width:auto' + (cu === 'siempre' ? ';display:none' : '') + '">' +
    '<span data-p="a" style="font-size:.72rem;color:var(--text2)' + (cu === 'rango' ? '' : ';display:none') + '">al</span>' +
    '<input type="date" data-p="d2" value="' + esc(x.d2 || '') + '" style="' + inp + ';width:auto' + (cu === 'rango' ? '' : ';display:none') + '">' +
    '<input type="text" data-p="nota" value="' + esc(x.nota || '') + '" placeholder="Motivo (médico...)" style="' + inp + ';width:130px">' +
    '<button type="button" class="bs" title="Quitar" style="padding:3px 9px;color:#e87c6f;border-color:#e87c6f" onclick="this.closest(\'[data-pet]\').remove()">✕</button>' +
  '</div>';
}
function planPetVer(el){
  var r = el.closest('[data-pet]'); if (!r) return;
  var t = r.querySelector('[data-p="t"]').value, cu = r.querySelector('[data-p="cu"]').value;
  var ver = function(k, si){ var e = r.querySelector('[data-p="' + k + '"]'); if (e) e.style.display = si ? '' : 'none'; };
  ver('h', petConHora(t));
  ver('con', t === 'noCoincide' || t === 'coincide');
  var sv = r.querySelector('[data-p="salvo"]'); if (sv) sv.style.display = t === 'noCierra' ? 'inline-flex' : 'none';
  ver('d1', cu !== 'siempre'); ver('a', cu === 'rango'); ver('d2', cu === 'rango');
  /* «Libra» casi siempre es para un día: se le pone ese por defecto */
  if (el.dataset.p === 't' && t === 'libre' && cu === 'siempre') { r.querySelector('[data-p="cu"]').value = 'dia'; ver('d1', true); }
}
var planPetInp = '';
function planPetHtml(s, g, inp){
  planPetInp = inp;
  var l = g.pet || [];
  return '<div style="font-size:.66rem;color:var(--gold);text-transform:uppercase;letter-spacing:.07em;margin:12px 0 4px;font-weight:700">Peticiones</div>' +
    '<div style="font-size:.7rem;color:var(--text2)">Lo que pide, siempre o para unos días: que no abra, que no haga noche, que salga antes por el médico, que libre un día, que no coincida con alguien… Solo se usa en los días que se rellenan.</div>' +
    '<div data-pets="' + s.id + '">' + l.map(function(x, i){ return planPetFila(s.id, x, i, inp); }).join('') + '</div>' +
    '<button type="button" class="bs" style="margin-top:6px;padding:4px 10px;font-size:.74rem" onclick="planPetNueva(\'' + s.id + '\')">+ Añadir petición</button>';
}
function planPetNueva(sid){
  var caja = document.querySelector('#plan-cuerpo [data-pets="' + sid + '"]'); if (!caja) return;
  var inp = planPetInp;
  var tmp = document.createElement('div');
  tmp.innerHTML = planPetFila(sid, {t:'noAbre', cu:'siempre'}, caja.children.length, inp);
  caja.appendChild(tmp.firstChild);
}
function petLeer(tr){
  var out = [];
  tr.querySelectorAll('[data-pet]').forEach(function(r){
    var v = function(k){ var e = r.querySelector('[data-p="' + k + '"]'); return e ? e.value : ''; };
    var x = {t:v('t'), cu:v('cu')};
    if (petConHora(x.t)) { x.h = v('h'); if (!x.h) return; }
    if (v('dow') !== '') x.dow = +v('dow');
    if (x.t === 'otra' && !v('nota').trim()) return;
    if (x.t === 'noCoincide' || x.t === 'coincide') { x.con = v('con'); if (!x.con) return; }
    if (x.cu !== 'siempre') { x.d1 = v('d1'); if (!x.d1) return; }
    if (x.t === 'noCierra') {
      var sv = [].map.call(r.querySelectorAll('[data-p="salvo"] input:checked'), function(e){ return e.value; });
      if (sv.length) x.salvo = sv;
    }
    if (x.cu === 'rango') x.d2 = v('d2') || x.d1;
    if (v('nota').trim()) x.nota = v('nota').trim();
    out.push(x);
  });
  return out;
}
/* Arriba de Personas: las peticiones que caen en lo que se va a rellenar */
function planPetResumen(p, lista, dias){
  if (!dias.length) return '';
  var a = new Date(dias[0].y, dias[0].m, dias[0].d), z = dias[dias.length - 1]; z = new Date(z.y, z.m, z.d);
  var l = [];
  lista.forEach(function(s){
    var g = p.gente[s.id];
    (g && g.pet || []).forEach(function(x){
      var hay = false;
      for (var f = new Date(a); f <= z && !hay; f.setDate(f.getDate() + 1)) if (petActivas({pet:[x]}, f).length) hay = true;
      if (hay) l.push('<b style="color:' + RCOL[s.role] + '">' + esc(s.name) + '</b>: ' + esc(petTexto(x)));
    });
  });
  if (!l.length) return '';
  return '<div style="font-size:.74rem;color:var(--text2);background:var(--surface2);border:1px solid var(--border);border-radius:8px;padding:7px 10px;margin-bottom:8px;line-height:1.55">' +
    '<span style="color:var(--gold2);font-weight:700">Peticiones en estas fechas</span><br>' + l.join('<br>') + '</div>';
}

/* ── Reglas y excepciones, todas juntas ─────────────────────────── */
/* Para poner casos como «Martín no cierra, salvo en la fiesta de
   Valeriano o Luis» sin ir persona por persona. Se guardan como
   peticiones de esa persona (las mismas que en «Más»). */
var planReglaAbierta = false;
function planReglasHtml(p, lista, inp){
  var l = [];
  lista.forEach(function(s){
    var g = p.gente[s.id];
    (g && g.pet || []).forEach(function(x, i){
      if (petPasada(x)) return;
      l.push('<div style="display:flex;align-items:center;gap:8px;padding:3px 0;border-bottom:1px solid var(--border)">' +
        '<span style="flex:1"><b style="color:' + RCOL[s.role] + '">' + esc(s.name) + '</b>: ' + esc(petTexto(x)) + '</span>' +
        '<button type="button" class="bs" title="Quitar" style="padding:2px 8px;color:#e87c6f;border-color:#e87c6f" onclick="planReglaQuitar(\'' + s.id + '\',' + i + ')">✕</button></div>');
    });
  });
  var gente = lista.filter(function(s){ var g = p.gente[s.id]; return !(g && g.grupo === 'no'); }).map(function(s){
    return '<option value="' + s.id + '">' + esc(s.name) + '</option>'; }).join('');
  var fila = planPetFila('', {t:'noCierra', cu:'siempre'}, 0, inp).replace(/<button type="button" class="bs" title="Quitar"[^]*?<\/button>/, '');
  return '<div style="font-size:.74rem;color:var(--text2);line-height:1.55">' +
    (l.length ? l.join('') : '<i>No hay ninguna puesta.</i>') + '</div>' +
    '<button type="button" class="bs" style="margin-top:8px;padding:5px 12px;font-size:.78rem;color:var(--gold2);border-color:var(--gold)" onclick="planReglaVer()">' + (planReglaAbierta ? '✕ Cancelar' : '+ Nueva regla / excepción') + '</button>' +
    '<div id="plan-regla" style="margin-top:6px;padding:8px;border:1px solid var(--gold);border-radius:8px' + (planReglaAbierta ? '' : ';display:none') + '">' +
      '<div style="font-size:.72rem;color:var(--text2);margin-bottom:4px">Quién, qué no hace (o qué pide), salvo cuándo y desde cuándo.</div>' +
      '<label style="font-size:.78rem;color:var(--text2)">Quién <select data-regla="quien" style="' + inp + ';width:auto">' + gente + '</select></label>' +
      fila +
      '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-top:8px">' +
        '<button type="button" class="bs" style="padding:5px 14px;font-size:.78rem" onclick="planReglaAnadir()">Añadir</button>' +
        '<button type="button" class="bs" style="padding:5px 14px;font-size:.78rem;background:var(--gold);color:var(--bg);border-color:var(--gold)" onclick="planReglaAnadir(true)">Añadir y rehacer el horario</button>' +
      '</div>' +
    '</div>' +
    '<button type="button" class="bs" title="Quita los turnos (no las fiestas, vacaciones ni bajas) de las semanas elegidas arriba, de hoy en adelante, y los vuelve a poner con las reglas" style="margin-top:8px;margin-left:6px;padding:5px 12px;font-size:.78rem" onclick="planRehacerConReglas()">↻ Rehacer el horario con las reglas</button>';
}
function planReglaVer(){ guardarPlan(leerPlanDeLaVentana()); planReglaAbierta = !planReglaAbierta; pintarPlan(); }
function planReglaAnadir(rehacer){
  var caja = document.getElementById('plan-regla'); if (!caja) return;
  var sid = caja.querySelector('[data-regla="quien"]').value;
  var x = petLeer(caja)[0];
  if (!sid || !x) { alert('Falta algo por rellenar (fecha, hora o persona).'); return; }
  if (x.salvo) x.salvo = x.salvo.filter(function(id){ return id !== sid; });
  if (x.salvo && !x.salvo.length) delete x.salvo;
  var p = leerPlanDeLaVentana();
  p.gente[sid] = p.gente[sid] || {};
  p.gente[sid].pet = (p.gente[sid].pet || []).concat([x]);
  guardarPlan(p);
  planReglaAbierta = false;
  pintarPlan();
  if (rehacer) planRehacerConReglas();
}
/* Cambia a la gente con las reglas nuevas: quita los turnos puestos de
   las semanas elegidas arriba (de hoy en adelante; las fiestas,
   vacaciones, bajas y ausencias se quedan) y vuelve a rellenar.
   «Deshacer» lo deja como estaba antes de rehacer. */
function planRehacerConReglas(){
  var dias;
  if (planModo === 'semana') dias = planSemanasLargo()[planDesde()].dias;
  else dias = planDiasDesde();
  var hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  dias = dias.filter(function(d){ return new Date(d.y, d.m, d.d) >= hoy; });
  if (!dias.length) { toast('Esas semanas ya han pasado'); return; }
  var d0 = dias[0], d9 = dias[dias.length - 1];
  if (!confirm('¿Rehacer los turnos del ' + d0.d + '/' + (d0.m + 1) + ' al ' + d9.d + '/' + (d9.m + 1) + ' con las reglas?\n' +
    'Se quitan los turnos puestos (también los tocados a mano) y se vuelven a poner. Las fiestas, vacaciones, bajas y ausencias se quedan. Luego puedes deshacerlo.')) return;
  var antes = JSON.stringify(sched);
  dias.forEach(function(dia){
    visibleStaff().forEach(function(s){
      var mes = (sched[dia.y] || {})[dia.m] || {};
      var c = mes[s.id] && mes[s.id][dia.d];
      if (c && c.estado === 'trabajo') delete mes[s.id][dia.d];
    });
  });
  planRellenar();
  planDeshacer = antes;
  var bd = document.getElementById('plan-deshacer'); if (bd) bd.style.display = '';
}
function planReglaQuitar(sid, i){
  var p = leerPlanDeLaVentana();
  var g = p.gente[sid]; if (!g || !g.pet) return;
  g.pet.splice(i, 1);
  guardarPlan(p);
  pintarPlan();
}

/* ── Ventana «Peticiones», desde la barra de arriba ──────────────── */
/* Para poner una petición en cualquier momento (que libre un día, que
   no cierre, que salga antes por el médico...) sin abrir Hacer horario.
   Son las mismas peticiones de cada persona. */
function abrirPeticiones(){
  var ov = document.getElementById('petov');
  if (!ov) {
    ov = document.createElement('div'); ov.className = 'ov'; ov.id = 'petov';
    ov.innerHTML = '<div class="modal" style="max-width:640px;width:96vw"><div id="pet-cuerpo"></div></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', function(e){ if (e.target === ov) ov.classList.remove('show'); });
  }
  pintarPeticiones();
  ov.classList.add('show');
}
function cerrarPeticiones(){ var ov = document.getElementById('petov'); if (ov) ov.classList.remove('show'); }
function pintarPeticiones(){
  var cuerpo = document.getElementById('pet-cuerpo'); if (!cuerpo) return;
  var p = cargarPlan(), lista = planPersonas(p);
  guardarPlan(p);
  var inp = 'background:var(--surface2);border:1px solid var(--border);color:var(--text);border-radius:6px;padding:5px 6px;font-family:inherit;font-size:.8rem';
  var tit = 'font-size:.66rem;color:var(--gold);text-transform:uppercase;letter-spacing:.07em;margin:14px 0 6px;font-weight:700';
  var l = [];
  lista.forEach(function(s){
    var g = p.gente[s.id];
    (g && g.pet || []).forEach(function(x, i){
      if (petPasada(x)) return;
      l.push('<div style="display:flex;align-items:center;gap:8px;padding:4px 0;border-bottom:1px solid var(--border)">' +
        '<span style="flex:1"><b style="color:' + RCOL[s.role] + '">' + esc(s.name) + '</b>: ' + esc(petTexto(x)) + '</span>' +
        '<button type="button" class="bs" title="Quitar" style="padding:2px 8px;color:#e87c6f;border-color:#e87c6f" onclick="petVQuitar(\'' + s.id + '\',' + i + ')">✕</button></div>');
    });
  });
  (p.cierres || []).forEach(function(c, i){
    if (deIso(c.d) < new Date(new Date().getFullYear(), new Date().getMonth(), new Date().getDate())) return;
    l.unshift('<div style="display:flex;align-items:center;gap:8px;padding:4px 0;border-bottom:1px solid var(--border)">' +
      '<span style="flex:1"><b style="color:var(--gold)">🏠 Todo el restaurante</b>: ' + esc(cierreTexto(c)) + '</span>' +
      '<button type="button" class="bs" title="Quitar" style="padding:2px 8px;color:#e87c6f;border-color:#e87c6f" onclick="petCierreQuitar(' + i + ')">✕</button></div>');
  });
  var chip = function(id, txt, col){
    return '<label style="display:inline-flex;align-items:center;gap:4px;padding:3px 8px;border:1px solid var(--border);border-radius:14px;font-size:.78rem;cursor:pointer;color:' + col + ';white-space:nowrap">' +
      '<input type="checkbox" value="' + id + '" onchange="petVerQuien(this)" style="margin:0">' + txt + '</label>';
  };
  var gente = lista.filter(function(s){ var g = p.gente[s.id]; return !(g && g.grupo === 'no'); }).map(function(s){
    return chip(s.id, esc(s.name), RCOL[s.role] || 'var(--text)'); }).join('');
  var fila = planPetFila('', {t:'libre', cu:'dia', d1:isoDe(new Date())}, 0, inp).replace(/<button type="button" class="bs" title="Quitar"[^]*?<\/button>/, '');
  cuerpo.innerHTML =
    '<div style="display:flex;align-items:center;gap:10px"><h3 style="margin:0;flex:1">Peticiones</h3>' +
      '<button type="button" onclick="cerrarPeticiones()" title="Cerrar" style="cursor:pointer;font-family:inherit;font-size:1rem;padding:2px 10px;border-radius:14px;border:1px solid var(--border);background:transparent;color:var(--text2)">✕</button></div>' +
    '<div style="font-size:.8rem;color:var(--text2);line-height:1.5">Lo que pide cada uno, para un día, una semana, unas fechas o siempre. Se tiene en cuenta al hacer el horario y al revisarlo.</div>' +
    '<div style="' + tit + '">Nueva petición</div>' +
    '<div id="pet-nueva" style="padding:8px;border:1px solid var(--gold);border-radius:8px">' +
      '<div style="font-size:.74rem;color:var(--text2);margin-bottom:4px">Escríbela como la dirías, por ejemplo: <i>Martín entra a las 9</i>, <i>Tamara no entra a las 7 esta semana</i>, <i>Melo no de noche</i>, <i>Cris no libra el 24/12</i>, <i>José sale a las 17 el viernes por el médico</i>.</div>' +
      '<div style="display:flex;gap:6px;margin-bottom:6px"><input id="pet-texto" type="text" placeholder="Escribe la petición…" onkeydown="if(event.key===\'Enter\'){event.preventDefault();petEntender()}" style="' + inp + ';flex:1">' +
        '<button type="button" class="bs" style="padding:5px 12px;font-size:.78rem" onclick="petEntender()">Entender</button></div>' +
      '<div id="pet-aviso" style="font-size:.74rem;color:var(--text2);margin-bottom:6px"></div>' +
      '<div style="font-size:.8rem;color:var(--text2);margin-bottom:3px">Quién <span style="font-size:.72rem">(puedes marcar varios)</span></div>' +
      '<div data-regla="quien" style="display:flex;flex-wrap:wrap;gap:5px">' + gente + chip('__rest', '🏠 Todo el restaurante', 'var(--gold)') + '</div>' +
      '<div id="pet-fila">' + fila + '</div>' +
      '<div id="pet-rest" style="margin-top:6px;display:none;flex-wrap:wrap;gap:6px;align-items:center">' +
        '<select id="pr-t" onchange="document.getElementById(\'pr-h\').style.display=this.value===\'cierra\'?\'\':\'none\'" style="' + inp + '"><option value="cierra">Se cierra a las</option><option value="cerrado">Cerrado todo el día</option></select>' +
        '<input id="pr-h" type="time" value="19:00" style="' + inp + '">' +
        '<label style="font-size:.8rem;color:var(--text2)">cada uno <input id="pr-hs" type="number" min="0" max="12" step="0.5" placeholder="—" style="' + inp + ';width:56px"> h</label>' +
        '<span style="font-size:.8rem;color:var(--text2)">el día</span><input id="pr-d" type="date" value="" style="' + inp + ';border-color:#e8a020">' +
        '<input id="pr-n" type="text" placeholder="Motivo (Nochebuena…)" style="' + inp + ';flex:1;min-width:140px">' +
      '</div>' +
      '<button type="button" class="bs" style="margin-top:8px;padding:6px 16px;font-size:.8rem;background:var(--gold);color:var(--bg);border-color:var(--gold)" onclick="petVAnadir()">Añadir</button>' +
    '</div>' +
    '<div style="' + tit + '">Puestas</div>' +
    '<div style="font-size:.78rem;color:var(--text2);line-height:1.55">' + (l.length ? l.join('') : '<i>No hay ninguna.</i>') + '</div>';
}
/* ── Escribirla como se diga ──────────────────────────────────────
   «Martín entra a las 9», «Tamara no entra a las 7», «Melo no de noche»,
   «Cris no libra el 24/12», «José libra los lunes», «Luis sale a las 17
   esta semana», «Jazmín no coincide con Melo»... Se entiende y se rellena
   el formulario de abajo para que se vea antes de añadirla. Lo que no se
   entiende se queda como nota. */
function petNorm(t){ return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); }
function petInterpretar(texto){
  var t = ' ' + petNorm(texto).replace(/[,;]/g, ' ') + ' ';
  var gente = visibleStaff();
  var nom = function(s){ return petNorm(s.name).split(/\s+/)[0]; };
  var nombrados = gente.filter(function(s){ var n = nom(s); return n.length > 1 && new RegExp('\\b' + n + '\\b').test(t); });
  nombrados.sort(function(a, b){ return t.indexOf(' ' + nom(a)) - t.indexOf(' ' + nom(b)); });
  var x = {cu:'siempre'}, quien = nombrados[0] ? nombrados[0].id : '';
  var otros = nombrados.slice(1).map(function(s){ return s.id; });
  /* hora */
  var mh = t.match(/(?:a las|a la|las|desde|hasta|antes de|despues de|partir de)\s+(\d{1,2})(?:[:.h](\d{2}))?/) || t.match(/\b(\d{1,2})[:h](\d{2})\b/);
  var hora = mh ? ((+mh[1] < 10 ? '0' : '') + (+mh[1]) + ':' + (mh[2] || '00')) : '';
  var no = /\b(no|nunca|ni)\b/.test(t);
  /* qué */
  if (/cierr/.test(t) && no) x.t = 'noCierra';
  else if (/\babr/.test(t) && no) x.t = 'noAbre';
  else if (/(libr|fiesta|descans|festivo)/.test(t)) x.t = no ? 'trabaja' : 'libre';
  else if (/coincid|junto|con /.test(t) && otros.length) { x.t = (no || /separad/.test(t)) ? 'noCoincide' : 'coincide'; x.con = otros[0]; }
  else if (no && /(noche|tarde|cierre)/.test(t) && !hora) x.t = 'noNoc';
  else if (no && /mediodia/.test(t) && !hora) x.t = 'noMed';
  else if (no && /(manana|temprano)/.test(t) && !hora && !/pasado manana/.test(t)) x.t = 'noMan';
  else if (hora && /(antes de|desde|a partir|despues de)/.test(t)) x.t = 'desde';
  else if (hora && /(sale|salga|salir|hasta|termina|acaba|se va|irse)/.test(t)) x.t = 'hasta';
  else if (hora && /entr|empiez|venga|viene/.test(t)) x.t = no ? 'noEntra' : 'entra';
  else if (hora) x.t = no ? 'noEntra' : 'entra';
  else { x.t = 'otra'; }
  if (x.t === 'noCierra' && otros.length && /(salvo|menos|excepto|cuando)/.test(t)) x.salvo = otros;
  if (petConHora(x.t)) x.h = hora;
  /* cuándo */
  var hoy = new Date(); hoy.setHours(0, 0, 0, 0);
  var dias = ['domingo','lunes','martes','miercoles','jueves','viernes','sabado'];
  var fechas = [];
  var re = /\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/g, m;
  while ((m = re.exec(t))) {
    var y = m[3] ? (+m[3] < 100 ? 2000 + +m[3] : +m[3]) : hoy.getFullYear();
    var f = new Date(y, +m[2] - 1, +m[1]);
    if (!m[3] && f < hoy) f = new Date(y + 1, +m[2] - 1, +m[1]);
    fechas.push(isoDe(f));
  }
  var md = t.match(/\blos (domingo|lunes|martes|miercoles|jueves|viernes|sabado)s?\b/) || t.match(/\btodos los (domingo|lunes|martes|miercoles|jueves|viernes|sabado)s?\b/);
  var m1 = t.match(/\b(?:el|este|el proximo|el que viene) (domingo|lunes|martes|miercoles|jueves|viernes|sabado)\b/);
  if (md) x.dow = dias.indexOf(md[1]);
  if (fechas.length >= 2) { x.cu = 'rango'; x.d1 = fechas[0]; x.d2 = fechas[1]; }
  else if (fechas.length === 1) { x.cu = 'dia'; x.d1 = fechas[0]; }
  else if (/semana que viene|proxima semana|siguiente semana/.test(t)) { x.cu = 'semana'; x.d1 = isoDe(new Date(hoy.getTime() + 7 * 86400000)); }
  else if (/esta semana/.test(t)) { x.cu = 'semana'; x.d1 = isoDe(hoy); }
  else if (/pasado manana/.test(t)) { x.cu = 'dia'; x.d1 = isoDe(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 2)); }
  else if (/\bmanana\b/.test(t) && !/(de|por la) manana/.test(t)) { x.cu = 'dia'; x.d1 = isoDe(new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 1)); }
  else if (/\bhoy\b/.test(t)) { x.cu = 'dia'; x.d1 = isoDe(hoy); }
  else if (m1 && !md) {
    var k = dias.indexOf(m1[1]), f2 = new Date(hoy); f2.setDate(f2.getDate() + ((k - f2.getDay() + 7) % 7 || 7));
    x.cu = 'dia'; x.d1 = isoDe(f2);
  }
  /* «Libra» sin fecha ni día de la semana: no puede ser siempre */
  if ((x.t === 'libre') && x.cu === 'siempre' && x.dow == null) { x.cu = 'dia'; x.d1 = isoDe(hoy); }
  if (x.t === 'otra' || /(medico|motivo|porque|por el|por la)/.test(t)) x.nota = String(texto).trim();
  var quienes = (x.con || x.salvo) ? (quien ? [quien] : []) : nombrados.map(function(s){ return s.id; });
  return {quien:quien, quienes:quienes, x:x};
}
function petEntender(){
  var caja = document.getElementById('pet-nueva'); if (!caja) return;
  var txt = document.getElementById('pet-texto').value.trim(); if (!txt) return;
  if (petEntenderCierre(txt)) return;
  var r = petInterpretar(txt), x = r.x;
  var poner = function(k, v){ var e = caja.querySelector('[data-p="' + k + '"]'); if (e) e.value = v == null ? '' : v; };
  if (r.quienes.length) petPonerQuien(r.quienes);
  poner('t', x.t); poner('h', x.h || ''); if (x.con) poner('con', x.con);
  poner('cu', x.cu); poner('d1', x.d1 || ''); poner('d2', x.d2 || '');
  poner('dow', x.dow != null ? x.dow : ''); poner('nota', x.nota || '');
  caja.querySelectorAll('[data-p="salvo"] input').forEach(function(e){ e.checked = !!(x.salvo && x.salvo.indexOf(e.value) >= 0); });
  planPetVer(caja.querySelector('[data-p="t"]'));
  planPetVer(caja.querySelector('[data-p="cu"]'));
  var aviso = document.getElementById('pet-aviso');
  if (aviso) aviso.innerHTML = (!r.quienes.length ? '<span style="color:#e8a020">No sé de quién es: márcalo. </span>' : '') +
    (x.t === 'otra' ? '<span style="color:#e8a020">No la he entendido: se queda como nota (no cambia el horario). Puedes elegir abajo qué es.</span>' :
     'Mira que esté bien y dale a <b>Añadir</b>: <b>' + esc((r.quienes.length ? r.quienes.map(nombrePet).join(', ') + ': ' : '') + petTexto(x)) + '</b>');
}
function petVGuardado(){
  /* Si Hacer horario está abierto, que se vea también allí */
  var ov = document.getElementById('planov');
  if (ov && ov.classList.contains('show')) pintarPlan();
  pintarPeticiones();
}
function petVAnadir(){
  var caja = document.getElementById('pet-nueva'); if (!caja) return;
  var ids = petQuienes();
  if (ids.indexOf('__rest') >= 0) return petCierreAnadir();
  var x0 = petLeer(caja)[0];
  if (!ids.length || !x0) { alert('Falta algo por rellenar (fecha, hora o persona).'); return; }
  var p = cargarPlan(); planPersonas(p);
  ids.forEach(function(sid){
    var x = JSON.parse(JSON.stringify(x0));
    if (x.salvo) { x.salvo = x.salvo.filter(function(id){ return id !== sid; }); if (!x.salvo.length) delete x.salvo; }
    if (x.con === sid) return;                      /* no coincide consigo mismo */
    p.gente[sid] = p.gente[sid] || {};
    p.gente[sid].pet = (p.gente[sid].pet || []).concat([x]);
  });
  guardarPlan(p);
  toast(ids.length > 1 ? 'Petición puesta a ' + ids.length : 'Petición puesta');
  petVGuardado();
}
/* ── Para todo el restaurante: un día se cierra antes o no se abre ──
   Se guarda en el plan (p.cierres) y vale para todos: al hacer el
   horario nadie pasa de esa hora, y lo que ya está puesto ese día se
   recorta al añadirla. */
function cierreEspecial(dia){
  var p = cargarPlan(), k = isoDe(new Date(dia.y, dia.m, dia.d));
  var c = (p.cierres || []).filter(function(x){ return x.d === k; })[0];
  if (!c) return 0;
  if (c.t === 'cerrado') return -1;
  var t = String(c.h || '').split(':'), m = (+t[0]) * 60 + (+(t[1] || 0));
  if (m < 7 * 60) m += 1440;
  return m;
}
function cierreTexto(c){
  var f = deIso(c.d), q = DC_FULL[f.getDay()].toLowerCase() + ' ' + f.getDate() + '/' + (f.getMonth() + 1);
  return (c.t === 'cerrado' ? 'cerrado todo el día el ' + q : 'el ' + q + ' se cierra a las ' + String(c.h).replace(/:00$/, '') + (+c.horas > 0 ? ', ' + c.horas + ' h cada uno' : '')) + (c.nota ? ' (' + c.nota + ')' : '');
}
function petQuienes(){
  return [].map.call(document.querySelectorAll('#pet-nueva [data-regla="quien"] input:checked'), function(e){ return e.value; });
}
function petPonerQuien(ids){
  document.querySelectorAll('#pet-nueva [data-regla="quien"] input').forEach(function(e){ e.checked = ids.indexOf(e.value) >= 0; });
  petVerQuien();
}
function petVerQuien(el){
  var q = document.querySelector('#pet-nueva [data-regla="quien"]'); if (!q) return;
  /* «Todo el restaurante» va solo: si se marca, se quitan las personas, y al revés */
  if (el && el.checked) q.querySelectorAll('input').forEach(function(e){ if (e !== el && (el.value === '__rest' || e.value === '__rest')) e.checked = false; });
  q.querySelectorAll('label').forEach(function(lb){ var c = lb.querySelector('input'); lb.style.borderColor = c.checked ? 'var(--gold)' : 'var(--border)'; lb.style.background = c.checked ? 'var(--surface2)' : 'transparent'; });
  var r = petQuienes().indexOf('__rest') >= 0;
  document.getElementById('pet-fila').style.display = r ? 'none' : '';
  document.getElementById('pet-rest').style.display = r ? 'flex' : 'none';
}
/* Recorta lo ya puesto ese día: nadie sale más tarde del cierre; quien
   entraría después, ese día no viene. Si está cerrado, nadie trabaja. */
function aplicarCierre(c, sinPintar, rehacer){
  var f = deIso(c.d), y = f.getFullYear(), m = f.getMonth(), d = f.getDate(), n = 0;
  var lim = cierreEspecial({y:y, m:m, d:d});
  var hm = function(x){ x = x % 1440; return (x < 600 ? '0' : '') + Math.floor(x / 60) + ':' + (x % 60 < 10 ? '0' : '') + (x % 60); };
  /* Con horas fijas ese día (el 24: 6 h cada uno), todo el personal hace
     esas horas: quien entra temprano sale antes, y quien no llegaría al
     cierre con sus horas entra antes para salir al cerrar. */
  if (+c.horas > 0 && lim > 0) {
    var H = +c.horas * 60, fecha = new Date(y, m, d), pl = cargarPlan();
    var celDe = function(sid, k){ var f2 = new Date(y, m, d + k); return gcAt(sid, {y:f2.getFullYear(), m:f2.getMonth(), d:f2.getDate()}); };
    var FUERA = {vacaciones:1, baja:1, ausencia:1};
    staff().forEach(function(s){
      if (hidden[s.id] || antesDeAlta(s, {y:y, m:m, d:d})) return;   /* oculto o aún no ha entrado */
      sched[y] = sched[y] || {}; sched[y][m] = sched[y][m] || {}; sched[y][m][s.id] = sched[y][m][s.id] || {};
      var mes = sched[y][m][s.id], cel = mes[d];
      var antes = celDe(s.id, -1), despues = celDe(s.id, 1);
      if (rehacer) {
        /* Se rehace el día entero mirando lo de alrededor: de vacaciones
           si lo está el día antes y el de después; su fiesta, si cae ese
           día; y si no, trabaja. */
        if (antes && despues && FUERA[antes.estado] && antes.estado === despues.estado) { mes[d] = {estado:antes.estado, nota:''}; n++; return; }
        var g = pl.gente && pl.gente[s.id], fd = (g && g.fest != null && g.fest !== '') ? +g.fest : (s.fijo && s.fijo.libra !== '' && s.fijo.libra != null ? +s.fijo.libra : -1);
        if (fd === fecha.getDay()) { mes[d] = {estado:'festivo', nota:''}; n++; return; }
        cel = null;
      } else if (cel && cel.estado && cel.estado !== 'trabajo' && !(cel.estado === 'libre' && /^cierra a las/i.test(cel.nota || ''))) return;   /* fiesta, vacaciones... se quedan */
      /* A qué hora entra: la suya de ese día, o si no la de su turno de
         esa semana (el día antes o el de después). Los de mañana entran a
         su hora y hacen sus horas; los de tarde y noche, hasta el cierre. */
      var ref = null;
      [cel, antes, despues, celDe(s.id, -2), celDe(s.id, 2)].some(function(x){ if (x && x.estado === 'trabajo' && x.inicio) { ref = aMin(x.inicio); return true; } return false; });
      if (ref === null) { if (!cel) return; ref = lim - H; }
      var a = ref < 7 * 60 ? ref + 1440 : ref;
      if (a >= 11 * 60 || a + H > lim) a = lim - H;
      if (a < 7 * 60) a = 7 * 60;
      var nuevo = {estado:'trabajo', inicio:hm(a), fin:hm(Math.min(a + H, lim)), nota: (cel && cel.estado === 'trabajo') ? (cel.nota || '') : ''};
      if (!cel || cel.inicio !== nuevo.inicio || cel.fin !== nuevo.fin || cel.estado !== 'trabajo' || cel.inicio2) { mes[d] = nuevo; n++; }
    });
    if (n && !sinPintar) { save(); renderAll(); }
    return n;
  }
  staff().forEach(function(s){
    var cel = sched[y] && sched[y][m] && sched[y][m][s.id] && sched[y][m][s.id][d];
    if (!cel || cel.estado !== 'trabajo' || !cel.inicio) return;
    var a = aMin(cel.inicio), b = aMin(cel.fin || cel.inicio); if (b <= a) b += 1440;
    if (lim === -1 || lim - a < 180) {   /* le quedarían menos de 3 horas: ese día no viene */ sched[y][m][s.id][d] = {estado:'libre', nota: c.t === 'cerrado' ? 'Cerrado' : 'Cierra a las ' + String(c.h).replace(/:00$/, '')}; n++; return; }
    if (b > lim) { var mm = lim % 1440; cel.fin = (mm < 600 ? '0' : '') + Math.floor(mm / 60) + ':' + (mm % 60 < 10 ? '0' : '') + (mm % 60); n++; }
  });
  if (n && !sinPintar) { save(); renderAll(); }
  return n;
}
/* Lo que dijo Lito: el 24 de diciembre se cierra a las 7 de la tarde y
   cada uno hace 6 horas (una sola vez; luego se cambia en Peticiones). */
function cierre24seis(){
  var p = cargarPlan(); if (p._cierre24 >= 3) return;
  var y = 2026; if (!datosCargados(y, 11)) return;   /* aún no han llegado los datos */
  var k = y + '-12-24';
  p.cierres = p.cierres || [];
  var c = p.cierres.filter(function(x){ return x.d === k; })[0];
  if (!c) { c = {d:k, t:'cierra', h:'19:00', nota:'Nochebuena'}; p.cierres.push(c); }
  c.horas = 6;
  p._cierre24 = 3; guardarPlan(p);
  if (aplicarCierre(c, true, true)) save();
}
/* Y el 31 igual: se cierra a las 7 de la tarde, 6 horas cada uno. */
/* ¿Están ya los turnos de ese mes? (gc deja objetos vacíos al mirar) */
function datosCargados(y, m){
  var mes = sched[y] && sched[y][m]; if (!mes) return false;
  var n = 0;
  Object.keys(mes).forEach(function(sid){ Object.keys(mes[sid] || {}).forEach(function(d){ var c = mes[sid][d]; if (c && c.estado && +d !== 24 && +d !== 31) n++; }); });
  return n >= 20;
}
function cierre31seis(){
  var p = cargarPlan(); if (p._cierre31 >= 3) return;
  var y = 2026; if (!datosCargados(y, 11)) return;
  var k = y + '-12-31';
  p.cierres = p.cierres || [];
  var c = p.cierres.filter(function(x){ return x.d === k; })[0];
  if (!c) { c = {d:k, t:'cierra', h:'19:00', nota:'Nochevieja'}; p.cierres.push(c); }
  c.t = 'cierra'; c.h = '19:00'; c.horas = 6;
  p._cierre31 = 3; guardarPlan(p);
  if (aplicarCierre(c, true, true)) save();
}
function petCierreAnadir(){
  var t = document.getElementById('pr-t').value, h = document.getElementById('pr-h').value, d = document.getElementById('pr-d').value, nota = document.getElementById('pr-n').value.trim();
  if (!d) { alert('Elige el día.'); return; }
  if (t === 'cierra' && !h) { alert('Falta la hora.'); return; }
  if (!confirm('Todo el restaurante: ' + cierreTexto({d: d, t: t, h: h}) + '. ¿Lo pongo?')) return;
  var p = cargarPlan(); p.cierres = (p.cierres || []).filter(function(x){ return x.d !== d; });
  var c = {d: d, t: t, h: t === 'cierra' ? h : '', nota: nota};
  var hs = parseFloat((document.getElementById('pr-hs') || {}).value); if (t === 'cierra' && hs > 0) c.horas = hs;
  p.cierres.push(c); guardarPlan(p);
  var n = aplicarCierre(c);
  toast('Puesto: ' + cierreTexto(c) + (n ? ' · ajustados ' + n + ' turnos de ese día' : ''));
  petVGuardado();
}
function petCierreQuitar(i){
  var p = cargarPlan(); if (!p.cierres) return;
  p.cierres.splice(i, 1); guardarPlan(p); petVGuardado();
}
/* «El día 24 se cierra a las 19», «el 31 cerramos a las 18», «el 25 cerrado» */
function petEntenderCierre(txt){
  var t = petNorm(txt);
  if (/\bno\b/.test(t) || !/(cierra|cerramos|cerrad|se cierre)/.test(t)) return false;
  var nombra = visibleStaff().some(function(s){ var n = petNorm(s.name).split(/\s+/)[0]; return n.length > 1 && new RegExp('\\b' + n + '\\b').test(t); });
  if (nombra) return false;
  var mh = t.match(/a las?\s+(\d{1,2})(?:[:.h](\d{2}))?/), md = t.match(/(?:dia|el)\s+(\d{1,2})(?!\s*[:.h]\d)(?:\s*(?:\/|de)\s*(\d{1,2}|enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|octubre|noviembre|diciembre))?/);
  if (!md) return false;
  var hoy = new Date(), mes = hoy.getMonth(), meses = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
  if (md[2]) mes = /\d/.test(md[2]) ? +md[2] - 1 : meses.indexOf(md[2]);
  var f = new Date(hoy.getFullYear(), mes, +md[1]);
  if (f < new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate())) { if (md[2]) f.setFullYear(f.getFullYear() + 1); else f = new Date(hoy.getFullYear(), mes + 1, +md[1]); }
  petPonerQuien(['__rest']);
  var cerrado = !mh && /cerrad/.test(t);
  document.getElementById('pr-t').value = cerrado ? 'cerrado' : 'cierra';
  document.getElementById('pr-h').style.display = cerrado ? 'none' : '';
  if (mh) document.getElementById('pr-h').value = (+mh[1] < 10 ? '0' : '') + (+mh[1]) + ':' + (mh[2] || '00');
  document.getElementById('pr-d').value = isoDe(f);
  var mhs = t.match(/(\d+(?:[.,]\d)?)\s*horas/); if (mhs && document.getElementById('pr-hs')) document.getElementById('pr-hs').value = mhs[1].replace(',', '.');
  var aviso = document.getElementById('pet-aviso');
  if (aviso) aviso.innerHTML = 'Mira que esté bien y dale a <b>Añadir</b>: <b>🏠 Todo el restaurante: ' + esc(cierreTexto({d: isoDe(f), t: cerrado ? 'cerrado' : 'cierra', h: mh ? document.getElementById('pr-h').value : ''})) + '</b>' + (mh || cerrado ? '' : ' <span style="color:#e8a020">(pon la hora)</span>');
  return true;
}
function petVQuitar(sid, i){
  var p = cargarPlan(), g = p.gente[sid]; if (!g || !g.pet) return;
  g.pet.splice(i, 1);
  guardarPlan(p);
  petVGuardado();
}

/* ── Más opciones de cada persona y reglas de equipo ─────────────── */
/* Lo que cuesta dejar una hora sin cubrir. Que hora puede quedarse corta
   lo sabe el, no yo: las que marque con «cede» son las que aguantan con
   menos gente, y ahi va el hueco antes que en ninguna otra. Si no ha
   marcado ninguna, todas valen igual y el hueco cae donde salga. */
function costeHueco(h, p){ return (p && p.ceden && p.ceden[h]) ? 90 : 300; }
/* El segundo festivo de la semana: un dia fijo, el de despues del
   primero, o uno que va rotando cada semana (nunca cae en el primero). */
function fest2Dia(g, sem){
  var f2 = g.fest2;
  if (f2 == null || f2 === '' || f2 === -1 || f2 === '-1') return -1;
  if (f2 === 'j') return g.fest >= 0 ? (g.fest + 1) % 7 : -1;
  if (f2 === 'r') { var b = g.fest >= 0 ? g.fest : 0; return (b + 1 + (((sem % 6) + 6) % 6)) % 7; }
  return +f2;
}
var planAbiertos = {};
function planTieneMas(g){
  if (!g) return false;
  var f2 = g.fest2;
  return (f2 != null && f2 !== '' && f2 !== -1 && f2 !== '-1') || +g.jornada > 0 || +g.minSem > 0 || +g.maxSem > 0 ||
    (g.propio && Object.keys(g.propio).length > 0) || (g.pet && g.pet.length > 0);
}
function planVerMas(sid){
  planAbiertos[sid] = !planAbiertos[sid];
  var tr = document.querySelector('#plan-cuerpo tr[data-extra="' + sid + '"]');
  if (tr) tr.style.display = planAbiertos[sid] ? '' : 'none';
}
function planFilaMas(s, g, inp){
  var f2 = g.fest2 == null ? '-1' : String(g.fest2);
  var o = '<option value="-1"' + (f2 === '-1' ? ' selected' : '') + '>—</option>';
  [1,2,3,4,5,6,0].forEach(function(i){ o += '<option value="' + i + '"' + (f2 === String(i) ? ' selected' : '') + '>' + DC[i] + '</option>'; });
  o += '<option value="j"' + (f2 === 'j' ? ' selected' : '') + '>Junto al 1º</option>';
  o += '<option value="r"' + (f2 === 'r' ? ' selected' : '') + '>Rota cada semana</option>';
  var lab = 'display:flex;flex-direction:column;gap:2px;font-size:.66rem;color:var(--text2)';
  var num = function(k, ph){ return '<input type="number" min="0" max="80" step="0.5" data-x="' + k + '" value="' + (+g[k] > 0 ? g[k] : '') + '" placeholder="' + ph + '" style="' + inp + ';width:62px">'; };
  var pr = g.propio || {};
  var tm = function(d, k){ return '<input type="time" step="900" data-d="' + d + '" data-f="' + k + '" value="' + esc((pr[d] || {})[k] || '') + '" style="' + inp + ';width:86px">'; };
  var filas = [1,2,3,4,5,6,0].map(function(d){
    var x = pr[d] || {};
    return '<tr><td style="padding:2px 4px;font-size:.72rem;color:var(--text2)">' + DC[d] + '</td>' +
      '<td style="padding:2px">' + tm(d, 'ini') + '</td><td style="padding:2px">' + tm(d, 'fin') + '</td>' +
      '<td style="padding:2px">' + tm(d, 'ini2') + '</td><td style="padding:2px">' + tm(d, 'fin2') + '</td>' +
      '<td style="padding:2px;text-align:center"><input type="checkbox" data-d="' + d + '" data-f="libre"' + (x.libre ? ' checked' : '') + ' style="width:16px;height:16px;accent-color:#c9a84c"></td></tr>';
  }).join('');
  return '<tr data-extra="' + s.id + '" style="' + (planAbiertos[s.id] ? '' : 'display:none') + '"><td colspan="6" style="padding:6px 4px 12px">' +
    '<div style="background:var(--surface2);border:1px solid var(--border);border-radius:8px;padding:10px">' +
      '<div style="display:flex;gap:12px;flex-wrap:wrap;align-items:flex-end">' +
        '<label style="' + lab + '">Festivo 2<select data-x="fest2" style="' + inp + ';width:auto;min-width:120px">' + o + '</select></label>' +
        '<label style="' + lab + '">Jornada (h)' + num('jornada', 'auto') + '</label>' +
        '<label style="' + lab + '">Mín. h/semana' + num('minSem', '—') + '</label>' +
        '<label style="' + lab + '">Máx. h/semana' + num('maxSem', '—') + '</label>' +
      '</div>' +
      '<div style="font-size:.66rem;color:var(--gold);text-transform:uppercase;letter-spacing:.07em;margin:10px 0 4px;font-weight:700">Horario propio</div>' +
      '<div style="font-size:.7rem;color:var(--text2);margin-bottom:4px">El día que tenga horas, ese día hace eso; «Libre», libra. El resto, como siempre.</div>' +
      '<div style="overflow-x:auto"><table style="border-collapse:collapse">' +
        '<tr style="font-size:.64rem;color:var(--text2)"><th></th><th>Entra</th><th>Sale</th><th>Entra 2</th><th>Sale 2</th><th>Libre</th></tr>' + filas +
      '</table></div>' +
      planPetHtml(s, g, inp) +
      '<div style="margin-top:10px;display:flex;gap:8px"><button type="button" class="bs" style="padding:4px 10px;font-size:.72rem" onclick="planLimpiarMas(\'' + s.id + '\')">Quitar todo esto</button>' +
        '<button type="button" class="bs" style="padding:4px 10px;font-size:.72rem;margin-left:auto" onclick="planVerMas(\'' + s.id + '\')">✕ Cerrar</button></div>' +
    '</div></td></tr>';
}
function planLimpiarMas(sid){
  var tr = document.querySelector('#plan-cuerpo tr[data-extra="' + sid + '"]'); if (!tr) return;
  tr.querySelectorAll('input').forEach(function(i){ if (i.type === 'checkbox') i.checked = false; else i.value = ''; });
  var f = tr.querySelector('[data-x="fest2"]'); if (f) f.value = '-1';
  tr.querySelectorAll('[data-pet]').forEach(function(r){ r.remove(); });
}
function planLeerMas(cuerpo, sid, g){
  var tr = cuerpo.querySelector('tr[data-extra="' + sid + '"]'); if (!tr) return;
  var f2 = tr.querySelector('[data-x="fest2"]').value;
  g.fest2 = (f2 === 'j' || f2 === 'r') ? f2 : parseInt(f2, 10);
  ['jornada','minSem','maxSem'].forEach(function(k){
    var v = parseFloat(String(tr.querySelector('[data-x="' + k + '"]').value).replace(',', '.'));
    g[k] = v > 0 ? v : '';
  });
  var pr = {};
  tr.querySelectorAll('[data-d]').forEach(function(i){
    var d = i.dataset.d, k = i.dataset.f;
    var v = i.type === 'checkbox' ? i.checked : i.value;
    if (!v) return;
    pr[d] = pr[d] || {}; pr[d][k] = v;
  });
  Object.keys(pr).forEach(function(d){ if (!pr[d].libre && !(pr[d].ini && pr[d].fin)) delete pr[d]; });
  g.propio = pr;
  g.pet = petLeer(tr);
}
function planReglasHtml(p, lista, inp, tit){
  var sel = function(v, k, i, j){
    /* «—» deja la pareja sin efecto sin tener que borrarla: al guardar
       se cae sola, igual que una a medio poner. */
    return '<select data-par="' + k + '" data-i="' + i + '" data-j="' + j + '" style="' + inp + '">' +
      '<option value=""' + (v ? '' : ' selected') + '>—</option>' + lista.map(function(s){
      return '<option value="' + s.id + '"' + (s.id === v ? ' selected' : '') + '>' + esc(s.name) + '</option>'; }).join('') + '</select>';
  };
  var parejas = function(k, txt, ayuda){
    var l = p[k] || [];
    return '<div style="margin-top:10px;font-size:.78rem;color:var(--text)">' + txt + ' <span style="font-size:.7rem;color:var(--text2)">' + ayuda + '</span></div>' +
      l.map(function(par, i){
        return '<div style="display:flex;gap:6px;align-items:center;margin-top:5px">' + sel(par[0], k, i, 0) + '<span style="color:var(--text2)">y</span>' + sel(par[1], k, i, 1) +
          '<button type="button" class="bs" style="padding:3px 9px;color:#e87c6f;border-color:#e87c6f" onclick="planPareja(\'' + k + '\',' + i + ')">✕</button></div>';
      }).join('') +
      '<button type="button" class="bs" style="margin-top:6px;padding:4px 10px;font-size:.74rem" onclick="planPareja(\'' + k + '\',-1)">+ Añadir pareja</button>';
  };
  return '<div style="' + tit + '">Reglas de equipo</div>' +
    '<div style="display:flex;gap:14px;flex-wrap:wrap;font-size:.78rem;color:var(--text2)">' +
      '<label style="display:flex;align-items:center;gap:6px">Máx. días seguidos trabajando' +
        '<input type="number" min="0" max="14" data-n="maxSeguidos" value="' + (+p.maxSeguidos || 0) + '" style="' + inp + ';width:56px"></label>' +
      '<label style="display:flex;align-items:center;gap:6px">Mín. días libres a la semana' +
        '<input type="number" min="0" max="7" data-n="minLibres" value="' + (+p.minLibres || 0) + '" style="' + inp + ';width:56px"></label>' +
      '<label style="display:flex;align-items:center;gap:6px" title="Los que entran antes de las 11. Si falta gente se quita de la noche o del mediodía, nunca de la mañana.">Mín. por la mañana' +
        '<input type="number" min="0" max="12" data-n3="minMan" value="' + (p.minMan == null ? 3 : (+p.minMan || 0)) + '" style="' + inp + ';width:56px"></label>' +
      '<label style="display:flex;align-items:center;gap:6px" title="Los que hay trabajando a la vez entre las 13 y las 15, entren a la hora que entren.">En las comidas (13 a 15)' +
        '<input type="number" min="0" max="12" data-n3="comidas" value="' + (p.comidas == null ? 4 : (+p.comidas || 0)) + '" style="' + inp + ';width:56px"></label>' +
      '<label style="display:flex;align-items:center;gap:6px"><input type="checkbox" data-c="justo"' + (p.justo ? ' checked' : '') + ' style="width:16px;height:16px;accent-color:#c9a84c">Repartir los cierres por igual</label>' +
    '</div>' +
    '<div style="font-size:.7rem;color:var(--text2);margin-top:4px">0 = sin límite.</div>' +
    '<label style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;margin-top:10px;font-size:.78rem;color:var(--text2)">Encargados: un día a la semana pueden descansar solo' +
      '<input type="number" min="0" max="16" step="0.5" data-n2="descEnc" value="' + (+p.descEnc > 0 ? p.descEnc : '') + '" placeholder="—" style="' + inp + ';width:56px">h para cambiar de turno</label>' +
    '<div style="font-size:.7rem;color:var(--text2)">Vacío o 0 = nunca, nadie descansa de menos. Con un número, el que viene cerrando puede pasar a abrir y se alternan. Sale avisado.</div>' +
    parejas('noCoinciden', 'No coinciden', '(avisa si libran o tienen vacaciones el mismo día)') +
    parejas('juntos', 'Van juntos', '(se intenta que hagan el mismo turno)');
}
function planLeerReglas(cuerpo, p){
  var j = cuerpo.querySelector('[data-c="justo"]'); if (!j) return;
  p.justo = !!j.checked;
  var rf = cuerpo.querySelector('[data-c="repFiestas"]'); if (rf) p.repFiestas = !!rf.checked;
  var mm = cuerpo.querySelector('[data-n3="minMan"]'); if (mm) p.minMan = Math.max(0, parseInt(mm.value, 10) || 0);
  var mc = cuerpo.querySelector('[data-n3="comidas"]'); if (mc) p.comidas = Math.max(0, parseInt(mc.value, 10) || 0);
  var de = cuerpo.querySelector('[data-n2="descEnc"]');
  if (de) { var v = parseFloat(String(de.value).replace(',', '.')); p.descEnc = v > 0 ? v : ''; }
  ['noCoinciden','juntos'].forEach(function(k){
    var l = [];
    cuerpo.querySelectorAll('select[data-par="' + k + '"]').forEach(function(s){
      var i = +s.dataset.i; l[i] = l[i] || []; l[i][+s.dataset.j] = s.value;
    });
    p[k] = l.filter(function(par){ return par && par[0] && par[1] && par[0] !== par[1]; });
  });
}
function planPareja(k, i){
  var p = leerPlanDeLaVentana();
  p[k] = p[k] || [];
  if (i < 0) {
    var l = visibleStaff(); if (l.length < 2) return;
    /* leer filtra las parejas a medio poner; la nueva se mete despues */
    p[k].push([l[0].id, l[1].id]);
  } else p[k].splice(i, 1);
  guardarPlan(p); pintarPlan();
}
/* Resumen de lo que ha quedado, semana a semana: horas, dias y cierres
   de cada uno, con lo que se pasa del tope en rojo y lo que se queda
   corto en naranja. */
function planResumen(p, lista, dias, avisos){
  var lunes = [];
  dias.forEach(function(d){ var l = isoDe(lunesDe(new Date(d.y, d.m, d.d))); if (lunes.indexOf(l) < 0) lunes.push(l); });
  if (!lunes.length) return '';
  var gente = lista.filter(function(s){ var g = p.gente[s.id]; return g && g.grupo !== 'no'; });
  var th = '<tr><th style="text-align:left;padding:3px 6px;color:var(--text2);font-weight:500">Persona</th>' + lunes.map(function(l){
    var f = deIso(l); return '<th style="padding:3px 6px;color:var(--text2);font-weight:500;white-space:nowrap">' + f.getDate() + '/' + (f.getMonth() + 1) + '</th>'; }).join('') + '</tr>';
  var tb = gente.map(function(s){
    var g = p.gente[s.id];
    return '<tr><td style="padding:3px 6px;color:' + RCOL[s.role] + ';font-weight:600;white-space:nowrap">' + esc(s.name) + '</td>' + lunes.map(function(l){
      var f0 = deIso(l), h = 0, dT = 0, cie = 0;
      for (var i = 0; i < 7; i++) {
        var f = new Date(f0.getFullYear(), f0.getMonth(), f0.getDate() + i);
        var c = gcAt(s.id, {y:f.getFullYear(), m:f.getMonth(), d:f.getDate()});
        if (!c || c.estado !== 'trabajo' || !c.inicio) continue;
        dT++; h += horasDeCelda(c);
        var a = aMin(c.inicio), b = aMin(c.fin); if (b <= a) b += 1440;
        var cierre = temporadaDia(f) === 'invierno' ? 27*60 : 25*60;
        if (b >= cierre - 1) cie++;
      }
      h = Math.round(h * 10) / 10;
      var tq = {man:0, med:0, noc:0}, tMax = 0, tSem = '';
      for (var j = 0; j < 7; j++) {
        var fj = new Date(f0.getFullYear(), f0.getMonth(), f0.getDate() + j);
        var cj = gcAt(s.id, {y:fj.getFullYear(), m:fj.getMonth(), d:fj.getDate()});
        if (!cj || cj.estado !== 'trabajo' || !cj.inicio) continue;
        var aj = aMin(cj.inicio), bj = aMin(cj.fin); if (bj <= aj) bj += 1440;
        var cierreJ = temporadaDia(fj) === 'invierno' ? 27*60 : 25*60;
        tq[bj >= cierreJ - 1 ? 'noc' : aj < 11*60 ? 'man' : aj < 15*60 ? 'med' : 'noc']++;
      }
      Object.keys(tq).forEach(function(k){ if (tq[k] > tMax) { tMax = tq[k]; tSem = k; } });
      var tEt = {man:'Mañ', med:'Tarde', noc:'Noche'}[tSem] || '';
      var col = 'var(--text)', nota = [];
      if (+g.maxSem > 0 && h > +g.maxSem) { col = '#e87c6f'; nota.push('pasa de ' + g.maxSem + ' h'); }
      else if (+g.minSem > 0 && h < +g.minSem) { col = '#e8a020'; nota.push('no llega a ' + g.minSem + ' h'); }
      if (+p.minLibres > 0 && 7 - dT < +p.minLibres) { col = '#e8a020'; nota.push('solo ' + (7 - dT) + ' libres'); }
      if (nota.length) avisos.push('Semana del ' + f0.getDate() + '/' + (f0.getMonth() + 1) + ': ' + s.name + ' ' + nota.join(', '));
      return '<td style="padding:3px 6px;text-align:center;white-space:nowrap;color:' + col + '">' + (tEt ? '<span style="color:var(--gold2);font-weight:600">' + tEt + '</span> ' : '') + '<b>' + h + 'h</b> <span style="color:var(--text2)">' + dT + 'd' + (cie ? ' · ' + cie + 'C' : '') + '</span></td>';
    }).join('') + '</tr>';
  }).join('');
  return '<div style="margin-top:8px;color:var(--text2)">Cómo queda cada semana (turno · horas · días · C = cierres):</div>' +
    '<div style="overflow-x:auto;margin-top:4px"><table style="border-collapse:collapse;font-size:.74rem">' + th + tb + '</table></div>';
}

/* Las semanas del mes que se esta viendo, de lunes a domingo. */
function planSemanas(){ return planSemanasDe(curY, curM); }
function planSemanasDe(y, m){
  var dias = diasDelMes(y, m), out = [];
  for (var i = 0; i < dias.length; i += 7) {
    var tramo = dias.slice(i, i + 7), a = tramo[0], b = tramo[tramo.length - 1];
    out.push({dias:tramo, txt: a.d + (a.m !== b.m ? ' ' + MESES[a.m].slice(0,3).toLowerCase() : '') + ' – ' + b.d + ' ' + MESES[b.m].slice(0,3).toLowerCase()});
  }
  return out;
}
function planBorrarSemana(i){
  var w = planSemanas()[i]; if (!w) return;
  if (!confirm('¿Borrar los turnos y festivos de todos del ' + w.txt + '?\nLas vacaciones, bajas y ausencias se quedan. Luego puedes deshacerlo.')) return;
  planDeshacer = JSON.stringify(sched);
  var n = 0;
  w.dias.forEach(function(dia){
    visibleStaff().forEach(function(s){
      var mes = (sched[dia.y] || {})[dia.m] || {};
      var c = mes[s.id] && mes[s.id][dia.d];
      if (c && (c.estado === 'trabajo' || c.estado === 'festivo' || c.estado === 'libre')) { delete mes[s.id][dia.d]; n++; }
    });
  });
  save(); renderAll();
  var bd = document.getElementById('plan-deshacer'); if (bd) bd.style.display = '';
  var caja = document.getElementById('plan-res'); if (caja) caja.innerHTML = '<b style="color:var(--gold2)">Semana del ' + esc(w.txt) + ' borrada</b> (' + n + ' días). Si te has equivocado, dale a Deshacer.';
  toast('Semana borrada');
}

// ================================================================
// REPARTIR VACACIONES
// ================================================================
// Reparte las vacaciones del año en tandas seguidas desde el día que
// se diga: cada uno los días que le tocan, como mucho los que se diga a
// la vez, sin que coincidan los que no pueden (los marcados, los dos
// cocineros, y quien cubre la cocina con un cocinero). Lo que sale son
// días de vacaciones normales, que se cambian como siempre en el
// cuadro, y se puede deshacer de golpe. Las reglas se guardan.
var vacDeshacer = null;

function vacReglas(){
  var p = cargarPlan();
  var v = p.vac || {};
  var y = curY;
  if (!v.desde) v.desde = y + '-03-30';
  if (v.dias === undefined || v.dias === null) v.dias = 30;
  if (v.dias2 === undefined) v.dias2 = 25;     /* segunda tanda (0 = no hay) */
  if (v.desde2 === undefined) v.desde2 = y + '-08-30';
  if (!v.max) v.max = 2;
  if (v.cocina === undefined) v.cocina = true;
  v.gente = v.gente || {};
  planPersonas(p);
  staff().forEach(function(s){
    if (v.gente[s.id]) return;
    v.gente[s.id] = {
      entra: !/^luis/i.test(s.name),
      junto: /^(valeriano|tamara|martin)/i.test(s.name)   /* no coinciden entre ellos */
    };
  });
  p.vac = v;
  return p;
}

function abrirVacas(){
  var ov = document.getElementById('vacasov');
  if (!ov) {
    ov = document.createElement('div'); ov.className = 'ov'; ov.id = 'vacasov';
    ov.innerHTML = '<div class="modal" style="max-width:560px;width:96vw"><div id="vacas-cuerpo"></div></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', function(e){ if (e.target === ov) ov.classList.remove('show'); });
  }
  var pv = vacReglas();
  /* Cada año guarda sus tandas: al volver a un año salen como se dejaron */
  pv.vac.porAno = pv.vac.porAno || {};
  if (pv.vac.tandas && pv.vac.tandas.length) pv.vac.porAno[String(pv.vac.desde).slice(0,4)] = {tandas:pv.vac.tandas, desde:pv.vac.desde, desde2:pv.vac.desde2};
  var guardado = pv.vac.porAno[String(curY)];
  if (guardado && guardado.tandas && guardado.tandas.length) {
    pv.vac.tandas = guardado.tandas; pv.vac.desde = guardado.desde; pv.vac.desde2 = guardado.desde2; guardarPlan(pv);
  }
  /* ¿Falta en las tandas alguien que coge vacaciones (o sobra alguien que ya no)? Se rehacen */
  var enTandas = {}; (pv.vac.tandas || []).forEach(function(t){ t.ids.forEach(function(id){ enTandas[id] = 1; }); });
  var cambio = staff().some(function(st){ var g = pv.vac.gente[st.id]; return g && (!!g.entra !== !!enTandas[st.id]); });
  if (cambio && pv.vac.tandas && pv.vac.tandas.length && String(pv.vac.desde).slice(0,4) === String(curY)) {
    pintarVacas(); vacCalcular._callado = true; vacCalcular(); vacCalcular._callado = false;
    ov.classList.add('show'); return;
  }
  if (!pv.vac.tandas || !pv.vac.tandas.length || String(pv.vac.desde).slice(0,4) !== String(curY)) {
    pv.vac.desde = curY + '-03-30'; pv.vac.desde2 = curY + '-08-30'; pv.vac.dias = 30; pv.vac.dias2 = 25; guardarPlan(pv);
    pintarVacas();                    /* para que existan los campos que lee vacCalcular */
    vacCalcular._callado = true; vacCalcular(); vacCalcular._callado = false;
  } else pintarVacas();
  ov.classList.add('show');
}
function cerrarVacas(){ var ov = document.getElementById('vacasov'); if (ov) ov.classList.remove('show'); }

function pintarVacas(resultado){
  var p = vacReglas(), v = p.vac;
  guardarPlan(p);
  var estrecho = window.innerWidth < 520;
  var inp = 'background:var(--surface2);border:1px solid var(--border);color:var(--text);border-radius:6px;padding:' + (estrecho ? '4px 3px' : '5px 6px') + ';font-family:inherit;font-size:' + (estrecho ? '.74rem' : '.8rem');
  var tit = 'font-size:.66rem;color:var(--gold);text-transform:uppercase;letter-spacing:.07em;margin:14px 0 6px;font-weight:700';
  var chk = 'width:18px;height:18px;accent-color:#c9a84c';
  var anoV = (v.desde || '').slice(0, 4);
  var fmtC = function(iso){ var f = deIso(iso); return f.getDate() + ' ' + MESES[f.getMonth()].slice(0,3).toLowerCase(); };
  var nomDe = function(id){ var s = staff().find(function(x){ return x.id === id; }); return esc(s ? s.name : id); };

  var anoN = parseInt(anoV, 10) || curY, opts = '';
  for (var ya = Math.min(anoN, curY) - 1; ya <= Math.max(anoN, curY) + 3; ya++) opts += '<option' + (ya === anoN ? ' selected' : '') + '>' + ya + '</option>';
  var h = '<h3 style="display:flex;align-items:center;gap:10px">Vacaciones <select onchange="vacCambiarAno(this.value)" style="' + inp + ';font-size:1rem;font-weight:700">' + opts + '</select></h3>' +
    '<div style="font-size:.8rem;color:var(--text2);line-height:1.5;margin-bottom:6px">Cambia si quieres el día que empieza cada tanda o los días, y dale al botón de abajo. Después también puedes tocar cualquier día en el cuadro.</div>';

  (v.tandas || []).forEach(function(t, i){
    if (i === 0 || t.ronda !== v.tandas[i-1].ronda)
      h += '<div style="' + tit + '">' + (t.ronda === 1 ? 'Primera tanda' : 'Segunda tanda') + '</div>';
    h += '<div data-tanda="' + i + '" style="display:flex;align-items:center;gap:10px;padding:7px 0;border-bottom:1px solid var(--border);flex-wrap:wrap">' +
      '<div style="flex:1 1 130px;font-weight:700;font-size:.86rem">' + t.ids.map(nomDe).join(' + ') + '</div>' +
      '<input type="date" data-k="desde" value="' + t.desde + '" oninput="vacRecontar(this)" style="' + inp + ';width:' + (estrecho ? '122px' : '140px') + '">' +
      '<label style="display:flex;align-items:center;gap:4px;font-size:.74rem;color:var(--text2)"><input type="number" min="0" max="120" data-k="dias" value="' + vacDiasTanda(t) + '" oninput="vacRecontar(this)" style="' + inp + ';width:52px">días</label>' +
      '<div data-k="hasta" style="font-size:.78rem;color:var(--text2);min-width:74px">' + (vacDiasTanda(t) > 0 ? 'hasta ' + fmtC(t.hasta) : 'sin vacaciones') + '</div></div>';
  });

  /* Las parejas: cada uno elige en qué tanda va (la segunda va igual) */
  var r1 = (v.tandas || []).filter(function(t){ return t.ronda === 1; });
  if (!r1.length) r1 = (v.tandas || []).filter(function(t){ return t.ronda === 2; });
  if (r1.length) {
    var avisos = vacChoques(p);
    h += '<details style="margin-top:12px"' + (vacParejasAbierto ? ' open' : '') + ' ontoggle="vacParejasAbierto=this.open"><summary style="cursor:pointer;font-size:.8rem;color:var(--gold2);font-weight:600">Cambiar parejas</summary>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px 12px;margin-top:8px">';
    r1.forEach(function(t, k){ t.ids.forEach(function(id){
      h += '<label style="display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:.8rem"><b>' + nomDe(id) + '</b>' +
        '<select onchange="vacMover(\'' + id + '\', this.value)" style="' + inp + '">' +
        r1.map(function(_, j){ return '<option value="' + j + '"' + (j === k ? ' selected' : '') + '>Tanda ' + (j + 1) + '</option>'; }).join('') +
        '<option value="nueva">Tanda nueva</option></select></label>';
    }); });
    h += '</div>' + (avisos.length ? '<div style="margin-top:8px;font-size:.74rem;color:#e0b168">Ojo: ' + avisos.map(esc).join(' · ') + '</div>' : '') + '</details>';
  }
  var fuera = staff().filter(function(st){ return v.gente[st.id] && !v.gente[st.id].entra; }).map(function(st){ return esc(st.name); });
  if (fuera.length) h += '<div style="margin-top:8px;font-size:.72rem;color:var(--text2)">No cogen vacaciones: ' + fuera.join(', ') + ' (se cambia en «Cambiar reglas»).</div>';
  h += '<div id="vacas-res" style="margin-top:12px;font-size:.78rem;line-height:1.5">' + (resultado || '') + '</div>' +
    '<button class="bp" onclick="vacAplicar()" style="width:100%;margin-top:12px;padding:12px;font-size:.95rem">&#127958;&#65039; Poner en el horario</button>' +
    '<div class="mact" style="margin-top:8px">' +
      '<button class="bs" id="vac-deshacer" onclick="vacDeshacerYa()"' + (vacDeshacer ? '' : ' style="display:none"') + '>Deshacer</button>' +
      '<button class="bs" onclick="cerrarVacas()" style="margin-left:auto">Cerrar</button>' +
    '</div>' +

    '<details style="margin-top:14px;border-top:1px solid var(--border);padding-top:10px"><summary style="cursor:pointer;font-size:.8rem;color:var(--gold2);font-weight:600">Cambiar reglas</summary>' +
    '<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:8px;margin-top:10px;font-size:.76rem;color:var(--text2)">' +
      '<label style="display:flex;flex-direction:column;gap:3px">Empiezan el<input type="date" id="vac-desde" value="' + esc(v.desde) + '" style="' + inp + '"></label>' +
      '<label style="display:flex;flex-direction:column;gap:3px">Días 1ª tanda (0 = no hay)<input type="number" min="0" max="120" id="vac-dias" value="' + v.dias + '" style="' + inp + '"></label>' +
      '<label style="display:flex;flex-direction:column;gap:3px">Días 2ª tanda (0 = no hay)<input type="number" min="0" max="120" id="vac-dias2" value="' + v.dias2 + '" style="' + inp + '"></label>' +
      '<label style="display:flex;flex-direction:column;gap:3px">2ª tanda empieza el<input type="date" id="vac-desde2" value="' + esc(v.desde2 || '') + '" style="' + inp + '"></label>' +
      '<label style="display:flex;flex-direction:column;gap:3px">Por tanda, como mucho<input type="number" min="1" max="10" id="vac-max" value="' + v.max + '" style="' + inp + '"></label>' +
    '</div>' +
    '<label style="display:flex;align-items:center;gap:8px;margin-top:10px;font-size:.76rem;color:var(--text2)"><input type="checkbox" id="vac-cocina"' + (v.cocina ? ' checked' : '') + ' style="' + chk + '">' +
      'Que siempre quede cocina</label>' +
    '<table style="border-collapse:collapse;width:100%;font-size:.8rem;margin-top:10px">' +
    '<tr style="color:var(--text2);font-size:.68rem;text-align:left"><th style="padding:3px">Nombre</th><th style="padding:3px;text-align:center">Coge</th><th style="padding:3px;text-align:center">No coinciden</th></tr>';
  staff().forEach(function(s){
    var g = v.gente[s.id];
    h += '<tr data-vid="' + s.id + '"><td style="padding:3px;color:' + RCOL[s.role] + ';font-weight:600">' + esc(s.name) + '</td>' +
      '<td style="padding:3px;text-align:center"><input type="checkbox" data-k="entra"' + (g.entra ? ' checked' : '') + ' style="' + chk + '"></td>' +
      '<td style="padding:3px;text-align:center"><input type="checkbox" data-k="junto"' + (g.junto ? ' checked' : '') + ' style="' + chk + '"></td></tr>';
  });
  h += '</table>' +
    '<label style="display:flex;align-items:center;gap:8px;margin-top:10px;font-size:.76rem;color:var(--text2)"><input type="checkbox" id="vac-limpiar" checked style="' + chk + '">' +
      'Al poner, quitar las vacaciones que ya hubiera en esas fechas (lo ya pasado no se toca)</label>' +
    '<button class="bs" onclick="vacCalcular()" style="width:100%;margin-top:10px">Rehacer las tandas con estas reglas</button>' +
    '</details>' +
    '<details style="margin-top:10px;border-top:1px solid var(--border);padding-top:10px"' + (vacRecuperarAbierto ? ' open' : '') + '><summary style="cursor:pointer;font-size:.8rem;color:var(--gold2);font-weight:600">Recuperar vacaciones de antes</summary>' +
      '<div style="font-size:.74rem;color:var(--text2);margin:8px 0">Trae del historial cómo estaban las vacaciones de ese año en el momento que digas y las deja así. Lo demás (turnos, festivos) no se toca. Se puede deshacer.</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;font-size:.78rem;color:var(--text2)">Como estaban el' +
        '<input type="date" id="rec-dia" value="' + esc(vacRecDefecto().slice(0,10)) + '" style="' + inp + '">a las' +
        '<input type="time" id="rec-hora" value="' + esc(vacRecDefecto().slice(11,16)) + '" style="' + inp + ';width:96px">' +
        'del año <select id="rec-ano" style="' + inp + '">' + opts + '</select></div>' +
      '<button class="bs" onclick="vacRecuperar()" style="width:100%;margin-top:10px">Recuperar</button>' +
    '</details>';
  document.getElementById('vacas-cuerpo').innerHTML = h;
}

function vacLeer(){
  var p = vacReglas(), v = p.vac;
  var d = document.getElementById('vac-desde'); if (d && d.value) v.desde = d.value;
  var n1 = parseInt((document.getElementById('vac-dias') || {}).value, 10); v.dias = isNaN(n1) ? (v.dias == null ? 30 : v.dias) : Math.max(0, n1);
  v.max = Math.max(1, parseInt((document.getElementById('vac-max') || {}).value, 10) || 2);
  var d2 = document.getElementById('vac-desde2'); v.desde2 = d2 ? (d2.value || '') : (v.desde2 || '');
  var n2 = parseInt((document.getElementById('vac-dias2') || {}).value, 10); v.dias2 = isNaN(n2) ? 25 : Math.max(0, n2);
  v.cocina = !!(document.getElementById('vac-cocina') || {}).checked;
  document.querySelectorAll('#vacas-cuerpo tr[data-vid]').forEach(function(tr){
    var g = v.gente[tr.dataset.vid] || {};
    g.entra = tr.querySelector('[data-k="entra"]').checked;
    g.junto = tr.querySelector('[data-k="junto"]').checked;
    v.gente[tr.dataset.vid] = g;
  });
  guardarPlan(p);
  return p;
}

/* Paso 1: los grupos y el orden, con unas fechas propuestas que luego
   se cambian una a una. */
function vacCalcular(){
  var p = vacLeer(), v = p.vac;
  var gente = staff().filter(function(s){ return v.gente[s.id] && v.gente[s.id].entra; });
  if (!gente.length) { toast('Marca quién coge vacaciones'); return; }
  var cocineros = gente.filter(function(s){ var g = p.gente[s.id]; return g ? (g.grupo === 'coc' || g.grupo === 'enccoc') : s.role === 'coc'; }).map(function(s){ return s.id; });
  var cubren = gente.filter(function(s){ var g = p.gente[s.id]; return g && g.cubreCoc; }).map(function(s){ return s.id; });
  function choca(a, b){
    if (v.gente[a].junto && v.gente[b].junto) return true;
    if (v.cocina) {
      if (cocineros.indexOf(a) >= 0 && cocineros.indexOf(b) >= 0) return true;
      if ((cubren.indexOf(a) >= 0 && cocineros.indexOf(b) >= 0) || (cubren.indexOf(b) >= 0 && cocineros.indexOf(a) >= 0)) return true;
      if (cubren.indexOf(a) >= 0 && cubren.indexOf(b) >= 0) return true;
    }
    return false;
  }
  var ids = gente.map(function(s){ return s.id; });
  ids.sort(function(a, b){
    var ca = ids.filter(function(x){ return x !== a && choca(a, x); }).length;
    var cb = ids.filter(function(x){ return x !== b && choca(b, x); }).length;
    return cb - ca;
  });
  var tanda = {}, sol = null;
  function probar(i, K, cupo){
    if (i === ids.length) { sol = JSON.parse(JSON.stringify(tanda)); return true; }
    var id = ids[i];
    for (var k = 0; k < K; k++) {
      if (cupo[k].length >= v.max) continue;
      if (cupo[k].some(function(o){ return choca(id, o); })) continue;
      cupo[k].push(id); tanda[id] = k;
      if (probar(i + 1, K, cupo)) return true;
      cupo[k].pop(); delete tanda[id];
    }
    return false;
  }
  var K = Math.ceil(ids.length / v.max);
  while (!sol && K <= ids.length) {
    var cupo = []; for (var k = 0; k < K; k++) cupo.push([]);
    probar(0, K, cupo);
    if (!sol) K++;
  }
  if (!sol) { toast('No se puede repartir con esas reglas'); return; }
  var grupos = [];
  for (var k = 0; k < K; k++) { var q = ids.filter(function(id){ return sol[id] === k; }); if (q.length) grupos.push(q); }
  var ini = deIso(v.desde), L = v.dias, L2 = v.dias2;
  var fin1 = new Date(ini.getFullYear(), ini.getMonth(), ini.getDate() + grupos.length * L);
  var ini2 = v.desde2 ? deIso(v.desde2) : fin1;
  v.tandas = [];
  if (L > 0) grupos.forEach(function(q, i){
    var a = new Date(ini.getFullYear(), ini.getMonth(), ini.getDate() + i * L);
    v.tandas.push({ronda:1, ids:q, dias:L, desde:isoDe(a), hasta:isoDe(new Date(a.getFullYear(), a.getMonth(), a.getDate() + L - 1))});
  });
  /* Segunda: el mismo orden, así el que fue el último lo sigue siendo */
  if (L2 > 0) grupos.forEach(function(q, i){
    var a = new Date(ini2.getFullYear(), ini2.getMonth(), ini2.getDate() + i * L2);
    v.tandas.push({ronda:2, ids:q, dias:L2, desde:isoDe(a), hasta:isoDe(new Date(a.getFullYear(), a.getMonth(), a.getDate() + L2 - 1))});
  });
  v.porAno = v.porAno || {};
  v.porAno[String(v.desde).slice(0,4)] = {tandas:v.tandas, desde:v.desde, desde2:v.desde2};
  guardarPlan(p);
  pintarVacas(vacCalcular._callado ? '' : '<b style="color:var(--gold2)">Tandas rehechas.</b>');
}

function vacLeerTandas(v){
  document.querySelectorAll('#vacas-cuerpo [data-tanda]').forEach(function(tr){
    var t = v.tandas[+tr.dataset.tanda]; if (!t) return;
    var a = tr.querySelector('[data-k="desde"]').value;
    var nd = parseInt((tr.querySelector('[data-k="dias"]') || {}).value, 10);
    if (nd >= 0) t.dias = nd;
    if (a) {
      var L = Math.max(1, vacDiasTanda(t)), f = deIso(a);
      t.desde = a; t.hasta = isoDe(new Date(f.getFullYear(), f.getMonth(), f.getDate() + L - 1));
    }
  });
}
function vacDiasTanda(t){ return (t.dias !== undefined && t.dias !== null) ? t.dias : (Math.round((deIso(t.hasta) - deIso(t.desde)) / 86400000) + 1); }

/* Paso 2: las fechas que se han puesto, al horario. */
function vacAplicar(){
  var p = vacLeer(), v = p.vac;
  if (!v.tandas || !v.tandas.length) { vacCalcular(); return; }
  vacLeerTandas(v);
  var malas = v.tandas.filter(function(t){ return vacDiasTanda(t) > 0 && (!t.desde || !t.hasta); });
  if (malas.length) { toast('Revisa las fechas: alguna tanda acaba antes de empezar'); return; }
  /* Nunca 4 a la vez: con las fechas puestas, se cuenta día a día (y si no
     se quitan las de antes, también las que ya hay). Si pasa, no se pone. */
  var LIM = 4, cuenta = {}, limpiar = !!(document.getElementById('vac-limpiar') || {}).checked;
  v.tandas.forEach(function(t){
    var a = deIso(t.desde), L = vacDiasTanda(t);
    for (var i = 0; i < L; i++) {
      var f = new Date(a.getFullYear(), a.getMonth(), a.getDate() + i), k = isoDe(f);
      cuenta[k] = cuenta[k] || {};
      t.ids.forEach(function(id){ cuenta[k][id] = 1; });
    }
  });
  if (!limpiar) Object.keys(cuenta).forEach(function(k){
    var f = deIso(k);
    staff().forEach(function(s){ var c = ((sched[f.getFullYear()] || {})[f.getMonth()] || {})[s.id]; c = c && c[f.getDate()]; if (c && c.estado === 'vacaciones') cuenta[k][s.id] = 1; });
  });
  var choques = Object.keys(cuenta).sort().filter(function(k){ return Object.keys(cuenta[k]).length >= LIM; });
  if (choques.length) {
    var r = document.getElementById('vacas-res');
    if (r) r.innerHTML = '<div style="color:#e87c6f">No lo pongo: estos días coincidirían ' + LIM + ' o más de vacaciones: ' +
      esc(choques.slice(0, 10).map(function(k){ var f = deIso(k); return f.getDate() + '/' + (f.getMonth() + 1); }).join(', ')) +
      (choques.length > 10 ? '…' : '') + '. Mueve las fechas para que no se solapen tanto.</div>';
    toast('Hay días con ' + LIM + ' de vacaciones a la vez');
    return;
  }
  v.porAno = v.porAno || {};
  v.porAno[String(v.desde).slice(0,4)] = {tandas:v.tandas, desde:v.desde, desde2:v.desde2};
  guardarPlan(p);
  vacDeshacer = JSON.stringify(sched);
  var anos = {};
  v.tandas.forEach(function(t){ anos[t.desde.slice(0,4)] = 1; anos[t.hasta.slice(0,4)] = 1; });
  /* Lo ya pasado no se toca nunca, y solo se quitan vacaciones dentro
     del tramo que cubren las tandas */
  var hoyV = new Date(); hoyV.setHours(0,0,0,0);
  var tIni = null, tFin = null;
  v.tandas.forEach(function(t){ if (vacDiasTanda(t) > 0) { var a = deIso(t.desde), b = deIso(t.hasta); if (!tIni || a < tIni) tIni = a; if (!tFin || b > tFin) tFin = b; } });
  if (tIni && tIni < hoyV) tIni = hoyV;
  v.antesDePoner = v.antesDePoner || {};
  v.antesDePoner[String(v.desde).slice(0,4)] = new Date().toISOString();
  if (tIni && tFin && document.getElementById('vac-limpiar') && document.getElementById('vac-limpiar').checked) {
    for (var f0 = new Date(tIni); f0 <= tFin; f0.setDate(f0.getDate() + 1)) {
      var mes0 = (sched[f0.getFullYear()] || {})[f0.getMonth()] || {};
      Object.keys(mes0).forEach(function(sid){ var c = mes0[sid] && mes0[sid][f0.getDate()]; if (c && c.estado === 'vacaciones') delete mes0[sid][f0.getDate()]; });
    }
  }
  var turnosFuera = 0, totales = {};
  v.tandas.forEach(function(t){
    var a = deIso(t.desde), L = vacDiasTanda(t);
    t.ids.forEach(function(sid){
      for (var i = 0; i < L; i++) {
        var f = new Date(a.getFullYear(), a.getMonth(), a.getDate() + i);
        if (f < hoyV) continue;                       /* el pasado, como estaba */
        var y = f.getFullYear(), m = f.getMonth(), d = f.getDate();
        if (!sched[y]) sched[y] = {};
        if (!sched[y][m]) sched[y][m] = {};
        if (!sched[y][m][sid]) sched[y][m][sid] = {};
        var antes = sched[y][m][sid][d];
        if (antes && antes.estado === 'trabajo' && antes.inicio) turnosFuera++;
        if (!antes || antes.estado !== 'vacaciones') totales[sid] = (totales[sid] || 0) + 1;
        sched[y][m][sid][d] = {estado:'vacaciones', nota:(antes && antes.nota) || ''};
      }
    });
  });
  /* Comprobación: ningún día con más de los permitidos a la vez */
  var pasados = [];
  Object.keys(anos).forEach(function(ano){
    ano = +ano;
    for (var i = 0; i < 366; i++) {
      var f = new Date(ano, 0, 1 + i); if (f.getFullYear() !== ano) break;
      var n = 0;
      staff().forEach(function(s){ var c = ((sched[ano] || {})[f.getMonth()] || {})[s.id]; c = c && c[f.getDate()]; if (c && c.estado === 'vacaciones') n++; });
      if (n > v.max) pasados.push(f.getDate() + '/' + (f.getMonth() + 1) + ' (' + n + ')');
    }
  });
  save();
  renderAll();
  var nom = function(id){ var s = staff().find(function(x){ return x.id === id; }); return s ? s.name : id; };
  pintarVacas('<b style="color:var(--gold2)">Puesto en el horario.</b> Días de cada uno: ' +
    Object.keys(totales).map(function(id){ return esc(nom(id)) + ' ' + totales[id]; }).join(', ') + '.' +
    (turnosFuera ? '<div style="color:#e0b168;margin-top:4px">' + turnosFuera + ' días tenían turno y se ha quitado.</div>' : '') +
    (pasados.length ? '<div style="color:#e87c6f;margin-top:4px">Ojo: hay días con más de ' + v.max + ' de vacaciones a la vez: ' +
      esc(pasados.slice(0, 12).join(', ')) + (pasados.length > 12 ? '…' : '') + '. Revisa las fechas.</div>' : ''));
  toast('Vacaciones puestas');
}
/* Para el botón de antes */
function vacRepartir(){ vacCalcular(); }

function vacDeshacerYa(){
  if (!vacDeshacer) return;
  try { sched = JSON.parse(vacDeshacer); } catch(e){ return; }
  vacDeshacer = null;
  save(); renderAll();
  pintarVacas('Deshecho: las vacaciones están como antes.');
  toast('Deshecho');
}

function vacRecontar(el){
  var fila = el.closest('[data-tanda]'); if (!fila) return;
  var a = fila.querySelector('[data-k="desde"]').value, L = parseInt(fila.querySelector('[data-k="dias"]').value, 10);
  if (L === 0) { fila.querySelector('[data-k="hasta"]').textContent = 'sin vacaciones'; return; }
  if (!a || !(L > 0)) return;
  var f = deIso(a), h = new Date(f.getFullYear(), f.getMonth(), f.getDate() + L - 1);
  fila.querySelector('[data-k="hasta"]').textContent = 'hasta ' + h.getDate() + ' ' + MESES[h.getMonth()].slice(0,3).toLowerCase();
}

/* Otro año: las tandas de ese año, con las mismas reglas */
function vacCambiarAno(y){
  var p = vacLeer(), v = p.vac;
  y = parseInt(y, 10); if (!y) return;
  vacLeerTandas(v);
  v.porAno = v.porAno || {};
  if (v.tandas && v.tandas.length) v.porAno[String(v.desde).slice(0,4)] = {tandas:v.tandas, desde:v.desde, desde2:v.desde2};
  var g = v.porAno[String(y)];
  if (g && g.tandas && g.tandas.length) {
    v.tandas = g.tandas; v.desde = g.desde; v.desde2 = g.desde2; guardarPlan(p);
    var sel0 = document.getElementById('yr');
    if (sel0 && String(curY) !== String(y)) { curY = y; sel0.value = String(y); renderAll(); }
    pintarVacas();
    return;
  }
  var md = function(iso, def){ return iso ? iso.slice(4) : def; };
  v.desde = y + md(v.desde, '-03-30');
  v.desde2 = y + md(v.desde2, '-08-30');
  guardarPlan(p);
  pintarVacas();
  var c = document.getElementById('vac-desde'); if (c) c.value = v.desde;
  var c2 = document.getElementById('vac-desde2'); if (c2) c2.value = v.desde2;
  vacCalcular._callado = true; vacCalcular(); vacCalcular._callado = false;
  /* y el cuadro de vacaciones pasa a ese año */
  var sel = document.getElementById('yr');
  if (sel && String(curY) !== String(y)) { curY = y; sel.value = String(y); renderAll(); }
}

var vacParejasAbierto = false;
/* Lo que no cumple las reglas en las tandas tal como están */
function vacChoques(p){
  var v = p.vac, out = [];
  var nom = function(id){ var s = staff().find(function(x){ return x.id === id; }); return s ? s.name : id; };
  var esCoc = function(id){ var g = p.gente[id]; var s = staff().find(function(x){ return x.id === id; }); return g ? (g.grupo === 'coc' || g.grupo === 'enccoc') : (s && s.role === 'coc'); };
  var cubre = function(id){ var g = p.gente[id]; return !!(g && g.cubreCoc); };
  (v.tandas || []).filter(function(t){ return t.ronda === 1; }).forEach(function(t, k){
    var ids = t.ids;
    if (ids.length > v.max) out.push('la tanda ' + (k + 1) + ' tiene ' + ids.length + ' personas');
    for (var a = 0; a < ids.length; a++) for (var b = a + 1; b < ids.length; b++) {
      var x = ids[a], y = ids[b];
      if (v.gente[x] && v.gente[y] && v.gente[x].junto && v.gente[y].junto) out.push(nom(x) + ' y ' + nom(y) + ' no pueden coincidir');
      else if (v.cocina && esCoc(x) && esCoc(y)) out.push(nom(x) + ' y ' + nom(y) + ' son los dos de cocina');
      else if (v.cocina && ((cubre(x) && esCoc(y)) || (cubre(y) && esCoc(x)) || (cubre(x) && cubre(y)))) out.push('con ' + nom(x) + ' y ' + nom(y) + ' fuera nadie cubre la cocina');
    }
  });
  return out;
}
/* Pasar a alguien a otra tanda (en las dos rondas a la vez) */
function vacMover(sid, dest){
  var p = vacLeer(), v = p.vac;
  vacLeerTandas(v);
  var r1 = v.tandas.filter(function(t){ return t.ronda === 1; }), r2 = v.tandas.filter(function(t){ return t.ronda === 2; });
  var sumar = function(iso, n){ var f = deIso(iso); return isoDe(new Date(f.getFullYear(), f.getMonth(), f.getDate() + n)); };
  [r1, r2].forEach(function(r){ r.forEach(function(t){ t.ids = t.ids.filter(function(x){ return x !== sid; }); }); });
  if (dest === 'nueva') {
    [r1, r2].forEach(function(r, i){
      if (!r.length) return;
      var ult = r[r.length - 1], L = ult.dias || (i ? v.dias2 : v.dias);
      var d = sumar(ult.hasta, 1);
      r.push({ronda: i + 1, ids: [], dias: L, desde: d, hasta: sumar(d, L - 1)});
    });
    dest = (r1.length || r2.length) - 1;
  }
  dest = parseInt(dest, 10);
  if (r1[dest]) r1[dest].ids.push(sid);
  if (r2[dest]) r2[dest].ids.push(sid);
  /* Las tandas que se quedan vacías, fuera (en las dos rondas) */
  var vacias = [];
  r1.forEach(function(t, i){ if (!t.ids.length) vacias.push(i); });
  r2.forEach(function(t, i){ if (!t.ids.length && vacias.indexOf(i) < 0) vacias.push(i); });
  r1 = r1.filter(function(_, i){ return vacias.indexOf(i) < 0; });
  r2 = r2.filter(function(_, i){ return vacias.indexOf(i) < 0; });
  v.tandas = r1.concat(r2);
  v.porAno = v.porAno || {};
  v.porAno[String(v.desde).slice(0,4)] = {tandas:v.tandas, desde:v.desde, desde2:v.desde2};
  guardarPlan(p);
  vacParejasAbierto = true;
  pintarVacas('<b style="color:var(--gold2)">Parejas cambiadas.</b> Revisa las fechas y dale a «Poner en el horario».');
}

var vacRecuperarAbierto = false;
/* Por defecto, un minuto antes de la última vez que se pusieron las tandas de este año */
function vacRecDefecto(){
  var v = (cargarPlan().vac || {}), y = String(v.desde || curY).slice(0,4);
  var t = v.antesDePoner && v.antesDePoner[y];
  var f = t ? new Date(new Date(t).getTime() - 60000) : new Date(2026, 9, 26, 11, 30);
  var pad = function(n){ return (n < 10 ? '0' : '') + n; };
  return f.getFullYear() + '-' + pad(f.getMonth() + 1) + '-' + pad(f.getDate()) + 'T' + pad(f.getHours()) + ':' + pad(f.getMinutes());
}
function vacRecuperar(){
  vacRecuperarAbierto = true;
  var dia = (document.getElementById('rec-dia') || {}).value, hora = (document.getElementById('rec-hora') || {}).value || '23:59';
  var ano = (document.getElementById('rec-ano') || {}).value;
  if (!dia || !ano) { toast('Pon el día y el año'); return; }
  if (!window.Sync || !Sync.versionAnterior) { toast('Para recuperar hace falta estar conectado'); return; }
  var res = document.getElementById('vacas-res');
  if (res) res.innerHTML = 'Buscando en el historial…';
  var hasta = new Date(dia + 'T' + hora + ':00').toISOString();
  Sync.versionAnterior(hasta).then(function(r){
    var h = (r.datos || {}).horario || {};
    var viejo = h.rsch; if (typeof viejo === 'string') { try { viejo = JSON.parse(viejo); } catch(e){ viejo = null; } }
    if (!viejo) throw new Error('Esa copia no tiene horario');
    var antes = viejo[ano] || {}, ahora = sched[ano] = sched[ano] || {};
    vacDeshacer = JSON.stringify(sched);
    var puestos = 0, quitados = 0;
    var meses = {}; Object.keys(antes).forEach(function(m){ meses[m] = 1; }); Object.keys(ahora).forEach(function(m){ meses[m] = 1; });
    Object.keys(meses).forEach(function(m){
      var A = antes[m] || {}, B = ahora[m] = ahora[m] || {};
      var gente = {}; Object.keys(A).forEach(function(k){ gente[k] = 1; }); Object.keys(B).forEach(function(k){ gente[k] = 1; });
      Object.keys(gente).forEach(function(sid){
        var a = A[sid] || {}, b = B[sid] = B[sid] || {};
        var ds = {}; Object.keys(a).forEach(function(k){ ds[k] = 1; }); Object.keys(b).forEach(function(k){ ds[k] = 1; });
        Object.keys(ds).forEach(function(d){
          var va = a[d] && a[d].estado === 'vacaciones', vb = b[d] && b[d].estado === 'vacaciones';
          if (va && !vb) { b[d] = JSON.parse(JSON.stringify(a[d])); puestos++; }
          else if (vb && !va) { if (a[d]) b[d] = JSON.parse(JSON.stringify(a[d])); else delete b[d]; quitados++; }
        });
      });
    });
    save(); renderAll();
    var cuando = r.cuando ? new Date(r.cuando) : null;
    pintarVacas('<b style="color:var(--gold2)">Recuperadas las vacaciones de ' + esc(ano) + '</b>' +
      (cuando ? ' como estaban el ' + cuando.getDate() + '/' + (cuando.getMonth() + 1) + ' a las ' + cuando.toTimeString().slice(0,5) : '') +
      ': ' + puestos + ' días vuelven a ser de vacaciones y ' + quitados + ' se quitan. Si no era esto, Deshacer.');
    toast('Vacaciones recuperadas');
  }).catch(function(e){
    if (res) res.innerHTML = '<span style="color:#e87c6f">No he podido recuperarlas: ' + esc(e.message) + '</span>';
  });
}

// ================================================================
// PEGAR UNA SEMANA (de un horario en papel pasado a texto)
// ================================================================
// Una línea por persona: el nombre y los 7 días de lunes a domingo.
//   Valeriano: 16-1 17-1 16-1 16-1 16-1 16-1 F
// Turno «7-15» o «7:30-15:30», F festivo, V vacaciones, B baja,
// A ausencia, y «-» para dejar el día como está.
var pegarDeshacer = null;
function abrirPegarSemana(){
  var ov = document.getElementById('pegarov');
  if (!ov) {
    ov = document.createElement('div'); ov.className = 'ov'; ov.id = 'pegarov';
    ov.innerHTML = '<div class="modal" style="max-width:620px;width:96vw"><div id="pegar-cuerpo"></div></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', function(e){ if (e.target === ov) ov.classList.remove('show'); });
  }
  var ini = new Date(weekStart), fin = new Date(weekStart); fin.setDate(fin.getDate() + 6);
  var f = function(d){ return d.getDate() + '/' + (d.getMonth() + 1); };
  document.getElementById('pegar-cuerpo').innerHTML =
    '<h3>Pegar semana del ' + f(ini) + ' al ' + f(fin) + '</h3>' +
    '<div style="font-size:.8rem;color:var(--text2);line-height:1.5">Una línea por persona: el nombre y los 7 días, de lunes a domingo.<br>' +
      'Basta con la hora de entrar, como en el papel: <b>7</b>, <b>12</b>, <b>17</b>… y la de salir la pone la jornada de la temporada. ' +
      'Si quieres el turno entero, <b>7-15</b>.<br>' +
      '<b>F</b> festivo · <b>V</b> vacaciones · <b>B</b> baja · <b>A</b> ausencia · <b>-</b> lo deja como está.</div>' +
    '<textarea id="pegar-txt" rows="10" style="width:100%;margin-top:10px;background:var(--surface2);border:1px solid var(--border);color:var(--text);border-radius:6px;padding:8px;font-family:monospace;font-size:.85rem" placeholder="Tamara: 7 7 7 7 F 7 7&#10;Valeriano: 16 17 16 16 16 16 F"></textarea>' +
    '<div id="pegar-res" style="margin-top:8px;font-size:.78rem;line-height:1.5"></div>' +
    '<div class="mact" style="margin-top:12px;flex-wrap:wrap">' +
      '<button class="bp" onclick="pegarSemana()">Poner en la semana</button>' +
      '<button class="bs" id="pegar-deshacer" onclick="pegarDeshacerYa()"' + (pegarDeshacer ? '' : ' style="display:none"') + '>Deshacer</button>' +
      '<button class="bs" onclick="document.getElementById(\'pegarov\').classList.remove(\'show\')">Cerrar</button>' +
    '</div>';
  ov.classList.add('show');
  document.getElementById('pegar-txt').focus();
}
function pegarHora(t){
  var m = /^(\d{1,2})(?:[:.h](\d{2}))?$/.exec(t); if (!m) return null;
  var h = +m[1], mi = m[2] ? +m[2] : 0; if (h > 24 || mi > 59) return null;
  return (h % 24 < 10 ? '0' : '') + (h % 24) + ':' + (mi < 10 ? '0' : '') + mi;
}
function pegarLeer(txt){
  var gente = staff(), filas = [], errores = [];
  var norm = function(s){ return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, ''); };
  txt.split(/\n/).forEach(function(linea){
    linea = linea.trim(); if (!linea) return;
    /* El nombre es lo de delante hasta el primer día (un turno o una letra) */
    var toks = linea.replace(/[:;\t|,]+(?=\s|$)/g, ' ').split(/\s+/).filter(Boolean), k = 0;
    var esDia = function(t){ return /^[-._]$/.test(t) || /^[FXVBA]$/i.test(t) || /^\d{1,2}$/.test(t) ||
      /^\d{1,2}([:.h]\d{2})?[-+]\d{1,2}([:.h]\d{2})?$/.test(t); };
    while (k < toks.length && !esDia(toks[k])) k++;
    var m = [null, toks.slice(0, k).join(' '), toks.slice(k).join(' ')];
    if (!m[1]) { errores.push('Falta el nombre: ' + linea); return; }
    var n = norm(m[1]);
    var s = gente.find(function(x){ return norm(x.name) === n; }) || gente.find(function(x){ return n && norm(x.name).indexOf(n) === 0; });
    if (!s) { errores.push('No hay nadie que se llame «' + m[1] + '»'); return; }
    var vals = m[2].split(/[\s,;|]+/).filter(Boolean);
    if (vals.length !== 7) { errores.push(s.name + ': hay ' + vals.length + ' días y tienen que ser 7'); return; }
    var dias = [];
    for (var i = 0; i < 7; i++) {
      var v = vals[i].toUpperCase();
      if (v === '-' || v === '.' || v === '_') { dias.push(null); continue; }
      var est = {F:'festivo', X:'festivo', V:'vacaciones', B:'baja', A:'ausencia'}[v];
      if (est) { dias.push({estado:est, nota:''}); continue; }
      /* Una hora sola es la hora de entrar, como se apunta en el papel:
         la de salir sale de la jornada que le toque esa temporada
         (verano 8 h y 9 los encargados, invierno 9 y 10). */
      if (/^\d{1,2}$/.test(vals[i]) && +vals[i] <= 24) {
        var fx = new Date(weekStart); fx.setDate(fx.getDate() + i);
        var H = horasDe(s, temporadaDia(fx)), h0 = +vals[i];
        dias.push({estado:'trabajo', inicio: dosD(h0) + ':00', fin: dosD((h0 + H) % 24) + ':00', nota:''});
        continue;
      }
      var t = vals[i].split(/[-+]/), a = pegarHora(t[0]), b = t.length === 2 ? pegarHora(t[1]) : null;
      if (!a || !b) { errores.push(s.name + ': no entiendo «' + vals[i] + '»'); dias = null; break; }
      dias.push({estado:'trabajo', inicio:a, fin:b, nota:''});
    }
    if (dias) filas.push({s:s, dias:dias});
  });
  return {filas:filas, errores:errores};
}
function pegarSemana(){
  var r = pegarLeer(document.getElementById('pegar-txt').value);
  var res = document.getElementById('pegar-res');
  if (r.errores.length) { res.innerHTML = '<div style="color:#e87c6f">' + r.errores.map(esc).join('<br>') + '</div><div style="color:var(--text2)">No he puesto nada: corrígelo y vuelve a darle.</div>'; return; }
  if (!r.filas.length) { res.innerHTML = '<span style="color:#e87c6f">No hay nada que poner.</span>'; return; }
  pegarDeshacer = JSON.stringify(sched);
  var n = 0;
  r.filas.forEach(function(fl){
    fl.dias.forEach(function(c, i){
      if (!c) return;
      var f = new Date(weekStart); f.setDate(f.getDate() + i);
      var y = f.getFullYear(), m = f.getMonth(), d = f.getDate();
      if (!sched[y]) sched[y] = {};
      if (!sched[y][m]) sched[y][m] = {};
      if (!sched[y][m][fl.s.id]) sched[y][m][fl.s.id] = {};
      sched[y][m][fl.s.id][d] = c; n++;
    });
  });
  save(); renderAll();
  res.innerHTML = '<b style="color:var(--gold2)">Puesto: ' + r.filas.length + ' personas, ' + n + ' días.</b> Si algo no está bien, Deshacer o tócalo en el cuadro.';
  document.getElementById('pegar-deshacer').style.display = '';
  toast('Semana puesta');
}
function pegarDeshacerYa(){
  if (!pegarDeshacer) return;
  try { sched = JSON.parse(pegarDeshacer); } catch(e){ return; }
  pegarDeshacer = null; save(); renderAll();
  document.getElementById('pegar-deshacer').style.display = 'none';
  document.getElementById('pegar-res').textContent = 'Deshecho: la semana está como antes.';
  toast('Deshecho');
}

// ================================================================
// IMPRIMIR EN A4
// ================================================================
// Una hoja apaisada por semana, con letra grande para colgarla en la
// cocina: una fila por persona (separados encargados, cocina y sala),
// una columna por día y, al final, las horas de la semana. El mes
// entero sale como una hoja por semana. Se imprime solo la hoja: lo
// demás de la pantalla se esconde mientras tanto.
var impLunes = null;
function abrirImprimir(){
  impLunes = lunesDeLaSemana();
  pintarImprimir();
  var ov = document.getElementById('impov'); if (ov) ov.classList.add('show');
}
function cerrarImprimir(){ var ov = document.getElementById('impov'); if (ov) ov.classList.remove('show'); }
function impMover(pasos){ impLunes.setDate(impLunes.getDate() + pasos*7); pintarImprimir(); }
function pintarImprimir(){
  var e = document.getElementById('imp-sem'); if (e) e.textContent = 'Semana ' + rangoSemana(impLunes);
  var m = document.getElementById('imp-mes'); if (m) m.textContent = MESES[curM] + ' ' + curY;
}
function impCelda(c){
  if (!c || !c.estado || c.estado === 'libre') return '<td class="t libre">Libre</td>';
  if (c.estado === 'vacaciones') return '<td class="t vac">Vacaciones</td>';
  if (c.estado === 'festivo')    return '<td class="t fest">Festivo</td>';
  if (c.estado === 'baja')       return '<td class="t baja">Baja</td>';
  if (c.estado === 'ausencia')   return '<td class="t baja">Ausencia</td>';
  if (c.estado === 'trabajo' && c.inicio){
    /* Como en la pantalla: sin los «:00» (7-15, 17-1) */
    var tx = fmtC(c.inicio) + '-' + fmtF(c.fin) + (esPartido(c) ? ' / ' + fmtC(c.inicio2) + '-' + fmtF(c.fin2) : '');
    return '<td class="t">' + esc(tx) + (c.nota ? '<small>' + esc(c.nota) + '</small>' : '') + '</td>';
  }
  return '<td class="t libre">' + esc(c.estado) + '</td>';
}
function impHoja(lunes){
  var dias = diasDeLaSemana(lunes), gente = visibleStaff().filter(function(s){ return enPeriodo(s, dias); });
  var conHoras = !document.getElementById('imp-horas') || document.getElementById('imp-horas').checked;
  var nombre = '';
  try { nombre = (document.querySelector('.logo, .brand, h1') || {}).textContent || ''; } catch(e){}
  var h = '<div class="pag"><div class="cab"><h1>Horario · ' + esc(rangoSemana(lunes)) + ' ' + dias[6].getFullYear() + '</h1>' +
          '<span class="sub">La Palmera de Soldeu</span></div>' +
          '<table><colgroup><col style="width:' + (conHoras ? 15 : 16) + '%">' +
          dias.map(function(){ return '<col>'; }).join('') + (conHoras ? '<col style="width:6%">' : '') + '</colgroup>' +
          '<thead><tr><th></th>' + dias.map(function(d){
            var f = fiestasDe(d.getFullYear(), d.getMonth(), d.getDate());
            return '<th' + (f.length ? ' class="fes"' : '') + '>' + DC_FULL[d.getDay()].replace('Miercoles','Miércoles').replace('Sabado','Sábado') +
                   '<small>' + d.getDate() + '/' + (d.getMonth()+1) + (f.length ? ' · ' + esc(textoFiestas(f)) : '') + '</small></th>';
          }).join('') + (conHoras ? '<th>Horas</th>' : '') + '</tr></thead><tbody>';
  /* Las filas se estiran para llenar el folio: con poca gente, más altas */
  var alto = Math.max(9, Math.min(17, Math.floor(150 / Math.max(1, gente.length))));
  var ult = null;
  gente.forEach(function(s){
    if (ult !== null && s.role !== ult) h += '<tr class="sep"><td colspan="' + (conHoras ? 9 : 8) + '"></td></tr>';
    ult = s.role;
    var tot = 0;
    var celdas = dias.map(function(d){
      if (antesDeAlta(s, {y:d.getFullYear(), m:d.getMonth(), d:d.getDate()})) return '<td class="t libre">—</td>';
      var c = celdaDeFecha(s.id, d);
      if (c && c.estado === 'trabajo') tot += horasDeCelda(c);
      return impCelda(c);
    }).join('');
    h += '<tr style="height:' + alto + 'mm"><td class="nom">' + esc(s.name) + '<small>' + (RLBL[s.role] || '') + '</small></td>' + celdas +
         (conHoras ? '<td class="h">' + (Math.round(tot*10)/10).toString().replace('.', ',') + '</td>' : '') + '</tr>';
  });
  var hoy = new Date();
  h += '</tbody></table><div class="pie"><span>ENC encargado · COC cocina · CAM sala</span>' +
       '<span>Impreso el ' + hoy.getDate() + '/' + (hoy.getMonth()+1) + '/' + hoy.getFullYear() + '</span></div></div>';
  return h;
}
function impLanzar(html){
  var caja = document.getElementById('impresion'); if (!caja) return;
  caja.innerHTML = html;
  cerrarImprimir();
  document.body.classList.add('imprimiendo');
  var fin = function(){ document.body.classList.remove('imprimiendo'); caja.innerHTML = ''; window.removeEventListener('afterprint', fin); };
  window.addEventListener('afterprint', fin);
  /* Al volver de la ventana de imprimir se deja todo como estaba
     (afterprint; y, por si un navegador no lo avisa, al tocar la página). */
  setTimeout(function(){
    window.print();
    setTimeout(function(){ document.addEventListener('pointerdown', fin, {once:true}); }, 500);
  }, 60);
}
function imprimirSemana(){ impLanzar(impHoja(new Date(impLunes))); }
function imprimirMes(){
  var semanas = getWeeksOfMonth(curY, curM);
  impLanzar(semanas.map(function(w){
    var d = w.days[0]; return impHoja(getMondayOf(new Date(d.y, d.m, d.d)));
  }).join(''));
}

// ================================================================
// RECUPERAR UN MES
// ================================================================
// Si se borra algo sin querer, cada cambio queda guardado en GitHub y
// se puede volver atrás: se elige de cuándo (hace 5 minutos, una hora,
// ayer o un día y hora) y el mes que se está viendo vuelve a quedar
// como estaba entonces. Primero enseña lo que hay en esa copia y lo que
// hay ahora, y no toca nada hasta pulsar «Recuperar». Se puede deshacer.
var recCopia = null, recDeshacer = null;
function abrirRecuperar(){
  var ov = document.getElementById('recov');
  if (!ov) {
    ov = document.createElement('div'); ov.className = 'ov'; ov.id = 'recov';
    ov.innerHTML = '<div class="modal" style="max-width:520px;width:94vw"><div id="rec-cuerpo"></div></div>';
    document.body.appendChild(ov);
    ov.addEventListener('click', function(e){ if (e.target === ov) ov.classList.remove('show'); });
  }
  recCopia = null;
  var pad = function(n){ return (n < 10 ? '0' : '') + n; }, ah = new Date();
  var hoyTxt = ah.getFullYear() + '-' + pad(ah.getMonth()+1) + '-' + pad(ah.getDate());
  var rapido = [[5,'hace 5 min'],[15,'hace 15 min'],[60,'hace 1 hora'],[180,'hace 3 horas'],[1440,'ayer a esta hora']];
  document.getElementById('rec-cuerpo').innerHTML =
    '<h3>&#9851;&#65039; Recuperar ' + esc(rotuloMes(curY, curM)) + '</h3>' +
    '<div style="font-size:.8rem;color:var(--text2);line-height:1.5;margin-bottom:10px">El mes que estás viendo vuelve a quedar como estaba en el momento que elijas. ' +
      'Antes de cambiar nada te enseño lo que había.</div>' +
    '<div style="display:flex;gap:6px;flex-wrap:wrap">' + rapido.map(function(r){
      return '<button class="bs" onclick="recBuscar(' + r[0] + ')">' + r[1] + '</button>';
    }).join('') + '</div>' +
    '<div style="display:flex;gap:6px;align-items:center;margin-top:10px;flex-wrap:wrap;font-size:.8rem;color:var(--text2)">o el día ' +
      '<input type="date" id="rec2-dia" value="' + hoyTxt + '" style="font-size:.8rem;padding:4px">' +
      ' a las <input type="time" id="rec2-hora" value="' + pad(ah.getHours()) + ':' + pad(ah.getMinutes()) + '" style="font-size:.8rem;padding:4px">' +
      '<button class="bs" onclick="recBuscar()">Buscar</button></div>' +
    '<div id="rec-res" style="margin-top:12px;font-size:.82rem;line-height:1.55"></div>' +
    '<div class="mact" style="margin-top:12px">' +
      (recDeshacer ? '<button class="bs" onclick="recDeshacerYa()">&#8617; Deshacer la última recuperación</button>' : '') +
      '<button class="bs" onclick="document.getElementById(\'recov\').classList.remove(\'show\')">Cerrar</button></div>';
  ov.classList.add('show');
}
function recContar(mes){
  var t = 0, f = 0, otros = 0;
  diasDelMes(curY, curM).forEach(function(dia){
    var m = ((mes[dia.y] || {})[dia.m]) || {};
    Object.keys(m).forEach(function(sid){
      var c = (m[sid] || {})[dia.d]; if (!c || !c.estado) return;
      if (c.estado === 'trabajo') t++; else if (c.estado === 'festivo') f++; else otros++;
    });
  });
  return {t:t, f:f, o:otros};
}
function recBuscar(minutos){
  var res = document.getElementById('rec-res');
  if (!window.Sync || !Sync.versionAnterior || Sync.sinSync) { if (res) res.innerHTML = '<span style="color:#e87c6f">Para recuperar hace falta estar conectado a GitHub.</span>'; return; }
  var hasta;
  if (minutos) hasta = new Date(Date.now() - minutos * 60000);
  else {
    var d = (document.getElementById('rec2-dia') || {}).value, h = (document.getElementById('rec2-hora') || {}).value || '23:59';
    if (!d) { toast('Pon el día'); return; }
    hasta = new Date(d + 'T' + h + ':00');
  }
  if (res) res.innerHTML = 'Buscando la copia…';
  Sync.versionAnterior(hasta.toISOString()).then(function(r){
    var v = ((r.datos || {}).horario || {}).rsch;
    if (typeof v === 'string') { try { v = JSON.parse(v); } catch(e){ v = null; } }
    if (!v) throw new Error('esa copia no tiene horario');
    recCopia = v;
    var antes = recContar(v), ahora = recContar(sched);
    var c = r.cuando ? new Date(r.cuando) : hasta;
    var pad = function(n){ return (n < 10 ? '0' : '') + n; };
    res.innerHTML =
      'Copia del <b>' + c.getDate() + '/' + (c.getMonth()+1) + ' a las ' + pad(c.getHours()) + ':' + pad(c.getMinutes()) + '</b>:<br>' +
      '&nbsp;· entonces: <b>' + antes.t + '</b> turnos, ' + antes.f + ' fiestas, ' + antes.o + ' vacaciones/bajas<br>' +
      '&nbsp;· ahora: <b>' + ahora.t + '</b> turnos, ' + ahora.f + ' fiestas, ' + ahora.o + ' vacaciones/bajas<br>' +
      (antes.t + antes.f + antes.o === 0
        ? '<span style="color:#e87c6f">En esa copia el mes estaba vacío: prueba con un momento anterior.</span>'
        : '<button class="bs" style="margin-top:8px;background:#2e86c1;border-color:#2e86c1;color:#fff;font-weight:700" onclick="recAplicar()">&#9851;&#65039; Recuperar ' + esc(MESES[curM]) + ' como estaba</button>');
  }).catch(function(e){
    if (res) res.innerHTML = '<span style="color:#e87c6f">No he encontrado la copia: ' + esc(e.message) + '</span>';
  });
}
function recAplicar(){
  if (!recCopia) return;
  recDeshacer = JSON.stringify(sched);
  var n = 0;
  diasDelMes(curY, curM).forEach(function(dia){
    var viejo = ((recCopia[dia.y] || {})[dia.m]) || {};
    var actual = (sched[dia.y] = sched[dia.y] || {})[dia.m] = (sched[dia.y][dia.m] || {});
    var gente = {}; Object.keys(viejo).forEach(function(k){ gente[k] = 1; }); Object.keys(actual).forEach(function(k){ gente[k] = 1; });
    Object.keys(gente).forEach(function(sid){
      var c = (viejo[sid] || {})[dia.d];
      actual[sid] = actual[sid] || {};
      if (c) { actual[sid][dia.d] = JSON.parse(JSON.stringify(c)); n++; }
      else delete actual[sid][dia.d];
    });
  });
  save(); renderAll();
  document.getElementById('recov').classList.remove('show');
  toast(MESES[curM] + ' recuperado (' + n + ' días puestos)');
}
function recDeshacerYa(){
  if (!recDeshacer) return;
  try { sched = JSON.parse(recDeshacer); } catch(e){ return; }
  recDeshacer = null; save(); renderAll();
  document.getElementById('recov').classList.remove('show');
  toast('Recuperación deshecha');
}

// ================================================================
// LA PANTALLA QUIETA AL CAMBIAR ALGO
// ================================================================
/* Cada cambio vuelve a pintar los cuadros y la pagina daba saltos: los
   cuadros se quedaban un momento vacios y todo se movia. Antes de pintar
   se apunta donde estaba la pagina y cada cuadro que se desliza, y
   despues se deja todo exactamente igual. */
(function(){
  var dentro = 0;
  function apuntar(){
    var cajas = [];
    document.querySelectorAll('div, section, main').forEach(function(el){
      if (el.scrollLeft || el.scrollTop) cajas.push({el:el, id:el.id, x:el.scrollLeft, y:el.scrollTop});
    });
    return {x:window.scrollX, y:window.scrollY, cajas:cajas};
  }
  function dejar(a){
    if (window._irSemana && Date.now() - window._irSemana < 600) return;   /* al abrir manda la semana de hoy */
    a.cajas.forEach(function(c){
      var el = document.body.contains(c.el) ? c.el : (c.id ? document.getElementById(c.id) : null);
      if (!el) return;
      if (el.scrollLeft !== c.x) el.scrollLeft = c.x;
      if (el.scrollTop !== c.y) el.scrollTop = c.y;
    });
    if (window.scrollX !== a.x || window.scrollY !== a.y) window.scrollTo(a.x, a.y);
  }
  function quieto(fn){
    return function(){
      if (dentro) return fn.apply(this, arguments);
      dentro++;
      var a = apuntar(), r;
      try { r = fn.apply(this, arguments); }
      finally {
        dentro--;
        dejar(a);
        requestAnimationFrame(function(){ dejar(a); });
      }
      return r;
    };
  }
  ['renderAll','renderTable','renderCov','renderHours','renderAusencias','renderVacaciones','renderStats','renderNav','pegarCabeceras']
    .forEach(function(n){ if (typeof window[n] === 'function') window[n] = quieto(window[n]); });
})();



/* La ventana de editar un dia se puede mover: se coge por el titulo
   (con el raton o con el dedo) y se lleva donde no tape lo que quieres
   ver. */
(function(){
  var st = document.createElement('style');
  st.textContent = '#ptitle{cursor:move;user-select:none;-webkit-user-select:none;touch-action:none;padding:2px 0 4px}' +
                   '#ptitle:after{content:"  \\2725";color:var(--text2);font-size:.7rem;opacity:.7}';
  document.head.appendChild(st);
  var pop, x0, y0, l0, t0, moviendo = false;
  function empezar(e){
    pop = document.getElementById('popup'); if (!pop) return;
    var p = e.touches ? e.touches[0] : e;
    var r = pop.getBoundingClientRect();
    x0 = p.clientX; y0 = p.clientY; l0 = r.left; t0 = r.top; moviendo = true;
    e.preventDefault();
  }
  function mover(e){
    if (!moviendo) return;
    var p = e.touches ? e.touches[0] : e;
    var w = pop.offsetWidth, h = pop.offsetHeight;
    var l = Math.min(Math.max(0, l0 + p.clientX - x0), window.innerWidth - Math.min(w, 60));
    var t = Math.min(Math.max(0, t0 + p.clientY - y0), window.innerHeight - 40);
    pop.style.left = l + 'px'; pop.style.top = t + 'px';
    e.preventDefault();
  }
  function soltar(){ moviendo = false; }
  function enganchar(){
    var t = document.getElementById('ptitle'); if (!t || t._mueve) return;
    t._mueve = 1;
    t.addEventListener('mousedown', empezar);
    t.addEventListener('touchstart', empezar, {passive:false});
  }
  document.addEventListener('mousemove', mover);
  document.addEventListener('touchmove', mover, {passive:false});
  document.addEventListener('mouseup', soltar);
  document.addEventListener('touchend', soltar);
  enganchar(); setTimeout(enganchar, 500);
})();

/* Las horas de la ventana de editar un dia, con dos desplegables (hora
   y minutos) en vez del reloj del navegador: su lista se quedaba
   abierta encima de todo y no dejaba pulsar Guardar. El desplegable se
   cierra solo al elegir. La casilla de hora de siempre sigue debajo,
   escondida, y es la que guarda el valor. */
(function(){
  var IDS = ['ini', 'fin', 'ini2', 'fin2'];
  function dos(n){ return (n < 10 ? '0' : '') + n; }
  function montar(id){
    var inp = document.getElementById(id); if (!inp || inp._sel) return;
    var caja = document.createElement('div');
    caja.style.cssText = 'display:flex;gap:3px;align-items:center';
    var sh = document.createElement('select'), sm = document.createElement('select');
    sh.className = sm.className = 'pi';
    sh.style.cssText = 'flex:1;min-width:0;padding:5px 2px';
    sm.style.cssText = 'flex:1;min-width:0;padding:5px 2px';
    sh.innerHTML = '<option value="">--</option>' + Array.apply(null, {length:24}).map(function(_, h){ return '<option value="' + dos(h) + '">' + dos(h) + '</option>'; }).join('');
    var dos_p = document.createElement('span'); dos_p.textContent = ':'; dos_p.style.color = 'var(--text2)';
    caja.appendChild(sh); caja.appendChild(dos_p); caja.appendChild(sm);
    inp.style.display = 'none';
    inp.parentNode.insertBefore(caja, inp.nextSibling);
    inp._sel = {h:sh, m:sm};
    function minutos(v){
      var ms = []; for (var m = 0; m < 60; m += 5) ms.push(dos(m));
      if (v && ms.indexOf(v) < 0) { ms.push(v); ms.sort(); }
      sm.innerHTML = ms.map(function(m){ return '<option value="' + m + '">' + m + '</option>'; }).join('');
    }
    minutos('');
    function aInput(){
      if (!sh.value) { inp.value = ''; }
      else inp.value = sh.value + ':' + (sm.value || '00');
      inp.dispatchEvent(new Event('input', {bubbles:true}));
      inp.dispatchEvent(new Event('change', {bubbles:true}));
    }
    sh.addEventListener('change', aInput);
    sm.addEventListener('change', aInput);
    inp._pintar = function(){
      var v = inp.value || '', t = v.split(':');
      if (v && t.length >= 2) {
        if (sh.value !== t[0]) sh.value = t[0];
        if (!Array.prototype.some.call(sm.options, function(o){ return o.value === t[1]; })) minutos(t[1]);
        if (sm.value !== t[1]) sm.value = t[1];
      } else { if (sh.value !== '') sh.value = ''; }
    };
    inp._pintar();
  }
  function todo(){ IDS.forEach(montar); }
  todo();
  /* Mientras la ventana esta abierta, los desplegables siguen a la
     casilla: la salida se calcula sola, los botones de ½ h la cambian... */
  setInterval(function(){
    var pop = document.getElementById('popup');
    if (!pop || getComputedStyle(pop).display === 'none') return;
    todo();
    IDS.forEach(function(id){
      var inp = document.getElementById(id);
      if (inp && inp._pintar && document.activeElement !== inp._sel.h && document.activeElement !== inp._sel.m) inp._pintar();
    });
  }, 200);
  /* Al abrir un dia, ya con su hora puesta */
  if (typeof window.openCell === 'function') {
    var abrir = window.openCell;
    window.openCell = function(){
      var r = abrir.apply(this, arguments);
      todo(); IDS.forEach(function(id){ var inp = document.getElementById(id); if (inp && inp._pintar) inp._pintar(); });
      return r;
    };
  }
})();

/* «Personal trabajando dia a dia» va justo debajo del cuadrante: sus
   columnas tienen el mismo ancho que las del cuadrante y se mueve con
   el, asi cada dia (y cada semana) queda debajo del suyo. Si lo mueves
   tu a mano, se respeta un rato y luego vuelve a seguir al cuadrante. */
(function(){
  var aMano = 0;
  function cajaCov(){ var t = document.getElementById('covtbl'); return t ? t.parentNode : null; }
  function seguir(){
    var sa = document.getElementById('sarea'), cc = cajaCov();
    if (!sa || !cc || !sa.offsetWidth || !cc.offsetWidth) return;
    var ths = sa.querySelectorAll('th[data-cold]'); if (!ths.length) return;
    /* Mismos anchos que el cuadrante (el cuadro de abajo deja 2 px entre celdas) */
    var w = ths[0].getBoundingClientRect().width;
    var filaS = sa.querySelector('tr'), nomS = filaS && filaS.firstElementChild;
    var nw = nomS ? nomS.getBoundingClientRect().width : 0;
    var cths = cc.querySelectorAll('th[data-cd]'), hora = cc.querySelector('th');
    var cw = Math.max(30, Math.round(w - 2)) + 'px', hw = Math.max(40, Math.round(nw - 4)) + 'px';
    if (hora && hora.style.minWidth !== hw) { hora.style.minWidth = hw; hora.style.maxWidth = hw; hora.style.boxSizing = 'border-box'; }
    for (var k = 0; k < cths.length; k++) if (cths[k].style.minWidth !== cw) { cths[k].style.minWidth = cw; cths[k].style.maxWidth = cw; cths[k].style.boxSizing = 'border-box'; }
    if (Date.now() - aMano < 4000) return;
    /* El primer dia que se ve a la derecha de los nombres */
    var izq = sa.getBoundingClientRect().left + nw - 4, th = null;
    for (var i = 0; i < ths.length; i++) { if (ths[i].getBoundingClientRect().left >= izq) { th = ths[i]; break; } }
    if (!th) return;
    var c = cc.querySelector('th[data-cy="' + th.dataset.coly + '"][data-cm="' + th.dataset.colm + '"][data-cd="' + th.dataset.cold + '"]');
    if (!c) return;
    var x = Math.max(0, cc.scrollLeft + c.getBoundingClientRect().left - th.getBoundingClientRect().left);
    if (Math.abs(cc.scrollLeft - x) > 1) { cc._yo = 1; cc.scrollLeft = x; }
  }
  function enganchar(){
    var sa = document.getElementById('sarea'), cc = cajaCov();
    if (sa && !sa._sigue) { sa._sigue = 1; sa.addEventListener('scroll', function(){ aMano = 0; seguir(); }, {passive:true}); }
    if (cc && !cc._sigue) { cc._sigue = 1; cc.addEventListener('scroll', function(){ if (cc._yo) { cc._yo = 0; return; } aMano = Date.now(); }, {passive:true}); }
  }
  setInterval(function(){ enganchar(); seguir(); }, 300);
})();


// ================================================================
// FOTO DE UN HORARIO → SU SEMANA
// ================================================================
/* Se sube la foto de un horario (la hoja rellena a mano o impresa).
   1) La foto se guarda en su semana: va a su propio archivo en el
      repositorio de datos y aqui solo se apunta donde esta.
   2) Se lee la foto (OCR en el propio movil/ordenador) y se proponen los
      turnos de cada uno en una tabla para revisar antes de pasarlos.
      Vale con poner solo la hora de entrada («7», «17») o entrada y
      salida («7-15», «17-1»): si solo esta la entrada, la salida se
      calcula con su jornada de ese dia. F = fiesta, V = vacaciones,
      B = baja. */
var FOTOS = {};
try { FOTOS = JSON.parse(localStorage.getItem('rfotos') || '{}') || {}; } catch(e){ FOTOS = {}; }
function guardarFotos(){ try { localStorage.setItem('rfotos', JSON.stringify(FOTOS)); } catch(e){ toast('No cabe la foto en este aparato'); } }
function fotDos(n){ return (n < 10 ? '0' : '') + n; }
function fotClave(l){ return l.getFullYear() + '-' + fotDos(l.getMonth() + 1) + '-' + fotDos(l.getDate()); }
function fotDeClave(k){ var t = k.split('-'); return new Date(+t[0], +t[1] - 1, +t[2]); }
var fotLunes = null, fotImagen = null, fotLectura = null, fotPos = {x: 0, y: 0};
function fotColocar(){
  var c = document.querySelector('#fotov .caja'); if (!c) return;
  /* que no se pierda del todo fuera de la pantalla: siempre queda a la vista un trozo del título */
  var w = c.offsetWidth, vw = window.innerWidth, vh = window.innerHeight, x0 = (vw - w) / 2;
  fotPos.x = Math.max(-x0 - w + 120, Math.min(vw - x0 - 120, fotPos.x));
  fotPos.y = Math.max(-14, Math.min(vh - 60, fotPos.y));
  c.style.transform = 'translate(' + fotPos.x + 'px,' + fotPos.y + 'px)';
}
/* Ampliar la foto */
var fotZ = {z: 1, x: 0, y: 0};
var FOTGIRO = {}; try { FOTGIRO = JSON.parse(localStorage.getItem('rfotgiro') || '{}') || {}; } catch(e){}
var fotIdAct = null;
function fotMarco(src, id){
  fotZ = {z: 1, x: 0, y: 0}; fotIdAct = id || null;
  return '<div class="fmarco"><div class="fzoom">' +
    '<button title="Ampliar" onclick="fotZoomBtn(1.5)">+</button>' +
    '<button title="Reducir" onclick="fotZoomBtn(1/1.5)">&minus;</button>' +
    '<button title="Tamaño normal" onclick="fotZoom(1)">1:1</button>' +
    '<button title="Girar la foto" onclick="fotGirar()">&#10226; Girar</button></div>' +
    '<img class="fot" draggable="false" onload="fotGiroInicial(this)" src="' + src + '"></div>';
}
/* Girar la foto 90° (solo para verla; la foto guardada no cambia) */
function fotGirar(el){
  var img = el || document.querySelector('#fotov img.fot'); if (!img || !img.naturalWidth) return;
  var c = document.createElement('canvas'); c.width = img.naturalHeight; c.height = img.naturalWidth;
  var g = c.getContext('2d'); g.translate(0, c.height); g.rotate(-Math.PI / 2); g.drawImage(img, 0, 0);
  fotZ = {z: 1, x: 0, y: 0}; img.style.transform = ''; img.parentNode.classList.remove('zoom');
  img._girando = true; img.src = c.toDataURL('image/jpeg', 0.9);
  if (fotIdAct && !img._inicial) { FOTGIRO[fotIdAct] = ((FOTGIRO[fotIdAct] || 0) + 1) % 4; if (!FOTGIRO[fotIdAct]) delete FOTGIRO[fotIdAct]; try { localStorage.setItem('rfotgiro', JSON.stringify(FOTGIRO)); } catch(e){} }
}
/* Al abrir una foto ya girada otra vez, sale como la dejó */
function fotGiroInicial(img){
  if (!img.isConnected) return;
  if (img._girando) { img._girando = false; if (img._faltan > 0) { img._faltan--; img._inicial = true; fotGirar(img); img._inicial = false; } return; }
  var n = fotIdAct ? (FOTGIRO[fotIdAct] || 0) : 0; if (!n) return;
  img._faltan = n - 1; img._inicial = true; fotGirar(img); img._inicial = false;
}
function fotZoomBtn(f){
  var m = document.querySelector('#fotov .fmarco'); if (!m) return;
  var r = m.getBoundingClientRect(); fotZoom(fotZ.z * f, r.left + r.width / 2, r.top + r.height / 2);
}
function fotZoom(z, cx, cy){
  var m = document.querySelector('#fotov .fmarco'); if (!m) return;
  z = Math.max(1, Math.min(8, z));
  if (cx == null) { fotZ = {z: 1, x: 0, y: 0}; return fotZoomPon(); }
  var r = m.getBoundingClientRect(), px = cx - r.left, py = cy - r.top;
  fotZ.x = px - (px - fotZ.x) * z / fotZ.z; fotZ.y = py - (py - fotZ.y) * z / fotZ.z; fotZ.z = z;
  fotZoomPon();
}
function fotZoomPon(){
  var m = document.querySelector('#fotov .fmarco'), img = m && m.querySelector('img.fot'); if (!img) return;
  var w = img.offsetWidth, h = img.offsetHeight;
  if (fotZ.z <= 1) fotZ = {z: 1, x: 0, y: 0};
  fotZ.x = Math.min(0, Math.max(w - w * fotZ.z, fotZ.x));
  fotZ.y = Math.min(0, Math.max(h - h * fotZ.z, fotZ.y));
  img.style.transform = 'translate(' + fotZ.x + 'px,' + fotZ.y + 'px) scale(' + fotZ.z + ')';
  m.classList.toggle('zoom', fotZ.z > 1);
}
var fotConSync = function(){ return !!(window.Sync && Sync.conectado && Sync.conectado()); };

(function(){
  var st = document.createElement('style');
  st.textContent =
    '#fotov{position:fixed;inset:0;background:transparent;z-index:950;display:none;align-items:flex-start;justify-content:center;overflow:hidden;padding:14px 8px;pointer-events:none}' +
    '#fotov.show{display:flex}' +
    '#fotov .caja{pointer-events:auto;position:relative;background:#1c1a16;color:#eee;border:1px solid #444;border-radius:12px;padding:10px 12px 10px;width:min(760px,100%);max-height:calc(100vh - 28px);overflow:auto;resize:both;min-width:300px;min-height:200px;box-sizing:border-box;font-family:"DM Sans",sans-serif;box-shadow:0 10px 40px rgba(0,0,0,.6)}' +
    '#fotov h3{margin:0 0 4px;font-family:"Playfair Display",serif;font-size:1.25rem;cursor:move;user-select:none;touch-action:none}' +
    '#fotov h3 .arr{font-family:"DM Sans",sans-serif;font-size:.75rem;color:#999;font-weight:400;margin-left:10px}' +
    '#fotov img.fot{cursor:move;touch-action:none;user-select:none;-webkit-user-drag:none}' +
    '#fotov .fmarco.zoom img.fot{cursor:grab}' +
    '#fotov button{font-family:"DM Sans",sans-serif;cursor:pointer;border-radius:8px;border:1px solid #666;background:transparent;color:#ddd;padding:7px 12px;font-size:.9rem}' +
    '#fotov button.si{background:linear-gradient(#f0d472,#c9a84c);color:#241c08;border-color:#f0d472;font-weight:700}' +
    '#fotov .fila{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:5px 0}' +
    '#fotov .sem{font-weight:700;color:#f0d472;min-width:200px;text-align:center}' +
    '#fotov .nota{color:#aaa;font-size:.8rem;line-height:1.4}' +
    '#fotov .fmarco{position:relative;overflow:hidden;width:100%;margin:6px 0;border-radius:6px}' +
    '#fotov img.fot{width:100%;height:auto;max-height:75vh;object-fit:contain;display:block;transform-origin:0 0}' +
    '#fotov .fcerrar{position:sticky;top:0;float:right;margin:-8px -8px 0 8px;z-index:3;background:#3a1d1d!important;border-color:#e88!important;color:#fff!important;font-size:1.1rem!important;font-weight:700;padding:4px 11px!important}' +
        '#fotov .fzoom{position:absolute;right:8px;top:8px;display:flex;gap:4px;z-index:2}' +
    '#fotov .fzoom button{background:rgba(20,18,14,.85);border-color:#888;color:#fff;padding:4px 10px;font-size:1rem;font-weight:700;min-width:36px}' +
    '#fotov table{border-collapse:collapse;width:100%;margin-top:8px;font-size:.85rem}' +
    '#fotov th,#fotov td{border:1px solid #444;padding:3px;text-align:center}' +
    '#fotov th{background:#26231c;color:#f0d472;font-weight:600}' +
    '#fotov td.n{text-align:left;font-weight:600;white-space:nowrap;padding:3px 6px}' +
    '#fotov td input{width:100%;min-width:52px;box-sizing:border-box;background:#111;color:#fff;border:1px solid #555;border-radius:5px;padding:5px 3px;text-align:center;font-size:.9rem}' +
    '#fotov td input.dudo{border-color:#e8a84c;background:#2b2210}' +
    '#fotov td small{display:block;color:#8fd19e;font-size:.68rem;margin-top:2px;min-height:.8rem}' +
    '#fotov .lista button{margin:3px}' +
    '#fotov progress{width:100%;height:10px}' +
    'th .fotico{cursor:pointer;margin-left:3px;font-size:.8em;filter:saturate(1.3)}';
  document.head.appendChild(st);
  var ov = document.createElement('div'); ov.id = 'fotov';
  document.body.appendChild(ov);
  /* La ventana se arrastra por el título (o por la foto si no está ampliada) para ver el horario de detrás.
     La foto se amplía con los botones + / −, la rueda del ratón, doble clic o pellizcando con dos dedos;
     ampliada, al arrastrarla se mueve la foto por dentro. */
  var arr = null, dedos = {}, pell = null;
  ov.addEventListener('pointerdown', function(e){
    var t = e.target, img = t.closest && t.closest('#fotov img.fot');
    if (!(t.closest && (t.closest('#fotov h3') || img))) return;
    e.preventDefault();
    try { t.setPointerCapture(e.pointerId); } catch(_){}
    if (img) {
      dedos[e.pointerId] = {x: e.clientX, y: e.clientY};
      var ids = Object.keys(dedos);
      if (ids.length === 2) {                       /* pellizco */
        var a = dedos[ids[0]], b = dedos[ids[1]];
        pell = {d: Math.hypot(a.x - b.x, a.y - b.y) || 1, z: fotZ.z};
        arr = null; return;
      }
      if (fotZ.z > 1) { arr = {foto: true, x: e.clientX - fotZ.x, y: e.clientY - fotZ.y, id: e.pointerId}; return; }
    }
    arr = {x: e.clientX - fotPos.x, y: e.clientY - fotPos.y, id: e.pointerId};
  });
  ov.addEventListener('pointermove', function(e){
    if (dedos[e.pointerId]) dedos[e.pointerId] = {x: e.clientX, y: e.clientY};
    if (pell) {
      var ids = Object.keys(dedos); if (ids.length < 2) return;
      var a = dedos[ids[0]], b = dedos[ids[1]];
      fotZoom(pell.z * Math.hypot(a.x - b.x, a.y - b.y) / pell.d, (a.x + b.x) / 2, (a.y + b.y) / 2);
      return;
    }
    if (!arr || e.pointerId !== arr.id) return;
    if (arr.foto) { fotZ.x = e.clientX - arr.x; fotZ.y = e.clientY - arr.y; fotZoomPon(); }
    else { fotPos.x = e.clientX - arr.x; fotPos.y = e.clientY - arr.y; fotColocar(); }
  });
  var suelta = function(e){ delete dedos[e.pointerId]; if (Object.keys(dedos).length < 2) pell = null; arr = null; };
  ov.addEventListener('pointerup', suelta); ov.addEventListener('pointercancel', suelta);
  ov.addEventListener('wheel', function(e){
    if (!(e.target.closest && e.target.closest('#fotov .fmarco'))) return;
    e.preventDefault();
    fotZoom(fotZ.z * (e.deltaY < 0 ? 1.2 : 1 / 1.2), e.clientX, e.clientY);
  }, {passive: false});
  ov.addEventListener('dblclick', function(e){
    if (!(e.target.closest && e.target.closest('#fotov img.fot'))) return;
    fotZoom(fotZ.z > 1 ? 1 : 2.5, e.clientX, e.clientY);
  });
  ov.addEventListener('dragstart', function(e){ e.preventDefault(); });
  document.addEventListener('keydown', function(e){ if (e.key === 'Escape' && ov.classList.contains('show')) cerrarFotos(); });
  /* Boton en la barra de arriba, al lado de Imprimir */
  var imp = Array.prototype.filter.call(document.querySelectorAll('button.tbtn'), function(b){ return /abrirImprimir/.test(b.getAttribute('onclick') || ''); })[0];
  if (imp && !document.getElementById('fotBtn')) {
    var b = document.createElement('button'); b.className = 'tbtn'; b.id = 'fotBtn';
    b.style.cssText = 'border-color:#8fd19e;color:#b6e6c0';
    b.title = 'Subir la foto de un horario: se guarda en su semana y se pasan los turnos';
    b.innerHTML = '&#128247; Foto de horario';
    b.onclick = function(){ abrirFotos(); };
    imp.parentNode.insertBefore(b, imp.nextSibling);
  }
})();

function abrirFotos(lunes){
  fotLunes = lunes ? new Date(lunes) : lunesDeLaSemana();
  fotImagen = null; fotLectura = null;
  pintarFotos();
  document.getElementById('fotov').classList.add('show');
}
function cerrarFotos(){ document.getElementById('fotov').classList.remove('show'); }
function fotMover(p){ fotLunes.setDate(fotLunes.getDate() + 7 * p); fotLectura = null; pintarFotos(); }

function pintarFotos(){
  var ov = document.getElementById('fotov'), k = fotClave(fotLunes), ya = FOTOS[k] || [];
  var semanas = Object.keys(FOTOS).filter(function(x){ return (FOTOS[x] || []).length; }).sort().reverse();
  ov.innerHTML = '<div class="caja">' +
    '<button class="fcerrar" title="Cerrar (Esc)" onclick="cerrarFotos()">&#10005;</button>' +
    '<h3>&#128247; Foto de horario<span class="arr">&#10021; arrastra aquí para mover</span></h3>' +
    '<div class="fila"><button onclick="fotMover(-1)">&#9664;</button><span class="sem" style="min-width:0">' + esc(rangoSemana(fotLunes)) + '</span><button onclick="fotMover(1)">&#9654;</button>' +
    '<label class="si" title="Vale la hoja escrita a mano. En cada casilla basta la hora de entrada (7, 17) o entrada y salida (7-15). F fiesta, V vacaciones, B baja." style="margin-left:8px;display:inline-flex;align-items:center;gap:6px;cursor:pointer;background:linear-gradient(#f0d472,#c9a84c);color:#241c08;border-radius:8px;padding:7px 12px;font-weight:700">&#128247; Elegir o hacer foto' +
      '<input type="file" accept="image/*" id="fot-file" style="display:none"></label>' +
    (ya.length ? '<b style="margin-left:6px">Fotos:</b>' + ya.map(function(f, i){ return '<button onclick="fotVer(\'' + k + '\',' + i + ')">&#128444;&#65039; ' + (i + 1) + '</button>'; }).join('') : '') +
    '</div>' +
    '<div id="fot-zona"></div>' +
    '<div id="fot-ver"></div>' +
    (semanas.length ? '<div class="lista nota" style="margin-top:4px">Semanas con foto: ' + semanas.map(function(x){ return '<button onclick="abrirFotos(fotDeClave(\'' + x + '\'))">' + esc(rangoSemana(fotDeClave(x))) + '</button>'; }).join('') + '</div>' : '') +
    '</div>';
  document.getElementById('fot-file').addEventListener('change', fotElegida);
  fotColocar();
  if (fotImagen) pintarZona();
  else if (ya.length) fotVer(k, ya.length - 1);
}

/* La foto, reducida (lado mayor 1800 px) para que pese poco */
function fotElegida(e){
  var f = e.target.files && e.target.files[0]; if (!f) return;
  var img = new Image(), url = URL.createObjectURL(f);
  img.onload = function(){
    var m = 1800, w = img.naturalWidth, h = img.naturalHeight, r = Math.min(1, m / Math.max(w, h));
    var c = document.createElement('canvas'); c.width = Math.round(w * r); c.height = Math.round(h * r);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    fotImagen = {canvas: c, url: c.toDataURL('image/jpeg', 0.78)};
    URL.revokeObjectURL(url);
    fotLectura = null; pintarZona();
    fotLeer();                                   /* se pone a leerla sola */
  };
  img.onerror = function(){ toast('No puedo abrir esa imagen'); };
  img.src = url;
}

function pintarZona(){
  var z = document.getElementById('fot-zona'); if (!z || !fotImagen) return;
  document.getElementById('fot-ver').innerHTML = '';
  z.innerHTML = fotMarco(fotImagen.url) +
    '<div class="fila"><button class="si" onclick="fotPasarArriba()">&#10004; Pasar al cuadrante</button>' +
    '<button onclick="fotGuardar()">&#128190; Solo guardar la foto</button>' +
    '<button onclick="fotLeer()">&#128269; Volver a leer los turnos</button></div>' +
    '<div id="fot-leyendo"></div><div id="fot-tabla"></div>';
  if (fotLectura) pintarTabla();
}

function fotGuardar(){
  if (!fotImagen) return;
  var k = fotClave(fotLunes), b64 = fotImagen.url.split(',')[1];
  FOTOS[k] = FOTOS[k] || [];
  if (fotConSync() && Sync.subirArchivo) {
    var ruta = 'fotos_horario/' + k + '_' + Date.now() + '.jpg';
    toast('Subiendo la foto...');
    Sync.subirArchivo(ruta, b64, 'horario: foto semana ' + k).then(function(){
      FOTOS[k].push({ruta: ruta, t: Date.now()}); guardarFotos(); toast('Foto guardada en la semana ' + rangoSemana(fotLunes));
      fotImagen.guardada = true; pintarFotos(); renderTable();
    }).catch(function(err){ toast('No se ha podido subir: ' + (err && err.message || err)); });
  } else {
    FOTOS[k].push({local: fotImagen.url, t: Date.now()}); guardarFotos();
    toast('Foto guardada en este aparato (sin conexión con GitHub)');
    pintarFotos(); renderTable();
  }
}

function fotVer(k, i){
  var f = (FOTOS[k] || [])[i], v = document.getElementById('fot-ver'); if (!f || !v) return;
  var pinta = function(src){ v.innerHTML = fotMarco(src, f.ruta || ('t' + f.t)) + '<div class="fila" style="justify-content:center">' +
    '<button onclick="fotBorrar(\'' + k + '\',' + i + ')" style="color:#e88">&#128465;&#65039; Quitar esta foto</button></div>'; };
  if (f.local) return pinta(f.local);
  if (f._src) return pinta(f._src);
  v.innerHTML = '<div class="nota">Cargando la foto...</div>';
  if (!fotConSync() || !Sync.leerArchivo) { v.innerHTML = '<div class="nota">Para ver la foto hace falta la conexión con GitHub.</div>'; return; }
  Sync.leerArchivo(f.ruta).then(function(b64){ f._src = 'data:image/jpeg;base64,' + b64; pinta(f._src); })
    .catch(function(){ v.innerHTML = '<div class="nota">No he podido traer la foto.</div>'; });
}
function fotBorrar(k, i){
  var f = (FOTOS[k] || [])[i]; if (!f) return;
  if (!confirm('¿Quitar esta foto de la semana?')) return;
  FOTOS[k].splice(i, 1); if (!FOTOS[k].length) delete FOTOS[k];
  guardarFotos();
  if (f.ruta && fotConSync() && Sync.borrarArchivo) Sync.borrarArchivo(f.ruta).catch(function(){});
  pintarFotos(); renderTable();
}

/* ── Leer la foto ── */
function fotCargarOCR(){
  if (window.Tesseract) return Promise.resolve();
  return new Promise(function(ok, mal){
    var s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
    s.onload = ok; s.onerror = function(){ mal(new Error('No se ha podido cargar el lector (¿hay internet?)')); };
    document.head.appendChild(s);
  });
}
function fotNorm(t){ return String(t || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Z0-9]/g, ''); }
function fotDist(a, b){
  var m = a.length, n = b.length, d = [], i, j;
  for (i = 0; i <= m; i++) { d[i] = [i]; } for (j = 0; j <= n; j++) d[0][j] = j;
  for (i = 1; i <= m; i++) for (j = 1; j <= n; j++) d[i][j] = Math.min(d[i-1][j] + 1, d[i][j-1] + 1, d[i-1][j-1] + (a[i-1] === b[j-1] ? 0 : 1));
  return d[m][n];
}
var FOT_MESES = ['ENERO','FEBRERO','MARZO','ABRIL','MAYO','JUNIO','JULIO','AGOSTO','SEPTIEMBRE','OCTUBRE','NOVIEMBRE','DICIEMBRE'];
var FOT_DIAS = ['LUN','MAR','MIE','JUE','VIE','SAB','DOM'];

function fotPersonas(){
  var fin = new Date(fotLunes); fin.setDate(fin.getDate() + 6);
  return staff().filter(function(s){ return !antesDeAlta(s, {y:fin.getFullYear(), m:fin.getMonth(), d:fin.getDate()}); });
}
function fotDiasSemana(){
  var r = []; for (var i = 0; i < 7; i++) { var f = new Date(fotLunes); f.setDate(f.getDate() + i); r.push({y:f.getFullYear(), m:f.getMonth(), d:f.getDate()}); }
  return r;
}

/* La foto, preparada para leer: en grises y grande (las casillas de un
   horario hecho con el móvil salen pequeñas y con colores de fondo). */
function fotPreparar(src, minAncho){
  var f = Math.min(4, Math.max(1, minAncho / src.width));
  var c = document.createElement('canvas'); c.width = Math.round(src.width * f); c.height = Math.round(src.height * f);
  var g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height);
  var im = g.getImageData(0, 0, c.width, c.height), d = im.data;
  for (var i = 0; i < d.length; i += 4) { var y = 0.299 * d[i] + 0.587 * d[i+1] + 0.114 * d[i+2]; d[i] = d[i+1] = d[i+2] = y; }
  g.putImageData(im, 0, 0);
  return c;
}
/* Un trozo de la foto (una casilla), en una de varias versiones: tal
   cual, al revés (letra blanca sobre color oscuro: F, V) o en blanco y negro. */
function fotTrozo(src, x0, y0, w, h, modo){
  var c = document.createElement('canvas'), k = 2; c.width = Math.max(8, Math.round(w * k)); c.height = Math.max(8, Math.round(h * k));
  var g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.drawImage(src, x0, y0, w, h, 0, 0, c.width, c.height);
  if (modo) {
    var im = g.getImageData(0, 0, c.width, c.height), d = im.data;
    for (var i = 0; i < d.length; i += 4) {
      var v = d[i];
      if (modo === 'inv') v = 255 - v;
      else if (modo === 'bn') v = v > 170 ? 255 : 0;
      else if (modo === 'invbn') v = (255 - v) > 140 ? 255 : 0;
      d[i] = d[i+1] = d[i+2] = v;
    }
    g.putImageData(im, 0, 0);
  }
  return c;
}
/* Lo leído en una casilla, solo si tiene sentido: F, V o un turno de 4 a
   12 horas. «183» es 18-3 y «717» es 7-17 (se come el guion a menudo). */
function fotColorCasilla(cx, cy, w, h){
  var c = fotImagen && fotImagen.canvas; if (!c) return '';
  var x0 = Math.max(0, Math.round(cx - w * 0.3)), y0 = Math.max(0, Math.round(cy - h * 0.35));
  var ww = Math.min(c.width - x0, Math.round(w * 0.6)), hh = Math.min(c.height - y0, Math.round(h * 0.7));
  if (ww < 2 || hh < 2) return '';
  var d = c.getContext('2d').getImageData(x0, y0, ww, hh).data, n = 0, r = 0, g = 0, b = 0;
  for (var i = 0; i < d.length; i += 4) if (d[i] + d[i+1] + d[i+2] < 400) { n++; r += d[i]; g += d[i+1]; b += d[i+2]; }
  if (n < ww * hh * 0.08) return '';
  r /= n; g /= n; b /= n;
  if (r < 45 && b > 85 && b - r > 50) return 'V';
  if (r >= 40 && r < 120 && g > 80 && Math.abs(g - b) < 25 && b - r > 25) return 'F';
  return '';
}
function fotCasilla(t){
  t = String(t || '').toUpperCase().replace(/[^0-9FV\-]/g, '').replace(/^-+|-+$/g, '');
  if (!t) return '';
  if (/^F+$/.test(t)) return 'F';
  if (/^V+$/.test(t)) return 'V';
  if (/[FV]/.test(t)) return '';
  function vale(a, b){ a = +a; b = +b; if (a > 23 || a < 5 || b > 24) return false;   /* nadie entra entre la 1 y las 5 */ var du = ((b - a) % 24 + 24) % 24; return du >= 4 && du <= 12; }
  var m = t.match(/^(\d{1,2})-+(\d{1,2})$/);
  if (m) return vale(m[1], m[2]) ? (+m[1]) + '-' + (+m[2]) : '';
  var dg = t.replace(/\D/g, '');
  if (dg.length >= 3 && dg.length <= 4) {
    for (var i = 1; i <= 2; i++) { var a = dg.slice(0, i), b = dg.slice(i); if (b && b.length <= 2 && vale(a, b)) return (+a) + '-' + (+b); }
    return '';
  }
  if (dg.length <= 2 && +dg >= 7 && +dg <= 23 && dg === t) return String(+dg);   /* solo la entrada */
  return '';
}
function fotLeer(){
  if (!fotImagen) return;
  var box = document.getElementById('fot-leyendo');
  box.innerHTML = '<div class="nota" id="fot-paso">Leyendo la foto... (la primera vez tarda un poco)</div><progress id="fot-prog" max="1" value="0"></progress>';
  var paso = function(t, v){ var a = document.getElementById('fot-paso'), p = document.getElementById('fot-prog'); if (a && t) a.textContent = t; if (p && v != null) p.value = v; };
  var worker = null, grande = fotPreparar(fotImagen.canvas, 2000);
  fotCargarOCR().then(function(){
    return Tesseract.createWorker('spa', 1, {logger: function(m){ if (m.status === 'recognizing text') paso(null, m.progress * 0.3); }});
  }).then(function(w){
    worker = w;
    return worker.setParameters({tessedit_pageseg_mode: '11'});
  }).then(function(){
    paso('Buscando los nombres y los días...');
    return worker.recognize(grande);
  }).then(function(res){
    var base = fotInterpretar(res.data, grande);
    if (!base.rejilla) return base;
    /* Casilla a casilla: mucho más fiable que leer la foto entera */
    var R = base.rejilla, tareas = [];
    base.celdas = {};   /* lo de casilla a casilla manda */
    R.filas.forEach(function(f){ R.cols.forEach(function(x, i){ if (x != null) tareas.push({id: f.id, i: i, x: x, y: f.y}); }); });
    return worker.setParameters({tessedit_pageseg_mode: '7', tessedit_char_whitelist: '0123456789-FV'}).then(function(){
      var n = 0;
      return tareas.reduce(function(pr, t){
        return pr.then(function(){
          /* Se lee la casilla de cuatro maneras y gana lo que más se repite
             (un turno completo antes que solo la hora de entrada) */
          var modos = ['', 'inv', 'bn', 'invbn'], votos = {}, hecho = '';
          var w = R.ancho * 0.96, h = R.alto * 0.86;
          return modos.reduce(function(p2, modo){
            return p2.then(function(){
              return worker.recognize(fotTrozo(grande, t.x - w / 2, t.y - h / 2, w, h, modo)).then(function(r){
                var v = fotCasilla(r.data.text); if (!v) return;
                var pt = 1;
                if (/^[FV]$/.test(v)) pt = 10;
                else if (/-/.test(v)) {
                  pt = 10;
                  /* las horas que le tocan a esa persona: más creíble */
                  var ab = v.split('-'), du = ((+ab[1] - +ab[0]) % 24 + 24) % 24, th = 0;
                  try { th = tgtH(t.id, fotDiasSemana()[t.i]); } catch(e){}
                  if (th && Math.abs(du - th) < 0.01) pt += 6;
                }
                votos[v] = (votos[v] || 0) + pt;
              });
            });
          }, Promise.resolve()).then(function(){
            /* Nada: puede ser una sola letra (F, V) en un cuadradito */
            if (Object.keys(votos).length) return;
            return worker.setParameters({tessedit_pageseg_mode: '10'}).then(function(){
              return ['inv', ''].reduce(function(p3, modo){
                return p3.then(function(){
                  if (Object.keys(votos).length) return;
                  return worker.recognize(fotTrozo(grande, t.x - w / 2, t.y - h / 2, w, h, modo)).then(function(r){
                    var v = fotCasilla(r.data.text); if (v === 'F' || v === 'V') votos[v] = 1;
                  });
                });
              }, Promise.resolve());
            }).then(function(){ return worker.setParameters({tessedit_pageseg_mode: '7'}); });
          }).then(function(){
            /* Y si aún nada: en los horarios hechos con esta app la fiesta
               es un cuadradito azul verdoso y las vacaciones azul marino */
            if (!Object.keys(votos).length) { var cv = fotColorCasilla(t.x / R.esc, t.y / R.esc, w / R.esc, h / R.esc); if (cv) votos[cv] = 1; }
            var mx = 0; Object.keys(votos).forEach(function(v){ if (votos[v] > mx) { mx = votos[v]; hecho = v; } });
            n++; paso('Leyendo las casillas... ' + n + ' de ' + tareas.length, 0.3 + 0.7 * n / tareas.length);
            if (hecho) base.celdas[t.id + '|' + t.i] = hecho;
          });
        });
      }, Promise.resolve());
    }).then(function(){ return base; });
  }).then(function(lect){
    if (worker) worker.terminate();
    box.innerHTML = '';
    fotLectura = lect;
    pintarTabla();
    var tb = document.getElementById('fot-tabla'); if (tb && tb.scrollIntoView) tb.scrollIntoView({behavior: 'smooth', block: 'start'});
  }).catch(function(err){
    if (worker) try { worker.terminate(); } catch(e){}
    box.innerHTML = '<div class="nota" style="color:#e88">No he podido leer la foto: ' + esc(err && err.message || err) + '. Pon los turnos a mano en la tabla y dale a pasar.</div>';
    fotLectura = {celdas: {}, aviso: ''}; pintarTabla();
  });
}

/* De las palabras con su sitio en la foto, a casillas persona × dia */
function fotInterpretar(data, lienzo){
  var pal = (data.words || []).map(function(w){ var b = w.bbox; return {t: w.text, n: fotNorm(w.text), x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2, h: b.y1 - b.y0, x0: b.x0, x1: b.x1}; })
    .filter(function(w){ return w.n; });
  var aviso = [];
  /* ¿Pone la semana? «Semana del 7 de diciembre» */
  var tx = String(data.text || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  var mf = tx.match(/(\d{1,2})\s*(?:DE\s*)?(ENERO|FEBRERO|MARZO|ABRIL|MAYO|JUNIO|JULIO|AGOSTO|SEPTIEMBRE|OCTUBRE|NOVIEMBRE|DICIEMBRE)/);
  if (mf) {
    var mes = FOT_MESES.indexOf(mf[2]), d0 = +mf[1], hoy = new Date(), an = hoy.getFullYear();
    var f = new Date(an, mes, d0); if (f - hoy > 200 * 864e5) f = new Date(an - 1, mes, d0); if (hoy - f > 200 * 864e5) f = new Date(an + 1, mes, d0);
    var lu = lunesDe(f);
    if (fotClave(lu) !== fotClave(fotLunes)) { fotLunes = lu; aviso.push('En la foto pone «' + d0 + ' de ' + mf[2].toLowerCase() + '»: la he puesto en la semana ' + rangoSemana(lu) + '.'); }
  }
  /* Columnas: los dias de la semana escritos arriba */
  var cols = [null, null, null, null, null, null, null];
  pal.forEach(function(w){
    for (var i = 0; i < 7; i++) if (w.n.indexOf(FOT_DIAS[i]) === 0 && w.n.length >= 3 && !cols[i]) { cols[i] = w; break; }
  });
  /* Filas: los nombres */
  var pers = fotPersonas(), filas = {};
  pers.forEach(function(s){
    var nn = fotNorm(s.name), mejor = null, md = 99;
    pal.forEach(function(w){
      if (w.n.length < 2 || /^\d/.test(w.n)) return;
      if (/^(LUN|LUNES|MAR|MARTES|MIE|MIERCOLES|JUE|JUEVES|VIE|VIERNES|SAB|SABADO|DOM|DOMINGO)$/.test(w.n)) return;   /* «MAR» es martes, no Martín */
      var d = fotDist(w.n, nn.slice(0, Math.max(w.n.length, 3)));
      var dd = Math.min(d, fotDist(w.n, nn));
      if (nn.indexOf(w.n) === 0 && w.n.length >= 3) dd = 0;
      if (dd < md && dd <= Math.max(1, Math.floor(nn.length / 4))) { md = dd; mejor = w; }
    });
    if (mejor) filas[s.id] = mejor;
  });
  var conFila = Object.keys(filas);
  if (!conFila.length) { aviso.push('No he encontrado los nombres en la foto: pon los turnos a mano en la tabla.'); return {celdas: {}, aviso: aviso.join(' ')}; }
  /* Los números de los días (14, 15, 16...) dicen dónde está cada
     columna, aunque la foto tenga días de más a los lados. Mandan sobre
     los nombres de los días. */
  var yNombre = Math.min.apply(null, conFila.map(function(id){ return filas[id].y; }));
  var diasSem = fotDiasSemana();
  var porNum = [null, null, null, null, null, null, null];
  pal.forEach(function(w){
    if (!/^\d{1,2}$/.test(w.n) || w.y >= yNombre - 4) return;
    for (var i = 0; i < 7; i++) if (+w.n === diasSem[i].d && !porNum[i]) { porNum[i] = w; break; }
  });
  if (porNum.filter(Boolean).length >= 2) cols = porNum;
  /* Si faltan columnas, se reparten entre las encontradas o a partir de los nombres */
  var halladas = cols.map(function(c, i){ return c ? {i: i, x: c.x} : null; }).filter(Boolean);
  var finNombres = Math.max.apply(null, conFila.map(function(id){ return filas[id].x1; }));
  var anchoFoto = (lienzo || fotImagen.canvas).width;
  var xs = [];
  if (halladas.length >= 2) {
    var a = halladas[0], b = halladas[halladas.length - 1], paso = (b.x - a.x) / (b.i - a.i);
    for (var i = 0; i < 7; i++) xs[i] = cols[i] ? cols[i].x : a.x + (i - a.i) * paso;
  } else {
    var ini = finNombres + 10, ancho = (anchoFoto - ini) / 7;
    for (var j = 0; j < 7; j++) xs[j] = ini + ancho * (j + 0.5);
    if (halladas.length < 2) aviso.push('No veo bien los días de la semana: he repartido las columnas a lo ancho, revísalo.');
  }
  var medioCol = Math.abs((xs[6] - xs[0]) / 6) / 2 || 40;
  var alturas = conFila.map(function(id){ return filas[id].y; }).sort(function(p, q){ return p - q; });
  var sep = alturas.length > 1 ? (alturas[alturas.length - 1] - alturas[0]) / (alturas.length - 1) : 40;
  /* Cada palabra que no es nombre ni dia, a su casilla */
  var usadas = {}; conFila.forEach(function(id){ usadas[filas[id].x + ',' + filas[id].y] = 1; });
  cols.forEach(function(c){ if (c) usadas[c.x + ',' + c.y] = 1; });
  var cel = {};
  pal.forEach(function(w){
    if (usadas[w.x + ',' + w.y] || w.x < finNombres - 2) return;
    var fid = null, fd = 1e9; conFila.forEach(function(id){ var d = Math.abs(filas[id].y - w.y); if (d < fd) { fd = d; fid = id; } });
    if (fd > sep * 0.6) return;
    var ci = 0, cd = 1e9; xs.forEach(function(x, i){ var d = Math.abs(x - w.x); if (d < cd) { cd = d; ci = i; } });
    if (cd > medioCol * 1.4) return;
    var k = fid + '|' + ci; cel[k] = (cel[k] ? cel[k] + ' ' : '') + w.t;
  });
  var noVistos = pers.filter(function(s){ return !filas[s.id]; }).map(function(s){ return s.name; });
  if (noVistos.length) aviso.push('No he visto en la foto a: ' + noVistos.join(', ') + '.');
  var celdas = {};
  Object.keys(cel).forEach(function(k){ celdas[k] = fotLimpiar(cel[k]); });
  /* La rejilla, para leer luego casilla a casilla */
  var rej = null;
  if (halladas.length >= 2 && conFila.length >= 2) {
    var ys = alturas, paso2 = Math.abs((xs[6] - xs[0]) / 6);
    /* Cada casilla un poco a la derecha del número del día (el número va
       detrás del nombre del día) */
    var corr = 0;
    rej = {filas: conFila.map(function(id){ return {id: id, y: filas[id].y}; }),
           cols: xs.map(function(x){ return x + corr; }), ancho: paso2, alto: sep, esc: anchoFoto / ((fotImagen && fotImagen.canvas) ? fotImagen.canvas.width : anchoFoto)};
  }
  return {celdas: celdas, aviso: aviso.join(' '), rejilla: rej};
}

/* Lo leido, a como se escribe en la tabla: «7», «7-15», «F», «V», «B» */
function fotLimpiar(t){
  var s = String(t || '').toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/(\d)[OQD]/g, function(_, d){ return d + '0'; }).replace(/[OQD](\d)/g, function(_, d){ return '0' + d; })
    .replace(/(\d)[IL|!]/g, function(_, d){ return d + '1'; }).replace(/[IL|!](\d)/g, function(_, d){ return '1' + d; }).replace(/[—–_~]/g, '-').replace(/\s*-\s*/g, '-');
  if (/^(F|FI|FIE|FIESTA|FESTIVO|FEST|L|LIBRE)\b/.test(s.trim())) return 'F';
  if (/^(V|VAC|VACACIONES)\b/.test(s.trim())) return 'V';
  if (/^(B|BAJA)\b/.test(s.trim())) return 'B';
  var m = s.match(/(\d{1,2})(?:[:.H,](\d{2}))?(?:-(\d{1,2})(?:[:.H,](\d{2}))?)?/);
  if (!m) return '';
  var a = +m[1]; if (a > 24) return '';
  var r = m[1] + (m[2] && m[2] !== '00' ? ':' + m[2] : '');
  if (m[3] != null && +m[3] <= 24) r += '-' + m[3] + (m[4] && m[4] !== '00' ? ':' + m[4] : '');
  return r;
}

/* «7-15» → {estado:'trabajo', inicio:'07:00', fin:'15:00'}; «7» → con su jornada */
function fotHora(h, mi){ return fotDos(((+h) % 24 + 24) % 24) + ':' + fotDos(+(mi || 0)); }
function fotACelda(txt, s, dia){
  var t = String(txt || '').trim().toUpperCase(); if (!t) return null;
  if (t === 'F') return {estado: 'festivo', nota: ''};
  if (t === 'V') return {estado: 'vacaciones', nota: ''};
  if (t === 'B') return {estado: 'baja', nota: ''};
  var m = t.match(/^(\d{1,2})(?::(\d{2}))?(?:\s*-\s*(\d{1,2})(?::(\d{2}))?)?$/); if (!m) return undefined;
  var ini = fotHora(m[1], m[2]), fin;
  if (m[3] != null) fin = fotHora(m[3], m[4]);
  else if (s.fijo && s.fijo.exacto && s.fijo.ini === ini && s.fijo.fin) fin = s.fijo.fin;
  else { var h = tgtH(s.id, dia), mins = (+m[1]) * 60 + (+(m[2] || 0)) + Math.round(h * 60); fin = fotHora(Math.floor(mins / 60), mins % 60); }
  return {estado: 'trabajo', inicio: ini, fin: fin, nota: ''};
}
function fotTextoDe(c){
  if (!c || !c.estado) return '';
  if (c.estado === 'festivo') return 'F'; if (c.estado === 'vacaciones') return 'V'; if (c.estado === 'baja') return 'B';
  if (c.estado === 'trabajo' && c.inicio) { var q = function(x){ var p = x.split(':'); return (+p[0]) + (p[1] && p[1] !== '00' ? ':' + p[1] : ''); }; return q(c.inicio) + (c.fin ? '-' + q(c.fin) : ''); }
  return '';
}

function pintarTabla(){
  var z = document.getElementById('fot-tabla'); if (!z || !fotLectura) return;
  var dias = fotDiasSemana(), pers = fotPersonas(), DN = ['Lun','Mar','Mié','Jue','Vie','Sáb','Dom'];
  var n = Object.keys(fotLectura.celdas).filter(function(k){ return fotLectura.celdas[k]; }).length;
  z.innerHTML = (fotLectura.aviso ? '<div class="nota" style="color:#e8c46c;margin:6px 0">' + esc(fotLectura.aviso) + '</div>' : '') +
    '<div class="nota">He leído ' + n + ' casillas. Revisa y corrige lo que haga falta: en naranja las que he leído de la foto. Debajo de cada casilla sale cómo quedará (si pones solo la entrada, la salida es con su jornada). Lo que dejes vacío no se toca.</div>' +
    '<div style="overflow-x:auto"><table><tr><th></th>' + dias.map(function(d, i){ return '<th>' + DN[i] + ' ' + d.d + '</th>'; }).join('') + '</tr>' +
    pers.map(function(s){
      return '<tr><td class="n">' + esc(s.name) + '</td>' + dias.map(function(d, i){
        var k = s.id + '|' + i, v = fotLectura.celdas[k] || '';
        var antes = (sched[d.y] && sched[d.y][d.m] && sched[d.y][d.m][s.id] && sched[d.y][d.m][s.id][d.d]) || null;
        return '<td><input data-k="' + k + '" value="' + esc(v) + '" placeholder="' + esc(fotTextoDe(antes)) + '"' + (v ? ' class="dudo"' : '') + ' oninput="fotPrevia(this)"><small></small></td>';
      }).join('') + '</tr>';
    }).join('') + '</table></div>' +
    '<div class="fila" style="justify-content:flex-end"><span class="nota">En gris, lo que ya hay puesto ese día.</span>' +
    '<button class="si" onclick="fotPasar()">&#10004; Pasar al horario de la semana ' + esc(rangoSemana(fotLunes)) + '</button></div>';
  z.querySelectorAll('input[data-k]').forEach(fotPrevia);
}
function fotPrevia(inp){
  var p = inp.dataset.k.split('|'), s = staff().filter(function(x){ return x.id === p[0]; })[0], d = fotDiasSemana()[+p[1]];
  var c = fotACelda(inp.value, s, d), sm = inp.nextElementSibling;
  if (inp.value.trim() === '') { sm.textContent = ''; return; }
  if (c === undefined) { sm.textContent = '¿?'; sm.style.color = '#e88'; return; }
  sm.style.color = '#8fd19e';
  var hh = function(x){ var q = x.split(':'); return (+q[0]) + (q[1] !== '00' ? ':' + q[1] : ''); };
  sm.textContent = c.estado === 'trabajo' ? hh(c.inicio) + '-' + hh(c.fin) : c.estado === 'festivo' ? 'Fiesta' : c.estado === 'vacaciones' ? 'Vacac.' : 'Baja';
}
/* El botón de arriba: si ya está leída, pasa lo de la tabla; si aún
   está leyendo, lo dice. */
function fotPasarArriba(){
  if (!document.querySelector('#fot-tabla input[data-k]')) { toast(document.getElementById('fot-prog') ? 'Espera, aún estoy leyendo la foto' : 'Primero hay que leer la foto'); return; }
  fotPasar();
}
function fotPasar(){
  var dias = fotDiasSemana(), malas = 0, puestas = 0, cambios = [];
  document.querySelectorAll('#fot-tabla input[data-k]').forEach(function(inp){
    if (!inp.value.trim()) return;
    var p = inp.dataset.k.split('|'), s = staff().filter(function(x){ return x.id === p[0]; })[0], d = dias[+p[1]];
    var c = fotACelda(inp.value, s, d);
    if (c === undefined) { malas++; return; }
    if (c) cambios.push({s: s, d: d, c: c});
  });
  if (malas) { toast(malas + ' casilla' + (malas > 1 ? 's' : '') + ' no se entiende' + (malas > 1 ? 'n' : '') + ' (marcadas con ¿?). Corrígelas o déjalas vacías.'); return; }
  if (!cambios.length) { toast('No hay nada que pasar'); return; }
  cambios.forEach(function(x){
    var d = x.d; sched[d.y] = sched[d.y] || {}; sched[d.y][d.m] = sched[d.y][d.m] || {}; sched[d.y][d.m][x.s.id] = sched[d.y][d.m][x.s.id] || {};
    sched[d.y][d.m][x.s.id][d.d] = x.c; puestas++;
  });
  save(); renderAll();
  toast('Puestos ' + puestas + ' días en la semana ' + rangoSemana(fotLunes));
  if (fotImagen && !fotImagen.guardada) fotGuardar();
  else cerrarFotos();
}

/* En el cuadrante, un 📷 en el lunes de cada semana que tiene foto */
(function(){
  var orig = window.renderTable;
  if (typeof orig !== 'function') return;
  window.renderTable = function(){
    var r = orig.apply(this, arguments);
    try {
      Object.keys(FOTOS).forEach(function(k){
        if (!(FOTOS[k] || []).length) return;
        var l = fotDeClave(k);
        var th = document.querySelector('th[data-coly="' + l.getFullYear() + '"][data-colm="' + l.getMonth() + '"][data-cold="' + l.getDate() + '"]');
        if (!th || th.querySelector('.fotico')) return;
        var ic = document.createElement('span'); ic.className = 'fotico'; ic.textContent = '📷'; ic.title = 'Ver la foto del horario de esta semana';
        ic.onclick = function(e){ e.stopPropagation(); abrirFotos(l); };
        th.appendChild(ic);
      });
    } catch(e){}
    return r;
  };
  try { renderTable(); } catch(e){}
})();

/* La barra de arriba: lo que se usa poco va dentro de «⋯ Más».
   Lito elige qué botones van en la barra y cuáles dentro de «Más»
   (⚙️ Elegir botones, al final de la lista). Se mueven los mismos
   botones, así siguen funcionando igual, y se recuerda la elección. */
(function(){
  if (document.getElementById('masBtn')) return;
  var POR_DEFECTO = ['openAddModal()', 'cambiarAncho()', 'cambiarAlto()', 'abrirRecuperar()', 'openTheme()', 'exportarHorario()', 'importar'];
  /* Todos los botones de la barra (menos Hacer horario e Inicio) */
  var todos = Array.prototype.filter.call(document.querySelectorAll('.tbtn, button.sb'), function(b){
    if (b.tagName === 'A') return false;
    var oc = b.getAttribute('onclick') || '';
    return oc !== 'abrirPlan()';
  });
  if (!todos.length) return;
  var claveDe = function(b){ var oc = b.getAttribute('onclick') || ''; return oc || (/Importar/.test(b.textContent) ? 'importar' : (b.id || b.textContent.trim())); };
  var nombreDe = function(b){ var k = claveDe(b);
    if (k === 'cambiarAncho()') return '↔ Ancho de los días'; if (k === 'cambiarAlto()') return '↕ Alto de las filas';
    return b.textContent.replace(/\s+/g, ' ').trim(); };
  /* Un marcador en el sitio de cada botón para poder devolverlo a la barra */
  todos.forEach(function(b){ var m = document.createComment('sitio'); b.parentNode.insertBefore(m, b); b._sitio = m; });
  var st = document.createElement('style');
  st.textContent = '#masCaja{position:relative;display:inline-block}' +
    '#masPanel{display:none;position:fixed;top:0;left:0;z-index:2000;background:#1c1a16;border:1px solid #555;border-radius:10px;padding:8px;' +
      'box-shadow:0 12px 30px rgba(0,0,0,.5);flex-direction:column;gap:6px;min-width:190px;max-height:80vh;overflow:auto}' +
    '#masPanel.show{display:flex}#masPanel .tbtn,#masPanel .sb{width:100%;text-align:left;font-size:.8rem;padding:6px 10px}' +
    '#masPanel .elegir{border:1px dashed #777;background:transparent;color:#ccc;border-radius:8px;padding:6px 10px;font-size:.78rem;cursor:pointer;text-align:left;font-family:inherit}' +
    '#barraov{position:fixed;inset:0;background:rgba(0,0,0,.6);z-index:2100;display:none;align-items:center;justify-content:center}#barraov.show{display:flex}' +
    '#barraov .caja{background:#1c1a16;color:#eee;border:1px solid #444;border-radius:12px;padding:18px 18px 14px;width:min(420px,94vw);max-height:86vh;overflow:auto;font-family:"DM Sans",sans-serif}' +
    '#barraov h3{margin:0 0 6px;font-family:"Playfair Display",serif}#barraov .f{display:flex;align-items:center;gap:8px;padding:6px 0;border-bottom:1px solid #333}' +
    '#barraov .f span{flex:1}#barraov .f button{font-family:inherit;border-radius:14px;border:1px solid #666;background:transparent;color:#ccc;padding:3px 10px;cursor:pointer;font-size:.78rem}' +
    '#barraov .f button.on{background:#5b9bd5;border-color:#5b9bd5;color:#fff}';
  document.head.appendChild(st);
  var caja = document.createElement('span'); caja.id = 'masCaja';
  var mas = document.createElement('button'); mas.className = 'tbtn'; mas.id = 'masBtn'; mas.type = 'button';
  mas.style.cssText = 'border-color:#d9c38a;color:#f0dca8;font-weight:600'; mas.innerHTML = '&#8943; Más';
  var panel = document.createElement('div'); panel.id = 'masPanel';
  caja.appendChild(mas); document.body.appendChild(panel);
  /* «⋯ Más» va justo antes de «Inicio» */
  var inicio = Array.prototype.filter.call(document.querySelectorAll('a.tbtn'), function(a){ return /Inicio/.test(a.textContent); })[0];
  if (inicio) inicio.parentNode.insertBefore(caja, inicio); else todos[todos.length - 1]._sitio.parentNode.appendChild(caja);
  var elegir = document.createElement('button'); elegir.type = 'button'; elegir.className = 'elegir'; elegir.innerHTML = '&#9881;&#65039; Elegir botones';
  var enMas = POR_DEFECTO;
  try { var g = JSON.parse(localStorage.getItem('rbarra') || 'null'); if (Array.isArray(g)) enMas = g; } catch(e){}
  /* Verano / Invierno van solos: en la barra el de la temporada que se
     está viendo; el otro, que pasa medio año sin usarse, dentro de «Más». */
  var esTemp = function(b){ return b.id === 'bv' || b.id === 'bi'; };
  function colocar(){
    todos.forEach(function(b){
      var aMas = esTemp(b) ? ((b.id === 'bv') !== (curS === 'verano')) : enMas.indexOf(claveDe(b)) >= 0;
      if (aMas) panel.appendChild(b);
      else b._sitio.parentNode.insertBefore(b, b._sitio);
    });
    panel.appendChild(elegir);
  }
  colocar();
  todos.forEach(function(b){ b.addEventListener('click', function(){ if (panel.contains(b)) setTimeout(function(){ panel.classList.remove('show'); }, 0); }); });
  mas.addEventListener('click', function(e){
    e.stopPropagation(); panel.classList.toggle('show');
    if (!panel.classList.contains('show')) return;
    var r = mas.getBoundingClientRect(), w = panel.offsetWidth;
    panel.style.top = Math.round(r.bottom + 6) + 'px';
    panel.style.left = Math.round(Math.max(8, Math.min(r.left, window.innerWidth - w - 8))) + 'px';
  });
  document.addEventListener('click', function(e){ if (!caja.contains(e.target) && !panel.contains(e.target)) panel.classList.remove('show'); });
  window.addEventListener('scroll', function(){ panel.classList.remove('show'); });
  window.addEventListener('resize', function(){ panel.classList.remove('show'); });
  /* Elegir qué va en la barra y qué en «Más» */
  var ov = document.createElement('div'); ov.id = 'barraov'; document.body.appendChild(ov);
  ov.addEventListener('click', function(e){ if (e.target === ov) ov.classList.remove('show'); });
  function pintarElegir(){
    ov.innerHTML = '<div class="caja"><h3>&#9881;&#65039; Botones de arriba</h3>' +
      '<div style="font-size:.8rem;color:#aaa;margin-bottom:8px">Elige dónde va cada uno: a la vista en la barra, o guardado dentro de «⋯ Más».</div>' +
      '<div class="f" style="color:#aaa"><span>☀️ Verano / ❄️ Invierno</span><i style="font-size:.75rem">Solo: el de la temporada que toca en la barra, el otro en Más</i></div>' +
      todos.filter(function(b){ return !esTemp(b); }).map(function(b){ var i = todos.indexOf(b), m = enMas.indexOf(claveDe(b)) >= 0;
        return '<div class="f"><span>' + esc(nombreDe(b)) + '</span><button data-i="' + i + '" data-a="barra" class="' + (m ? '' : 'on') + '">Barra</button><button data-i="' + i + '" data-a="mas" class="' + (m ? 'on' : '') + '">En Más</button></div>'; }).join('') +
      '<div style="display:flex;justify-content:space-between;margin-top:12px"><button id="barra-def" style="font-family:inherit;border:1px solid #666;background:transparent;color:#aaa;border-radius:8px;padding:6px 12px;cursor:pointer">Como venía</button>' +
      '<button id="barra-ok" style="font-family:inherit;border:0;background:#5b9bd5;color:#fff;border-radius:8px;padding:7px 16px;cursor:pointer;font-weight:700">Listo</button></div></div>';
    ov.querySelectorAll('.f button').forEach(function(x){ x.addEventListener('click', function(){
      var b = todos[+x.dataset.i], k = claveDe(b);
      enMas = enMas.filter(function(z){ return z !== k; }); if (x.dataset.a === 'mas') enMas.push(k);
      try { localStorage.setItem('rbarra', JSON.stringify(enMas)); } catch(e){}
      colocar(); pintarElegir(); }); });
    ov.querySelector('#barra-def').addEventListener('click', function(){ enMas = POR_DEFECTO.slice(); try { localStorage.setItem('rbarra', JSON.stringify(enMas)); } catch(e){} colocar(); pintarElegir(); });
    ov.querySelector('#barra-ok').addEventListener('click', function(){ ov.classList.remove('show'); });
  }
  elegir.addEventListener('click', function(){ panel.classList.remove('show'); pintarElegir(); ov.classList.add('show'); });
  /* Al cambiar de temporada o de mes, se recoloca */
  ['setSeason', 'renderAll'].forEach(function(n){
    var o = window[n]; if (typeof o !== 'function') return;
    window[n] = function(){ var r = o.apply(this, arguments); try { colocar(); } catch(e){} return r; };
  });
})();

/* Después de «Hacer horario», los días que se cierra antes (o no se abre)
   quedan recortados igual que al poner la regla. */
(function(){
  var orig = window.planRellenar; if (typeof orig !== 'function') return;
  window.planRellenar = function(){
    var r = orig.apply(this, arguments);
    try { (cargarPlan().cierres || []).forEach(aplicarCierre); } catch(e){}
    return r;
  };
})();

/* En la barra de arriba (fondo oscuro) el mes y «Peticiones» se leían
   mal: el mes cogía el color del tema (azul oscuro). Ahora van claros. */
(function(){
  var st = document.createElement('style');
  st.textContent = '.topbar .topbar-title,.topbar .topbar-title #myl{color:#fff3cf!important;font-weight:700;font-size:1rem;letter-spacing:.01em;text-shadow:0 1px 2px rgba(0,0,0,.6)}';
  document.head.appendChild(st);
  var b = Array.prototype.filter.call(document.querySelectorAll('button.tbtn'), function(x){ return (x.getAttribute('onclick') || '') === 'abrirPeticiones()'; })[0];
  if (b) b.style.cssText += ';border-color:#e3c48f;color:#fff3cf;background:rgba(227,196,143,.14);font-weight:600';
})();
