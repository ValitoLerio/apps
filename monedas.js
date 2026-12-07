/* ══════════════════════════════════════════════════════════════════
   MONEDAS — la colección, euros y del mundo
   ══════════════════════════════════════════════════════════════════
   Como una bandeja de terciopelo: por país, y dentro por año, cada
   moneda en su hueco con el color de su metal. Se añaden a mano con
   unos toques (país, año y valor), sin fotos.

   Los datos van en «coleccion.libro.v1» = {piezas:[…], ajustes:{}}, el
   mismo formato que la colección de antes, y sync.js los guarda en la
   sección «coleccion» del repositorio privado.
   ══════════════════════════════════════════════════════════════════ */
(function(){
var CLAVE = "coleccion.libro.v1";
var $ = function(s){ return document.querySelector(s); };
function esc(t){ return String(t == null ? "" : t).replace(/[&<>"']/g, function(c){ return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }
var EURO = ["Alemania","Andorra","Austria","Bélgica","Bulgaria","Chipre","Croacia","Eslovaquia","Eslovenia","España","Estonia","Finlandia","Francia","Grecia","Irlanda","Italia","Letonia","Lituania","Luxemburgo","Malta","Mónaco","Países Bajos","Portugal","San Marino","Vaticano"];
/* Alemania acuña cada moneda en 5 cecas, cada una con su letra */
var CECAS = ["A","D","F","G","J"];
var CECA_SITIO = {A:"Berlín",D:"Múnich",F:"Stuttgart",G:"Karlsruhe",J:"Hamburgo"};
function conCeca(pais, amb){ return amb !== "mundo" && norm(pais) === "alemania"; }
/* El primer año que lleva cada país en sus euros. */
var EURO_DESDE = {"Alemania":2002,"Andorra":2014,"Austria":2002,"Bélgica":1999,"Bulgaria":2025,"Chipre":2008,
  "Croacia":2023,"Eslovaquia":2009,"Eslovenia":2007,"España":1999,"Estonia":2011,"Finlandia":1999,"Francia":1999,
  "Grecia":2002,"Irlanda":2002,"Italia":2002,"Letonia":2014,"Lituania":2015,"Luxemburgo":2002,"Malta":2008,
  "Mónaco":2001,"Países Bajos":1999,"Portugal":2002,"San Marino":2002,"Vaticano":2002};
function euroDesde(pais){
  var k = Object.keys(EURO_DESDE).filter(function(x){ return norm(x) === norm(pais); })[0];
  return k ? EURO_DESDE[k] : 0;
}
var VALORES_EURO = [0.01,0.02,0.05,0.1,0.2,0.5,1,2];
/* De colección (España y otros): 5 €, 10 €, 30 €, 40 €… */
var VALORES_COLE = [5,10,12,20,25,30,40,50,60,100,200,400];
/* Billetes de euro */
var VALORES_BILLETE = [5,10,20,50,100,200,500];
function esBillete(p){ return p && p.tipo === "billete"; }
/* «2 monedas · 1 billete» */
function cuentaTxt(ps){
  var m = 0, b = 0; ps.forEach(function(p){ if (esBillete(p)) b += cuantas(p); else m += cuantas(p); });
  var t = []; if (m || !b) t.push(m + " " + (m === 1 ? "moneda" : "monedas")); if (b) t.push(b + " " + (b === 1 ? "billete" : "billetes"));
  return t.join(" · ");
}

var libro = {piezas:[], ajustes:{}};
try { libro = JSON.parse(localStorage.getItem(CLAVE) || "null") || libro; } catch(e){}
libro.piezas = libro.piezas || []; libro.ajustes = libro.ajustes || {};
function guardarTodo(){ localStorage.setItem(CLAVE, JSON.stringify(libro)); }

var ambito = libro.ajustes.ambito || "euro", q = "";
function uid(){ return Math.random().toString(36).slice(2) + Date.now().toString(36); }
function norm(t){ return String(t || "").toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim(); }
function unidad(p){ return p.unidad || p.divisa || (p.ambito === "euro" ? "euro" : ""); }
function valorTxt(p){
  var v = +p.valor || 0;
  if (p.ambito === "euro" && p.tipo !== "billete") return v < 1 ? Math.round(v * 100) + " c" : String(v).replace(".", ",") + " €";
  if (p.ambito === "euro") return v + " €";
  return (p.valor !== "" && p.valor != null ? p.valor : "?") + (unidad(p) ? " " + unidad(p) : "");
}
function metal(p){
  if (esBillete(p)) return "billete" + (p.ambito === "euro" && VALORES_BILLETE.indexOf(+p.valor) >= 0 ? " b" + (+p.valor) : "");
  if (p.ambito === "euro") { var v = +p.valor; if (v > 2) return "plata cole"; if (v === 2) return "e2"; if (v === 1) return "e1"; if (v <= 0.05) return "cobre"; return ""; }
  var m = (p.metal || "").toLowerCase();
  if (/cobre|bronce/.test(m)) return "cobre"; if (/dorad|oro|lat/.test(m)) return ""; if (/bimet/.test(m)) return "e2"; return "plata";
}
function cuantas(p){ return +p.cantidad || 1; }
/* Dónde está: álbum, hoja y posición */
function donde(p){
  if (p.repe) return "las repetidas";
  if (p.caja) return "la caja, sin colocar";
  var t=[]; if (p.album) t.push(p.album); if (p.hoja) t.push("hoja " + p.hoja); if (p.pos) t.push("posición " + p.pos);
  return t.join(" · ");
}
function dondeCorto(p){
  if (p.repe) return "Repetidas";
  if (p.caja) return "Caja";
  var t=[]; if (p.album) t.push(p.album); if (p.hoja) t.push("H" + p.hoja); if (p.pos) t.push("P" + p.pos);
  return t.join(" ");
}
/* Los países que ya has puesto, por orden alfabético: se eligen con un toque */
function paisesUsados(){
  var nombre = {};
  libro.piezas.forEach(function(p){ if (!p.pais) return; var k = norm(p.pais); nombre[k] = nombre[k] || p.pais; });
  return Object.keys(nombre).sort(function(a, b){ return nombre[a].localeCompare(nombre[b], "es", {sensitivity: "base"}); }).map(function(k){ return nombre[k]; });
}
/* Flecha ▾ junto a un cuadro: despliega los países memorizados (filtra con lo escrito) */
function combo(inp, alElegir, fuente){
  fuente = fuente || paisesUsados;
  var caja = inp.parentNode, lista = document.createElement("div"); lista.className = "comboLista"; caja.appendChild(lista);
  function abrir(filtrar){
    var t = filtrar ? norm(inp.value) : "", ps = fuente().filter(function(x){ return !t || norm(x).indexOf(t) >= 0; });
    if (!ps.length) { cerrar(); return; }
    lista.innerHTML = ps.map(function(x){ return '<button type="button" data-p="' + esc(x) + '">' + esc(x) + '</button>'; }).join("");
    lista.classList.add("abierta");
  }
  function cerrar(){ lista.classList.remove("abierta"); }
  caja.querySelector(".comboFl").addEventListener("mousedown", function(e){ e.preventDefault(); });
  caja.querySelector(".comboFl").addEventListener("click", function(){ if (lista.classList.contains("abierta")) cerrar(); else { abrir(false); inp.focus(); } });
  inp.addEventListener("input", function(){ if (inp.value) abrir(true); else cerrar(); });
  inp.addEventListener("blur", function(){ setTimeout(cerrar, 150); });
  /* al entrar se marca lo que hay: lo que escribas lo sustituye */
  var recien = false;
  inp.addEventListener("focus", function(){ recien = true; });
  inp.addEventListener("mouseup", function(e){ if (recien) { e.preventDefault(); inp.select(); } recien = false; });
  /* la primera tecla al entrar borra lo que había (Safari no siempre deja marcado) */
  var limpio = false;
  inp.addEventListener("focus", function(){ limpio = true; });
  inp.addEventListener("keydown", function(e){
    if (!limpio || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key.length === 1 || e.key === "Backspace" || e.key === "Delete") { limpio = false; if (inp.value) { inp.value = ""; if (e.key.length !== 1) { e.preventDefault(); inp.dispatchEvent(new Event("input")); } } }
    else if (e.key !== "Shift" && e.key !== "CapsLock") limpio = false;
  });
  inp.addEventListener("keydown", function(e){ if (e.key === "Escape") cerrar(); });
  lista.addEventListener("mousedown", function(e){ e.preventDefault(); });
  lista.addEventListener("click", function(e){ var b = e.target.closest("button"); if (!b) return; cerrar(); alElegir(b.dataset.p); });
}
/* «ESPAÑA», «españa» o «Espana» se guardan como el que ya existe */
function paisBueno(t){
  t = String(t || "").trim(); if (!t) return t; var k = norm(t);
  var todos = paisesUsados().concat(EURO);
  for (var i = 0; i < todos.length; i++) if (norm(todos[i]) === k) return todos[i];
  return t.charAt(0).toUpperCase() + t.slice(1).toLowerCase();
}
/* Todos los álbumes para elegir: los que ya tienen monedas y los que
   se han creado nuevos (aunque aún estén vacíos), y al final «Nuevo». */
function todosAlbumes(){
  var a = {}; albumes().forEach(function(x){ a[x] = 1; });
  (libro.ajustes.albumesExtra || []).forEach(function(x){ if (x) a[x] = 1; });
  return Object.keys(a).sort(function(x,y){ return x.localeCompare(y,"es",{numeric:true}); });
}
function opcionesAlbum(sel){
  var l = todosAlbumes(); if (sel && l.indexOf(sel) < 0) l.push(sel);
  return (sel ? '' : '<option value="">— Elige álbum —</option>') +
    l.map(function(x){ return '<option value="' + esc(x) + '"' + (x === sel ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join("") +
    '<option value="__nuevo">➕ Nuevo álbum…</option>';
}
function albumNuevo(selEl, antes){
  var l = todosAlbumes(), n = l.length + 1;
  var nom = prompt("Nombre del álbum nuevo:", "Álbum " + n);
  nom = (nom || "").trim();
  if (!nom) { selEl.value = antes || ""; return; }
  libro.ajustes.albumesExtra = libro.ajustes.albumesExtra || [];
  if (libro.ajustes.albumesExtra.indexOf(nom) < 0) libro.ajustes.albumesExtra.push(nom);
  try { guardarTodo(); } catch(e){}
  selEl.innerHTML = opcionesAlbum(nom); selEl.value = nom;
}
function albumes(){ var a={}; libro.piezas.forEach(function(p){ if (p.album) a[p.album]=1; }); return Object.keys(a).sort(function(x,y){ return x.localeCompare(y,"es",{numeric:true}); }); }

var repeVista = libro.ajustes.repeVista === "todas" ? "todas" : "pais";
/* Las repetidas, juntas por moneda (en las del mundo, aunque sean de
   distinto año): cada grupo con cuántas hay. */
function gruposRepe(ls){
  var g = [];
  ls.forEach(function(p){
    var k = g.filter(function(x){ return iguales(x.p, p); })[0];
    if (k) { k.n += cuantas(p); k.l.push(p); } else g.push({p:p, n:cuantas(p), l:[p]});
  });
  return g;
}
function cuantasRepe(p){
  return libro.piezas.filter(function(x){ return x.repe && x.tengo !== false && (x.id === p.id || iguales(p, x)); }).reduce(function(a, x){ return a + cuantas(x); }, 0);
}
function huecoRepe(gr, conPais){
  var p = gr.p, anios = gr.l.map(function(x){ return x.anio; }).filter(Boolean).filter(function(a, i, arr){ return arr.indexOf(a) === i; }).sort();
  return '<button class="hueco" type="button" data-id="' + esc(p.id) + '" title="' + esc(p.notas || "") + '">' +
    '<span class="disco ' + metal(p) + (p.conmemorativa ? " conm" : "") + '">' + esc(valorTxt(p)) +
    '<span class="x" style="font-size:12px">×' + gr.n + '</span></span>' +
    '<small>' + (conPais ? esc(p.pais || "") + ' · ' : '') + esc(valorTxt(p)) + '</small>' +
    (anios.length ? '<small class="sitio">' + esc(anios.join(", ")) + '</small>' : '') + '</button>';
}
function repePorPais(ls){
  var por = {}; ls.forEach(function(p){ (por[p.pais || "Sin país"] = por[p.pais || "Sin país"] || []).push(p); });
  return Object.keys(por).sort(function(a, c){ return a.localeCompare(c, "es"); }).map(function(pa){
    var gs = gruposRepe(por[pa]).sort(function(x, y){ return (+x.p.valor || 0) - (+y.p.valor || 0); });
    var n = gs.reduce(function(a, x){ return a + x.n; }, 0);
    return '<div class="pais"><h3>' + esc(pa) + '<span>' + n + ' repetida' + (n === 1 ? '' : 's') + '</span></h3><div class="huecos" style="padding:6px 0 10px">' +
      gs.map(function(x){ return huecoRepe(x, false); }).join("") + '</div></div>';
  }).join("");
}
function chipsRepe(){
  return '<div class="chips" id="repeVista" style="margin:0 0 16px">' +
    '<button type="button" class="btn sm" data-r="pais" aria-pressed="' + (repeVista !== "todas") + '">🌍 Por país</button>' +
    '<button type="button" class="btn sm" data-r="todas" aria-pressed="' + (repeVista === "todas") + '">Todas</button></div>';
}
function pintar(){
  var piezas = libro.piezas.filter(function(p){ return p.tengo !== false; });
  var tot = piezas.filter(function(p){ return !esBillete(p); }).reduce(function(a, p){ return a + cuantas(p); }, 0);
  var totB = piezas.filter(esBillete).reduce(function(a, p){ return a + cuantas(p); }, 0);
  var paises = {}; piezas.forEach(function(p){ paises[p.pais || "Sin país"] = 1; });
  $("#cifras").innerHTML = '<div><b>' + tot + '</b><span>monedas</span></div>' + (totB ? '<div><b>' + totB + '</b><span>' + (totB === 1 ? 'billete' : 'billetes') + '</span></div>' : '') + '<div><b>' + Object.keys(paises).length + '</b><span>países</span></div>' +
    '<div><b>' + piezas.filter(function(p){ return p.ambito === "euro"; }).reduce(function(a, p){ return a + cuantas(p); }, 0) + '</b><span>de euro</span></div>' +
    '<div><b>' + piezas.filter(function(p){ return p.caja; }).reduce(function(a, p){ return a + cuantas(p); }, 0) + '</b><span>en la caja</span></div>' +
    (function(){ var r = piezas.filter(function(p){ return p.repe; }), m = 0, bb = 0;
      r.forEach(function(p){ if (esBillete(p)) bb += cuantas(p); else m += cuantas(p); });
      return (m ? '<div><b>' + m + '</b><span>' + (m === 1 ? 'moneda repetida' : 'monedas repetidas') + '</span></div>' : '') +
             (bb ? '<div><b>' + bb + '</b><span>' + (bb === 1 ? 'billete repetido' : 'billetes repetidos') + '</span></div>' : ''); })();
  document.querySelectorAll("#tabs button").forEach(function(b){ b.setAttribute("aria-pressed", String(b.dataset.a === ambito)); });
  var nq = norm(q);
  var l = piezas.filter(function(p){
    if (ambito === "caja" && !p.caja) return false;
    if (ambito === "repe" && !p.repe) return false;
    if (ambito === "billetes") return esBillete(p) && (!nq || norm([p.pais, p.anio, p.notas, p.serie, unidad(p), valorTxt(p), p.album, p.hoja ? "hoja " + p.hoja : ""].join(" ")).indexOf(nq) >= 0);
    return (ambito === "todas" || ambito === "album" || ambito === "caja" || ambito === "repe" || p.ambito === ambito || (ambito === "mundo" && p.ambito !== "euro")) &&
      (!nq || norm([p.pais, p.anio, p.notas, p.serie, esBillete(p) ? "billete" : "", unidad(p), valorTxt(p), p.album, p.hoja ? "hoja " + p.hoja : ""].join(" ")).indexOf(nq) >= 0);
  });
  var b = $("#bandeja");
  if (ambito === "conm") { b.innerHTML = conmHTML(nq); return; }
  if (ambito === "cole") { b.innerHTML = '<p style="margin:0 0 16px;color:#cfe0d7">Euros de colección de España y Andorra, por años. Las que tienes en plata; las que faltan, en hueco. Toca una que falte para añadirla.</p>' + coleHTML(nq); return; }
  /* Las que faltan: todas juntas por país, con el hueco donde van */
  if (ambito === "faltan") { b.innerHTML = faltanHTML(nq); return; }
  if (!l.length && ambito === "repe" && !nq) { b.innerHTML = '<div class="vacio">No hay repetidas. Al poner una moneda, si sale el aviso de repetida, pulsa «Guardar en repetidas».</div>'; return; }
  if (!l.length) { b.innerHTML = '<div class="vacio">' + (ambito === "caja" && !nq ? "La caja está vacía: todo colocado." : ambito === "repe" && !nq ? "No hay repetidas. Al poner una moneda, si sale el aviso de repetida, pulsa «Guardar en repetidas»." : ambito === "billetes" && !nq ? "Todavía no hay billetes. Pulsa «Añadir un billete»." : piezas.length ? "Nada aquí con esa búsqueda." : "Todavía no hay monedas. Pulsa «Añadir una moneda».") + '</div>'; return; }
  if (ambito === "album") {
    /* Las que faltan ocupan su hueco en el álbum, marcadas como «Falta» */
    var faltan = libro.piezas.filter(function(p){ return p.tengo === false && p.album && (!nq || norm([p.pais, p.anio, p.notas, valorTxt(p), p.album, p.hoja ? "hoja " + p.hoja : "", "falta"].join(" ")).indexOf(nq) >= 0); });
    b.innerHTML = porAlbum(l.concat(faltan)); return;
  }
  /* Repetidas: primero las monedas y luego los billetes, cada uno con su título */
  if (ambito === "repe") {
    var mon = l.filter(function(p){ return !esBillete(p); }), bil = l.filter(esBillete);
    var chips = chipsRepe();
    var tit = function(t){ return '<h2 style="font:650 22px Fraunces,serif;color:var(--brass2);margin:4px 0 12px">' + t + '</h2>'; };
    /* «Todas»: todas juntas, sin separar por país (el país debajo de cada una) */
    if (repeVista === "todas") {
      var orden = function(x, y){ return String(x.pais || "").localeCompare(String(y.pais || ""), "es") || (+x.valor || 0) - (+y.valor || 0) || String(x.anio || "").localeCompare(String(y.anio || "")); };
      var plano = function(ls){ return '<div class="huecos">' + gruposRepe(ls.sort(orden)).map(function(x){ return huecoRepe(x, true); }).join("") + '</div>'; };
      b.innerHTML = chips + (mon.length ? tit("🪙 Monedas repetidas (" + mon.reduce(function(a, p){ return a + cuantas(p); }, 0) + ")") + plano(mon) : "") +
        (bil.length ? '<div style="margin-top:' + (mon.length ? 26 : 0) + 'px">' + tit("💵 Billetes repetidos (" + bil.reduce(function(a, p){ return a + cuantas(p); }, 0) + ")") + plano(bil) + '</div>' : "");
      return;
    }
    b.innerHTML = chips + (mon.length ? tit("🪙 Monedas repetidas (" + mon.reduce(function(a, p){ return a + cuantas(p); }, 0) + ")") + repePorPais(mon) : "") +
                  (bil.length ? '<div style="margin-top:' + (mon.length ? 26 : 0) + 'px">' + tit("💵 Billetes repetidos (" + bil.reduce(function(a, p){ return a + cuantas(p); }, 0) + ")") + repePorPais(bil) + '</div>' : "");
    return;
  }
  b.innerHTML = porPaisHTML(l);
}
function porPaisHTML(l){
  var porPais = {};
  l.forEach(function(p){ (porPais[p.pais || "Sin país"] = porPais[p.pais || "Sin país"] || []).push(p); });
  return Object.keys(porPais).sort(function(a, c){ return a.localeCompare(c, "es"); }).map(function(pa){
    var ps = porPais[pa], porAnio = {};
    ps.forEach(function(p){ var k = p.anio || "¿?"; (porAnio[k] = porAnio[k] || []).push(p); });
    var tienePs = ps.filter(function(p){ return p.tengo !== false; });
    return '<div class="pais"><h3>' + esc(pa) + '<span>' + (tienePs.length ? cuentaTxt(tienePs) : 'faltan ' + ps.length) + '</span></h3>' +
      Object.keys(porAnio).sort(function(x, y){ return (+y || -1) - (+x || -1); }).map(function(an){
        return '<div class="anio"><b>' + esc(an) + '</b><div class="huecos">' +
          porAnio[an].sort(function(x, y){ return esBillete(x) - esBillete(y) || (+x.valor || 0) - (+y.valor || 0) || !!x.conmemorativa - !!y.conmemorativa || String(x.ceca || "").localeCompare(String(y.ceca || "")); }).map(function(p){
            if (p.tengo === false) return '<button class="hueco" type="button" data-id="' + esc(p.id) + '" title="Falta: ' + esc(p.notas || "") + '">' +
              '<span class="disco falta">' + esc(valorTxt(p)) + '</span>' +
              '<small>' + esc(p.notas || "Falta") + '</small>' + (dondeCorto(p) ? '<small class="sitio">📍 ' + esc(dondeCorto(p)) + '</small>' : "") + '</button>';
            return '<button class="hueco" type="button" data-id="' + esc(p.id) + '" title="' + esc(p.notas || "") + '">' +
              '<span class="disco ' + metal(p) + (p.conmemorativa ? " conm" : "") + '">' + esc(valorTxt(p)) + fotoImg(p) +
              (p.ceca ? '<span class="x ceca">' + esc(p.ceca) + '</span>' : "") +
              (cuantas(p) > 1 ? '<span class="x">×' + cuantas(p) + '</span>' : "") + '</span>' +
              '<small>' + esc(valorTxt(p)) + (p.ceca ? " · " + esc(p.ceca) : "") + (p.serie ? " · " + esc(p.serie) : "") + (p.notas ? " · " + esc(p.notas) : "") + '</small>' +
              (dondeCorto(p) ? '<small class="sitio">📍 ' + esc(dondeCorto(p)) + '</small>' : "") + '</button>';
          }).join("") + '</div></div>';
      }).join("") + '</div>';
  }).join("");
}

/* ── Conmemorativas de 2 €: todas las de cada país, las que tienes y las que faltan ──
   El catálogo está en monedas-catalogo.js; se carga la primera vez. */
var STOP = {"anos":1,"del":1,"las":1,"los":1,"por":1,"con":1,"una":1,"para":1,"aniversario":1,"muerte":1,"nacimiento":1,"centenario":1};
function palabras(t){ return norm(t).replace(/[^a-z0-9ñ ]/g, " ").split(/\s+/).filter(function(w){ return w.length >= 4 && !STOP[w]; }); }
function cargarCatalogo(){
  if (window.CATALOGO_2E || cargarCatalogo.va) return; cargarCatalogo.va = 1;
  var sc = document.createElement("script"), v = (document.querySelector('script[src*="sync.js"]') || {}).src || "";
  v = (v.match(/v=(\d+)/) || [])[1] || Date.now();
  sc.src = "monedas-catalogo.js?v=" + v;
  sc.onload = function(){ pintar(); };
  sc.onerror = function(){ var s2 = document.createElement("script"); s2.src = (window.WEB_APPS || "") + "monedas-catalogo.js?v=" + v; s2.onload = function(){ pintar(); }; document.body.appendChild(s2); };
  document.body.appendChild(sc);
}
/* Para cada país: qué moneda del catálogo tienes (por año y por el tema) */
function conmDe(pais){
  var cat = window.CATALOGO_2E.filter(function(c){ return norm(c.pais) === norm(pais); }).map(function(c, i){ return {c: c, i: i, p: null}; });
  var mias = libro.piezas.filter(function(p){ return p.tengo !== false && p.ambito === "euro" && !esBillete(p) && +p.valor === 2 && p.conmemorativa && norm(p.pais) === norm(pais); });
  var usadas = {};
  /* primero por el tema, luego las que no tienen tema van a la primera libre de su año */
  mias.forEach(function(p){
    var pw = palabras(p.notas), mejor = null, pm = 0;
    cat.forEach(function(e){ if (e.p || String(e.c.anio) !== String(p.anio) || !pw.length) return;
      var ew = palabras(e.c.tema), n = pw.filter(function(w){ return ew.some(function(x){ return x === w || (w.length > 5 && x.indexOf(w.slice(0, 5)) === 0); }); }).length;
      if (n > pm) { pm = n; mejor = e; } });
    if (mejor) { mejor.p = p; usadas[p.id] = 1; }
  });
  mias.forEach(function(p){
    if (usadas[p.id]) return;
    var e = cat.filter(function(e){ return !e.p && String(e.c.anio) === String(p.anio); })[0];
    if (e) { e.p = p; usadas[p.id] = 1; }
  });
  return {cat: cat, sobran: mias.filter(function(p){ return !usadas[p.id]; })};
}
/* ── Faltan: cada país del euro con todos sus años, desde que tiene euros
   hasta hoy, y en cada año lo que falta: las que has marcado como «Falta»
   (con su hueco en el álbum) y las conmemorativas de 2 € del catálogo que
   no tienes. ── */
function faltanHTML(nq){
  if (!window.CATALOGO_2E) { cargarCatalogo(); return '<div class="vacio">Cargando el catálogo…</div>'; }
  var hoy = new Date().getFullYear(), total = 0;
  var marcadas = libro.piezas.filter(function(p){ return p.tengo === false; });
  var pasa = function(t){ return !nq || norm(t).indexOf(nq) >= 0; };
  function botonMarcada(p){
    return '<button class="hueco" type="button" data-id="' + esc(p.id) + '" title="Falta: ' + esc(p.notas || "") + '">' +
      '<span class="disco falta">' + esc(valorTxt(p)) + '</span>' +
      '<small>' + esc(p.notas || "Falta") + '</small>' + (dondeCorto(p) ? '<small class="sitio">📍 ' + esc(dondeCorto(p)) + '</small>' : "") + '</button>';
  }
  function botonCatalogo(pa, c){
    return '<button class="hueco" type="button" data-falta="' + esc(pa) + '|' + esc(c.anio) + '|' + esc(c.tema) + '" title="Falta: ' + esc(c.tema) + '">' +
      '<span class="disco falta">2 €</span><small>' + esc(c.tema) + '</small>' + (c.comun ? '<small class="sitio">común</small>' : '') + '</button>';
  }
  var paisesEuro = EURO.slice().sort(function(a, c){ return a.localeCompare(c, "es"); });
  var html = paisesEuro.map(function(pa){
    var desde = euroDesde(pa); if (!desde) return "";
    var r = conmDe(pa), rc = coleDe(pa), n = 0;
    var mias = marcadas.filter(function(p){ return norm(p.pais) === norm(pa); });
    var filas = [];
    for (var y = hoy; y >= desde; y--) {
      var an = String(y);
      var mar = mias.filter(function(p){ return String(p.anio) === an; });
      /* Una conmemorativa que ya marcaste como «Falta» no se repite */
      var libres = mar.slice();
      var cat = r.cat.filter(function(e){ return !e.p && String(e.c.anio) === an; }).filter(function(e){
        var ew = palabras(e.c.tema);
        var k = -1;
        libres.forEach(function(p, i){ if (k < 0 && +p.valor === 2 && palabras(p.notas).some(function(w){ return ew.some(function(x){ return x === w || (w.length > 5 && x.indexOf(w.slice(0, 5)) === 0); }); })) k = i; });
        if (k >= 0) { libres.splice(k, 1); return false; }
        return true;
      });
      /* Y las de colección (la serie de plata de España) que no tienes */
      var coleF = rc.cat.filter(function(e){ return !e.p && e.anio === an; }).filter(function(e){
        var ew = palabras(e.tema), k = -1;
        libres.forEach(function(p, i){ if (k < 0 && +p.valor === e.valor) k = i; });
        if (k >= 0) { libres.splice(k, 1); return false; }
        return true;
      }).filter(function(e){ return pasa([pa, an, e.tema, e.valor + " €"].join(" ")); });
      mar = mar.filter(function(p){ return pasa([pa, an, p.notas, valorTxt(p), p.album, p.hoja ? "hoja " + p.hoja : ""].join(" ")); });
      cat = cat.filter(function(e){ return pasa([pa, an, e.c.tema, "2 €"].join(" ")); });
      var cuantasY = mar.length + cat.length + coleF.length;
      n += cuantasY;
      if (nq && !cuantasY) continue;
      filas.push('<div class="anio"><b>' + an + '</b><div class="huecos">' +
        (cuantasY
          ? mar.sort(function(x, z){ return (+x.valor || 0) - (+z.valor || 0); }).map(botonMarcada).join("") + cat.map(function(e){ return botonCatalogo(pa, e.c); }).join("") + coleF.map(function(e){ return botonColeFalta(pa, e); }).join("")
          : '<span style="color:#9fb8ac;font-size:14px;align-self:center">Nada que falte</span>') +
        '</div></div>');
    }
    /* Las marcadas sin año, o de un año antes del euro */
    var raras = mias.filter(function(p){ return !(+p.anio >= desde && +p.anio <= hoy) && pasa([pa, p.anio, p.notas, valorTxt(p)].join(" ")); });
    if (raras.length) { n += raras.length; filas.push('<div class="anio"><b>' + esc("¿?") + '</b><div class="huecos">' + raras.map(botonMarcada).join("") + '</div></div>'); }
    if (nq && !n) return "";
    total += n;
    return '<div class="pais"><h3>' + esc(pa) + '<span>' + (n ? 'faltan ' + n : 'no falta ninguna') + ' · desde ' + desde + '</span></h3>' + filas.join("") + '</div>';
  }).join("");
  /* Las del mundo que hayas marcado como «Falta» */
  var mundo = marcadas.filter(function(p){ return !euroDesde(p.pais) && pasa([p.pais, p.anio, p.notas, valorTxt(p), p.album, p.hoja ? "hoja " + p.hoja : ""].join(" ")); });
  total += mundo.length;
  if (mundo.length) html += porPaisHTML(mundo);
  if (!html) return '<div class="vacio">' + (nq ? "Nada aquí con esa búsqueda." : "No te falta ninguna.") + '</div>';
  return '<p style="margin:0 0 16px;color:#cfe0d7">Te faltan <b>' + total + '</b>. Cada país con todos sus años desde que tiene euros. Toca una para añadirla cuando la consigas.</p>' + html;
}
/* ── Euros de colección: la serie de plata de España que se compra a su
   valor (12 € de 2002 a 2010, 20 € en 2010 y 2011, 30 € de 2012 a 2021,
   40 € de 2022 a 2025 y 60 € desde 2026). De Andorra todavía no hay
   catálogo: salen sus años con las que tienes. ── */
var COLE_DESDE = {"España": 2002, "Andorra": 2014};
var COLE_CAT = [
  ["España",2002,12,"Presidencia española de la UE"],
  ["España",2003,12,"XXV aniversario de la Constitución"],
  ["España",2004,12,"V centenario de Isabel I de Castilla"],
  ["España",2004,12,"Boda de Felipe y Letizia"],
  ["España",2005,12,"IV centenario de El Quijote"],
  ["España",2006,12,"V centenario de Cristóbal Colón"],
  ["España",2007,12,"50 años del Tratado de Roma"],
  ["España",2008,12,"Año Internacional del Planeta Tierra"],
  ["España",2009,12,"X aniversario de la Unión Económica y Monetaria"],
  ["España",2010,12,"Presidencia española de la UE"],
  ["España",2010,20,"Campeones del Mundial de Sudáfrica"],
  ["España",2011,20,"Centenario del Día de la Mujer (Clara Campoamor)"],
  ["España",2012,30,"X aniversario del euro"],
  ["España",2013,30,"75 años del Rey Juan Carlos"],
  ["España",2014,30,"IV centenario de El Greco"],
  ["España",2014,30,"Proclamación de Felipe VI"],
  ["España",2015,30,"IV centenario de El Quijote (2ª parte)"],
  ["España",2016,30,"IV centenario de la muerte de Cervantes"],
  ["España",2017,30,"25 años del Tratado de la Unión Europea"],
  ["España",2018,30,"50 años de Felipe VI"],
  ["España",2018,30,"1300 años del Reino de Asturias"],
  ["España",2019,30,"Bicentenario del Museo del Prado"],
  ["España",2020,30,"Héroes anónimos (COVID-19)"],
  ["España",2021,30,"Año Santo Xacobeo"],
  ["España",2022,40,"V centenario de la Vuelta al Mundo"],
  ["España",2023,40,"Mayoría de edad de la Princesa Leonor"],
  ["España",2024,40,"X aniversario de la proclamación de Felipe VI"],
  ["España",2025,40,"Crucero de instrucción Juan Sebastián de Elcano"],
  ["España",2026,60,"Academia General del Aire y del Espacio"]
];
/* La foto de la moneda, si le has puesto una */
function fotoImg(p){ return p && p.foto ? '<img src="' + esc(p.foto) + '" alt="">' : ''; }
function esCole(p){ return p.ambito === "euro" && !esBillete(p) && +p.valor > 2; }
/* Las del catálogo de un país, con la tuya puesta si la tienes: primero por
   el tema, y las que no lo dicen van a la primera libre de su año y valor. */
function coleDe(pais){
  var cat = COLE_CAT.filter(function(c){ return norm(c[0]) === norm(pais); }).map(function(c){ return {anio: String(c[1]), valor: c[2], tema: c[3], p: null}; });
  var mias = libro.piezas.filter(function(p){ return p.tengo !== false && esCole(p) && norm(p.pais) === norm(pais); });
  var usadas = {};
  mias.forEach(function(p){
    var pw = palabras(p.notas), mejor = null, pm = 0;
    cat.forEach(function(e){ if (e.p || e.anio !== String(p.anio) || e.valor !== +p.valor || !pw.length) return;
      var ew = palabras(e.tema), n = pw.filter(function(w){ return ew.some(function(x){ return x === w || (w.length > 5 && x.indexOf(w.slice(0, 5)) === 0); }); }).length;
      if (n > pm) { pm = n; mejor = e; } });
    if (mejor) { mejor.p = p; usadas[p.id] = 1; }
  });
  mias.forEach(function(p){
    if (usadas[p.id]) return;
    var e = cat.filter(function(e){ return !e.p && e.anio === String(p.anio) && e.valor === +p.valor; })[0];
    if (e) { e.p = p; usadas[p.id] = 1; }
  });
  return {cat: cat, otras: mias.filter(function(p){ return !usadas[p.id]; })};
}
function botonColeFalta(pa, e){
  return '<button class="hueco" type="button" data-cole-falta="' + esc(pa) + '|' + esc(e.anio) + '|' + e.valor + '|' + esc(e.tema) + '" title="Falta: ' + esc(e.tema) + '">' +
    '<span class="disco falta">' + e.valor + ' €</span><small>' + esc(e.tema) + '</small></button>';
}
function botonColeTengo(p, tema){
  return '<button class="hueco" type="button" data-id="' + esc(p.id) + '" title="' + esc(tema || p.notas || "") + '">' +
    '<span class="disco ' + metal(p) + '">' + esc(valorTxt(p)) + fotoImg(p) + (cuantas(p) > 1 ? '<span class="x">×' + cuantas(p) + '</span>' : '') + '</span>' +
    '<small>' + esc(tema || p.notas || valorTxt(p)) + '</small>' + (dondeCorto(p) ? '<small class="sitio">📍 ' + esc(dondeCorto(p)) + '</small>' : '') + '</button>';
}
function coleHTML(nq){
  var hoy = new Date().getFullYear();
  var pasa = function(t){ return !nq || norm(t).indexOf(nq) >= 0; };
  return Object.keys(COLE_DESDE).map(function(pa){
    var r = coleDe(pa), desde = COLE_DESDE[pa];
    var tengo = r.cat.filter(function(e){ return e.p; }).length;
    var filas = [];
    for (var y = hoy; y >= desde; y--) {
      var an = String(y);
      var cat = r.cat.filter(function(e){ return e.anio === an && pasa([pa, an, e.tema, e.valor + " €", e.p ? "tengo" : "falta"].join(" ")); });
      var otras = r.otras.filter(function(p){ return String(p.anio) === an && pasa([pa, an, p.notas, valorTxt(p), "tengo"].join(" ")); });
      if (nq && !cat.length && !otras.length) continue;
      var falta = cat.filter(function(e){ return !e.p; }).length;
      filas.push('<div class="anio"><b>' + an + '</b><div class="huecos">' +
        cat.map(function(e){ return e.p ? botonColeTengo(e.p, e.tema) : botonColeFalta(pa, e); }).join("") +
        otras.map(function(p){ return botonColeTengo(p); }).join("") +
        (!cat.length && !otras.length ? '<span style="color:#9fb8ac;font-size:14px;align-self:center">' + (r.cat.length ? 'Ninguna este año' : 'No tienes ninguna de este año') + '</span>' : '') +
        '</div></div>');
    }
    var cab = r.cat.length
      ? 'tienes ' + tengo + ' de ' + r.cat.length + ' · faltan ' + (r.cat.length - tengo) + (r.otras.length ? ' · y ' + r.otras.length + ' más' : '')
      : (r.otras.length ? 'tienes ' + r.otras.length : 'ninguna todavía');
    return '<div class="pais"><h3>' + esc(pa) + '<span>' + cab + '</span></h3>' +
      (pa === "Andorra" && !r.cat.length ? '<p style="margin:0 0 12px;color:#cfe0d7;font-size:14px">De Andorra aún no está la lista de las que existen: salen las que vas poniendo, por años. Para añadir una, «Añadir una moneda», Euro, Andorra y el valor de colección.</p>' : '') +
      filas.join("") + '</div>';
  }).join("") || '<div class="vacio">Nada aquí con esa búsqueda.</div>';
}
var conmPais = libro.ajustes.conmPais || "España";
function conmHTML(nq){
  if (!window.CATALOGO_2E) { cargarCatalogo(); return '<div class="vacio">Cargando el catálogo…</div>'; }
  var paises = EURO.filter(function(pa){ return window.CATALOGO_2E.some(function(c){ return c.pais === pa; }); });
  var res = {}; paises.forEach(function(pa){ res[pa] = conmDe(pa); });
  var tot = 0, ten = 0; paises.forEach(function(pa){ tot += res[pa].cat.length; ten += res[pa].cat.filter(function(e){ return e.p; }).length; });
  if (paises.indexOf(conmPais) < 0 && conmPais !== "__todos") conmPais = "España";
  var chips = '<p style="margin:0 0 12px;color:#cfe0d7">Tienes <b>' + ten + '</b> de <b>' + tot + '</b> conmemorativas de 2 €. Toca una que falte para añadirla.</p>' +
    '<div class="chips" id="conmPaises" style="margin:0 0 18px">' + paises.map(function(pa){
      var n = res[pa].cat.length, t = res[pa].cat.filter(function(e){ return e.p; }).length;
      return '<button type="button" class="btn sm" data-cp="' + esc(pa) + '" aria-pressed="' + (!nq && pa === conmPais) + '">' + esc(pa) + ' <span style="opacity:.7;font-weight:500">' + t + '/' + n + '</span></button>';
    }).join("") + '<button type="button" class="btn sm" data-cp="__todos" aria-pressed="' + (!nq && conmPais === "__todos") + '">Todos</button></div>';
  var ver = nq || conmPais === "__todos" ? paises : [conmPais];
  return chips + ver.map(function(pa){
    var r = res[pa], l = r.cat.filter(function(e){ return !nq || norm([pa, e.c.anio, e.c.tema, e.p ? "tengo" : "falta"].join(" ")).indexOf(nq) >= 0; });
    if (!l.length) return "";
    var t = r.cat.filter(function(e){ return e.p; }).length;
    return '<div class="pais"><h3>' + esc(pa) + '<span>tienes ' + t + ' de ' + r.cat.length + ' · faltan ' + (r.cat.length - t) + '</span></h3>' +
      '<div class="huecos" style="padding:4px 0 8px">' + l.slice().sort(function(x, y){ return String(x.c.anio).localeCompare(String(y.c.anio)) || x.i - y.i; }).map(function(e){
          if (e.p) return '<button class="hueco" type="button" data-id="' + esc(e.p.id) + '" title="' + esc(e.c.tema) + '">' +
            '<span class="disco e2 conm">2 €' + fotoImg(e.p) + (cuantas(e.p) > 1 ? '<span class="x">×' + cuantas(e.p) + '</span>' : '') + '</span>' +
            '<small>' + esc(e.c.anio) + ' · ' + esc(e.c.tema) + '</small>' + (dondeCorto(e.p) ? '<small class="sitio">📍 ' + esc(dondeCorto(e.p)) + '</small>' : '') + '</button>';
          return '<button class="hueco" type="button" data-falta="' + esc(pa) + '|' + esc(e.c.anio) + '|' + esc(e.c.tema) + '" title="Falta: ' + esc(e.c.tema) + '">' +
            '<span class="disco falta">Falta</span><small>' + esc(e.c.anio) + ' · ' + esc(e.c.tema) + '</small>' + (e.c.comun ? '<small class="sitio">común</small>' : '') + '</button>';
        }).join("") + '</div>' + (r.sobran.length ? '<p style="color:#cfe0d7;font-size:14px">Además tienes ' + r.sobran.length + ' más de ' + esc(pa) + ' que no sé cuál son o serán repetidas: ' + r.sobran.map(function(p){ return esc((p.anio || "¿?") + " (" + (dondeCorto(p) || "sin sitio") + ")"); }).join(", ") + '. Tócalas en su sitio y ponles el tema.</p>' : '') + '</div>';
  }).join("") || '<div class="vacio">Nada aquí con esa búsqueda.</div>';
}

/* Por álbum: cada álbum, sus hojas y en cada hoja las monedas por posición */
function porAlbum(l){
  var por = {};
  var CAJA = "📦 En la caja", REPE = "🔁 Repetidas";
  l.forEach(function(p){ var a = p.repe ? REPE : p.caja ? CAJA : (p.album || "Sin álbum"); (por[a] = por[a] || []).push(p); });
  var keys = Object.keys(por).sort(function(x, y){ if (x === CAJA) return -1; if (y === CAJA) return 1; if (x === REPE) return 1; if (y === REPE) return -1; if (x === "Sin álbum") return 1; if (y === "Sin álbum") return -1; return x.localeCompare(y, "es", {numeric:true}); });
  /* Un álbum cada vez: se pasa de uno a otro con los botones de arriba.
     Buscando se ven todos, para encontrar la moneda esté donde esté. */
  var sel = libro.ajustes.albumVista;
  if (sel !== "__todos" && keys.indexOf(sel) < 0) sel = keys.filter(function(k){ return k !== CAJA && k !== REPE && k !== "Sin álbum"; })[0] || keys[0];
  var buscando = !!norm(q), ver = buscando || sel === "__todos" ? keys : [sel];
  var chips = '<div class="chips" id="albumVista" style="margin:0 0 18px">' + keys.map(function(k){
      var n = por[k].filter(function(p){ return p.tengo !== false; }).reduce(function(a, p){ return a + cuantas(p); }, 0);
      return '<button type="button" class="btn sm" data-al="' + esc(k) + '" aria-pressed="' + (!buscando && k === sel) + '">' + esc(k) + ' <span style="opacity:.7;font-weight:500">' + n + '</span></button>';
    }).join("") + '<button type="button" class="btn sm" data-al="__todos" aria-pressed="' + (!buscando && sel === "__todos") + '">Todos</button>' +
    '<button type="button" class="btn sm" data-albumes="1" title="Cambiar el nombre, quitar o crear álbumes">⚙️ Álbumes</button></div>';
  return chips + ver.map(function(a){
    var hs = {}; por[a].forEach(function(p){ var h = p.hoja || "¿?"; (hs[h] = hs[h] || []).push(p); });
    var tiene = por[a].filter(function(p){ return p.tengo !== false; }), nf = por[a].length - tiene.length;
    return '<div class="pais"><h3>' + esc(a) + '<span>' + cuentaTxt(tiene) + (nf ? ' · faltan ' + nf : '') + '</span></h3>' +
      Object.keys(hs).sort(function(x, y){ return (+x || 9999) - (+y || 9999); }).map(function(h){
        return '<div class="anio"><b>' + (a === CAJA || a === REPE ? "" : h === "¿?" ? "Sin hoja" : "Hoja " + esc(h)) + '</b><div class="huecos">' +
          hs[h].sort(function(x, y){ return (+x.pos || 9999) - (+y.pos || 9999); }).map(function(p){
            if (p.tengo === false) return '<button class="hueco" type="button" data-id="' + esc(p.id) + '" title="Falta: ' + esc(p.notas || "") + '">' +
              '<span class="disco falta">Falta' + (p.pos ? '<span class="x pos">' + esc(p.pos) + '</span>' : "") + '</span>' +
              '<small>' + esc(p.pais || "") + ' ' + esc(p.anio || "") + '</small>' + (p.notas ? '<small class="sitio">' + esc(p.notas) + '</small>' : '') + '</button>';
            return '<button class="hueco" type="button" data-id="' + esc(p.id) + '" title="' + esc(p.notas || "") + '">' +
              '<span class="disco ' + metal(p) + (p.conmemorativa ? " conm" : "") + '">' + esc(valorTxt(p)) + fotoImg(p) +
              (p.ceca ? '<span class="x ceca">' + esc(p.ceca) + '</span>' : "") +
              (p.pos ? '<span class="x pos">' + esc(p.pos) + '</span>' : "") + '</span>' +
              '<small>' + esc(p.pais || "") + ' ' + esc(p.anio || "") + '</small></button>';
          }).join("") + '</div></div>';
      }).join("") + '</div>';
  }).join("");
}

/* ── ventana ── */
function ventana(html, botones){
  $("#dlgC").innerHTML = html; $("#dlgP").innerHTML = "";
  botones.forEach(function(bt){
    var x = document.createElement("button"); x.type = "button"; x.className = "btn " + (bt[1] || ""); x.textContent = bt[0];
    x.addEventListener("click", function(){ if (bt[2]) bt[2](); }); $("#dlgP").appendChild(x);
  });
  if (!$("#dlg").open) $("#dlg").showModal();
}
function cerrar(){ $("#dlg").close(); }

/* ── Álbumes: cambiar el nombre, eliminar o crear ─────────────────── */
function cuantasEnAlbum(a){ return libro.piezas.filter(function(p){ return p.album === a && !p.caja && !p.repe; }).length; }
function ventanaAlbumes(){
  var l = todosAlbumes();
  ventana('<h2 style="font-size:24px">Álbumes</h2>' +
    '<p class="nota" style="margin:6px 0 12px">Cambia el nombre o elimina los que no quieras. Si un álbum tiene monedas, al eliminarlo eliges a qué álbum pasan.</p>' +
    (l.length ? l.map(function(a, i){
      var n = cuantasEnAlbum(a);
      return '<div style="display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--lin,#ddd)">' +
        '<b style="flex:1">' + esc(a) + ' <span style="font-weight:400;opacity:.7">· ' + n + ' moneda' + (n === 1 ? '' : 's') + '</span></b>' +
        '<button type="button" class="btn sm" data-ren="' + i + '">✏️ Nombre</button>' +
        '<button type="button" class="btn sm" data-del="' + i + '" style="color:#b3261e">🗑 Eliminar</button></div>';
    }).join("") : '<p class="nota">Todavía no hay álbumes.</p>') +
    '<button type="button" class="btn sm" id="alb_nuevo" style="margin-top:12px">➕ Nuevo álbum</button>',
    [["Cerrar", "fuerte", function(){ cerrar(); pintar(); }]]);
  document.querySelectorAll("#dlgC [data-ren]").forEach(function(b){ b.addEventListener("click", function(){ albumRenombrar(l[+b.dataset.ren]); }); });
  document.querySelectorAll("#dlgC [data-del]").forEach(function(b){ b.addEventListener("click", function(){ albumEliminar(l[+b.dataset.del]); }); });
  $("#alb_nuevo").addEventListener("click", function(){
    var nom = (prompt("Nombre del álbum nuevo:", "") || "").trim(); if (!nom) return;
    libro.ajustes.albumesExtra = libro.ajustes.albumesExtra || [];
    if (libro.ajustes.albumesExtra.indexOf(nom) < 0) libro.ajustes.albumesExtra.push(nom);
    guardarTodo(); ventanaAlbumes();
  });
}
function albumRenombrar(a){
  var nom = (prompt("Nuevo nombre para «" + a + "»:", a) || "").trim();
  if (!nom || nom === a) return;
  libro.piezas.forEach(function(p){ if (p.album === a) p.album = nom; });
  var ex = (libro.ajustes.albumesExtra || []).filter(function(x){ return x !== a && x !== nom; }); ex.push(nom);
  libro.ajustes.albumesExtra = ex;
  if (libro.ajustes.albumVista === a) libro.ajustes.albumVista = nom;
  if (libro.ajustes.ultimoAlbum === a) libro.ajustes.ultimoAlbum = nom;
  guardarTodo(); aviso("«" + a + "» ahora se llama «" + nom + "»"); ventanaAlbumes();
}
function albumEliminar(a){
  var n = cuantasEnAlbum(a), otros = todosAlbumes().filter(function(x){ return x !== a; });
  function quitar(){
    libro.ajustes.albumesExtra = (libro.ajustes.albumesExtra || []).filter(function(x){ return x !== a; });
    if (libro.ajustes.albumVista === a) libro.ajustes.albumVista = "";
    if (libro.ajustes.ultimoAlbum === a) libro.ajustes.ultimoAlbum = "";
    guardarTodo(); ventanaAlbumes();
  }
  if (!n) { if (confirm("¿Eliminar el álbum «" + a + "»? Está vacío.")) { quitar(); aviso("Álbum «" + a + "» eliminado"); } return; }
  ventana('<h2 style="font-size:22px">Eliminar «' + esc(a) + '»</h2>' +
    '<p class="nota" style="margin:6px 0 12px">Tiene ' + n + ' moneda' + (n === 1 ? '' : 's') + '. ¿Dónde las pongo?</p>' +
    '<label style="font-size:13px;color:var(--mut);display:flex;flex-direction:column;gap:4px">Pasan a<select id="alb_dest">' +
      otros.map(function(x){ return '<option value="' + esc(x) + '">' + esc(x) + '</option>'; }).join("") +
      '<option value="__caja">📦 En la caja</option></select></label>' +
    '<p class="nota" style="margin-top:10px">Conservan su hoja y su posición; si en el otro álbum ya hay algo en ese sitio, cámbialo luego en la moneda.</p>',
    [["Cancelar", "", ventanaAlbumes], ["🗑 Eliminar y mover", "fuerte", function(){
      var d = $("#alb_dest").value;
      libro.piezas.forEach(function(p){
        if (p.album !== a || p.caja || p.repe) return;
        if (d === "__caja") { p.caja = true; p.album = ""; p.hoja = ""; p.pos = ""; }
        else p.album = d;
      });
      /* los huecos «Falta» de ese álbum se van con él */
      libro.piezas = libro.piezas.filter(function(p){ return !(p.tengo === false && p.album === a); });
      quitar(); aviso("Álbum «" + a + "» eliminado; sus monedas están en " + (d === "__caja" ? "la caja" : "«" + d + "»"));
    }]]);
}

/* Formulario: en euros, el valor se elige con un toque */
function formHTML(p){
  var paises = {}; EURO.concat(libro.piezas.map(function(x){ return x.pais; })).forEach(function(x){ if (x) paises[x] = 1; });
  return '<div id="f_repe" role="status" style="display:none;margin:10px 0 4px;padding:10px 12px;border-radius:10px;font-size:15px;line-height:1.4;background:light-dark(#fff3d6,#3a2c0c);border:1px solid #e0b54a"></div>' +
    '<div class="rej">' +
    '<label class="ancho">Es<div class="chips" id="f_tipo">' +
      '<button type="button" class="btn sm" data-t="moneda" aria-pressed="' + !esBillete(p) + '">🪙 Moneda</button>' +
      '<button type="button" class="btn sm" data-t="billete" aria-pressed="' + esBillete(p) + '">💵 Billete</button></div></label>' +
    '<label class="ancho">Es de<div class="chips" id="f_amb">' +
      '<button type="button" class="btn sm" data-v="euro" aria-pressed="' + (p.ambito !== "mundo") + '">Euro</button>' +
      '<button type="button" class="btn sm" data-v="mundo" aria-pressed="' + (p.ambito === "mundo") + '">Del mundo</button></div></label>' +
    '<label>País<span class="combo"><input id="f_pais" autocomplete="off" value="' + esc(p.pais || "") + '"><button type="button" class="comboFl" tabindex="-1" aria-label="Ver países">▾</button></span></label>' +
    '<label>Año<span class="combo"><input id="f_anio" inputmode="numeric" autocomplete="off" value="' + esc(p.anio || "") + '" placeholder="2002"><button type="button" class="comboFl" tabindex="-1" aria-label="Ver años">▾</button></span></label>' +
    '<div class="ancho dondeBox" id="f_cecaBox"><b>Ceca (la letra)</b> <span class="nota">puedes marcar varias a la vez</span>' +
      '<div class="chips" id="f_ceca" style="margin-top:6px">' + CECAS.map(function(c){
        return '<button type="button" class="btn sm" data-c="' + c + '" title="' + CECA_SITIO[c] + '" aria-pressed="' + (p.ceca === c) + '">' + c + '</button>'; }).join("") + '</div>' +
      '<div id="f_cecaFalta" class="nota" style="margin-top:6px"></div></div>' +
    '<label class="ancho" id="f_vBillete">Valor<div class="chips">' + VALORES_BILLETE.map(function(v){
      return '<button type="button" class="btn sm" data-bval="' + v + '" aria-pressed="' + (esBillete(p) && +p.valor === v) + '">' + v + ' €</button>'; }).join("") + '</div></label>' +
    '<label class="ancho" id="f_vEuro">Valor<div class="chips">' + VALORES_EURO.map(function(v){
      return '<button type="button" class="btn sm" data-val="' + v + '" aria-pressed="' + (+p.valor === v) + '">' + (v < 1 ? Math.round(v * 100) + " c" : v + " €") + '</button>'; }).join("") + '</div>' +
      '<div class="nota" style="margin:10px 0 6px">De colección</div><div class="chips">' + VALORES_COLE.map(function(v){
      return '<button type="button" class="btn sm" data-val="' + v + '" aria-pressed="' + (+p.valor === v) + '">' + v + ' €</button>'; }).join("") +
      '<input id="f_vOtro" inputmode="decimal" autocomplete="off" placeholder="Otro €" style="width:96px" value="' +
        (p.ambito !== "mundo" && p.valor !== "" && p.valor != null && VALORES_EURO.concat(VALORES_COLE).indexOf(+p.valor) < 0 ? esc(p.valor) : "") + '"></div></label>' +
    '<label id="f_vMundo1">Valor<input id="f_valor" inputmode="decimal" value="' + esc(p.valor == null ? "" : p.valor) + '" placeholder="25, 100…"></label>' +
    '<label id="f_vMundo2">Moneda<input id="f_unidad" value="' + esc(p.ambito === "mundo" ? unidad(p) : "") + '" placeholder="pesetas, dólares, francos…"></label>' +
    '<label id="f_serieL">Nº de serie<input id="f_serie" autocomplete="off" value="' + esc(p.serie || "") + '" placeholder="Opcional"></label>' +
    '<label>Cuántos tengo<input id="f_cant" type="number" min="1" value="' + esc(cuantas(p)) + '"></label>' +
    '<label class="chk" style="align-self:end"><input type="checkbox" id="f_conm"' + (p.conmemorativa ? " checked" : "") + '> Conmemorativa</label>' +
    '<label class="ancho">Tema o nota<input id="f_notas" value="' + esc(p.notas || "") + '" placeholder="Conmemorativa de…, ceca, estado…"></label>' +
    '<div class="ancho dondeBox"><b>📍 Dónde está</b>' +
      '<div class="chips" id="f_sitio" style="margin-top:6px">' +
        '<button type="button" class="btn sm" data-s="caja" aria-pressed="' + (!!p.caja && !p.repe) + '">📦 En la caja</button>' +
        '<button type="button" class="btn sm" data-s="album" aria-pressed="' + (!p.caja && !p.repe) + '">📖 En un álbum</button>' +
        '<button type="button" class="btn sm" data-s="repe" aria-pressed="' + !!p.repe + '">🔁 Repetidas</button></div>' +
      '<div class="rej3" id="f_sitioAlbum">' +
      '<label>Álbum<select id="f_album">' + opcionesAlbum(p.album || "") + '</select></label>' +
      '<label>Hoja<input id="f_hoja" inputmode="numeric" value="' + esc(p.hoja || "") + '" placeholder="3"></label>' +
      '<label>Posición<input id="f_pos" inputmode="numeric" value="' + esc(p.pos || "") + '" placeholder="12"></label>' +
    '</div></div>' +
  '</div>';
}
var fAmbito = "euro", fValor = null, fSitio = "album", fCecas = [], fTipo = "moneda";
function prepararForm(p){
  fAmbito = p.ambito === "mundo" ? "mundo" : "euro"; fValor = p.valor; fTipo = esBillete(p) ? "billete" : "moneda"; fSitio = p.repe ? "repe" : p.caja ? "caja" : "album"; fCecas = p.ceca ? [p.ceca] : [];
  function verSitio(){
    $("#f_sitioAlbum").style.display = fSitio === "album" ? "" : "none";
    document.querySelectorAll("#f_sitio button").forEach(function(b){ b.setAttribute("aria-pressed", String(b.dataset.s === fSitio)); });
  }
  document.querySelectorAll("#f_sitio button").forEach(function(b){ b.addEventListener("click", function(){ fSitio = b.dataset.s; verSitio(); if (fSitio === "album") $("#f_album").focus(); }); });
  prepararForm.aRepetidas = function(){ fSitio = "repe"; verSitio(); };
  var selA = $("#f_album"), antesA = selA ? selA.value : "";
  if (selA) selA.addEventListener("change", function(){ if (selA.value === "__nuevo") albumNuevo(selA, antesA); antesA = selA.value; });
  verSitio();
  function ver(){
    var bil = fTipo === "billete";
    $("#f_vEuro").style.display = fAmbito === "euro" && !bil ? "" : "none";
    $("#f_vBillete").style.display = fAmbito === "euro" && bil ? "" : "none";
    $("#f_serieL").style.display = bil ? "" : "none";
    $("#f_conm").parentNode.style.display = bil ? "none" : "";
    document.querySelectorAll("#f_tipo button").forEach(function(b){ b.setAttribute("aria-pressed", String(b.dataset.t === fTipo)); });
    var h = document.querySelector("#dlgC h2"); if (h && /^Añadir/.test(h.textContent)) h.textContent = bil ? "Añadir un billete" : "Añadir una moneda";
    $("#f_vMundo1").style.display = $("#f_vMundo2").style.display = fAmbito === "euro" ? "none" : "";
    document.querySelectorAll("#f_amb button").forEach(function(b){ b.setAttribute("aria-pressed", String(b.dataset.v === fAmbito)); });
  }
  document.querySelectorAll("#f_amb button").forEach(function(b){ b.addEventListener("click", function(){ fAmbito = b.dataset.v; ver(); }); });
  document.querySelectorAll("#f_tipo button").forEach(function(b){ b.addEventListener("click", function(){
    if (fTipo === b.dataset.t) return;
    fTipo = b.dataset.t; fValor = null;
    document.querySelectorAll("#f_vEuro button, #f_vBillete button").forEach(function(o){ o.setAttribute("aria-pressed", "false"); });
    ver(); verCeca(); }); });
  document.querySelectorAll("#f_vBillete button").forEach(function(b){ b.addEventListener("click", function(){
    fValor = +b.dataset.bval; document.querySelectorAll("#f_vBillete button").forEach(function(o){ o.setAttribute("aria-pressed", String(o === b)); }); }); });
  document.querySelectorAll("#f_vEuro button").forEach(function(b){ b.addEventListener("click", function(){
    fValor = +b.dataset.val; $("#f_vOtro").value = ""; document.querySelectorAll("#f_vEuro button").forEach(function(o){ o.setAttribute("aria-pressed", String(o === b)); }); }); });
  $("#f_vOtro").addEventListener("input", function(){
    var v = this.value.replace(",", ".").replace(/[^\d.]/g, ""); if (v === "") return;
    fValor = +v; document.querySelectorAll("#f_vEuro button").forEach(function(o){ o.setAttribute("aria-pressed", "false"); }); verCeca(); });
  /* un país del euro elegido → euro */
  function alPais(){
    var v = paisBueno($("#f_pais").value);
    if (EURO.some(function(x){ return norm(x) === norm(v); }) && fAmbito !== "euro") { fAmbito = "euro"; ver(); }
  }
  $("#f_pais").addEventListener("change", alPais);
  /* Ceca: solo Alemania; dice cuáles tienes ya de esa moneda y cuáles faltan */
  function verCeca(){
    var si = fTipo !== "billete" && conCeca($("#f_pais").value, fAmbito);
    $("#f_cecaBox").style.display = si ? "" : "none"; if (!si) return;
    document.querySelectorAll("#f_ceca button").forEach(function(b){ b.setAttribute("aria-pressed", String(fCecas.indexOf(b.dataset.c) >= 0)); });
    var an = $("#f_anio").value.trim(), conm = $("#f_conm").checked, nt = norm($("#f_notas").value);
    if (!an || fValor == null || fValor === "") { $("#f_cecaFalta").textContent = ""; return; }
    var tiene = {}; libro.piezas.forEach(function(x){ if (x.id !== p.id && x.tengo !== false && conCeca(x.pais, x.ambito) && String(x.anio) === an && +x.valor === +fValor &&
      !!x.conmemorativa === conm && (!conm || !nt || !x.notas || norm(x.notas) === nt) && x.ceca) tiene[x.ceca] = 1; });
    var t = CECAS.filter(function(c){ return tiene[c]; }), f = CECAS.filter(function(c){ return !tiene[c]; });
    $("#f_cecaFalta").innerHTML = (t.length ? "Ya tienes: <b>" + t.join(" ") + "</b>" : "No tienes ninguna de esta") + (f.length ? " · Te faltan: <b>" + f.join(" ") + "</b>" : " · ¡Tienes las 5!");
  }
  document.querySelectorAll("#f_ceca button").forEach(function(b){ b.addEventListener("click", function(){
    var c = b.dataset.c, i = fCecas.indexOf(c); if (i >= 0) fCecas.splice(i, 1); else fCecas.push(c); fCecas.sort(); verCeca(); }); });
  ["#f_pais", "#f_anio", "#f_notas"].forEach(function(s){ $(s).addEventListener("input", verCeca); $(s).addEventListener("change", verCeca); });
  $("#f_conm").addEventListener("change", verCeca);
  document.querySelectorAll("#f_vEuro button, #f_amb button").forEach(function(b){ b.addEventListener("click", function(){ setTimeout(verCeca, 0); }); });
  prepararForm.verCeca = verCeca;
  /* Años: los que ya tienes de ese país (o de todos), de mayor a menor */
  combo($("#f_anio"), function(x){ $("#f_anio").value = x; verCeca(); }, function(){
    var pa = norm($("#f_pais").value), a = {};
    libro.piezas.forEach(function(x){ if (x.anio && (!pa || norm(x.pais) === pa)) a[x.anio] = 1; });
    /* En los euros, todos los años desde que ese país los tiene, no sólo
       los que ya tienes. */
    var desde = (fAmbito !== "mundo" && pa) ? euroDesde($("#f_pais").value) : 0;
    if (desde) for (var y = new Date().getFullYear(); y >= desde; y--) a[String(y)] = 1;
    return Object.keys(a).sort(function(x, y){ return +y - +x; });
  });
  combo($("#f_pais"), function(x){ $("#f_pais").value = x; alPais(); verCeca(); $("#f_anio").focus(); });
  ver(); verCeca();
  /* Aviso de repetida, al momento, según se va rellenando */
  var rep = function(){ setTimeout(function(){ if ($("#f_repe") && prepararForm.p) verRepe(prepararForm.p); }, 0); };
  var dlg = $("#dlgC");
  if (dlg && !dlg._repe) { dlg._repe = 1; dlg.addEventListener("input", function(){ rep(); }); dlg.addEventListener("change", function(){ rep(); }); dlg.addEventListener("click", function(e){ if (e.target.closest("button")) rep(); }); }
  prepararForm.p = p; rep();
}
/* ¿Ya la tienes? Misma moneda: tipo, país, valor y moneda (pesos,
   centavos…); en las de euro también el año, la ceca y el tema si es
   conmemorativa. En las monedas del mundo el año no cuenta. */
/* «pesos chilenos» = «peso chileno» = «pesos»; «nuevos soles» ≠ «nuevos céntimos» */
function unidadBase(u){ return norm(u).split(/\s+/).filter(Boolean).map(function(w){ return w.replace(/(es|s)$/, ""); }); }
function mismaUnidad(a, b){
  var x = unidadBase(a), y = unidadBase(b); if (!x.length || !y.length) return true;
  for (var i = 0; i < Math.min(x.length, y.length); i++) if (x[i] !== y[i]) return false;
  return true;
}
function iguales(a, b){
  if (esBillete(a) !== esBillete(b)) return false;
  /* En las del mundo el año da igual: misma moneda de otro año es repetida */
  var mundoMoneda = a.ambito !== "euro" && !esBillete(a);
  if (norm(a.pais) !== norm(b.pais) || (!mundoMoneda && String(a.anio || "") !== String(b.anio || ""))) return false;
  if (a.valor === "" || a.valor == null || +a.valor !== +b.valor) return false;
  if ((a.ambito === "euro") !== (b.ambito === "euro")) return false;
  /* En las del mundo tampoco se mira si pone «pesos» o «centavos»: se
     avisa y en el aviso se ve cuál es la otra, y Lito decide. */
  if (String(a.ceca || "") !== String(b.ceca || "")) return false;
  if (!!a.conmemorativa !== !!b.conmemorativa) return false;
  if (a.conmemorativa && a.notas && b.notas && norm(a.notas) !== norm(b.notas)) return false;
  return true;
}
function verRepe(p){
  var box = $("#f_repe"); if (!box) return;
  verRepe.hay = false;
  var n; try { n = leerForm(p); } catch(e){ return; }
  if (!n.pais || n.valor === "" || n.valor == null) { box.style.display = "none"; return; }
  var ya = libro.piezas.filter(function(x){ return x.id !== p.id && x.tengo !== false && iguales(n, x); });
  if (!ya.length) { box.style.display = "none"; return; }
  var tot = ya.reduce(function(a, x){ return a + cuantas(x); }, 0);
  verRepe.hay = !n.repe;
  box.innerHTML = '⚠️ <b>Repetida:</b> ya tienes ' + (tot === 1 ? 'una igual' : tot + ' iguales') + ':<br>' +
    ya.map(function(x){ return '• ' + esc(valorTxt(x)) + (x.anio ? ' de ' + esc(x.anio) : '') + ' — <b>' + esc(donde(x) || "sin sitio puesto") + '</b>' + (cuantas(x) > 1 ? ' (' + cuantas(x) + ')' : ''); }).join('<br>') +
    (verRepe.ok === p.id ? '<div style="margin-top:6px"><b>Pulsa Guardar otra vez para guardarla igual.</b></div>' : '') +
    (n.repe ? '' : '<div style="margin-top:8px"><button type="button" class="btn sm" id="f_aRepe">🔁 Guardar en repetidas</button></div>');
  var bR = $("#f_aRepe"); if (bR) bR.addEventListener("click", function(){ if (prepararForm.aRepetidas) prepararForm.aRepetidas(); });
  box.style.display = "";
}
/* Si está repetida y no va a Repetidas, el primer Guardar solo avisa;
   el segundo la guarda donde hayas puesto. */
function pararSiRepe(p){
  verRepe(p);
  if (!verRepe.hay || verRepe.ok === p.id) return false;
  verRepe.ok = p.id; verRepe(p);
  var box = $("#f_repe"); if (box) { box.scrollIntoView({block:"center", behavior:"smooth"}); box.animate && box.animate([{transform:"scale(1)"},{transform:"scale(1.03)"},{transform:"scale(1)"}], {duration:350}); }
  return true;
}
function leerForm(p){
  var n = Object.assign({}, p);
  n.ambito = fAmbito; n.pais = paisBueno($("#f_pais").value); n.anio = $("#f_anio").value.replace(/\D/g, "").slice(0, 4);
  if (fAmbito === "euro") { n.valor = fValor == null || fValor === "" ? "" : +fValor; n.unidad = "euro"; n.divisa = "Euro"; }
  else { var v = $("#f_valor").value.replace(",", ".").trim(); n.valor = v === "" ? "" : (isNaN(+v) ? v : +v); n.unidad = $("#f_unidad").value.trim(); n.divisa = n.unidad; }
  n.cantidad = Math.max(1, +$("#f_cant").value || 1); n.notas = $("#f_notas").value.trim(); n.conmemorativa = $("#f_conm").checked;
  n.tipo = fTipo; n.tengo = true;
  if (fTipo === "billete") { n.conmemorativa = false; n.serie = $("#f_serie").value.trim(); } else delete n.serie;
  n.caja = fSitio === "caja"; n.repe = fSitio === "repe";
  n.ceca = fTipo !== "billete" && conCeca(n.pais, n.ambito) ? (fCecas[0] || "") : "";
  var enAlbum = fSitio === "album";
  n.album = enAlbum ? ($("#f_album").value === "__nuevo" ? "" : $("#f_album").value.trim()) : ""; n.hoja = enAlbum ? $("#f_hoja").value.trim() : ""; n.pos = enAlbum ? $("#f_pos").value.trim() : "";
  return n;
}
function aviso(t){ var a = $("#aviso"); a.textContent = t; a.style.display = t ? "block" : "none"; clearTimeout(aviso.t); if (t) aviso.t = setTimeout(function(){ aviso(""); }, 4000); }
function guardarPieza(n){
  if (!n.pais) { aviso("Pon de qué país es."); return false; }
  if (n.valor === "" || n.valor == null) { aviso("Elige el valor."); return false; }
  var i = libro.piezas.findIndex(function(x){ return x.id === n.id; });
  if (i >= 0) libro.piezas[i] = n; else libro.piezas.push(n);
  quitarFalta(n);
  guardarTodo(); pintar(); return true;
}
function quitarFalta(n){
  if (n.tengo === false || n.caja || n.repe || !n.album || !n.pos) return;
  libro.piezas = libro.piezas.filter(function(x){ return !(x.tengo === false && x.id !== n.id && norm(x.album) === norm(n.album) && String(x.hoja || "") === String(n.hoja || "") && String(x.pos || "") === String(n.pos || "")); });
}
function nueva(ant, tipo){
  if (ant && ant.type) ant = null;
  var pre = ant && ant.preset; if (pre) ant = null;
  tipo = tipo || (ant && ant.tipo) || (ambito === "billetes" ? "billete" : "moneda");
  var aj = libro.ajustes, sig = aj.ultimaPos && !isNaN(+aj.ultimaPos) ? String(+aj.ultimaPos + 1) : "";
  var p = {id: uid(), ambito: ambito === "mundo" ? "mundo" : "euro", tipo: tipo, pais: aj.ultimoPais || "", anio: "", valor: null, cantidad: 1, conmemorativa: false, notas: "", tengo: true,
           caja: ambito === "caja" || !!aj.ultimoCaja, album: aj.ultimoAlbum || "", hoja: aj.ultimaHoja || "", pos: sig, alta: new Date().toISOString().slice(0, 10)};
  if (pre) Object.assign(p, pre);
  /* Alemania: la siguiente sale con el mismo año y valor, y la letra que te falta */
  if (ant && ant.ceca) {
    p.ambito = ant.ambito; p.pais = ant.pais; p.anio = ant.anio; p.valor = ant.valor; p.conmemorativa = ant.conmemorativa; p.notas = ant.notas;
    var tiene = {}; libro.piezas.forEach(function(x){ if (conCeca(x.pais, x.ambito) && String(x.anio) === String(ant.anio) && +x.valor === +ant.valor && !!x.conmemorativa === !!ant.conmemorativa && norm(x.notas) === norm(ant.notas) && x.ceca) tiene[x.ceca] = 1; });
    p.ceca = CECAS.filter(function(c){ return !tiene[c]; })[0] || "";
  }
  ventana('<h2 style="font-size:24px">' + (tipo === "billete" ? "Añadir un billete" : "Añadir una moneda") + '</h2>' + formHTML(p) + '<div class="ya" id="f_ya" style="display:none"></div>',
    [["Cancelar", "", cerrar],
     ["Guardar y otra", "", function(){ if (pararSiRepe(p)) return; var varias = fCecas.length > 1, n = guardarForm(p); if (n) { recordar(n); guardarTodo(); nueva(n.ceca ? n : null, n.tipo); if (!varias) aviso("Guardada: " + valorTxt(n) + " de " + n.pais + " " + n.anio + (n.ceca ? " " + n.ceca : "")); } }],
     ["Guardar", "fuerte", function(){ if (pararSiRepe(p)) return; var n = guardarForm(p); if (n) { recordar(n); guardarTodo(); cerrar(); } }]]);
  prepararForm(p);
  if (p.ceca) $("#f_cant").focus(); else if (p.pais) $("#f_anio").focus(); else $("#f_pais").focus();
}
function recordar(n){ var aj = libro.ajustes; aj.ultimoCaja = !!n.caja; aj.ultimoPais = n.pais;
  if (n.caja || n.repe) { aj.ultimoPais = n.pais; return; } aj.ultimoAlbum = n.album; aj.ultimaHoja = n.hoja; aj.ultimaPos = n.pos; }
/* Si ya está esa (país, año, valor y conmemorativa) y en el mismo sitio, se suma a la que hay */
/* Con varias letras marcadas se guarda una por cada letra */
function guardarForm(p){
  var n = leerForm(p);
  if (!n.ceca || fCecas.length < 2) return sumarOGuardar(n) ? n : null;
  if (!n.pais || n.valor === "" || n.valor == null) return sumarOGuardar(n) ? n : null;
  var cecas = fCecas.slice(), pos = +n.pos;
  cecas.forEach(function(c, i){
    var m = Object.assign({}, n, {ceca: c, id: i === 0 ? n.id : uid()});
    if (!m.caja && n.pos && !isNaN(pos)) m.pos = String(pos + i);
    sumarOGuardar(m);
  });
  var u = Object.assign({}, n, {ceca: cecas[cecas.length - 1]}); if (!u.caja && n.pos && !isNaN(pos)) u.pos = String(pos + cecas.length - 1);
  aviso("Guardadas " + cecas.length + ": " + cecas.join(" ")); return u;
}
function sumarOGuardar(n){
  var ya = libro.piezas.find(function(x){ return x.id !== n.id && x.tengo !== false && esBillete(x) === esBillete(n) && norm(x.serie) === norm(n.serie) && norm(x.pais) === norm(n.pais) && String(x.anio) === String(n.anio) &&
    +x.valor === +n.valor && !!x.conmemorativa === !!n.conmemorativa && norm(x.notas) === norm(n.notas) &&
    !!x.caja === !!n.caja && !!x.repe === !!n.repe && String(x.ceca || "") === String(n.ceca || "") &&
    (n.caja || n.repe || !n.album || (norm(x.album) === norm(n.album) && String(x.hoja || "") === String(n.hoja || "") && String(x.pos || "") === String(n.pos || ""))); });
  if (ya) { ya.cantidad = cuantas(ya) + n.cantidad; guardarTodo(); pintar(); aviso(n.repe ? "En repetidas: ahora tienes " + cuantasRepe(ya) + " repetidas de esta" : "Ya la tenías: ahora tienes " + ya.cantidad); return true; }
  var ok = guardarPieza(n);
  if (ok && n.repe) aviso("En repetidas: tienes " + cuantasRepe(n) + " repetida" + (cuantasRepe(n) === 1 ? "" : "s") + " de esta");
  return ok;
}
function ficha(id){
  var p = libro.piezas.find(function(x){ return x.id === id; }); if (!p) return;
  ventana('<h2 style="font-size:24px">' + (p.tengo === false ? "Falta · " : "") + (esBillete(p) ? "Billete · " : "") + esc(p.pais || "Moneda") + ' ' + esc(p.anio || "") + '</h2>' +
    (p.tengo === false ? '<p class="ya" style="margin:8px 0 0;font-size:16px">Esta te falta' + (p.notas ? ': <b>' + esc(p.notas) + '</b>' : '') + '. Su hueco es <b>' + esc(donde(p)) + '</b>. Cuando la tengas, pulsa <b>Guardar</b> y queda puesta.</p>' : '') +
    (p.tengo === false ? '' : donde(p) ? '<p class="ya" style="margin:8px 0 0;font-size:16px">📍 Está en <b>' + esc(donde(p)) + '</b></p>' : '<p class="estado">Todavía no has puesto en qué álbum está.</p>') +
    (p.tengo === false ? '' : '<div id="fotoCaja" style="display:flex;gap:12px;align-items:center;margin:12px 0 4px">' +
      (p.foto ? '<img src="' + esc(p.foto) + '" alt="" style="width:96px;height:96px;border-radius:50%;object-fit:cover;border:2px solid var(--brass2)">' : '') +
      '<label class="btn" style="cursor:pointer;margin:0">📷 ' + (p.foto ? 'Cambiar la foto' : 'Poner foto') +
        '<input type="file" accept="image/*" id="fotoIn" style="display:none"></label>' +
      (p.foto ? '<button type="button" class="btn" id="fotoQuitar">Quitar foto</button>' : '') + '</div>') + formHTML(p),
    [["Borrar", "malo", function(){
        ventana('<p style="font-size:17px">¿Borrar ' + esc(valorTxt(p)) + ' de ' + esc(p.pais) + ' ' + esc(p.anio) + '?</p>',
          [["No", "", function(){ ficha(id); }], ["Sí, borrar", "fuerte", function(){
            libro.piezas = libro.piezas.filter(function(x){ return x.id !== id; }); guardarTodo(); pintar(); cerrar(); }]]); }],
     ["Cerrar", "", cerrar],
     ["Guardar", "fuerte", function(){ if (pararSiRepe(p)) return; if (guardarPieza(leerForm(p))) cerrar(); }]]);
  prepararForm(p);
  /* La foto se guarda al momento, en pequeño, recortada en redondo */
  var fi = $("#fotoIn");
  if (fi) fi.addEventListener("change", function(){
    var f = fi.files && fi.files[0]; if (!f) return;
    var rd = new FileReader();
    rd.onload = function(){
      var im = new Image();
      im.onload = function(){
        var lado = Math.min(im.width, im.height), T = 320, c = document.createElement("canvas");
        c.width = T; c.height = T;
        c.getContext("2d").drawImage(im, (im.width - lado) / 2, (im.height - lado) / 2, lado, lado, 0, 0, T, T);
        p.foto = c.toDataURL("image/jpeg", 0.82);
        guardarTodo(); pintar(); ficha(id);
      };
      im.src = rd.result;
    };
    rd.readAsDataURL(f);
  });
  var fq = $("#fotoQuitar");
  if (fq) fq.addEventListener("click", function(){ delete p.foto; guardarTodo(); pintar(); ficha(id); });
}

/* ── Imprimir en A4, como las hojas de Lito ──
   Dos maneras: cada hoja del álbum en su folio, por posición; o la lista
   de todo por países (con la hoja y la posición), para buscar rápido. */
function monedaTxt(p){
  var t = valorTxt(p);
  if (p.conmemorativa && p.notas) t += " · " + p.notas;
  if (p.ceca) t += " (" + p.ceca + ")";
  if (esBillete(p)) t = "Billete " + t;
  return t;
}
function tablaImp(filas, conSitio, alto){
  /* alto de fila: en «cada hoja en su folio» se ajusta para que la hoja entera quepa en un A4 */
  alto = alto || 5.6; var pt = alto >= 5.6 ? 9.5 : alto >= 4.6 ? 8.5 : 7.5;
  var th = 'style="background:#f4c7d3;border:.3mm solid #000;padding:0 2mm;height:' + alto + 'mm;font:700 ' + Math.min(pt, 9) + 'pt Arial,sans-serif;text-align:left"';
  var td = 'style="border:.3mm solid #000;padding:0 2mm;font:700 ' + pt + 'pt/1.1 Arial,sans-serif;height:' + alto + 'mm;white-space:nowrap;overflow:hidden;text-overflow:ellipsis"';
  var tdc = 'style="border:.3mm solid #000;padding:0 1mm;font:700 ' + pt + 'pt/1.1 Arial,sans-serif;height:' + alto + 'mm;text-align:center"';
  return '<table style="width:100%;border-collapse:collapse;table-layout:fixed"><colgroup><col style="width:26%"><col style="width:' + (conSitio ? 44 : 52) + '%"><col style="width:12%">' +
    (conSitio ? '<col style="width:8%"><col style="width:10%">' : '<col style="width:10%">') + '</colgroup>' +
    '<thead style="display:table-header-group"><tr><th ' + th + '>PAÍS</th><th ' + th + '>MONEDA</th><th ' + th + '>AÑO</th>' +
    (conSitio ? '<th ' + th + '>HOJA</th><th ' + th + '>POSICIÓN</th>' : '<th ' + th + '>POSICIÓN</th>') + '</tr></thead><tbody>' +
    filas.map(function(p){
      var sitio = p.repe ? "Repetidas" : p.caja ? "Caja" : "";
      if (p.tengo === false) return '<tr style="page-break-inside:avoid;color:#777"><td ' + td + '>' + esc(p.pais || "") + '</td><td ' + td + '>FALTA · ' + esc(monedaTxt(p)) + '</td><td ' + tdc + '>' + esc(p.anio || "") + '</td>' +
        (conSitio ? '<td ' + tdc + '>' + esc(p.hoja || "") + '</td><td ' + tdc + '>' + esc(p.pos || "") + '</td>' : '<td ' + tdc + '>' + esc(p.pos || "") + '</td>') + '</tr>';
      return '<tr style="page-break-inside:avoid"><td ' + td + '>' + esc(p.pais || "") + '</td><td ' + td + '>' + esc(monedaTxt(p)) + (cuantas(p) > 1 ? ' ×' + cuantas(p) : '') + '</td><td ' + tdc + '>' + esc(p.anio || "") + '</td>' +
        (conSitio ? (sitio ? '<td colspan="2" ' + tdc + '>' + sitio + '</td>' : '<td ' + tdc + '>' + esc(p.hoja || "") + '</td><td ' + tdc + '>' + esc(p.pos || "") + '</td>')
                  : '<td ' + tdc + '>' + esc(p.pos || "") + '</td>') + '</tr>';
    }).join("") + '</tbody></table>';
}
function imprimirHTML(modo, album){
  var todas = libro.piezas.filter(function(p){ return p.tengo !== false; });
  var tit = function(t){ return '<div style="font:700 14pt Arial,sans-serif;margin:0 0 4mm">' + esc(t) + '</div>'; };
  var pag = function(html, primera){ return '<div style="' + (primera ? '' : 'page-break-before:always;break-before:page;') + '">' + html + '</div>'; };
  if (modo === "hojas") {
    var del = libro.piezas.filter(function(p){ return (p.tengo !== false || p.pos) && !p.caja && !p.repe && (p.album || "Sin álbum") === album; });
    var hs = {}; del.forEach(function(p){ (hs[p.hoja || "¿?"] = hs[p.hoja || "¿?"] || []).push(p); });
    return Object.keys(hs).sort(function(x, y){ return (+x || 9999) - (+y || 9999); }).map(function(h, i){
      var l = hs[h].sort(function(x, y){ return (+x.pos || 9999) - (+y.pos || 9999); });
      var alto = Math.max(3.8, Math.min(7, 232 / (l.length + 1)));   /* que la hoja quepa en un folio */
      return pag(tit(album + " — " + (h === "¿?" ? "Sin hoja" : "Hoja " + h)) + tablaImp(l, false, alto), i === 0);
    }).join("");
  }
  var l = todas.filter(function(p){ return album === "__todo" || p.caja || p.repe ? (album === "__todo" ? true : false) : (p.album || "Sin álbum") === album; });
  l.sort(function(x, y){ return String(x.pais || "").localeCompare(String(y.pais || ""), "es") || (+x.valor || 0) - (+y.valor || 0) || String(x.anio || "").localeCompare(String(y.anio || "")); });
  return pag(tit((album === "__todo" ? "Toda la colección" : album) + " — por países") + tablaImp(l, true), true);
}
function imprimir(html){
  var caja = document.getElementById("mon-imprimir");
  if (!caja) { caja = document.createElement("div"); caja.id = "mon-imprimir"; document.body.appendChild(caja); }
  caja.innerHTML = html;
  if (!document.getElementById("mon-imp-css")) {
    var st = document.createElement("style"); st.id = "mon-imp-css";
    st.textContent = "#mon-imprimir{display:none}@media print{@page{size:A4 portrait;margin:12mm}" +
      "body.mon-imp>*:not(#mon-imprimir){display:none!important}body.mon-imp{background:#fff!important;color:#000!important;margin:0}" +
      "html,body.mon-imp{width:auto!important;min-width:0!important;overflow:visible!important}" +
      "body.mon-imp #mon-imprimir{display:block!important;color:#000;width:100%!important;max-width:186mm!important;margin:0!important;padding:0!important}" +
      "#mon-imprimir table{width:100%!important;max-width:186mm!important}#mon-imprimir *{-webkit-print-color-adjust:exact;print-color-adjust:exact}}";
    document.head.appendChild(st);
  }
  document.body.classList.add("mon-imp");
  var fin = function(){ document.body.classList.remove("mon-imp"); window.removeEventListener("afterprint", fin); };
  window.addEventListener("afterprint", fin);
  setTimeout(function(){ window.print(); setTimeout(fin, 1500); }, 60);
}
function ventanaImprimir(){
  var als = albumes(); if (!als.length) als = ["Sin álbum"];
  /* primero el álbum con más monedas */
  var cuenta = {}; libro.piezas.forEach(function(p){ if (p.album) cuenta[p.album] = (cuenta[p.album] || 0) + 1; });
  als.sort(function(x, y){ return (cuenta[y] || 0) - (cuenta[x] || 0); });
  var modo = "hojas", album = als[0];
  ventana('<h2 style="font-size:24px">Imprimir en A4</h2>' +
    '<p class="nota" style="margin:6px 0 12px">Como tus hojas: país, moneda, año, hoja y posición.</p>' +
    '<label style="font-size:13px;color:var(--mut);display:flex;flex-direction:column;gap:4px">Qué imprimir<div class="chips" id="imp_modo">' +
      '<button type="button" class="btn sm" data-m="hojas" aria-pressed="true">📄 Cada hoja en su folio</button>' +
      '<button type="button" class="btn sm" data-m="paises" aria-pressed="false">🌍 Lista por países</button></div></label>' +
    '<label style="font-size:13px;color:var(--mut);display:flex;flex-direction:column;gap:4px;margin-top:12px">Álbum<select id="imp_album">' +
      als.map(function(a){ return '<option value="' + esc(a) + '">' + esc(a) + (cuenta[a] ? ' (' + cuenta[a] + ' monedas)' : '') + '</option>'; }).join("") +
      '<option value="__todo" id="imp_todo" hidden>Toda la colección (con caja y repetidas)</option></select></label>' +
    '<div id="imp_info" class="nota" style="margin-top:10px"></div>',
    [["Cerrar", "", cerrar], ["🖨️ Imprimir", "fuerte", function(){ var h = imprimirHTML(modo, album); cerrar(); imprimir(h); }]]);
  var sel = $("#imp_album");
  function info(){
    var n = libro.piezas.filter(function(p){ return p.tengo !== false && !p.caja && !p.repe && (p.album || "Sin álbum") === album; });
    var hs = {}; n.forEach(function(p){ hs[p.hoja || "¿?"] = 1; });
    $("#imp_info").textContent = modo === "hojas" ? n.length + " monedas en " + Object.keys(hs).length + " hojas: un folio por hoja." :
      (album === "__todo" ? libro.piezas.length + " monedas, ordenadas por país." : n.length + " monedas de " + album + ", ordenadas por país.");
    $("#imp_todo").hidden = modo === "hojas";
    if (modo === "hojas" && album === "__todo") { album = als[0]; sel.value = album; info(); }
  }
  document.querySelectorAll("#imp_modo button").forEach(function(b){ b.addEventListener("click", function(){
    modo = b.dataset.m; document.querySelectorAll("#imp_modo button").forEach(function(o){ o.setAttribute("aria-pressed", String(o === b)); }); info(); }); });
  sel.addEventListener("change", function(){ album = sel.value; info(); });
  info();
}

/* ── eventos ── */
$("#tabs").addEventListener("click", function(e){ var b = e.target.closest("button"); if (!b) return; ambito = b.dataset.a; libro.ajustes.ambito = ambito; pintar(); });
combo($("#busca"), function(x){ $("#busca").value = x; q = x; if (ambito === "euro" || ambito === "mundo") ambito = "todas"; pintar(); });
var tq; $("#busca").addEventListener("input", function(e){ clearTimeout(tq); tq = setTimeout(function(){ q = e.target.value; pintar(); }, 180); });
$("#bandeja").addEventListener("click", function(e){
  var cp = e.target.closest("#conmPaises button");
  if (cp) { conmPais = libro.ajustes.conmPais = cp.dataset.cp; if (q) { q = ""; $("#busca").value = ""; } pintar(); return; }
  var fa = e.target.closest("[data-falta]");
  if (fa) { var x = fa.dataset.falta.split("|"); nueva({preset: {ambito: "euro", pais: x[0], anio: x[1], valor: 2, conmemorativa: true, notas: x[2]}}, "moneda"); return; }
  var cf = e.target.closest("[data-cole-falta]");
  if (cf) { var z = cf.dataset.coleFalta.split("|"); nueva({preset: {ambito: "euro", pais: z[0], anio: z[1], valor: +z[2], notas: z[3]}}, "moneda"); return; }
  if (e.target.closest("[data-albumes]")) { ventanaAlbumes(); return; }
  var al = e.target.closest("#albumVista button[data-al]");
  if (al) { libro.ajustes.albumVista = al.dataset.al; if (q) { q = ""; $("#busca").value = ""; } pintar(); window.scrollTo({top: $("#bandeja").getBoundingClientRect().top + scrollY - 80, behavior: "smooth"}); return; }
  var r = e.target.closest("#repeVista button");
  if (r) { repeVista = r.dataset.r; libro.ajustes.repeVista = repeVista; pintar(); return; }
  var h = e.target.closest(".hueco"); if (h) ficha(h.dataset.id); });
$("#manoBtn").addEventListener("click", function(){ nueva(null, "moneda"); });
/* Billetes: su pestaña, su botón y su forma (rectángulo con el color de cada billete) */
(function(){
  var st = document.createElement("style");
  st.textContent =
    ".disco.billete{width:88px;height:48px;border-radius:5px;margin:12px 0;font:650 15px/1 Fraunces,serif;color:#1d2a22;" +
      "background:linear-gradient(135deg,#eef3e6,#b9cfa9 55%,#86a476);box-shadow:0 4px 8px rgba(0,0,0,.45),inset 0 0 0 3px rgba(255,255,255,.35)}" +
    ".disco.billete.b5{background:linear-gradient(135deg,#f1f1f1,#b8b8b8 55%,#8b8b8b)}" +
    ".disco.billete.b10{background:linear-gradient(135deg,#ffd9d3,#e57c6c 55%,#b8473a);color:#2b0d08}" +
    ".disco.billete.b20{background:linear-gradient(135deg,#d6e6ff,#7aa6e0 55%,#3f6fae);color:#0b1d36}" +
    ".disco.billete.b50{background:linear-gradient(135deg,#ffe3c4,#f0a058 55%,#c26e24);color:#2e1604}" +
    ".disco.billete.b100{background:linear-gradient(135deg,#d9f2dc,#79c287 55%,#3f8a50);color:#0b2612}" +
    ".disco.billete.b200{background:linear-gradient(135deg,#fff4c9,#e6c45c 55%,#b08b25);color:#2b2104}" +
    ".disco.billete.b500{background:linear-gradient(135deg,#eadcf7,#a987cf 55%,#6f4d99);color:#1c0b30}" +
    ".hueco:hover .disco.billete{transform:translateY(-2px)}";
  document.head.appendChild(st);
  var tabs = $("#tabs");
  if (tabs && !tabs.querySelector('[data-a="billetes"]')) {
    var t = document.createElement("button"); t.dataset.a = "billetes"; t.setAttribute("aria-pressed", "false"); t.textContent = "💵 Billetes";
    var ref = tabs.querySelector('[data-a="todas"]'); tabs.insertBefore(t, ref ? ref.nextSibling : null);
  }
  if (tabs && !tabs.querySelector('[data-a="conm"]')) {
    var tc = document.createElement("button"); tc.dataset.a = "conm"; tc.setAttribute("aria-pressed", "false"); tc.textContent = "⭐ Conmemorativas";
    var r2 = tabs.querySelector('[data-a="album"]'); tabs.insertBefore(tc, r2 ? r2.nextSibling : null);
  }
  if (tabs && !tabs.querySelector('[data-a="cole"]')) {
    var tk = document.createElement("button"); tk.dataset.a = "cole"; tk.setAttribute("aria-pressed", "false"); tk.textContent = "🥈 Colección";
    var r3 = tabs.querySelector('[data-a="conm"]'); tabs.insertBefore(tk, r3 ? r3.nextSibling : null);
  }
  if (tabs && !tabs.querySelector('[data-a="faltan"]')) {
    var tf = document.createElement("button"); tf.dataset.a = "faltan"; tf.setAttribute("aria-pressed", "false"); tf.textContent = "❌ Faltan";
    tabs.appendChild(tf);
  }
  if (tabs && !tabs.querySelector('[data-a="repe"]')) {
    var tr = document.createElement("button"); tr.dataset.a = "repe"; tr.setAttribute("aria-pressed", "false"); tr.textContent = "🔁 Repetidas";
    tabs.appendChild(tr);
  }
  var mb0 = $("#manoBtn");
  if (mb0 && !$("#imprimirBtn")) {
    var bi = document.createElement("button"); bi.className = "btn"; bi.id = "imprimirBtn"; bi.type = "button";
    bi.style.cssText = "width:100%;margin-top:8px;font-size:16px;padding:14px;border-radius:16px";
    bi.textContent = "🖨️ Imprimir las hojas (A4)";
    mb0.parentNode.insertBefore(bi, mb0.nextSibling);
    bi.addEventListener("click", ventanaImprimir);
  }
  var mb = $("#manoBtn");
  if (mb && !$("#billeteBtn")) {
    var b = document.createElement("button"); b.className = "btn"; b.id = "billeteBtn"; b.type = "button";
    b.style.cssText = "width:100%;margin-top:8px;font-size:16px;padding:14px;border-radius:16px";
    b.textContent = "💵 Añadir un billete";
    mb.parentNode.insertBefore(b, mb.nextSibling);
    b.addEventListener("click", function(){ nueva(null, "billete"); });
  }
})();
pintar();
})();
