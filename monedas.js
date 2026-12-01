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
var VALORES_EURO = [0.01,0.02,0.05,0.1,0.2,0.5,1,2];
/* De colección (España y otros): 5 €, 10 €, 30 €, 40 €… */
var VALORES_COLE = [5,10,12,20,25,30,40,50,100,200,400];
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
/* Los países que ya has puesto, los más usados primero: se eligen con un toque */
function paisesUsados(){
  var c = {}, nombre = {};
  libro.piezas.forEach(function(p){ if (!p.pais) return; var k = norm(p.pais); c[k] = (c[k] || 0) + cuantas(p); nombre[k] = nombre[k] || p.pais; });
  return Object.keys(c).sort(function(a, b){ return c[b] - c[a] || nombre[a].localeCompare(nombre[b], "es"); }).map(function(k){ return nombre[k]; });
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
  if (!l.length && ambito === "repe" && !nq) { b.innerHTML = '<div class="vacio">No hay repetidas. Al poner una moneda, si sale el aviso de repetida, pulsa «Guardar en repetidas».</div>'; return; }
  if (!l.length) { b.innerHTML = '<div class="vacio">' + (ambito === "caja" && !nq ? "La caja está vacía: todo colocado." : ambito === "repe" && !nq ? "No hay repetidas. Al poner una moneda, si sale el aviso de repetida, pulsa «Guardar en repetidas»." : ambito === "billetes" && !nq ? "Todavía no hay billetes. Pulsa «Añadir un billete»." : piezas.length ? "Nada aquí con esa búsqueda." : "Todavía no hay monedas. Pulsa «Añadir una moneda».") + '</div>'; return; }
  if (ambito === "album") { b.innerHTML = porAlbum(l); return; }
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
    return '<div class="pais"><h3>' + esc(pa) + '<span>' + cuentaTxt(ps) + '</span></h3>' +
      Object.keys(porAnio).sort(function(x, y){ return (+y || -1) - (+x || -1); }).map(function(an){
        return '<div class="anio"><b>' + esc(an) + '</b><div class="huecos">' +
          porAnio[an].sort(function(x, y){ return esBillete(x) - esBillete(y) || (+x.valor || 0) - (+y.valor || 0) || !!x.conmemorativa - !!y.conmemorativa || String(x.ceca || "").localeCompare(String(y.ceca || "")); }).map(function(p){
            return '<button class="hueco" type="button" data-id="' + esc(p.id) + '" title="' + esc(p.notas || "") + '">' +
              '<span class="disco ' + metal(p) + (p.conmemorativa ? " conm" : "") + '">' + esc(valorTxt(p)) +
              (p.ceca ? '<span class="x ceca">' + esc(p.ceca) + '</span>' : "") +
              (cuantas(p) > 1 ? '<span class="x">×' + cuantas(p) + '</span>' : "") + '</span>' +
              '<small>' + esc(valorTxt(p)) + (p.ceca ? " · " + esc(p.ceca) : "") + (p.serie ? " · " + esc(p.serie) : "") + (p.notas ? " · " + esc(p.notas) : "") + '</small>' +
              (dondeCorto(p) ? '<small class="sitio">📍 ' + esc(dondeCorto(p)) + '</small>' : "") + '</button>';
          }).join("") + '</div></div>';
      }).join("") + '</div>';
  }).join("");
}

/* Por álbum: cada álbum, sus hojas y en cada hoja las monedas por posición */
function porAlbum(l){
  var por = {};
  var CAJA = "📦 En la caja", REPE = "🔁 Repetidas";
  l.forEach(function(p){ var a = p.repe ? REPE : p.caja ? CAJA : (p.album || "Sin álbum"); (por[a] = por[a] || []).push(p); });
  return Object.keys(por).sort(function(x, y){ if (x === CAJA) return -1; if (y === CAJA) return 1; if (x === REPE) return 1; if (y === REPE) return -1; if (x === "Sin álbum") return 1; if (y === "Sin álbum") return -1; return x.localeCompare(y, "es", {numeric:true}); }).map(function(a){
    var hs = {}; por[a].forEach(function(p){ var h = p.hoja || "¿?"; (hs[h] = hs[h] || []).push(p); });
    return '<div class="pais"><h3>' + esc(a) + '<span>' + cuentaTxt(por[a]) + '</span></h3>' +
      Object.keys(hs).sort(function(x, y){ return (+x || 9999) - (+y || 9999); }).map(function(h){
        return '<div class="anio"><b>' + (a === CAJA || a === REPE ? "" : h === "¿?" ? "Sin hoja" : "Hoja " + esc(h)) + '</b><div class="huecos">' +
          hs[h].sort(function(x, y){ return (+x.pos || 9999) - (+y.pos || 9999); }).map(function(p){
            return '<button class="hueco" type="button" data-id="' + esc(p.id) + '" title="' + esc(p.notas || "") + '">' +
              '<span class="disco ' + metal(p) + (p.conmemorativa ? " conm" : "") + '">' + esc(valorTxt(p)) +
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
      '<label>Álbum<input id="f_album" list="f_albumes" autocomplete="off" value="' + esc(p.album || "") + '" placeholder="Azul, 1, Euros…">' +
        '<datalist id="f_albumes">' + albumes().map(function(x){ return '<option value="' + esc(x) + '">'; }).join("") + '</datalist></label>' +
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
  n.album = enAlbum ? $("#f_album").value.trim() : ""; n.hoja = enAlbum ? $("#f_hoja").value.trim() : ""; n.pos = enAlbum ? $("#f_pos").value.trim() : "";
  return n;
}
function aviso(t){ var a = $("#aviso"); a.textContent = t; a.style.display = t ? "block" : "none"; clearTimeout(aviso.t); if (t) aviso.t = setTimeout(function(){ aviso(""); }, 4000); }
function guardarPieza(n){
  if (!n.pais) { aviso("Pon de qué país es."); return false; }
  if (n.valor === "" || n.valor == null) { aviso("Elige el valor."); return false; }
  var i = libro.piezas.findIndex(function(x){ return x.id === n.id; });
  if (i >= 0) libro.piezas[i] = n; else libro.piezas.push(n);
  guardarTodo(); pintar(); return true;
}
function nueva(ant, tipo){
  if (ant && ant.type) ant = null;
  tipo = tipo || (ant && ant.tipo) || (ambito === "billetes" ? "billete" : "moneda");
  var aj = libro.ajustes, sig = aj.ultimaPos && !isNaN(+aj.ultimaPos) ? String(+aj.ultimaPos + 1) : "";
  var p = {id: uid(), ambito: ambito === "mundo" ? "mundo" : "euro", tipo: tipo, pais: aj.ultimoPais || "", anio: "", valor: null, cantidad: 1, conmemorativa: false, notas: "", tengo: true,
           caja: ambito === "caja" || !!aj.ultimoCaja, album: aj.ultimoAlbum || "", hoja: aj.ultimaHoja || "", pos: sig, alta: new Date().toISOString().slice(0, 10)};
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
  var ya = libro.piezas.find(function(x){ return x.id !== n.id && esBillete(x) === esBillete(n) && norm(x.serie) === norm(n.serie) && norm(x.pais) === norm(n.pais) && String(x.anio) === String(n.anio) &&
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
  ventana('<h2 style="font-size:24px">' + (esBillete(p) ? "Billete · " : "") + esc(p.pais || "Moneda") + ' ' + esc(p.anio || "") + '</h2>' +
    (donde(p) ? '<p class="ya" style="margin:8px 0 0;font-size:16px">📍 Está en <b>' + esc(donde(p)) + '</b></p>' : '<p class="estado">Todavía no has puesto en qué álbum está.</p>') + formHTML(p),
    [["Borrar", "malo", function(){
        ventana('<p style="font-size:17px">¿Borrar ' + esc(valorTxt(p)) + ' de ' + esc(p.pais) + ' ' + esc(p.anio) + '?</p>',
          [["No", "", function(){ ficha(id); }], ["Sí, borrar", "fuerte", function(){
            libro.piezas = libro.piezas.filter(function(x){ return x.id !== id; }); guardarTodo(); pintar(); cerrar(); }]]); }],
     ["Cerrar", "", cerrar],
     ["Guardar", "fuerte", function(){ if (pararSiRepe(p)) return; if (guardarPieza(leerForm(p))) cerrar(); }]]);
  prepararForm(p);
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
    var del = todas.filter(function(p){ return !p.caja && !p.repe && (p.album || "Sin álbum") === album; });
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

/* ══ Hoja del álbum con foto ══
   Se hace una foto a una hoja del álbum (o a trozos de ella) y Claude
   dice qué moneda hay en cada hueco. Se revisa y se guarda todo con el
   álbum, la hoja y la posición. La clave de Claude se queda solo en
   este navegador: no va al repositorio de datos. */
var CLAVE_IA = "monedas.claveIA";
var MODELO_IA = "claude-opus-5-5";
function claveIA(){ try { return localStorage.getItem(CLAVE_IA) || ""; } catch(e){ return ""; } }
function ponerClaveIA(k){ try { if (k) localStorage.setItem(CLAVE_IA, k); else localStorage.removeItem(CLAVE_IA); } catch(e){} }

/* Reduce la foto (las del móvil pesan mucho) y la deja en JPEG */
function prepararFoto(file){
  return new Promise(function(ok, mal){
    var url = URL.createObjectURL(file), img = new Image();
    img.onload = function(){
      var max = 2000, s = Math.min(1, max / Math.max(img.width, img.height));
      var c = document.createElement("canvas"); c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
      c.getContext("2d").drawImage(img, 0, 0, c.width, c.height); URL.revokeObjectURL(url);
      var d = c.toDataURL("image/jpeg", 0.88);
      ok({datos: d.split(",")[1], url: d, w: c.width, h: c.height});
    };
    img.onerror = function(){ URL.revokeObjectURL(url); mal(new Error("No puedo abrir esa foto. Prueba a hacerla otra vez (en JPG).")); };
    img.src = url;
  });
}

var PROMPT_IA = 'Esta foto es una hoja de un álbum de monedas (puede ser solo una parte de la hoja). ' +
  'Recorre los huecos en orden de lectura: de izquierda a derecha y de arriba abajo, contando también los huecos vacíos. ' +
  'Para cada hueco identifica la moneda.\n\nReglas:\n' +
  '- Países del euro: ' + EURO.join(", ") + '.\n' +
  '- Si solo se ve la cara común (la del mapa y el valor), el país no se sabe: pon pais "" y cara "comun".\n' +
  '- El año léelo solo si se ve. Si no se lee bien pon anio "" y explícalo en "duda". No te lo inventes.\n' +
  '- Alemania: busca la letra de la ceca (A, D, F, G o J) y ponla en "ceca".\n' +
  '- Conmemorativas de 2 €: conmemorativa true y en "tema" de qué es, corto (p. ej. "Don Quijote", "30 años de la bandera europea").\n' +
  '- Valor en euros como número: 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2 (o 5, 10… si es de colección).\n' +
  '- Si no es de euro: ambito "mundo", valor el número y "unidad" la moneda en español (pesetas, francos, dólares…).\n' +
  '- "seguro": "alta", "media" o "baja" según lo claro que se vea todo.\n' +
  '- x, y: el centro de la moneda (de 0 a 1 respecto al ancho y al alto de la foto); r: su radio respecto al ancho.\n\n' +
  'Responde SOLO con este JSON, sin nada más:\n' +
  '{"filas":4,"columnas":5,"huecos":[{"orden":1,"vacio":false,"cara":"nacional","pais":"España","ambito":"euro","valor":2,"unidad":"","anio":"2005","ceca":"","conmemorativa":true,"tema":"Don Quijote","seguro":"alta","duda":"","x":0.12,"y":0.2,"r":0.06}]}';

function preguntarIA(fotos){
  var cont = fotos.map(function(f){ return {type:"image", source:{type:"base64", media_type:"image/jpeg", data:f.datos}}; });
  cont.push({type:"text", text: PROMPT_IA});
  return fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {"content-type":"application/json", "x-api-key": claveIA(), "anthropic-version":"2023-06-01", "anthropic-dangerous-direct-browser-access":"true"},
    body: JSON.stringify({model: MODELO_IA, max_tokens: 8000, messages:[{role:"user", content: cont}]})
  }).then(function(r){
    return r.json().catch(function(){ return {}; }).then(function(j){
      if (r.status === 401) throw new Error("La clave de Claude no es buena. Pulsa «Cambiar la clave» y ponla otra vez.");
      if (r.status === 429 || r.status === 529) throw new Error("Claude está saturado ahora mismo. Espera un minuto y vuelve a probar.");
      if (!r.ok) throw new Error((j.error && j.error.message) || ("Error " + r.status));
      var t = (j.content || []).filter(function(c){ return c.type === "text"; }).map(function(c){ return c.text; }).join("");
      var a = t.indexOf("{"), b = t.lastIndexOf("}");
      if (a < 0 || b < a) throw new Error("Claude no ha devuelto la lista. Prueba con otra foto.");
      return JSON.parse(t.slice(a, b + 1));
    });
  });
}

function fotoHoja(){
  if (!claveIA()) return pedirClaveIA(fotoHoja);
  var aj = libro.ajustes;
  ventana('<h2 style="font-size:24px">📷 Hoja del álbum con foto</h2>' +
    '<p class="estado" style="margin-top:6px">Foto de frente, con buena luz y sin flash, que se vea la cara de cada país. Si la hoja es grande, haz 2 o 3 fotos por partes (primero la de arriba).</p>' +
    '<div class="rej3" style="margin-top:12px">' +
      '<label>Álbum<input id="fh_album" list="fh_albumes" autocomplete="off" value="' + esc(aj.ultimoAlbum || "") + '" placeholder="Azul, 1, Euros…">' +
        '<datalist id="fh_albumes">' + albumes().map(function(x){ return '<option value="' + esc(x) + '">'; }).join("") + '</datalist></label>' +
      '<label>Hoja<input id="fh_hoja" inputmode="numeric" value="' + esc(aj.ultimaHoja || "") + '" placeholder="3"></label>' +
      '<label>Empieza en posición<input id="fh_ini" inputmode="numeric" value="1"></label>' +
    '</div>' +
    '<label class="btn big" style="margin-top:14px;cursor:pointer">📷 Hacer o elegir foto(s)<input id="fh_file" type="file" accept="image/*" multiple style="display:none"></label>' +
    '<div class="fotos" id="fh_prev" style="flex-wrap:wrap"></div>' +
    '<div class="estado" id="fh_estado"></div>',
    [["Cambiar la clave", "", function(){ pedirClaveIA(fotoHoja); }],
     ["Cancelar", "", cerrar],
     ["🔍 Identificar", "fuerte", identificar]]);
  var fotos = [];
  $("#fh_file").addEventListener("change", function(e){
    var fs = Array.prototype.slice.call(e.target.files || []); if (!fs.length) return;
    $("#fh_estado").textContent = "Preparando la foto…";
    Promise.all(fs.map(prepararFoto)).then(function(r){
      fotos = fotos.concat(r);
      $("#fh_prev").innerHTML = fotos.map(function(f){ return '<img src="' + f.url + '" style="width:120px;height:90px;border-radius:10px" alt="">'; }).join("");
      $("#fh_estado").textContent = fotos.length === 1 ? "Foto lista. Pulsa «Identificar»." : fotos.length + " fotos de la misma hoja. Pulsa «Identificar».";
    }).catch(function(err){ $("#fh_estado").textContent = err.message; });
  });
  /* La hoja ya tiene monedas: se sigue desde la siguiente posición */
  function sigPos(){
    var al = $("#fh_album").value.trim(), h = $("#fh_hoja").value.trim(), m = 0;
    libro.piezas.forEach(function(p){ if (!p.caja && !p.repe && norm(p.album) === norm(al) && String(p.hoja || "") === h && +p.pos > m) m = +p.pos; });
    $("#fh_ini").value = String(m + 1);
  }
  $("#fh_album").addEventListener("change", sigPos); $("#fh_hoja").addEventListener("change", sigPos); sigPos();
  function identificar(){
    if (!fotos.length) { $("#fh_estado").textContent = "Primero haz o elige la foto."; return; }
    var album = $("#fh_album").value.trim(), hoja = $("#fh_hoja").value.trim(), ini = Math.max(1, +$("#fh_ini").value || 1);
    if (!album || !hoja) { $("#fh_estado").textContent = "Pon el álbum y la hoja."; return; }
    var est = $("#fh_estado"), btns = document.querySelectorAll("#dlgP button");
    btns.forEach(function(b){ b.disabled = true; });
    var hechas = [], i = 0, pos = ini;
    est.innerHTML = "🔍 Mirando las monedas… (tarda un poco, unos 30 segundos por foto)";
    /* Cada foto por su lado, y la numeración sigue de una a la siguiente */
    (function una(){
      if (i >= fotos.length) { btns.forEach(function(b){ b.disabled = false; }); revisar(hechas, {album: album, hoja: hoja}); return; }
      var f = fotos[i];
      if (fotos.length > 1) est.innerHTML = "🔍 Mirando la foto " + (i + 1) + " de " + fotos.length + "…";
      preguntarIA([f]).then(function(r){
        var hs = (r.huecos || []).slice().sort(function(a, b){ return (+a.orden || 0) - (+b.orden || 0); });
        hs.forEach(function(x){ x.pos = String(pos++); x.foto = f; hechas.push(x); });
        i++; una();
      }).catch(function(err){
        btns.forEach(function(b){ b.disabled = false; });
        est.innerHTML = '⚠️ ' + esc(err.message === "Failed to fetch" ? "No hay conexión con Claude. Mira que tengas internet." : err.message);
      });
    })();
  }
}

function pedirClaveIA(sigue){
  ventana('<h2 style="font-size:24px">Clave de Claude</h2>' +
    '<p class="estado" style="margin-top:8px">Para reconocer las monedas, la app le pregunta a Claude. Necesita una clave de la API, que empieza por <b>sk-ant-</b>. Se saca en <b>console.anthropic.com</b> → API Keys, y hace falta tener algo de saldo. Cada hoja cuesta unos céntimos.</p>' +
    '<p class="estado">La clave se queda solo en este navegador: no se sube a GitHub. En el móvil y en el ordenador hay que ponerla una vez en cada uno.</p>' +
    '<label style="display:flex;flex-direction:column;gap:4px;font-size:13px;color:var(--mut);margin-top:10px">Clave<input id="ia_clave" autocomplete="off" spellcheck="false" placeholder="sk-ant-…" value="' + esc(claveIA()) + '"></label>',
    [["Quitar la clave", "malo", function(){ ponerClaveIA(""); aviso("Clave quitada de este navegador."); cerrar(); }],
     ["Cancelar", "", cerrar],
     ["Guardar", "fuerte", function(){
        var k = $("#ia_clave").value.trim();
        if (!/^sk-ant-/.test(k)) { aviso("La clave tiene que empezar por sk-ant-"); return; }
        ponerClaveIA(k); if (sigue) sigue(); else cerrar(); }]]);
}

/* La revisión: cada hueco con su foto recortada, todo se puede corregir */
function revisar(huecos, sitio){
  var dlg = $("#dlg"); dlg.style.width = "min(860px,96vw)";
  if (!dlg._ancho) { dlg._ancho = 1; dlg.addEventListener("close", function(){ dlg.style.width = ""; }); }
  var paisesDL = '<datalist id="rv_paises">' + EURO.concat(paisesUsados()).filter(function(x, i, a){ return a.indexOf(x) === i; }).map(function(x){ return '<option value="' + esc(x) + '">'; }).join("") + '</datalist>';
  var valores = VALORES_EURO.concat(VALORES_COLE);
  function recorte(x){
    var f = x.foto; if (!f || x.x == null || x.y == null) return '<span class="disco" style="width:64px;height:64px"></span>';
    var r = Math.max(0.03, +x.r || 0.08), lado = 64, esc2 = lado / (2 * r * f.w);
    var bw = f.w * esc2, bh = f.h * esc2, px = (+x.x * f.w) * esc2 - lado / 2, py = (+x.y * f.h) * esc2 - lado / 2;
    return '<span style="flex:none;width:' + lado + 'px;height:' + lado + 'px;border-radius:50%;border:2px solid var(--line);background:url(' + f.url + ') -' + px.toFixed(1) + 'px -' + py.toFixed(1) + 'px/' + bw.toFixed(1) + 'px ' + bh.toFixed(1) + 'px no-repeat"></span>';
  }
  var filas = huecos.map(function(x, i){
    if (x.vacio) return '<div class="rv" data-i="' + i + '" data-vacio="1" style="display:flex;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid var(--line);color:var(--mut)"><b style="width:34px;text-align:center">' + esc(x.pos) + '</b>' + recorte(x) + ' Hueco vacío</div>';
    var euro = x.ambito !== "mundo", dudosa = x.seguro === "baja" || x.seguro === "media" || !x.pais || !x.anio;
    var v = +x.valor;
    return '<div class="rv" data-i="' + i + '" style="display:flex;gap:10px;align-items:flex-start;padding:10px 0;border-bottom:1px solid var(--line)' + (dudosa ? ';background:light-dark(#fff8e6,#2e2610);border-radius:10px;padding:10px 8px' : '') + '">' +
      '<b style="width:34px;text-align:center;padding-top:20px">' + esc(x.pos) + '</b>' + recorte(x) +
      '<div style="flex:1;display:grid;grid-template-columns:repeat(auto-fit,minmax(110px,1fr));gap:8px">' +
        '<label style="font-size:12px;color:var(--mut)">País<input class="rv_pais" list="rv_paises" value="' + esc(x.pais || "") + '" placeholder="' + (x.cara === "comun" ? "Cara común: ¿?" : "") + '"></label>' +
        (euro ? '<label style="font-size:12px;color:var(--mut)">Valor<select class="rv_valor">' + valores.map(function(w){ return '<option value="' + w + '"' + (w === v ? " selected" : "") + '>' + (w < 1 ? Math.round(w * 100) + " c" : w + " €") + '</option>'; }).join("") + '</select></label>'
              : '<label style="font-size:12px;color:var(--mut)">Valor<input class="rv_valor" value="' + esc(x.valor == null ? "" : x.valor) + '"></label><label style="font-size:12px;color:var(--mut)">Moneda<input class="rv_unidad" value="' + esc(x.unidad || "") + '"></label>') +
        '<label style="font-size:12px;color:var(--mut)">Año<input class="rv_anio" inputmode="numeric" value="' + esc(x.anio || "") + '" placeholder="¿?"></label>' +
        '<label style="font-size:12px;color:var(--mut)">Ceca<input class="rv_ceca" value="' + esc(x.ceca || "") + '" maxlength="1" placeholder="—"></label>' +
        '<label style="font-size:12px;color:var(--mut);grid-column:span 2">Tema<input class="rv_tema" value="' + esc(x.tema || "") + '" placeholder="Si es conmemorativa"></label>' +
        '<label class="chk"><input type="checkbox" class="rv_conm"' + (x.conmemorativa ? " checked" : "") + '> Conmem.</label>' +
        '<label class="chk"><input type="checkbox" class="rv_ok" checked> Guardar</label>' +
        '<div class="rv_info nota" style="grid-column:1/-1;font-size:13px">' + (x.duda ? "🤔 " + esc(x.duda) : "") + '</div>' +
      '</div></div>';
  }).join("");
  var n = huecos.filter(function(x){ return !x.vacio; }).length;
  ventana('<h2 style="font-size:24px">' + esc(sitio.album) + ' · hoja ' + esc(sitio.hoja) + '</h2>' +
    '<p class="estado" style="margin-top:6px">He visto <b>' + n + '</b> moneda' + (n === 1 ? '' : 's') + '. Las de fondo amarillo tienen algo que no se ve bien: míralas en la moneda. Corrige lo que haga falta y guarda.</p>' +
    paisesDL + '<div id="rv_lista">' + filas + '</div>',
    [["Otra foto", "", fotoHoja], ["Cancelar", "", cerrar], ["Guardar la hoja", "fuerte", guardar]]);
  function leer(row){
    var x = huecos[+row.dataset.i], euro = x.ambito !== "mundo", q = function(c){ return row.querySelector(c); };
    var vv = q(".rv_valor").value.replace(",", ".").trim(), pais = paisBueno(q(".rv_pais").value);
    var p = {id: uid(), tipo: "moneda", ambito: euro ? "euro" : "mundo", pais: pais, anio: q(".rv_anio").value.replace(/\D/g, "").slice(0, 4),
      valor: vv === "" ? "" : (isNaN(+vv) ? vv : +vv), cantidad: 1, conmemorativa: q(".rv_conm").checked, notas: q(".rv_tema").value.trim(), tengo: true,
      caja: false, repe: false, album: sitio.album, hoja: sitio.hoja, pos: x.pos, alta: new Date().toISOString().slice(0, 10)};
    if (euro) { p.unidad = "euro"; p.divisa = "Euro"; } else { p.unidad = q(".rv_unidad").value.trim(); p.divisa = p.unidad; }
    var ce = q(".rv_ceca").value.trim().toUpperCase();
    p.ceca = conCeca(p.pais, p.ambito) && CECAS.indexOf(ce) >= 0 ? ce : "";
    return p;
  }
  /* Aviso de las que ya tienes, igual que al añadir a mano */
  function verYa(){
    document.querySelectorAll("#rv_lista .rv:not([data-vacio])").forEach(function(row){
      var p = leer(row), info = row.querySelector(".rv_info"), x = huecos[+row.dataset.i];
      var ya = p.pais && p.valor !== "" ? libro.piezas.filter(function(o){ return o.tengo !== false && iguales(p, o) && !(norm(o.album) === norm(p.album) && String(o.hoja) === String(p.hoja) && String(o.pos) === String(p.pos)); }) : [];
      info.innerHTML = (x.duda ? "🤔 " + esc(x.duda) : "") + (ya.length ? (x.duda ? "<br>" : "") + '⚠️ <b>Repetida:</b> ya la tienes en ' + ya.map(function(o){ return "<b>" + esc(donde(o) || "sin sitio") + "</b>"; }).join(", ") : "");
    });
  }
  $("#rv_lista").addEventListener("input", verYa); $("#rv_lista").addEventListener("change", verYa); verYa();
  function guardar(){
    var bien = 0, falta = 0, ya = 0;
    document.querySelectorAll("#rv_lista .rv:not([data-vacio])").forEach(function(row){
      if (!row.querySelector(".rv_ok").checked) return;
      var p = leer(row);
      if (!p.pais || p.valor === "" || p.valor == null) { falta++; row.style.outline = "2px solid var(--red)"; return; }
      /* Si esa posición ya estaba puesta con la misma moneda, no se duplica */
      var igual = libro.piezas.find(function(o){ return !o.caja && !o.repe && norm(o.album) === norm(p.album) && String(o.hoja) === String(p.hoja) && String(o.pos) === String(p.pos) && iguales(o, p); });
      if (igual) { ya++; row.querySelector(".rv_ok").checked = false; return; }
      libro.piezas.push(p); bien++; row.querySelector(".rv_ok").checked = false; row.style.opacity = ".45";
    });
    if (bien) { var aj = libro.ajustes; aj.ultimoAlbum = sitio.album; aj.ultimaHoja = sitio.hoja; aj.ultimoCaja = false; guardarTodo(); pintar(); }
    if (falta) { aviso("Guardadas " + bien + ". Faltan " + falta + " sin país o valor (en rojo): ponlo o quita «Guardar»."); return; }
    cerrar(); aviso("Hoja " + sitio.hoja + " de " + sitio.album + ": " + bien + " moneda" + (bien === 1 ? "" : "s") + " guardada" + (bien === 1 ? "" : "s") + (ya ? " (" + ya + " ya estaban)" : "") + ".");
  }
}
(function(){
  var mb = $("#manoBtn"); if (!mb || $("#fotoHojaBtn")) return;
  var b = document.createElement("button"); b.className = "btn"; b.id = "fotoHojaBtn"; b.type = "button";
  b.style.cssText = "width:100%;margin-top:8px;font-size:16px;padding:14px;border-radius:16px";
  b.textContent = "📷 Hoja del álbum con foto";
  mb.parentNode.insertBefore(b, mb.nextSibling);
  b.addEventListener("click", fotoHoja);
})();
pintar();
})();
