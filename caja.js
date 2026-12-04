/* ══════════════════════════════════════════════════════════════════
   CAJA — el cierre diario del restaurante
   ══════════════════════════════════════════════════════════════════
   El parte de cada día, con los mismos conceptos de siempre:

     Visas         cobrado con tarjeta
     Efectivo      cobrado en metálico
     Efec. real    el dinero que hay de verdad en el cajón, contado
     Pagos         lo que se paga de la caja
     C. amarilla   lo que hay dentro de la amarilla esa noche
     Fondo caja    lo que se deja de cambio para mañana
     Se saca       lo que se lleva quien cierra
     Sobra am.     lo que pasa del objetivo de la amarilla

   Al lado del efectivo hay sitio para el que se cuenta de verdad al
   cerrar. Son dos cosas distintas y por eso van en dos casillas: el
   efectivo es lo que se ha cobrado en metálico, y el real es lo que
   aparece al contar el cajón. La app enseña los dos y lo que baila
   entre ellos, pero no toca ninguno: las ventas siguen saliendo del
   efectivo de siempre, y el recuento se queda como lo que es, un
   recuento.

   El efectivo no se escribe: sabiendo qué parte de las ventas se cobra
   con tarjeta (80 % de partida, editable en Ajustes y también al lado
   del propio campo), sale solo a partir de las visas: con el 80 %, el
   20 % de lo cobrado con tarjeta. Las visas no se tocan ni se amplían,
   que son las del datáfono. Se puede escribir encima cuando un día no
   cuadre.
   Esa cifra no es dinero y en ningún sitio se enseña como si lo fuera:
   va apagada y con su procedencia escrita al lado. La que va en negrita
   es siempre la del recuento, que es la única que ha contado alguien.

   Pero el efectivo también se puede CUADRAR, y entonces no hay que
   suponer nada. Todo lo que se cobra en metálico acaba en uno de cuatro
   sitios: dentro de la amarilla, dentro de la registradora, pagado a
   alguien, o fuera de la caja porque alguien se lo llevó. Así que

     efectivo del día = lo que suben las dos cajas + pagos + lo que se saca

   Eso no es una estimación, es una identidad: con los cuatro apuntados,
   la cifra es la que es. Por eso «Se saca» tiene casilla propia — era el
   único de los cuatro que no se apuntaba, y sin él la cuenta no cierra.
   El día enseña las tres cifras del mismo dinero (el %, el recuento del
   cajón y esta) y lo que baila entre ellas.

   Y un apartado, «Sin retirar», para las temporadas en que el dinero se
   queda dentro porque no hay quien lo saque: esos días quedan agrupados
   en un tramo, con su fondo aparte y con lo que se ha ido quedando
   encima, que es lo que habrá que entregar. Ahí tampoco se suman
   recuentos: la cifra buena es la última noche menos el fondo.

   La caja amarilla es el fondo del negocio: 1.500 € (editable) que se
   van recuperando poco a poco. Cada noche se cuenta lo que hay dentro y
   se anota, así que es un RECUENTO, no una entrega del día. Sumar los
   recuentos de varios días da una cifra que no existe en ninguna parte
   y no cuadra con nada. Por eso, aquí, la amarilla nunca se suma: el
   saldo es el último recuento anotado, y en el mes y en el año se
   enseña el recuento de cierre.

   Los datos los guarda sync.js en el repositorio privado.
   ══════════════════════════════════════════════════════════════════ */
(function(){
"use strict";

var CLAVE = "caja.libro.v1";

function p2(n){ return (n<10?"0":"")+n; }
function hoyISO(){ var d=new Date(); return d.getFullYear()+"-"+p2(d.getMonth()+1)+"-"+p2(d.getDate()); }
function uid(){ return Date.now().toString(36)+Math.random().toString(36).slice(2,7); }

function libroVacio(){
  return {
    v:1, actualizado:new Date().toISOString(),
    ajustes:{ nombre:"", objetivoAmarilla:1500, fondoHabitual:0, pctVisa:80,
              gente:[] },      /* {id, nombre, telefono} — a quien va el parte */
    dias:[],          /* {id, fecha, visa, efectivo, efectivoReal, gastos, detalle:[…],
                         aAmarilla, fondoCaja, retirado, nota} */
    aportaciones:[],  /* {id, fecha, importe, motivo} — dinero que entra sin ser de la caja */
    retiradas:[],     /* {id, fecha, importe, motivo} — dinero que sale de la amarilla */
    tramos:[],        /* {id, desde, hasta, motivo, entregado, fechaEntrega} — dias sin retirar */
    adelantos:[]      /* {id, fecha, quien, importe, motivo, tipo:"pone"|"devuelve"} — dinero propio
                         que alguien pone para pagar pedidos y que la caja le devuelve luego */
  };
}

var libro = libroVacio();
var ui = { vista:"dia", dia:hoyISO(), mes:hoyISO().slice(0,7), anio:hoyISO().slice(0,4),
           compMide:"ventas" };

/* ── Dinero y fechas ──────────────────────────────────────────── */
function r2(n){ return Math.round((n+Number.EPSILON)*100)/100; }
function eur(n){ return (n||0).toLocaleString("es-ES",{minimumFractionDigits:2,maximumFractionDigits:2})+" €"; }
function num(n,d){ d=d||0; return (n||0).toLocaleString("es-ES",{minimumFractionDigits:d,maximumFractionDigits:d}); }
var MESES=["enero","febrero","marzo","abril","mayo","junio","julio","agosto",
           "septiembre","octubre","noviembre","diciembre"];
var DIAS=["domingo","lunes","martes","miércoles","jueves","viernes","sábado"];
function mesLargo(ym){ if(!ym) return ""; var a=ym.split("-"); return MESES[+a[1]-1]+" "+a[0]; }
function dmy(iso){ if(!iso) return ""; var a=iso.split("-"); return a[2]+"/"+a[1]+"/"+a[0]; }
function diaSemana(iso){ return DIAS[new Date(iso+"T12:00:00").getDay()]; }
function esc(s){ return String(s==null?"":s).replace(/[&<>"']/g,function(c){
  return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]; }); }

/* ── Guardado ─────────────────────────────────────────────────── */
function guardar(){
  libro.actualizado=new Date().toISOString();
  try{ localStorage.setItem(CLAVE, JSON.stringify(libro)); }catch(e){}
}
function cargar(){
  try{
    var crudo=localStorage.getItem(CLAVE);
    if(!crudo) return;
    var d=JSON.parse(crudo);
    if(!d || typeof d!=="object") return;
    var base=libroVacio();
    Object.keys(base).forEach(function(k){ if(d[k]===undefined) d[k]=base[k]; });
    if(!d.ajustes) d.ajustes=base.ajustes;
    if(d.ajustes.objetivoAmarilla==null) d.ajustes.objetivoAmarilla=1500;
    if(d.ajustes.pctVisa==null) d.ajustes.pctVisa=80;
    libro=d;
  }catch(e){}
}

/* ── Aviso flotante ───────────────────────────────────────────── */
var relojAviso=null;
function avisar(mensaje, malo){
  var viejo=document.querySelector(".aviso-flotante"); if(viejo) viejo.remove();
  var a=document.createElement("div");
  a.className="aviso-flotante"+(malo?" malo":"");
  a.textContent=mensaje;
  document.body.appendChild(a);
  clearTimeout(relojAviso);
  relojAviso=setTimeout(function(){ a.remove(); }, malo?5000:2600);
}

/* ── Ventana ──────────────────────────────────────────────────── */
function abrirVentana(titulo, cuerpoHTML, alGuardar, opciones){
  opciones=opciones||{};
  var vieja=document.getElementById("dlg"); if(vieja) vieja.remove();
  var d=document.createElement("dialog"); d.id="dlg";
  d.innerHTML='<div class="dlg-cab"><h3>'+esc(titulo)+'</h3>'+
              '<button class="btn suave" data-x>Cerrar</button></div>'+
              '<div class="dlg-cuerpo">'+cuerpoHTML+'</div>'+
              '<div class="dlg-pie"><button class="btn" data-x>Cancelar</button>'+
              '<button class="btn '+(opciones.malo?"malo":"fuerte")+'" data-ok>'+
              esc(opciones.aceptar||"Guardar")+'</button></div>';
  document.body.appendChild(d);
  d.querySelectorAll("[data-x]").forEach(function(b){
    b.addEventListener("click", function(){ d.close(); d.remove(); });
  });
  d.querySelector("[data-ok]").addEventListener("click", function(){
    if(alGuardar()===true) return;
    d.close(); d.remove();
  });
  d.addEventListener("keydown", function(e){
    if(e.key==="Enter" && e.target.tagName==="INPUT"){ e.preventDefault(); d.querySelector("[data-ok]").click(); }
  });
  d.showModal();
  var primero=d.querySelector("input,select,textarea"); if(primero) primero.focus();
}
function confirmar(titulo, cuerpo, alAceptar, opciones){
  opciones=opciones||{};
  abrirVentana(titulo, cuerpo, function(){ alAceptar(); },
               {aceptar:opciones.aceptar||"Aceptar", malo:opciones.malo});
}
function contarDias(){ return (libro.dias||[]).length; }
function contarHojas(){ return Object.keys(libro.hojas||{}).length; }
function pesoHojas(){
  var letras=Object.keys(libro.hojas||{}).reduce(function(s,k){
    return s+String(libro.hojas[k]||"").length; },0);
  var bytes=Math.round(letras*0.75);   /* base64 abulta un tercio */
  return bytes>1048576 ? num(bytes/1048576,1)+" MB" : num(bytes/1024,0)+" kB";
}
function plural(n, uno, varios){ return n+" "+(n===1?uno:varios); }
/* elige la frase entera, para que concuerden el verbo y el artículo */
function segunCuantos(n, uno, varios){ return n===1 ? uno : varios; }
/* elige la frase entera según sean uno o varios, para que concuerden
   el verbo y el artículo */
function conArticulo(n, uno, varios){ return n===1 ? uno : varios; }
function contarMovimientos(){
  return (libro.aportaciones||[]).length + (libro.retiradas||[]).length;
}
function valor(id){ var e=document.getElementById(id); return e?e.value.trim():""; }
function numero(id){ var e=document.getElementById(id); return e?(+e.value||0):0; }

/* ══════════════════════════════════════════════════════════════
   CUENTAS
   ══════════════════════════════════════════════════════════════ */
function diaDe(fecha){
  return (libro.dias||[]).filter(function(d){ return d.fecha===fecha; })[0] || null;
}
function totalGastos(d){
  if(!d) return 0;
  if((d.detalle||[]).length) return r2(d.detalle.reduce(function(s,g){ return s+(+g.importe||0); },0));
  return +d.gastos||0;
}
/* El sobrante lo cuenta el, no la app: es lo que hay en la mano al
   cerrar. La cuenta se sigue haciendo, pero solo para dos cosas: sugerir
   una cifra al anotar, y avisar si lo contado no cuadra con ella. */
function sobranteAnotado(d){
  return (d && d.sobrante!=null && d.sobrante!=="") ? r2(+d.sobrante) : null;
}
function cuentasDia(d){
  if(!d) return {visa:0, efectivo:0, gastos:0, ventas:0, neto:0, fondoTotal:0,
                 efectivoPrevisto:0, difEfectivo:0,
                 efectivoReal:0, hayReal:false, difReal:0,
                 retirado:0, hayRetirado:false,
                 amarilla:0, fondo:0, sobrante:0, sobranteCuenta:0, descuadre:0};
  var visa=+d.visa||0, efectivo=+d.efectivo||0;
  var gastos=totalGastos(d), amarilla=+d.aAmarilla||0;
  var fondo=+d.fondoCaja||0;
  var neto=r2(efectivo-gastos);
  /* Las visas son las visas: lo que dice el datáfono, y ahí no se toca
     nada. El metálico que tendría que haber es ese mismo dinero por el
     resto del porcentaje —con el 80 %, el 20 % de las visas—, y es una
     referencia para ver de un vistazo si falta dinero, no una cuenta
     exacta: hay días que se sale de la media. */
  var pct=pctVisa();
  var hayPct=(pct>0 && pct<100);
  var previsto=hayPct ? r2(visa*(100-pct)/100) : 0;
  /* El sobrante es lo que entra en la amarilla por encima del objetivo:
     cuando ya están los 1500, lo demás sobra. Se sigue pudiendo escribir
     a mano, y entonces manda lo escrito. */
  var cuenta=objetivoAmarilla()>0 ? r2(Math.max(0, amarilla-objetivoAmarilla())) : 0;
  var anotado=sobranteAnotado(d);
  /* El efectivo real es un recuento, así que se distingue el «no lo he
     contado» del «he contado cero»: sin nada escrito, no hay cifra y no
     se compara con nada. */
  var real=(d.efectivoReal!=null && d.efectivoReal!=="") ? r2(+d.efectivoReal||0) : null;
  /* Lo que se lleva quien cierra. Vacío es «no lo he apuntado», que no es
     lo mismo que «no saqué nada»: sin ese dato la caja no cuadra, y más
     vale que se vea el hueco que dar un cero por bueno. */
  var llevado=(d.retirado!=null && d.retirado!=="") ? r2(+d.retirado||0) : null;
  return {
    /* El fondo de caja son los dos sitios juntos: lo que se aparta a la
       amarilla y lo que se deja en la registradora para el cambio. */
    fondoTotal:r2(amarilla+fondo),
    visa:visa, efectivo:efectivo, gastos:gastos,
    ventas:r2(visa+efectivo),
    neto:neto,                    /* lo que queda tras los pagos */
    efectivoPrevisto:previsto,    /* lo que tocaria en metalico segun el % */
    difEfectivo:hayPct ? r2(efectivo-previsto) : 0,
    efectivoReal:(real==null?0:real),   /* lo contado en el cajon */
    hayReal:(real!=null),
    difReal:(real==null?0:r2(real-efectivo)),
    retirado:(llevado==null?0:llevado),  /* lo que salio de la caja al cerrar */
    hayRetirado:(llevado!=null),
    amarilla:amarilla,
    fondo:fondo,                  /* lo que se deja de cambio */
    sobrante:(anotado!=null?anotado:cuenta),
    sobranteCuenta:cuenta,        /* lo que saldria por la cuenta */
    descuadre:(anotado!=null?r2(anotado-cuenta):0)
  };
}
function diasDe(prefijo){
  return (libro.dias||[]).filter(function(d){ return (d.fecha||"").indexOf(prefijo)===0; })
                         .sort(function(a,b){ return a.fecha.localeCompare(b.fecha); });
}
/* Aquí no entran ni la amarilla ni el cambio de la registradora: son el
   recuento de una noche, y el total de un mes de recuentos no significa
   nada. Para el saldo del periodo está recuentoHasta(). */
function sumaCuentas(dias){
  var t={visa:0, efectivo:0, gastos:0, ventas:0, neto:0,
         efectivoPrevisto:0, difEfectivo:0,
         efectivoReal:0, difReal:0,
         sobrante:0, sobranteCuenta:0, descuadre:0,
         dias:dias.length};
  dias.forEach(function(d){
    var c=cuentasDia(d);
    Object.keys(t).forEach(function(k){ if(k!=="dias") t[k]=r2(t[k]+c[k]); });
  });
  return t;
}

/* La caja amarilla es un recuento, no una suma: cada día se anota lo que
   hay dentro, igual que en la hoja de papel. Antes la app iba sumando lo
   de todos los días y salía una cifra que no existía en ninguna parte.

   Por eso lo que hay guardado es, sencillamente, lo último que se anotó. */
/* El último recuento anotado hasta el final de un periodo ("2026",
   "2026-03" o vacío para todo). Si dentro del periodo no se contó ningún
   día, vale el de antes: el dinero sigue en la caja aunque nadie lo haya
   apuntado ese mes. Nunca suma nada. */
function recuentoHasta(prefijo){
  var fin=(prefijo||"")+"\uffff";
  var candidatos=(libro.dias||[]).filter(function(d){
    return d.aAmarilla!=null && d.aAmarilla!=="" && (d.fecha||"")<fin;
  }).sort(function(a,b){ return a.fecha.localeCompare(b.fecha); });
  return candidatos.length ? candidatos[candidatos.length-1] : null;
}
function ultimoDiaConAmarilla(){ return recuentoHasta(""); }
function amarillaGuardado(){
  var d=ultimoDiaConAmarilla();
  return d ? r2(+d.aAmarilla||0) : 0;
}
function fechaAmarilla(){
  var d=ultimoDiaConAmarilla();
  return d ? d.fecha : null;
}
/* Las entradas y salidas de fuera se siguen apuntando como historial, pero
   ya no mueven el saldo: el saldo es el recuento del día. */
function amarillaDeFuera(){
  return r2((libro.aportaciones||[]).reduce(function(s,a){ return s+(+a.importe||0); },0));
}
function amarillaSacado(){
  return r2((libro.retiradas||[]).reduce(function(s,r){ return s+(+r.importe||0); },0));
}
function objetivoAmarilla(){ return +libro.ajustes.objetivoAmarilla || 0; }

/* ── Tramos sin retirar ─────────────────────────────────────────
   Hay temporadas en que no se saca nada: el jefe no está y el dinero se
   va quedando dentro hasta que vuelva o diga. Un tramo son esos días
   juntos, apartados del resto, con su fondo y todo lo que se ha ido
   quedando encima.

   Un tramo no mueve ni un euro: los días siguen siendo los mismos y la
   amarilla sigue siendo el recuento de cada noche. Lo único que hace es
   agrupar y decir cuánto hay que entregar cuando vuelva. */
function tramosOrdenados(){
  return (libro.tramos||[]).slice().sort(function(a,b){
    return (b.desde||"").localeCompare(a.desde||"");
  });
}
function tramoAbierto(){
  return (libro.tramos||[]).filter(function(t){ return !t.hasta; })[0] || null;
}
/* El tramo que cubre un día, si lo hay: sirve para avisar al anotar. */
function tramoDe(fecha){
  return (libro.tramos||[]).filter(function(t){
    return (t.desde||"")<=fecha && (!t.hasta || fecha<=t.hasta);
  })[0] || null;
}
function diasDelTramo(t){
  if(!t) return [];
  var desde=t.desde||"", hasta=t.hasta||"\uffff";
  return (libro.dias||[]).filter(function(d){
    var f=d.fecha||"";
    return f>=desde && f<=hasta;
  }).sort(function(a,b){ return a.fecha.localeCompare(b.fecha); });
}
/* El último recuento anotado ANTES de una fecha: con cuánto empezó el
   tramo, para ver lo que ha subido desde entonces. */
function recuentoAntesDe(fecha){
  var previos=(libro.dias||[]).filter(function(d){
    return d.aAmarilla!=null && d.aAmarilla!=="" && (d.fecha||"")<fecha;
  }).sort(function(a,b){ return a.fecha.localeCompare(b.fecha); });
  return previos.length ? previos[previos.length-1] : null;
}
/* OJO con la tentación de sumar aquí el sobrante de cada día. Cuando el
   dinero se saca a diario, cada sobrante es una entrega suelta y sumarlos
   tiene sentido: es lo que hace el mes. Pero en un tramo no se saca nada,
   así que la amarilla va subiendo y el sobrante de cada noche ya lleva
   dentro el de las anteriores. Sumarlos contaría el mismo dinero muchas
   veces. Aquí la cifra buena es el nivel: lo que hay dentro la última
   noche, menos el fondo. */
function cuentasTramo(t){
  var dias=diasDelTramo(t);
  var s=sumaCuentas(dias);
  var conRecuento=dias.filter(function(d){ return d.aAmarilla!=null && d.aAmarilla!==""; });
  var ultimo=conRecuento.length ? conRecuento[conRecuento.length-1] : null;
  var previo=recuentoAntesDe(t.desde||"");
  var dentro=ultimo ? r2(+ultimo.aAmarilla||0) : null;
  var partida=previo ? r2(+previo.aAmarilla||0) : null;
  var fondo=objetivoAmarilla();
  return {
    dias:dias, nDias:dias.length, conRecuento:conRecuento.length,
    ventas:s.ventas, gastos:s.gastos,
    fondo:fondo,
    dentro:dentro,                 /* el nivel de la ultima noche */
    fecha:ultimo?ultimo.fecha:null,
    partida:partida,               /* con cuanto empezo */
    encima:(dentro==null)?null:r2(Math.max(0, dentro-fondo)),
    subido:(dentro==null||partida==null)?null:r2(dentro-partida)
  };
}
/* Lo que ya se entregó de tramos cerrados, solo para el resumen. */
function entregadoEnTramos(){
  return r2((libro.tramos||[]).reduce(function(s,t){ return s+(+t.entregado||0); },0));
}
/* Qué parte de las ventas se cobra con tarjeta, de media. De ahí sale el
   efectivo que debería haber. */
function pctVisa(){
  var p=+libro.ajustes.pctVisa;
  return (isFinite(p) && p>0 && p<100) ? p : 0;
}
/* ── El % de visas de verdad ───────────────────────────────────────
   El de Ajustes lo pone él y es el que se usa para rellenar el efectivo:
   aquí no se toca, ni se guarda nada. Esto es sólo para mirar: las visas
   del datáfono partido por las visas más el efectivo CONTADO. Con el
   efectivo que pone la app no vale, porque sale del propio porcentaje y
   devolvería siempre el mismo número.
   Tampoco va en el parte de WhatsApp: textoDia() no lo usa. */
function pctVisaReal(visa, efectivo){
  visa=+visa||0; efectivo=+efectivo||0;
  var total=r2(visa+efectivo);
  if(visa<=0 || efectivo<0 || total<=0) return null;
  return r2(visa/total*100);
}
/* El de un día: con el recuento del cajón si lo hay y, si no, con el
   efectivo que sale de las cajas. Un 0 contado en un día con visas es
   «sin contar», como en el resto de la app. */
function visaRealDia(fecha){
  var d=diaDe(fecha);
  if(!d) return null;
  var c=cuentasDia(d);
  if(c.visa<=0) return null;
  if(c.hayReal && c.efectivoReal>0.004)
    return {pct:pctVisaReal(c.visa, c.efectivoReal), efectivo:c.efectivoReal, origen:"cajon"};
  var q=cuadreDia(fecha);
  if(q && q.hay && q.efectivo>0.004)
    return {pct:pctVisaReal(c.visa, q.efectivo), efectivo:q.efectivo, origen:"cajas"};
  return null;
}
/* El de varios días juntos: sólo cuentan los días con el cajón contado,
   con sus visas y su efectivo; los demás no entran ni arriba ni abajo. */
function visaRealDe(dias){
  var visa=0, efectivo=0, n=0;
  (dias||[]).forEach(function(d){
    var c=cuentasDia(d);
    if(c.visa>0 && c.hayReal && c.efectivoReal>0.004){
      visa=r2(visa+c.visa); efectivo=r2(efectivo+c.efectivoReal); n++;
    }
  });
  if(!n) return null;
  return {pct:pctVisaReal(visa, efectivo), visa:visa, efectivo:efectivo, dias:n};
}
function casillaVisaReal(r, nota){
  return '<div class="cifra"><div class="k">% de visas real</div>'+
    '<div class="v">'+(r && r.pct!=null ? num(r.pct,1)+" %" : "—")+'</div>'+
    '<div class="n">'+nota+'</div></div>';
}
/* "faltan 40 €" / "sobran 12 €", que es como se mira de verdad. */
function textoDiferencia(dif){
  if(Math.abs(dif)<0.005) return "cuadra";
  return (dif<0 ? "faltan " : "sobran ")+eur(Math.abs(dif));
}
function colorDiferencia(dif){
  if(Math.abs(dif)<0.005) return "var(--ok)";
  return dif<0 ? "var(--malo)" : "var(--muted)";
}
function faltaAmarilla(){ return r2(Math.max(0, objetivoAmarilla()-amarillaGuardado())); }

/* Lo que sobra de la amarilla: lo que entra una vez que ya están los
   1500. Es la última columna de la hoja. */
function sobraAmarilla(d){
  /* Sin objetivo no hay nada por encima de lo que sobrar. Antes se
     restaba de cero y salía que sobraba todo lo que había dentro. */
  var objetivo=objetivoAmarilla();
  if(objetivo<=0) return 0;
  var am=(d && d.aAmarilla!=null && d.aAmarilla!=="") ? r2(+d.aAmarilla||0) : 0;
  return r2(Math.max(0, am-objetivo));
}


/* ── Cuadrar la caja ─────────────────────────────────────────
   El efectivo del día sacado del dinero que hay, no de un porcentaje.
   Todo lo que se cobra en metálico acaba en uno de cuatro sitios: dentro
   de la amarilla, dentro de la registradora, pagado a alguien, o fuera
   de la caja porque alguien se lo llevó. De ahí:

     efectivo = lo que suben las dos cajas + pagos + lo que se saca

   Es una identidad, no una estimación. Lo único que puede faltar es el
   último sumando, y por eso ahora tiene casilla. */
function efectivoPorCajas(v){
  /* Si a alguno de los dos días le falta el cambio de la registradora, se
     da por que no se movió. Ponerle un cero diría que la registradora
     amaneció vacía, y esa diferencia saldría como venta del día. */
  var subeFondo=(v.fondoHoy==null || v.fondoAyer==null) ? 0 : r2(v.fondoHoy-v.fondoAyer);
  return r2(r2(v.amHoy-v.amAyer) + subeFondo + v.pagos + v.retirado
            + v.sacadoFuera - v.aportadoFuera);
}
function fondoDe(d){
  return (d && d.fondoCaja!=null && d.fondoCaja!=="") ? r2(+d.fondoCaja||0) : null;
}
/* Las aportaciones y las retiradas mueven la amarilla sin ser dinero
   cobrado ni pagado ese día. En el cuadre hay que descontarlas, o el
   subidón —o el bajón— de la caja se leería como venta. */
function deFueraEn(fecha){
  var suma=function(lista){
    return r2((lista||[]).filter(function(x){ return (x.fecha||"")===fecha; })
                         .reduce(function(t,x){ return t+(+x.importe||0); },0));
  };
  return { aportado:suma(libro.aportaciones), sacado:suma(libro.retiradas) };
}
/* El cuadre de un día. Devuelve siempre algo: cuando no se puede hacer la
   cuenta, dice qué falta, que es más útil que un hueco. */
function cuadreDia(fecha){
  var d=diaDe(fecha);
  if(!d) return null;
  var c=cuentasDia(d);
  var previo=recuentoAntesDe(fecha);
  /* En un tramo sin retirar no sale nada por definición, así que ahí el
     cero no hace falta apuntarlo. */
  var enTramo=!!tramoDe(fecha);
  var fuera=deFueraEn(fecha);
  var q={ hay:false, falta:"", previo:previo?previo.fecha:null, enTramo:enTramo,
          pagos:c.gastos, retirado:c.retirado, hayRetirado:(c.hayRetirado||enTramo),
          subeAmarilla:0, subeFondo:0, fondoSupuesto:false, cambioAnoche:null,
          aportado:fuera.aportado, sacadoFuera:fuera.sacado, efectivo:0 };
  if(d.aAmarilla==null || d.aAmarilla===""){ q.falta="el recuento de la amarilla de esta noche"; return q; }
  if(!previo){ q.falta="un cierre anterior con el que comparar; éste es el primero que hay"; return q; }
  if(!q.hayRetirado){ q.falta="apuntar lo que se saca al cerrar"; return q; }

  var fondoHoy=fondoDe(d), fondoAyer=fondoDe(previo);
  q.subeAmarilla=r2((+d.aAmarilla||0)-(+previo.aAmarilla||0));
  q.subeFondo=(fondoHoy==null||fondoAyer==null) ? 0 : r2(fondoHoy-fondoAyer);
  q.fondoSupuesto=(fondoHoy==null||fondoAyer==null);
  q.cambioAnoche=fondoAyer;
  q.efectivo=efectivoPorCajas({
    amHoy:r2(+d.aAmarilla||0), amAyer:r2(+previo.aAmarilla||0),
    fondoHoy:fondoHoy, fondoAyer:fondoAyer,
    pagos:q.pagos, retirado:q.retirado,
    sacadoFuera:q.sacadoFuera, aportadoFuera:q.aportado
  });
  q.hay=true;
  return q;
}

/* ── El % de visa, medido en vez de supuesto ──────────────────────
   En los días sin retirar no sale un euro de la caja, así que el efectivo
   de ese trecho sale entero de lo que han subido las dos cajas más lo
   pagado: sin ninguna incógnita. Y las visas son las del datáfono,
   exactas. De las dos juntas sale la proporción de verdad.

   Ojo con qué número se guarda en Ajustes: la app no calcula el efectivo
   como un trozo de la venta, sino como un tanto por ciento DE LAS VISAS
   —con el 80 puesto, el 20 % de las visas—. Así que el que hay que
   guardar es 100 menos lo que entra en metálico por cada 100 € de visa.
   La proporción de verdad sobre la venta va aparte, para mirarla. */
function medidoEntre(previo, ultimo){
  if(!previo || !ultimo || (previo.fecha||"")>=(ultimo.fecha||"")) return null;
  var dias=(libro.dias||[]).filter(function(d){
    return (d.fecha||"")>previo.fecha && (d.fecha||"")<=ultimo.fecha;
  });
  if(!dias.length) return null;
  var visas=0, pagos=0, sacado=0, aportadoF=0, sacadoF=0, sinApuntar=0;
  dias.forEach(function(d){
    var c=cuentasDia(d), f=deFueraEn(d.fecha);
    visas=r2(visas+c.visa); pagos=r2(pagos+c.gastos); sacado=r2(sacado+c.retirado);
    aportadoF=r2(aportadoF+f.aportado); sacadoF=r2(sacadoF+f.sacado);
    if(!c.hayRetirado && !tramoDe(d.fecha)) sinApuntar++;
  });
  var efectivo=efectivoPorCajas({
    amHoy:r2(+ultimo.aAmarilla||0), amAyer:r2(+previo.aAmarilla||0),
    fondoHoy:fondoDe(ultimo), fondoAyer:fondoDe(previo),
    pagos:pagos, retirado:sacado, sacadoFuera:sacadoF, aportadoFuera:aportadoF
  });
  var ventas=r2(visas+efectivo);
  var vale=(visas>0 && efectivo>=0 && ventas>0 && sinApuntar===0);
  return {
    desde:previo.fecha, hasta:ultimo.fecha, nDias:dias.length, sinApuntar:sinApuntar,
    visas:visas, efectivo:efectivo, ventas:ventas, pagos:pagos, vale:vale,
    /* metálico que entra por cada 100 € de visa */
    porVisa:vale ? r2(efectivo/visas*100) : null,
    /* lo que hay que guardar en Ajustes para que la cuenta de la app salga */
    ajuste:vale ? r2(100-efectivo/visas*100) : null,
    /* y lo que de verdad va en visa, sobre el total de la venta */
    enVisa:vale ? r2(visas/ventas*100) : null
  };
}
function ultimoConRecuento(dias){
  var con=(dias||[]).filter(function(d){ return d.aAmarilla!=null && d.aAmarilla!==""; })
                    .sort(function(a,b){ return a.fecha.localeCompare(b.fecha); });
  return con.length ? con[con.length-1] : null;
}
function medidoTramo(t){
  if(!t) return null;
  return medidoEntre(recuentoAntesDe(t.desde||""), ultimoConRecuento(diasDelTramo(t)));
}
/* Todos los tramos juntos: cuantos más días, mejor la media. */
function medidoEnTramos(){
  var visas=0, efectivo=0, nDias=0, tramos=0;
  (libro.tramos||[]).forEach(function(t){
    var m=medidoTramo(t);
    if(!m || !m.vale) return;
    visas=r2(visas+m.visas); efectivo=r2(efectivo+m.efectivo);
    nDias+=m.nDias; tramos++;
  });
  var ventas=r2(visas+efectivo);
  if(!tramos || visas<=0 || ventas<=0) return null;
  return { visas:visas, efectivo:efectivo, ventas:ventas, nDias:nDias, tramos:tramos,
           vale:true, porVisa:r2(efectivo/visas*100),
           ajuste:r2(100-efectivo/visas*100), enVisa:r2(visas/ventas*100) };
}
/* ══════════════════════════════════════════════════════════════
   ARMAZÓN
   ══════════════════════════════════════════════════════════════ */
var APARTADOS=[
  {id:"dia",      nombre:"Día"},
  {id:"mes",      nombre:"Mes"},
  {id:"anio",     nombre:"Año"},
  {id:"cuadrante", nombre:"Cuadrante"},
  {id:"comparar", nombre:"Comparar"},
  {id:"amarilla", nombre:"Caja amarilla"},
  {id:"tramos",   nombre:"Sin retirar"},
  {id:"adelantos", nombre:"Dinero adelantado"},
  {id:"ajustes",  nombre:"Ajustes"}
];

function pintar(){
  var root=document.getElementById("root");
  root.innerHTML=
    '<nav class="rail">'+
      '<div class="marca"><span class="nom">Caja</span>'+
        '<span class="sub">'+esc(libro.ajustes.nombre||"Restaurante")+'</span></div>'+
      APARTADOS.map(function(a){
        return '<button class="nav" data-ir="'+a.id+'" aria-current="'+(ui.vista===a.id)+'">'+
               '<span>'+a.nombre+'</span></button>';
      }).join("")+
      '<div class="pie-rail">'+
        '<div id="sync-estado" style="font-size:11.5px;color:var(--muted)"></div>'+
        '<a href="index.html">&larr; Escritorio</a>'+
      '</div>'+
    '</nav>'+
    '<main id="main"></main>';

  root.querySelectorAll("[data-ir]").forEach(function(b){
    b.addEventListener("click", function(){ ui.vista=b.getAttribute("data-ir"); pintar(); });
  });
  if(window.Sync && Sync.mostrarEstadoEn) Sync.mostrarEstadoEn(document.getElementById("sync-estado"));

  var main=document.getElementById("main");
  ({dia:verDia, mes:verMes, anio:verAnio, cuadrante:verCuadrante, comparar:verComparar, amarilla:verAmarilla,
    tramos:verTramos, adelantos:verAdelantos, ajustes:verAjustes})[ui.vista](main);
}

function cabecera(titulo, sub, derecha){
  return '<div class="cabecera"><div><h1>'+esc(titulo)+'</h1>'+
         (sub?'<p>'+sub+'</p>':"")+'</div>'+
         '<div style="display:flex;gap:9px;flex-wrap:wrap;align-items:end">'+(derecha||"")+'</div></div>';
}

/* ══════════════════════════════════════════════════════════════
   DÍA
   ══════════════════════════════════════════════════════════════ */
function verDia(main){
  var d=diaDe(ui.dia);
  var c=cuentasDia(d);
  /* Si el efectivo escrito es el que salía por el %, no hay nada
     que contar: la cifra ya lo dice todo. */
  var difPct = !!pctVisa() && c.visa>0 && Math.abs(c.difEfectivo)>=0.005;
  var vr=visaRealDia(ui.dia);
  /* Aquí se enseñaba SIEMPRE el último recuento de todos, sin fecha:
     abrías cualquier día —el 2, el 6, el de hace un mes— y salía el
     mismo número, uno que a lo mejor se contó una semana después. De ahí
     la pregunta: «me sale cada día 400 y no sé de qué son».

     Ahora sale lo que había en la amarilla ESE día: el último recuento
     de ese día o de antes, y con su fecha puesta, que es lo que faltaba
     para que la cifra se explique sola. */
  /* Sólo cuenta un recuento del mismo mes: lo de otros meses no sale
     en esta pantalla. */
  var regAmarilla=recuentoHasta(ui.dia);
  if(regAmarilla && regAmarilla.fecha.slice(0,7)!==ui.dia.slice(0,7)) regAmarilla=null;
  var guardado=regAmarilla ? r2(+regAmarilla.aAmarilla||0) : 0;
  var fechaGuardado=regAmarilla ? regAmarilla.fecha : null;
  var esDeHoy=(fechaGuardado===ui.dia);
  var falta=objetivoAmarilla()>0 ? r2(Math.max(0, objetivoAmarilla()-guardado)) : 0;

  main.innerHTML=
    (objetivoAmarilla()<=0
      ? '<div class="aviso-caja">La caja amarilla no tiene objetivo puesto, así que la app no '+
        'puede saber cuánto sobra. Ponlo en <strong>Caja amarilla → Cambiar objetivo</strong> '+
        '(los 1.500 € de siempre) y esta cuenta saldrá sola.</div>'
      : "")+
    cabecera("Cierre del "+dmy(ui.dia),
      esc(diaSemana(ui.dia).charAt(0).toUpperCase()+diaSemana(ui.dia).slice(1))+
      ". Anota lo cobrado y lo pagado; el reparto se calcula solo.",
      '<div class="campo"><label class="lbl" for="d_fecha">Día</label>'+
      '<input type="date" id="d_fecha" value="'+esc(ui.dia)+'"></div>'+
      '<button class="btn wa" id="d_wa">📱 Enviar por WhatsApp</button>')+

    /* Lo primero de todo, el formulario: es lo único que hay que tocar
       cada noche, y tenerlo al final obligaba a bajar toda la pantalla.
       Lo demás —las cifras, el cuadre, el papel y la amarilla— es para
       mirar, y va debajo. */
    '<div class="tarjeta" style="margin-bottom:16px">'+
      '<div class="tarjeta-cab"><h2>'+(d?"Editar el día":"Anotar el día")+'</h2>'+
        '<span class="pista">lo de cada noche</span></div>'+
      '<div class="tarjeta-cuerpo" id="formDia"></div></div>'+

    tarjetaAdelantosDia(ui.dia)+

    '<div class="cifras">'+
      '<div class="cifra"><div class="k">Ventas del día</div><div class="v acento">'+eur(c.ventas)+'</div>'+
        '<div class="n">visa + '+(pctVisa() && !difPct ? "el efectivo calculado" : "efectivo")+'</div></div>'+
      '<div class="cifra"><div class="k">Visa</div><div class="v">'+eur(c.visa)+'</div>'+
        '<div class="n">'+(c.ventas>0?num(c.visa/c.ventas*100,0)+"% del total":"—")+'</div></div>'+
      /* Aquí al lado había otra casilla, «Debería haber», con esta misma
         cuenta. Desde que el campo se rellena solo con el %, era la misma
         cifra escrita dos veces: sobraba. Se dice en ésta, y sólo hay algo
         que decir cuando la cifra puesta a mano no es la que salía. */
      '<div class="cifra"><div class="k">Efectivo</div>'+
        '<div class="v" style="color:var(--muted)">'+eur(c.efectivo)+'</div>'+
        '<div class="n"'+(difPct?' style="color:'+colorDiferencia(c.difEfectivo)+'"':"")+'>'+
        (!pctVisa()
          ? (c.ventas>0?num(c.efectivo/c.ventas*100,0)+"% del total":"—")
          : difPct
            ? "a mano · el "+num(100-pctVisa(),0)+"% de las visas serían "+eur(c.efectivoPrevisto)
            : "el "+num(100-pctVisa(),0)+"% de las visas")+'</div></div>'+
      /* Lo contado en el cajón. Sin contar no se enseña un cero, que
         sería decir que el cajón estaba vacío. */
      /* Ésta sí es dinero, así que es la que va con el color de la casa;
         la de al lado, la calculada, va apagada. */
      '<div class="cifra"><div class="k">Efectivo real</div>'+
        '<div class="v'+(c.hayReal?' acento':'')+'">'+
        (c.hayReal?eur(c.efectivoReal):"—")+'</div>'+
        '<div class="n"'+(c.hayReal?' style="color:'+colorDiferencia(c.difReal)+'"':"")+'>'+
        (c.hayReal
          ? esc(textoDiferencia(c.difReal))+(pctVisa()?" contra lo que da el %":" contra lo escrito")
          : "sin contar")+
        '</div></div>'+
      '<div class="cifra"><div class="k">Pagos</div><div class="v malo">'+eur(c.gastos)+'</div>'+
        '<div class="n">'+((d&&(d.detalle||[]).length)?d.detalle.length+" apuntes":"pagados de caja")+'</div></div>'+
      /* Sólo para mirar: no cambia el % puesto ni sale en el parte. */
      casillaVisaReal(vr, vr
        ? eur(c.visa)+" de visas de "+eur(r2(c.visa+vr.efectivo))+" vendidos ("+
          (vr.origen==="cajon" ? "visas + efectivo real" : "visas + efectivo de las cajas")+")"
        : "sale cuando escribes el efectivo real")+
    '</div>'+

    '<div class="tarjeta" style="margin-bottom:16px">'+
      '<div class="tarjeta-cab"><h2>El cierre del día</h2>'+
        '<span class="pista">Los recuentos los pones tú; la app no los inventa</span></div>'+
      '<div class="tarjeta-cuerpo">'+
        '<table style="max-width:520px"><tbody>'+
          /* Esta fila no es un recuento y el cartel de arriba dice que aquí
             no se inventa nada, así que va apagada y con su procedencia
             puesta: es la cuenta de la app, no dinero que haya contado
             nadie. Le habían preguntado qué eran 301 € de efectivo un día
             en que el cajón estaba vacío, y la pregunta era justa. */
          '<tr><td style="color:var(--muted)">Efectivo '+
            '<span style="font-size:12px">'+
            (pctVisa() && !difPct
              ? '(lo pone la app: el '+num(100-pctVisa(),0)+' % de las visas)'
              : '(escrito a mano)')+'</span></td>'+
            '<td class="num" style="color:var(--muted)">'+eur(c.efectivo)+'</td></tr>'+
          (c.hayReal
            ? '<tr><td><strong>Efectivo real</strong> <span style="color:var(--muted);font-size:12px">'+
              '(contado en el cajón)</span></td><td class="num"><strong>'+eur(c.efectivoReal)+'</strong>'+
              (Math.abs(c.difReal)>=0.005
                ? ' <span style="font-size:12px;color:'+colorDiferencia(c.difReal)+'">'+
                  esc(textoDiferencia(c.difReal))+'</span>'
                : '')+'</td></tr>'
            /* Sin recuento, antes la fila desaparecía y sólo quedaba la
               cifra inventada, que es como se lee por dinero. */
            : '<tr><td>Efectivo real <span style="color:var(--muted);font-size:12px">'+
              '(contado en el cajón)</span></td>'+
              '<td class="num" style="color:var(--muted)">sin contar</td></tr>')+
          '<tr><td>− Pagos</td><td class="num" style="color:var(--malo)">'+eur(c.gastos)+'</td></tr>'+
          '<tr style="border-top:1px solid var(--linea)"><td><strong>Queda tras los pagos</strong>'+
            '<span style="color:var(--muted);font-size:12px"> '+
            (c.hayReal?'(del contado)':'(de la cifra de la app)')+'</span></td>'+
            '<td class="num"><strong>'+
            eur(c.hayReal ? r2(c.efectivoReal-c.gastos) : c.neto)+'</strong></td></tr>'+
          '<tr><td>Caja amarilla <span style="color:var(--muted);font-size:12px">(lo que hay dentro)</span></td>'+
            '<td class="num" style="color:var(--amarilla)"><strong>'+eur(c.amarilla)+'</strong></td></tr>'+
          '<tr><td>Caja registradora <span style="color:var(--muted);font-size:12px">(el cambio que dejas)</span></td>'+
            '<td class="num"><strong>'+eur(c.fondo)+'</strong></td></tr>'+
          '<tr><td style="color:var(--muted)">Fondo de caja, las dos juntas</td>'+
            '<td class="num" style="color:var(--muted)">'+eur(c.fondoTotal)+'</td></tr>'+
          (Math.abs(c.descuadre)>=0.005
            ? '<tr><td style="color:var(--muted)">Por encima de '+eur(objetivoAmarilla())+' saldrían</td>'+
              '<td class="num" style="color:var(--muted)">'+eur(c.sobranteCuenta)+'</td></tr>'
            : "")+
          '<tr style="border-top:2px solid var(--linea)"><td><strong'+
            (c.sobrante>0.004?"":' style="color:var(--muted)"')+'>Sobra c. amarilla'+
            (sobranteAnotado(d)!=null && c.sobrante>0.004
              ?' <span style="color:var(--muted);font-size:12px">(anotado)</span>':"")+
            '</strong></td>'+
            '<td class="num">'+(c.sobrante>0.004
              ? '<strong style="font-size:16px">'+eur(c.sobrante)+'</strong>'
              : '<span style="color:var(--muted)">—</span>')+'</td></tr>'+
        '</tbody></table>'+
        /* Cuando se paga más de lo que había en el cajón, el dinero salió
           de otro sitio. Decirlo evita quedarse mirando un negativo. */
        (c.hayReal && c.gastos>c.efectivoReal+0.004
          ? '<div class="aviso-caja" style="margin:14px 0 0">Pagaste <strong>'+eur(c.gastos)+
            '</strong> y en el cajón '+
            (c.efectivoReal<0.005 ? 'no había nada' : 'sólo había '+eur(c.efectivoReal))+
            ', así que <strong>'+eur(r2(c.gastos-c.efectivoReal))+'</strong> salieron de otro sitio: '+
            'de la amarilla, del cambio de la registradora o de tu bolsillo. Mientras no se sepa de '+
            'dónde, el día no puede cuadrar.</div>'
          : "")+
        (c.amarilla>0 && objetivoAmarilla()>0 && c.amarilla<objetivoAmarilla()
          ? '<div class="nota" style="margin:14px 0 0">A la amarilla le faltan '+
            eur(r2(objetivoAmarilla()-c.amarilla))+' para llegar a '+eur(objetivoAmarilla())+
            ', así que ese día no sobra nada.</div>'
          : "")+
      '</div></div>'+

    tarjetaCuadre(ui.dia)+

    '<div class="tarjeta" style="margin-bottom:16px">'+
      '<div class="tarjeta-cab"><h2>La caja amarilla</h2>'+
        '<span class="pista">'+(objetivoAmarilla()>0
          ? "Objetivo: "+eur(objetivoAmarilla())
          : "sin objetivo puesto")+'</span></div>'+
      '<div class="tarjeta-cuerpo">'+
        '<div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:10px">'+
          '<div><div class="lbl">'+(regAmarilla?"Lo que había dentro":"Sin ningún recuento")+'</div>'+
            '<div style="font-size:26px;font-weight:600;color:var(--amarilla);font-variant-numeric:tabular-nums">'+
            (regAmarilla?eur(guardado):"—")+'</div>'+
            '<div class="nota" style="margin:2px 0 0">'+
            (regAmarilla
              ? (esDeHoy
                  ? "lo contaste este mismo día"
                  : "contado el "+esc(dmy(fechaGuardado))+", que es el último antes de éste")
              : "este mes todavía no se ha contado")+'</div></div>'+
          '<div style="text-align:right">'+
            (objetivoAmarilla()<=0 ? ""
              : falta>0
                ? '<div class="lbl">Falta</div><div style="font-size:18px;font-weight:600">'+eur(falta)+'</div>'
                : '<span class="chapa ok">Fondo completo</span>')+
          '</div>'+
        '</div>'+
        (objetivoAmarilla()>0
          ? '<div class="barra-fondo"><i style="width:'+
            Math.min(100, guardado/objetivoAmarilla()*100).toFixed(1)+'%"></i></div>'
          : "")+
      '</div></div>'+

    '';

  document.getElementById("d_fecha").addEventListener("change", function(){
    ui.dia=this.value; ui.mes=this.value.slice(0,7); pintar();
  });
  document.getElementById("d_wa").addEventListener("click", function(){
    if(!diaDe(ui.dia)){
      avisar("Guarda primero el día y luego lo mandas.", true);
      var g=document.getElementById("f_guardar"); if(g) g.scrollIntoView({block:"center"});
      return;
    }
    enviarDiaPorWhatsApp(ui.dia);
  });

  engancharAdelantosDia(main, ui.dia);
  pintarFormularioDia(d);   /* el hueco de la foto va dentro */
  /* La foto del papel se quitó del día: no la usa. */
}

function pintarFormularioDia(d){
  var caja=document.getElementById("formDia");
  var actual=d||{visa:"", efectivo:"", gastos:"", aAmarilla:"", nota:"", detalle:[]};
  /* Si el día cae dentro de un tramo sin retirar, más vale decirlo aquí:
     ese día el dinero se queda dentro y la amarilla va a ir subiendo. */
  var elTramo=tramoDe(ui.dia);
  /* La casilla arranca en cero, que es lo que pasa casi todas las
     noches: no se saca nada. Dejarla vacía obligaba a escribir un 0 a
     mano día tras día —y sin ese dato el día no cuadra—, así que ahora
     el 0 ya está puesto y sólo hay que tocarla las noches que sí se
     saque algo. */
  var sacaPuesto=(actual.retirado!=null && actual.retirado!=="") ? actual.retirado : 0;
  caja.innerHTML=
    /* El papel, aquí arriba: es de donde se copian los números, así que
       tiene que estar delante y no en una tarjeta al final. La foto se
       abre a lo ancho con un toque, se mira y se van escribiendo las
       cifras debajo. */
    (elTramo
      ? '<div class="aviso-caja" style="margin-bottom:14px">Este día entra en un tramo '+
        'sin retirar'+(elTramo.motivo?" ("+esc(elTramo.motivo)+")":"")+', desde el '+
        esc(dmy(elTramo.desde))+'. El dinero se queda en la amarilla: anota el recuento '+
        'con lo que haya dentro, aunque pase del fondo.</div>'
      : "")+
    '<div class="rejilla">'+
      '<div class="campo"><label class="lbl" for="f_visa">Visa (€)</label>'+
        '<input type="number" class="grande" id="f_visa" min="0" step="0.01" value="'+esc(actual.visa)+'"></div>'+
      /* Primero el que cuenta él; el que pone la app va detrás. */
      '<div class="campo"><label class="lbl" for="f_efecReal">Efectivo real (€)</label>'+
      '<div style="font-size:12px;color:var(--muted);margin:-4px 0 6px">lo cobrado que hay en el '+
      'caj&oacute;n, <strong>sin el cambio</strong></div>'+
        /* Arranca en 0, como la casilla de lo que se saca: un 0 con ventas
           es «todavía no lo he contado», y la noche que se cuente se
           escribe encima. */
        '<input type="number" class="grande" id="f_efecReal" min="0" step="0.01" value="'+
        esc(actual.efectivoReal!=null&&actual.efectivoReal!==""?actual.efectivoReal:0)+'" '+
        'placeholder="0,00">'+
        '<div class="nota" style="margin:4px 0 0" id="f_realNota"></div>'+
        '<div class="nota" style="margin:4px 0 0" id="f_visaReal"></div></div>'+
      '<div class="campo"><label class="lbl" for="f_efec">Efectivo (€)</label>'+
      '<div style="font-size:12px;color:var(--muted);margin:-4px 0 6px">se pone solo</div>'+
        '<input type="number" class="grande" id="f_efec" min="0" step="0.01" value="'+esc(actual.efectivo)+'">'+
        '<div style="font-size:12px;color:var(--muted);margin:6px 0 0;display:flex;'+
        'align-items:center;gap:6px;flex-wrap:wrap">'+
        '<input type="number" id="f_pct" min="1" max="99" step="1" value="'+
        esc(libro.ajustes.pctVisa!=null?libro.ajustes.pctVisa:80)+'" '+
        'style="width:56px;padding:3px 6px;font-size:12px">'+
        '<span>% de la venta va en visa</span></div>'+
        '<div class="nota" style="margin:4px 0 0" id="f_efecNota"></div></div>'+
    '</div>'+
    /* El orden de escribir es el de la hoja: visas, efectivo, pagos,
       amarilla y fondo de caja; lo demás va detrás. */
    /* La amarilla en una línea: lo que había, lo que entra hoy y lo que
       hay. Se escribe el ingreso o el saldo, y el otro sale solo. */
    (function(){
      var pv=recuentoAntesDe(ui.dia), ant=pv ? r2(+pv.aAmarilla||0) : null;
      /* El saldo anterior lo puede poner uno a mano; si no, el del último recuento */
      if(actual.amAnterior!=null && actual.amAnterior!=="") ant=r2(+actual.amAnterior||0);
      var tieneAm=(actual.aAmarilla!=null && actual.aAmarilla!=="");
      var ing=(tieneAm && ant!=null) ? r2(+actual.aAmarilla-ant) : "";
      return '<p class="nota" style="margin:16px 0 8px;font-weight:600;color:var(--tinta2)">Caja amarilla</p>'+
      '<div class="amarilla-fila" style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px">'+
        '<div class="campo"><label class="lbl" for="f_amAnt">Saldo anterior</label>'+
          '<input type="number" class="grande" id="f_amAnt" step="0.01" value="'+(ant!=null?esc(ant):"")+'" placeholder="0,00"></div>'+
        '<div class="campo"><label class="lbl" for="f_amIng">Ingreso diario</label>'+
          '<input type="number" class="grande" id="f_amIng" step="0.01" value="'+esc(ing)+'" placeholder="0,00">'+
          '<div style="font-size:12px;color:var(--muted);margin:4px 0 0">sale del efectivo real</div></div>'+
        '<div class="campo"><label class="lbl" for="f_amar">Saldo actual</label>'+
          '<input type="number" class="grande" id="f_amar" min="0" step="0.01" value="'+esc(actual.aAmarilla)+'" readonly tabindex="-1" title="Saldo anterior + ingreso diario" style="font-weight:700"></div>'+
      '</div>';
    })()+
    '<p class="nota" style="margin:16px 0 8px;font-weight:600;color:var(--tinta2)">Pagos hechos con dinero de la caja</p>'+
    '<div id="gastos"></div>'+
    '<button class="btn sm" id="masGasto" style="margin-top:8px">+ Otro pago</button>'+
    '<div class="rejilla" style="margin-top:16px">'+
      '<div class="campo"><label class="lbl" for="f_fondo">Caja registradora (€)</label>'+
        '<input type="number" class="grande" id="f_fondo" min="0" step="0.01" value="'+
        esc(actual.fondoCaja!=null&&actual.fondoCaja!==""?actual.fondoCaja:(libro.ajustes.fondoHabitual||""))+'"></div>'+
      /* «Se saca» ya no se pide: va escondido con lo que tenga (0 si nada) */
      '<div class="campo" style="display:none"><label class="lbl" for="f_saca">Se saca (€)</label>'+
      '<div style="font-size:12px;color:var(--muted);margin:-4px 0 6px">lo que te llevas al cerrar</div>'+
        '<input type="number" class="grande" id="f_saca" min="0" step="0.01" value="'+
        esc(sacaPuesto)+'" placeholder="0,00">'+
        '<div class="nota" style="margin:4px 0 0" id="f_sacaNota"></div></div>'+
      '<div class="campo" style="display:none"><label class="lbl" for="f_sobra">Sobra c. amarilla (€)</label>'+
      '<div style="font-size:12px;color:var(--muted);margin:-4px 0 6px">se pone solo: lo que pasa de '+
      eur(objetivoAmarilla())+'</div>'+
        '<input type="number" class="grande" id="f_sobra" step="0.01" value="'+
        esc(actual.sobrante!=null&&actual.sobrante!==""?actual.sobrante:"")+'" '+
        'placeholder="0,00"></div>'+
    '</div>'+
    '<p class="nota" style="margin:6px 0 0;display:none" id="f_cuadre"></p>'+
    '<p class="nota" style="margin:6px 0 0" id="f_fondoTotal"></p>'+

    '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:16px;'+
    'padding-top:14px;border-top:1px solid var(--linea);flex-wrap:wrap;gap:10px">'+
      '<div id="f_resumen" style="font-size:13px;color:var(--muted)"></div>'+
      '<div style="display:flex;gap:8px">'+
        (d?'<button class="btn malo" id="f_borrar">Borrar el día</button>':"")+
        '<button class="btn fuerte" id="f_guardar">'+(d?"Guardar cambios":"Guardar el día")+'</button>'+
      '</div>'+
    '</div>';

  var cajaGastos=document.getElementById("gastos");

  /* El efectivo ya no se escribe: sale de las visas. Con el 80 % en
     visa, el metálico es el 20 % de lo que hay en visas; las visas se
     quedan como están. El % se toca aquí mismo, junto al campo,
     y al soltarlo queda guardado en Ajustes como el de siempre.
     Si un día hace falta poner otra cifra, se escribe encima y el campo
     se queda quieto hasta que se pulse «Volver al %». */
  var efecAMano=false;
  function pctDelForm(){
    var campo=document.getElementById("f_pct");
    var p=campo ? +campo.value : 0;
    return (isFinite(p) && p>0 && p<100) ? p : 0;
  }
  function efectivoPorPct(){
    var p=pctDelForm();
    return p ? r2(numero("f_visa")*(100-p)/100) : null;
  }
  function ponerEfectivo(){
    if(efecAMano) return;
    var e=efectivoPorPct();
    if(e==null) return;
    document.getElementById("f_efec").value = numero("f_visa")>0 ? e : "";
  }

  /* Los botones del aviso de día en negativo: uno lleva a la casilla de
     lo que se saca al cerrar y el otro abre la ventana de la entrega con
     el importe que haría cuadrar el día ya puesto. */
  var irSaca=main.querySelector("[data-ir-saca]");
  if(irSaca) irSaca.addEventListener("click", function(){
    var campo=document.getElementById("f_saca");
    if(!campo) return;
    campo.scrollIntoView({block:"center", behavior:"smooth"});
    campo.focus(); campo.select();
  });
  var irRet=main.querySelector("[data-ir-retirada]");
  if(irRet) irRet.addEventListener("click", function(){
    sacarDeAmarilla(irRet.getAttribute("data-ir-retirada"), +irRet.getAttribute("data-imp")||0);
  });

  function totalG(){
    var t=0;
    cajaGastos.querySelectorAll(".gasto").forEach(function(f){ t+=+f.querySelector(".g_imp").value||0; });
    return r2(t);
  }
  function refrescar(){
    var visa=numero("f_visa"), efec=numero("f_efec"), g=totalG();
    var am=numero("f_amar"), fondo=numero("f_fondo");

    var neto=r2(efec-g);
    var cuenta=objetivoAmarilla()>0 ? r2(Math.max(0, am-objetivoAmarilla())) : 0;
    var campoSobra=document.getElementById("f_sobra");
    var puesto=(campoSobra && campoSobra.value!=="") ? r2(+campoSobra.value||0) : null;
    var sobra=(puesto!=null?puesto:cuenta);
    var cuadre=document.getElementById("f_cuadre");
    if(cuadre){
      var objetivo=objetivoAmarilla();
      if(puesto==null){
        cuadre.innerHTML = cuenta>0
          ? 'La amarilla pasa de '+eur(objetivo)+', así que sobran <strong>'+eur(cuenta)+'</strong>. '+
            '<button type="button" class="btn sm suave" id="f_usarCuenta" '+
            'style="padding:2px 8px">Usar esa cifra</button>'
          : (objetivo>0
              ? 'Todavía no llega a '+eur(objetivo)+', así que no sobra nada. '+
                'Si sobró, escríbelo tú.'
              : 'Ponle un objetivo a la amarilla en su pestaña y aquí te diré cuánto sobra.');
        var usar=document.getElementById("f_usarCuenta");
        if(usar) usar.addEventListener("click", function(){
          campoSobra.value=cuenta; refrescar();
        });
      } else {
        var dif=r2(puesto-cuenta);
        cuadre.innerHTML = Math.abs(dif)<0.005
          ? (cuenta>0 ? (sobraAMano ? 'Cuadra: es lo que pasa de '+eur(objetivo)+'.'
                                    : 'Puesto solo: es lo que pasa de '+eur(objetivo)+'. '+
                                      'Escribe encima si sacaste otra cantidad.')
                      : 'Anotado a mano; por el objetivo no sobraría nada.')
          : '<strong style="color:var(--aviso)">'+eur(puesto)+'</strong>, cuando por encima de '+
            eur(objetivo)+' saldrían '+eur(cuenta)+'.';
      }
    }
    var linea=document.getElementById("f_fondoTotal");
    if(linea) linea.innerHTML = (am||fondo)
      ? "Fondo de caja de hoy: <strong>"+eur(r2(am+fondo))+"</strong> — "+
        eur(am)+" en la amarilla y "+eur(fondo)+" en la registradora."
      : "El fondo de caja son las dos juntas: lo que apartas a la amarilla y lo que dejas de cambio.";
    var efn=document.getElementById("f_efecNota");
    if(efn){
      var p=pctDelForm();
      if(!p){
        efn.innerHTML="Pon un % entre 1 y 99 y el efectivo se pone solo.";
      } else if(efecAMano){
        efn.innerHTML='Escrito a mano. El '+num(100-p,0)+'% de las visas serían <strong>'+
          eur(efectivoPorPct())+'</strong>. '+
          '<button type="button" class="btn sm suave" id="f_volverPct" '+
          'style="padding:2px 8px">Volver al %</button>';
        var volver=document.getElementById("f_volverPct");
        if(volver) volver.addEventListener("click", function(){
          efecAMano=false; ponerEfectivo(); refrescar();
        });
      } else if(visa>0){
        /* La cuenta, escrita tal cual se hace: un porcentaje de las
           visas. Decir sólo el resultado no explica de dónde sale. */
        efn.innerHTML="Puesto solo: el "+num(100-p,0)+"% de las visas — "+
          eur(visa)+" × "+num(100-p,0)+"% = <strong>"+eur(efectivoPorPct())+
          "</strong>. Escribe encima si un día no cuadra.";
      } else {
        efn.innerHTML="Puesto solo: el "+num(100-p,0)+"% de las visas, con el "+
                      num(p,0)+"% en visa. Escribe encima si un día no cuadra.";
      }
    }
    /* La casilla nueva es la que cierra la cuenta, así que en cuanto hay
       cifra se enseña aquí mismo el efectivo que sale por las cajas: es
       el momento en que se ve para qué sirve apuntarlo. */
    var sn=document.getElementById("f_sacaNota");
    if(sn){
      var campoSaca=document.getElementById("f_saca");
      var saca=(campoSaca && campoSaca.value!=="") ? r2(+campoSaca.value||0) : null;
      var previo=recuentoAntesDe(ui.dia);
      if(saca==null){
        sn.innerHTML = elTramo
          ? "Este día entra en un tramo sin retirar, así que va un 0."
          : "Sin esto la caja no se puede cuadrar. Si no sacaste nada, escribe un 0.";
      } else if(saca===0 && !elTramo && (actual.retirado==null || actual.retirado==="")){
        sn.innerHTML = "Puesto a 0: esa noche no se sacó nada. Si te llevaste algo, escríbelo.";
      } else if(!previo){
        sn.innerHTML="Éste es el primer cierre que hay, así que todavía no hay con qué compararlo.";
      } else {
        var fuera=deFueraEn(ui.dia);
        var porCajas=efectivoPorCajas({
          amHoy:am, amAyer:r2(+previo.aAmarilla||0),
          fondoHoy:fondo, fondoAyer:fondoDe(previo),
          pagos:g, retirado:saca,
          sacadoFuera:fuera.sacado, aportadoFuera:fuera.aportado
        });
        sn.innerHTML="Por las cajas, el efectivo del día sale <strong>"+eur(porCajas)+"</strong> "+
                     "(desde el cierre del "+esc(dmy(previo.fecha))+").";
      }
    }
    var rn=document.getElementById("f_realNota");
    if(rn){
      var campoReal=document.getElementById("f_efecReal");
      var real=(campoReal && campoReal.value!=="") ? r2(+campoReal.value||0) : null;
      if(real==null){
        rn.innerHTML="Cuenta sólo lo cobrado: el cambio que dejas para mañana va aparte, "+
      "en «Caja registradora». Escríbelo y te digo lo que baila con el efectivo.";
      } else if(Math.abs(real)<0.005 && r2(visa+efec)>0.005){
        /* Un cajón a cero en un día con ventas no es un recuento: es que
           todavía no se ha contado. Cantar aquí «faltan 358 €» sería un
           susto por un hueco. */
        rn.innerHTML='Un 0 con ventas del día no es un recuento: lo tomo como '+
          '<strong>sin contar</strong>. Cuenta el cajón y escríbelo.';
      } else {
        var dr=r2(real-efec);
        rn.innerHTML = Math.abs(dr)<0.005
          ? 'Igual que el efectivo de al lado: cuadra.'
          : 'Contra el efectivo de al lado ('+eur(efec)+'), <span style="color:'+
            colorDiferencia(dr)+'">'+esc(textoDiferencia(dr))+'</span>.';
      }
    }
    /* El % de visas de verdad, según se escribe. Es sólo un letrero: no
       toca la casilla del % ni el efectivo que sale de ella. */
    var vrn=document.getElementById("f_visaReal");
    if(vrn){
      var cr2=document.getElementById("f_efecReal");
      var contado=(cr2 && cr2.value!=="") ? r2(+cr2.value||0) : 0;
      var pr=contado>0.004 ? pctVisaReal(visa, contado) : null;
      vrn.innerHTML = pr!=null
        ? "Hoy has vendido "+eur(r2(visa+contado))+": "+eur(visa)+" en visas y "+eur(contado)+
          " en efectivo. O sea, de cada 100 € vendidos, <strong>"+num(pr,1)+
          " € son de visas</strong> y "+num(r2(100-pr),1)+" € de efectivo. "+
          "Es sólo para verlo: no cambia nada."
        : "";
    }
    document.getElementById("f_resumen").innerHTML=
      "Visas <strong>"+eur(visa)+"</strong> · "+
      "efectivo <strong>"+eur(efec)+"</strong> · "+
      "ventas <strong>"+eur(r2(visa+efec))+"</strong> · "+
      "tras pagos <strong>"+eur(neto)+"</strong> · "+
      "sobra amarilla <strong>"+eur(sobra)+"</strong>";
  }
  function añadirGasto(g){
    g=g||{concepto:"", importe:""};
    var f=document.createElement("div");
    f.className="gasto";
    /* Solo el importe: el proveedor no hace falta apuntarlo */
    f.style.cssText="display:grid;grid-template-columns:160px auto;gap:8px;margin-top:8px;align-items:end;justify-content:start";
    f.innerHTML='<div class="campo"><input type="number" class="g_imp grande" min="0" step="0.01" value="'+esc(g.importe)+'" placeholder="0,00" aria-label="Importe del pago (€)"></div>'+
                '<button class="btn suave sm malo" title="Quitar">✕</button>';
    cajaGastos.appendChild(f);
    f.querySelector("button").addEventListener("click", function(){ f.remove(); refrescar(); });
    f.querySelector(".g_imp").addEventListener("input", refrescar);
  }
  (actual.detalle||[]).forEach(añadirGasto);
  if(!(actual.detalle||[]).length) añadirGasto();
  document.getElementById("masGasto").addEventListener("click", function(){ añadirGasto(); refrescar(); });
  /* El de las visas va antes que el refresco: primero se pone el
     efectivo y luego se recalcula todo con la cifra ya puesta. */
  document.getElementById("f_visa").addEventListener("input", ponerEfectivo);
  var campoPct=document.getElementById("f_pct");
  campoPct.addEventListener("input", ponerEfectivo);
  campoPct.addEventListener("change", function(){
    var p=pctDelForm();
    if(p && p!==+libro.ajustes.pctVisa){
      libro.ajustes.pctVisa=p; guardar();
      avisar("Guardado: el "+num(p,0)+"% de las ventas va en visa");
    }
  });
  /* Escribir en el campo a mano lo deja quieto; ponerEfectivo() cambia
     el value sin disparar "input", así que no se pisa a sí mismo. */
  document.getElementById("f_efec").addEventListener("input", function(){
    efecAMano=true;
  });
  (function(){
    var cAnt=document.getElementById("f_amAnt"), cIng=document.getElementById("f_amIng"), cAm=document.getElementById("f_amar");
    if(!cIng || !cAm) return;
    /* Lo cobrado que hay en el cajón, sin el cambio, es lo que va a la
       amarilla: el efectivo real pasa solo al ingreso diario. Si se
       escribe a mano en el ingreso, manda lo escrito. En un día ya
       guardado con otro ingreso, no se le cambia la cifra por detrás. */
    var cReal=document.getElementById("f_efecReal");
    var ingAMano = (cIng.value!=="" && cReal && Math.abs((+cIng.value||0)-(+cReal.value||0))>=0.005);
    function sumaAm(){ cAm.value = (cAnt.value==="" && cIng.value==="") ? "" : r2((+cAnt.value||0)+(+cIng.value||0)); }
    if(cReal) cReal.addEventListener("input", function(){
      if(ingAMano) return;
      cIng.value = cReal.value==="" ? "" : r2(+cReal.value||0);
      sumaAm(); refrescar();
    });
    cIng.addEventListener("input", function(){ ingAMano = (cIng.value!==""); });
    cIng.addEventListener("input", function(){
      cAm.value = (cAnt.value==="" && cIng.value==="") ? "" : r2((+cAnt.value||0)+(+cIng.value||0));
      refrescar();
    });
    /* El saldo actual es siempre la suma de los otros dos */
    cAnt.addEventListener("input", function(){
      cAm.value = (cAnt.value==="" && cIng.value==="") ? "" : r2((+cAnt.value||0)+(+cIng.value||0));
      refrescar();
    });
  })();
  ["f_visa","f_efec","f_efecReal","f_pct","f_amar","f_fondo","f_saca","f_sobra"].forEach(function(id){
    document.getElementById(id).addEventListener("input", refrescar);
  });
  /* Un día ya guardado se abre a mano solo si su efectivo no es el que
     tocaba por el %; así no se le cambia la cifra por detrás. */
  if(d){
    var tocaba=efectivoPorPct();
    efecAMano = !(tocaba!=null && Math.abs((+actual.efectivo||0)-tocaba)<0.005);
  }
  ponerEfectivo();
  /* La cuenta de lo que sobra se escribe sola en su casilla, igual que el
     efectivo. Antes salía en gris debajo y había que darle a «usar esa
     cifra», así que la casilla parecía decir que no sobraba nada. Si se
     escribe encima, manda lo escrito; si se borra, vuelve la cuenta. */
  var sobraAMano = (sobranteAnotado(actual) != null);
  function ponerSobra(){
    var campo=document.getElementById("f_sobra");
    if(!campo || sobraAMano) return;
    var cuenta=objetivoAmarilla()>0 ? r2(Math.max(0, numero("f_amar")-objetivoAmarilla())) : 0;
    campo.value = cuenta>0 ? cuenta : "";
  }
  var campoSobraSolo=document.getElementById("f_sobra");
  if(campoSobraSolo){
    campoSobraSolo.addEventListener("input", function(){ sobraAMano = (this.value!==""); });
  }
  var campoAmarSolo=document.getElementById("f_amar");
  if(campoAmarSolo){
    campoAmarSolo.addEventListener("input", function(){ ponerSobra(); refrescar(); });
  }
  ponerSobra();
  refrescar();

  document.getElementById("f_guardar").addEventListener("click", function(){
    var detalle=[];
    cajaGastos.querySelectorAll(".gasto").forEach(function(f){
      var imp=+f.querySelector(".g_imp").value||0;
      if(imp>0) detalle.push({concepto:"Pago", importe:imp});
    });
    var registro=d||{id:uid(), fecha:ui.dia};
    (function(){
      var cA=document.getElementById("f_amAnt"), pvA=recuentoAntesDe(ui.dia);
      var calc=pvA ? r2(+pvA.aAmarilla||0) : null;
      if(cA && cA.value!=="" && (calc==null || Math.abs(r2(+cA.value)-calc)>=0.005)) registro.amAnterior=r2(+cA.value||0);
      else delete registro.amAnterior;
    })();
    registro.visa=numero("f_visa");
    registro.efectivo=numero("f_efec");
    /* Vacío es «no lo he contado», y eso no es lo mismo que cero. */
    var cr=document.getElementById("f_efecReal");
    registro.efectivoReal=(cr && cr.value!=="") ? r2(+cr.value||0) : null;
    registro.detalle=detalle;
    registro.gastos=r2(detalle.reduce(function(s,g){ return s+g.importe; },0));
    registro.aAmarilla=numero("f_amar");
    /* Si lo que hay en la casilla es justo lo que sale de la cuenta, no se
       guarda como cifra puesta a mano: así, si algún día cambia el
       objetivo de la amarilla, los días viejos se recalculan solos. */
    var sob=document.getElementById("f_sobra");
    var cuentaSobra=objetivoAmarilla()>0
      ? r2(Math.max(0, numero("f_amar")-objetivoAmarilla())) : 0;
    var puestoSobra=(sob && sob.value!=="") ? r2(+sob.value||0) : null;
    registro.sobrante = (puestoSobra==null || Math.abs(puestoSobra-cuentaSobra)<0.005)
      ? null : puestoSobra;
    registro.fondoCaja=numero("f_fondo");
    /* Igual que el recuento del cajón: vacío es «no lo he apuntado», y un
       0 escrito es «no saqué nada». No son lo mismo para el cuadre. */
    var cx=document.getElementById("f_saca");
    registro.retirado=(cx && cx.value!=="") ? r2(+cx.value||0) : null;
    if(!d) libro.dias.push(registro);
    guardar(); pintar();
    avisar(d?"Día actualizado":"Día guardado: "+eur(cuentasDia(registro).ventas));
  });

  var borrar=document.getElementById("f_borrar");
  if(borrar) borrar.addEventListener("click", function(){
    confirmar("Borrar el día "+dmy(ui.dia),
      '<p style="margin:0">Se borra el cierre de ese día, incluido lo que fue a la caja amarilla.</p>',
      function(){
        libro.dias=(libro.dias||[]).filter(function(x){ return x.fecha!==ui.dia; });
        guardar(); pintar(); avisar("Día borrado");
      }, {aceptar:"Borrar", malo:true});
  });
}


/* ── La tarjeta del cuadre ──────────────────────────────────────────
   Las tres cifras del mismo dinero, una al lado de otra: la del %, la
   del recuento del cajón y la que sale de las cajas. Sólo la última está
   hecha de dinero contado de punta a punta; las otras dos están para
   contrastarla. Cuando no se puede hacer, la tarjeta dice qué falta, que
   es más útil que un hueco. */
function tarjetaCuadre(fecha){
  var d=diaDe(fecha);
  if(!d) return "";
  var c=cuentasDia(d);
  var q=cuadreDia(fecha);
  if(!q) return "";

  function trozo(k,v,n,color){
    return '<div class="cifra"><div class="k">'+k+'</div>'+
           '<div class="v"'+(color?' style="color:'+color+'"':"")+'>'+v+'</div>'+
           '<div class="n">'+n+'</div></div>';
  }
  var difReal=(q.hay && c.hayReal) ? r2(c.efectivoReal-q.efectivo) : null;

  var cifras='<div class="cifras">'+
    trozo("Por el %", eur(c.efectivo),
          pctVisa() ? "el "+num(100-pctVisa(),0)+"% de las visas" : "escrito a mano")+
    trozo("Contado en el cajón", c.hayReal?eur(c.efectivoReal):"—",
          c.hayReal?"lo que contaste":"sin contar")+
    trozo("Por las cajas", q.hay?eur(q.efectivo):"—",
          q.hay?"lo que suben + pagos + lo que sacas":"todavía no sale",
          q.hay?"var(--acento)":null)+
  '</div>';

  /* La cuenta escrita tal cual se hace. Decir sólo el resultado no
     explica de dónde sale, y aquí lo que hay que ver es de dónde sale. */
  var suma = q.hay
    ? '<p class="nota" style="margin:0 0 10px">Desde el cierre del '+esc(dmy(q.previo))+
      ': la amarilla '+(Math.abs(q.subeAmarilla)<0.005
        ? 'se queda igual'
        : (q.subeAmarilla>0?"sube ":"baja ")+'<strong>'+eur(Math.abs(q.subeAmarilla))+'</strong>')+
      (Math.abs(q.subeFondo)>=0.005
        ? ', la registradora '+(q.subeFondo>0?"sube ":"baja ")+
          '<strong>'+eur(Math.abs(q.subeFondo))+'</strong>'
        : '')+
      ', pagaste <strong>'+eur(q.pagos)+'</strong> y sacaste <strong>'+eur(q.retirado)+'</strong>'+
      (q.sacadoFuera>0 ? ', más '+eur(q.sacadoFuera)+' que salieron de la amarilla' : '')+
      (q.aportado>0 ? ', menos '+eur(q.aportado)+' que metiste de fuera' : '')+
      '.</p>'
    : "";

  var veredicto;
  if(!q.hay){
    veredicto='<div class="nota" style="margin:0">Para cuadrar el día falta '+esc(q.falta)+'.</div>';
  } else if(q.efectivo < -0.005){
    /* Que el efectivo del día salga negativo no es un descuadre más: es
       imposible. Quiere decir que salió dinero de las cajas y no está
       apuntado en ningún sitio. */
    veredicto='<div class="aviso-caja" style="margin:0">Por las cajas salen <strong>'+
      eur(q.efectivo)+'</strong>, y eso no puede ser: no se puede cobrar menos de nada. '+
      'Lo que dice es que ese día salió dinero que no está apuntado — una entrega, un ingreso '+
      'en el banco, un pago a un proveedor. Apúntalo y el día cuadra.'+
      '<div style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap">'+
        '<button class="btn sm" data-ir-saca="1">Lo que se saca al cerrar</button>'+
        '<button class="btn sm" data-ir-retirada="'+esc(fecha)+'" data-imp="'+
          Math.abs(q.efectivo)+'">Apuntar una entrega de '+eur(Math.abs(q.efectivo))+'</button>'+
      '</div></div>';
  } else if(!c.hayReal){
    veredicto='<div class="nota" style="margin:0">Por las cajas el efectivo del día es <strong>'+
      eur(q.efectivo)+'</strong>. Cuenta el cajón y escríbelo arriba: son dos caminos distintos '+
      'al mismo dinero, y si dan lo mismo la cifra es buena.</div>';
  } else if(Math.abs(difReal)<0.005){
    veredicto='<div class="nota" style="margin:0;color:var(--ok)"><strong>Cuadra.</strong> '+
      'El recuento del cajón y las cajas dicen lo mismo, así que el efectivo del día es bueno.</div>';
  } else {
    /* Si lo que baila es justo el cambio de la noche anterior, no falta
       dinero: es que el cajón se está contando con el cambio dentro. Vale
       la pena decirlo, o se busca un descuadre que no existe. */
    var comoCambio=(q.cambioAnoche!=null && q.cambioAnoche>0 &&
                    Math.abs(Math.abs(difReal)-q.cambioAnoche)<1);
    veredicto='<div class="aviso-caja" style="margin:0">Bailan <strong>'+eur(Math.abs(difReal))+
      '</strong>: contaste '+eur(c.efectivoReal)+' en el cajón y por las cajas salen '+
      eur(q.efectivo)+'. '+
      (comoCambio
        ? 'Y es casi justo el cambio que dejaste la noche anterior ('+eur(q.cambioAnoche)+'), '+
          'así que lo más probable es que estés contando el cajón con el cambio de la mañana '+
          'dentro. Si es eso, cuenta sólo lo cobrado y no hay descuadre.'
        : (difReal<0
            ? 'Hay menos en el cajón de lo que sale de la cuenta: o falta dinero, o falta un '+
              'apunte — un pago que no anotaste, o algo que sacaste y no pusiste.'
            : 'Hay más en el cajón de lo que sale de la cuenta: mira si te falta apuntar algo '+
              'que metiste, o si contaste de más.'))+
      '</div>';
  }

  /* Y lo que esto le hace al %: es el único sitio donde se ve si el 20 %
     de las visas se parece a lo que entra de verdad. */
  var contraPct="";
  if(q.hay && pctVisa() && c.visa>0){
    var dp=r2(q.efectivo-c.efectivo);
    contraPct='<p class="nota" style="margin:10px 0 0">Por el '+num(100-pctVisa(),0)+
      '% de las visas salían '+eur(c.efectivo)+'. '+
      (Math.abs(dp)<0.005
        ? 'Justo lo mismo.'
        : 'Con lo de hoy, por cada 100 € de visa entraron <strong>'+
          num(q.efectivo/c.visa*100,1)+' €</strong> en metálico.')+
      ' Un día suelto no dice nada; la media buena está en <strong>Sin retirar</strong>.</p>';
  }

  return '<div class="tarjeta" style="margin-bottom:16px">'+
    '<div class="tarjeta-cab"><h2>El cuadre del efectivo</h2>'+
      '<span class="pista">Tres cuentas del mismo dinero</span></div>'+
    cifras+
    '<div class="tarjeta-cuerpo">'+suma+veredicto+contraPct+'</div>'+
  '</div>';
}

/* ── El parte diario para WhatsApp ─────────────────────────────── */
/* El parte de cada día, con los mismos conceptos y en el mismo orden
   que la hoja de siempre. Los importes se alinean a la derecha para que
   en WhatsApp queden en columna. */
function textoDia(fecha, opciones){
  var d=diaDe(fecha);
  if(!d) return "";
  var c=cuentasDia(d);
  /* En el parte no entra ni un numero supuesto. El campo "Efectivo" lo
     rellena la app sola con el resto del porcentaje de las visas: sirve
     para mirar de un vistazo si falta dinero, pero no es dinero que
     nadie haya contado, y en el parte de la noche pareceria que si. Asi
     que va el del cajon, contado, y las noches que no se cuenta el
     renglon dice "sin contar" y se queda sin cifra. Mejor un hueco
     honrado que una cuenta con pinta de recuento. */
  /* La amarilla, en tres: lo que había, lo que ha entrado y lo que hay */
  var previoAm=recuentoAntesDe(fecha);
  var amAnt=(d.amAnterior!=null && d.amAnterior!=="") ? r2(+d.amAnterior||0)
           : (previoAm ? r2(+previoAm.aAmarilla||0) : null);
  /* Tres bloques: lo cobrado, la amarilla (bien a la vista) y lo demás */
  var bloque1=[
    ["Visas",       eur(c.visa)],
    ["Efectivo",    c.hayReal ? eur(c.efectivoReal) : "sin contar"]
  ];
  var bloqueAm = amAnt==null
    ? [["Saldo actual",   eur(c.amarilla), true]]
    : [["Saldo anterior", eur(amAnt)],
       ["Ingreso diario", eur(r2(c.amarilla-amAnt))],
       ["Saldo actual",   eur(c.amarilla), true]];
  var bloque3=[
    ["Pagos",       eur(c.gastos)],
    ["Fondo caja",  eur(c.fondo)]
  ];

  /* Los anchos se miden con todo junto, para que las cifras queden en la
     misma columna aunque vayan en bloques separados. */
  var todas=bloque1.concat(bloqueAm, bloque3);
  var anchoTexto=Math.max.apply(null, todas.map(function(x){ return x[0].length; }));
  var anchoImporte=Math.max.apply(null, todas.map(function(x){ return x[1].length; }));

  /* Dos versiones del mismo parte:
       - alineada, con letra de máquina, para copiar y pegar
       - sencilla, para el enlace de WhatsApp (sin acentos graves, que
         WhatsApp rechaza el enlace con ellos)
     La amarilla va aparte en las dos: con líneas en blanco, el título en
     negrita entre círculos amarillos y el saldo actual en negrita. */
  var alineado = (opciones && opciones.alineado);
  var AM = "🟡";
  var l=[];
  if(libro.ajustes.nombre) l.push(libro.ajustes.nombre);
  l.push(dmy(fecha)+" - "+diaSemana(fecha));
  l.push("");
  function renglon(x){
    if(alineado){
      var etiqueta=x[0]+" ".repeat(anchoTexto-x[0].length);
      var importe=" ".repeat(anchoImporte-x[1].length)+x[1];
      l.push(etiqueta+"  "+importe);
    } else {
      l.push(x[2] ? "*"+x[0]+": "+x[1]+"*" : x[0]+": "+x[1]);
    }
  }
  function bloque(lista){
    if(alineado) l.push("```");
    lista.forEach(renglon);
    if(alineado) l.push("```");
  }
  bloque(bloque1);
  l.push("");
  l.push(AM+" *CAJA AMARILLA* "+AM);
  bloque(bloqueAm);
  l.push("");
  bloque(bloque3);
  /* Sin desglose de pagos: basta con el total de arriba */

  /* El dinero que alguien ha puesto de su bolsillo: lo de ese día y lo
     que se le debe todavía. */
  var movs=adelantosDelDia(fecha), pend=pendientesAdelantos();
  /* Solo sale el día que alguien pone o recupera dinero */
  if(movs.length){
    l.push("");
    l.push("💶 *DINERO ADELANTADO*");
    movs.forEach(function(a){
      l.push((a.tipo==="devuelve" ? "Se devuelve a "+a.quien : "Pone "+a.quien)+": "+eur(+a.importe||0)+
             (a.motivo?" ("+a.motivo+")":""));
    });
    pend.forEach(function(x){ l.push("Se le debe a "+x.quien+": "+eur(x.debe)); });
  }

  /* Y al final, de la amarilla, sólo lo que no esté ya arriba: cuánto
     falta para el objetivo, y el saldo de hoy si el parte es de un día
     viejo y ya no es el mismo. */
  var guardado=amarillaGuardado(), falta=faltaAmarilla();
  var cola=[];
  if(Math.abs(guardado-c.amarilla)>=0.005) cola.push("Hoy en la amarilla: "+eur(guardado));
  if(falta>0) cola.push("Faltan "+eur(falta)+" para "+eur(objetivoAmarilla()));
  if(cola.length){ l.push(""); cola.forEach(function(x){ l.push(x); }); }
  return l.join("\n");
}

/* El numero se guarda entero, con el codigo del pais, tal cual se
   escribe. Antes la app le ponia el prefijo por su cuenta a todo numero
   de hasta nueve cifras, y a un numero espanol de nueve le encajaba un
   376 delante: salia un numero inexistente y WhatsApp respondia "no se
   pudo abrir este enlace". Aqui ya no se adivina nada. */
/* Ordenador: puntero fino y sin pantalla tactil. En el Mac, la
   aplicacion de WhatsApp rechaza los enlaces wa.me con texto, asi que
   ahi conviene ofrecer antes el navegador. */
function enOrdenador(){
  try{
    return !((navigator.maxTouchPoints||0) > 1 &&
             window.matchMedia("(pointer: coarse)").matches);
  }catch(e){ return true; }
}

/* Deja el numero como lo quiere WhatsApp: solo cifras, empezando por el
   codigo del pais. El 00 de toda la vida y el + son la misma cosa, pero
   WhatsApp solo entiende la version sin nada: con 00376341459 delante no
   hay ningun numero, y sale el aviso de que no se puede abrir. */
function soloNumero(bruto){
  var t=String(bruto||"").replace(/[^\d+]/g,"");
  if(!t) return "";
  if(t.charAt(0)==="+") return t.slice(1).replace(/\D/g,"");
  t=t.replace(/\D/g,"");
  if(t.indexOf("00")===0 && t.length>4) return t.slice(2);
  return t;
}
/* El parte puede ir a varias personas. WhatsApp abre un chat cada vez,
   asi que no se manda a todas de golpe: se elige a quien en el momento
   de enviar, y la lista esta aqui para no tener que buscar el numero. */
function gente(){
  return (libro.ajustes.gente||[]).filter(function(g){
    return String(g.nombre||"").trim() || soloNumero(g.telefono);
  });
}
function telefonoDe(g){ return g ? soloNumero(g.telefono) : ""; }
function bonito(tel){ return tel ? "+"+tel : ""; }
function nombreDe(g){
  if(!g) return "quien elijas";
  return String(g.nombre||"").trim() || bonito(telefonoDe(g)) || "quien elijas";
}
/* El primero de la lista es el de siempre: el que sale marcado al abrir
   el parte y el que se nombra en los avisos. */
function telefonoCompleto(){ return telefonoDe(gente()[0]); }
function telefonoBonito(){ return bonito(telefonoCompleto()); }
function nombreDestino(){ return nombreDe(gente()[0]); }

/* Enviar el parte. En vez de abrir WhatsApp a ciegas —que muchos
   navegadores bloquean sin avisar— se enseña el parte con un enlace de
   verdad y un boton para copiarlo. Pulsar un enlace nunca se bloquea. */
function enviarDiaPorWhatsApp(fecha){
  var texto=textoDia(fecha, {alineado:true});   /* para leer y copiar */
  var plano=textoDia(fecha);                    /* para el enlace */
  if(!texto){ avisar("Ese dia no tiene nada anotado. Guardalo primero.", true); return; }
  /* La lista de Ajustes. Se manda a uno, se vuelve y se manda al
     siguiente: WhatsApp no abre dos chats de una vez. */
  var lista=gente();
  /* A quien se le manda queda guardado: se marca una vez con el visto y
     las noches siguientes ya vienen marcados. WhatsApp no abre dos chats
     a la vez, asi que se va de uno en uno: al abrir el de uno, la
     ventana se queda y apunta al siguiente. */
  var guardados=(libro.ajustes.enviarA||[]);
  var marcado=lista.map(function(g,i){
    var t=telefonoDe(g);
    return guardados.length ? guardados.indexOf(t)>=0 : i===0;
  });
  var enviados=lista.map(function(){ return false; });
  var tel=telefonoDe(lista[0]);
  function enlaceApp(t){ return "https://wa.me/"+t+"?text="+encodeURIComponent(plano); }
  function enlaceWeb(t){ return "https://web.whatsapp.com/send?phone="+t+"&text="+encodeURIComponent(plano); }
  var destino=enlaceApp(tel);
  var porNavegador=enlaceWeb(tel);

  var foto=fotoDelDia(fecha);

  var vieja=document.getElementById("dlg"); if(vieja) vieja.remove();
  var d=document.createElement("dialog"); d.id="dlg";
  d.innerHTML=
    '<div class="dlg-cab"><h3>Parte del '+esc(dmy(fecha))+'</h3>'+
      '<button class="btn suave" data-x>Cerrar</button></div>'+
    '<div class="dlg-cuerpo">'+
      '<p class="nota" style="margin:0 0 6px">A quién se lo mandas:</p>'+
      '<div id="listaGente" style="display:flex;gap:14px;flex-wrap:wrap;margin:0 0 8px"></div>'+
      '<div style="margin:0 0 10px">'+
        '<button class="btn suave sm" data-masgente>+ Añadir a alguien</button>'+
        '<div id="altaGente" style="display:none;margin-top:8px;gap:8px;flex-wrap:wrap;'+
          'align-items:flex-end">'+
          '<div class="campo" style="min-width:130px"><label class="lbl" for="ng_nom">Nombre</label>'+
            '<input id="ng_nom" placeholder="Nombre y apellidos"></div>'+
          '<div class="campo" style="min-width:150px"><label class="lbl" for="ng_tel">Teléfono</label>'+
            '<input id="ng_tel" placeholder="+34 600 00 00 00" inputmode="tel"></div>'+
          '<button class="btn sm fuerte" data-guardagente>Añadir</button>'+
        '</div>'+
      '</div>'+
      (tel
        ? '<p class="nota"><span id="aQuien">Se abrira el chat de <strong>'+esc(nombreDe(lista[0]))+
          '</strong> <span class="mono">'+esc(bonito(tel))+'</span>.</span> '+
          '<button class="btn suave sm" data-otro style="padding:2px 6px">Enviar a otro</button></p>'
        : '<p class="nota"><span id="aQuien">No hay ningun numero guardado, asi que WhatsApp te dejara '+
          'elegir el contacto. Pon a quien quieras en Ajustes y ya no habra que buscarlo.</span></p>')+
      /* En la vista previa se quitan las marcas de bloque: aqui ya se ve
         con letra de maquina, y en WhatsApp se envian igualmente. */
      '<div class="parte" id="parteTexto">'+esc(texto.split("\n").filter(function(x){
         return x.trim()!=="```"; }).join("\n"))+'</div>'+
      (foto
        ? '<div style="margin:12px 0 0;display:flex;gap:10px;align-items:center;flex-wrap:wrap">'+
          '<img src="'+esc(foto)+'" alt="" style="width:74px;height:74px;object-fit:cover;'+
          'border-radius:8px;border:1px solid var(--linea)">'+
          '<div><div class="nota" style="margin:0">Tienes la foto del papel de esa noche.</div>'+
          '<button class="btn sm" data-foto style="margin-top:6px">'+
          (puedeCompartirFotos() ? 'Mandar la foto' : 'Bajar la foto para adjuntarla')+
          '</button></div></div>'
        : "")+
      '<p class="nota" style="margin:10px 0 0">'+(enOrdenador()
        ? 'En el ordenador, la aplicación de WhatsApp rechaza estos enlaces '+
          '(«no se pudo abrir este enlace»). Usa <strong>Abrir en el navegador</strong>, '+
          'que no pasa por ella, o <strong>copia el parte</strong> y pégalo en el chat.'
        : 'Si la aplicación dice que no puede abrir el enlace, usa '+
          '<strong>Abrir en el navegador</strong> o copia el parte y pégalo.')+'</p>'+
    '</div>'+
    /* En el ordenador va delante lo que funciona: copiar y el navegador.
       wa.me se lo pasa a la aplicacion de escritorio, y esa es la que
       responde "no se pudo abrir este enlace"; en el movil, en cambio,
       es el camino bueno y va la primera. */
    '<div class="dlg-pie">'+
      (enOrdenador()
        ? '<a class="btn suave" href="'+esc(destino)+'" target="_blank" rel="noopener" '+
          'style="text-decoration:none" data-abrir>Abrir la aplicación</a>'+
          '<button class="btn" data-copiar>Copiar el parte</button>'+
          '<a class="btn wa" href="'+esc(porNavegador)+'" target="_blank" rel="noopener" '+
          'style="text-decoration:none" data-web>Abrir en el navegador</a>'
        : '<button class="btn" data-copiar>Copiar el parte</button>'+
          '<a class="btn suave" href="'+esc(porNavegador)+'" target="_blank" rel="noopener" '+
          'style="text-decoration:none" data-web>Abrir en el navegador</a>'+
          '<a class="btn wa" href="'+esc(destino)+'" target="_blank" rel="noopener" '+
          'style="text-decoration:none" data-abrir>Abrir WhatsApp</a>')+
    '</div>';
  document.body.appendChild(d);

  d.querySelectorAll("[data-x]").forEach(function(b){
    b.addEventListener("click", function(){ d.close(); d.remove(); });
  });
  d.querySelector("[data-copiar]").addEventListener("click", function(){
    copiarTexto(texto, this);   /* al copiar va la version alineada */
  });
  var botonFoto=d.querySelector("[data-foto]");
  if(botonFoto) botonFoto.addEventListener("click", function(){
    mandarFoto(foto, fecha, this);
  });
  /* Reapuntar los dos enlaces al numero elegido. Los botones de abajo
     son los mismos; lo unico que cambia es a donde llevan. */
  function apuntarA(t, comoSeLlama){
    d.querySelector("[data-abrir]").setAttribute("href", enlaceApp(t));
    d.querySelector("[data-web]").setAttribute("href", enlaceWeb(t));
    var nota=d.querySelector("#aQuien");
    if(nota) nota.innerHTML='Se abrira el chat de <strong>'+esc(comoSeLlama)+'</strong> '+
      '<span class="mono">'+esc(bonito(t))+'</span>.';   /* el boton de al lado se queda */
  }
  /* El siguiente al que toca mandarle: el primero marcado que todavia no
     se haya mandado. */
  function pendientes(){
    var r=[];
    lista.forEach(function(g,i){ if(marcado[i] && !enviados[i] && telefonoDe(g)) r.push(i); });
    return r;
  }
  function refrescarDestino(){
    lista.forEach(function(g,i){
      var et=d.querySelector('[data-nombre="'+i+'"]');
      if(et) et.innerHTML=esc(nombreDe(g))+(enviados[i]?' <span style="color:var(--ok)">✓</span>':"")+
        (telefonoDe(g)?"":' <span class="nota">(sin n\u00famero)</span>');
    });
    var quedan=pendientes();
    var nota=d.querySelector("#aQuien");
    if(!quedan.length){
      var hechos=enviados.filter(Boolean).length;
      if(nota) nota.innerHTML = hechos
        ? 'Mandado a <strong>'+hechos+'</strong> '+(hechos===1?'persona':'personas')+'. '+
          'Marca a alguien más si quieres seguir.'
        : 'Marca con el visto a quién se lo mandas.';
      return;
    }
    var g=lista[quedan[0]], t=telefonoDe(g);
    apuntarA(t, nombreDe(g));
    if(nota && quedan.length>1){
      nota.innerHTML += ' <span style="color:var(--muted)">Después quedan '+(quedan.length-1)+': '+
        esc(quedan.slice(1).map(function(i){ return nombreDe(lista[i]); }).join(", "))+'.</span>';
    }
  }
  function guardarMarcados(){
    libro.ajustes.enviarA=lista.filter(function(g,i){ return marcado[i] && telefonoDe(g); })
                               .map(function(g){ return telefonoDe(g); });
    guardar();
  }
  /* La lista se pinta cada vez: al añadir a alguien entra sin cerrar el
     parte y sin perder los vistos de los que ya se han mandado. */
  function pintarLista(){
    var caja=d.querySelector("#listaGente"); if(!caja) return;
    caja.innerHTML = lista.length
      ? lista.map(function(g,i){
          return '<label style="display:flex;gap:6px;align-items:center;cursor:pointer">'+
            '<input type="checkbox" data-quien="'+i+'" style="width:auto"'+
            (marcado[i]?" checked":"")+(telefonoDe(g)?"":" disabled")+'>'+
            '<span data-nombre="'+i+'">'+esc(nombreDe(g))+'</span></label>';
        }).join("")
      : '<span class="nota">Todavía no hay nadie. Añade a quien quieras aquí mismo.</span>';
    caja.querySelectorAll("[data-quien]").forEach(function(c){
      c.addEventListener("change", function(){
        marcado[+c.getAttribute("data-quien")]=c.checked;
        guardarMarcados();
        refrescarDestino();
      });
    });
  }
  var abrirAlta=d.querySelector("[data-masgente]");
  var cajaAlta=d.querySelector("#altaGente");
  if(abrirAlta) abrirAlta.addEventListener("click", function(){
    var abierta=(cajaAlta.style.display!=="none");
    cajaAlta.style.display = abierta ? "none" : "flex";
    if(!abierta){ var n=d.querySelector("#ng_nom"); if(n) n.focus(); }
  });
  var guardarAlta=d.querySelector("[data-guardagente]");
  if(guardarAlta) guardarAlta.addEventListener("click", function(){
    var nom=(d.querySelector("#ng_nom").value||"").trim();
    var tel=soloNumero(d.querySelector("#ng_tel").value||"");
    if(tel.length<6){ avisar("Ese teléfono no vale. Ponlo entero, con el país.", true); return; }
    var nuevo={id:uid(), nombre:nom||("+"+tel), telefono:"+"+tel};
    libro.ajustes.gente=(libro.ajustes.gente||[]).concat([nuevo]);
    lista.push(nuevo); marcado.push(true); enviados.push(false);
    guardarMarcados();
    d.querySelector("#ng_nom").value=""; d.querySelector("#ng_tel").value="";
    cajaAlta.style.display="none";
    pintarLista(); refrescarDestino();
    avisar(nombreDe(nuevo)+" añadido. Le llegará este parte.");
  });
  pintarLista();
  refrescarDestino();
  var otro=d.querySelector("[data-otro]");
  if(otro) otro.addEventListener("click", function(){
    var escrito=prompt("¿A qué número lo mando? (con el prefijo del país)", bonito(tel));
    if(escrito===null) return;
    var limpio=escrito.replace(/[^\d]/g,"");
    if(!limpio){ avisar("Ese número no vale.", true); return; }
    d.querySelectorAll("[data-quien]").forEach(function(o){ o.classList.remove("fuerte"); });
    apuntarA(limpio, "+"+limpio);
    avisar("Este parte ira a +"+limpio);
  });

  /* Al abrir el chat de uno, ese queda marcado con su visto y la ventana
     se queda abierta apuntando al siguiente. Cuando no quedan, se
     cierra sola. */
  function mandado(){
    var quedan=pendientes();
    if(quedan.length){
      enviados[quedan[0]]=true;
      var nombre=nombreDe(lista[quedan[0]]);
      refrescarDestino();
      var siguen=pendientes();
      if(siguen.length){
        avisar("Mandado a "+nombre+". Ahora toca "+nombreDe(lista[siguen[0]])+".");
        return;
      }
      avisar("Mandado a "+nombre+".");
    }
    setTimeout(function(){ if(document.getElementById("dlg")){ d.close(); d.remove(); } }, 600);
  }
  d.querySelector("[data-abrir]").addEventListener("click", function(){
    setTimeout(mandado, 400);   /* da tiempo a que abra la pestaña */
  });
  d.querySelector("[data-web]").addEventListener("click", function(){
    setTimeout(mandado, 400);
  });
  d.showModal();
}

/* En el móvil, el cuadro de compartir de siempre lleva la foto a
   WhatsApp. En el ordenador no hay tal cosa, así que se baja y se
   adjunta a mano. */
function puedeCompartirFotos(){
  try{
    return !!(navigator.canShare && navigator.share &&
              navigator.canShare({files:[new File([new Blob([1])],"x.jpg",{type:"image/jpeg"})]}));
  }catch(e){ return false; }
}
function aTrozos(dataUrl){
  var partes=String(dataUrl||"").split(",");
  var binario=atob(partes[1]||"");
  var bytes=new Uint8Array(binario.length);
  for(var i=0;i<binario.length;i++) bytes[i]=binario.charCodeAt(i);
  return new Blob([bytes], {type:"image/jpeg"});
}
function mandarFoto(foto, fecha, boton){
  if(!foto) return;
  var nombre="caja-"+String(fecha).replace(/-/g,"")+".jpg";
  var blob=aTrozos(foto);
  if(puedeCompartirFotos()){
    var f=new File([blob], nombre, {type:"image/jpeg"});
    navigator.share({files:[f], title:"Caja del "+dmy(fecha)}).catch(function(){});
    return;
  }
  var u=URL.createObjectURL(blob);
  var a=document.createElement("a"); a.href=u; a.download=nombre;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function(){ URL.revokeObjectURL(u); }, 20000);
  if(boton){ boton.textContent="Bajada"; setTimeout(function(){
    boton.textContent="Bajar la foto para adjuntarla"; }, 1800); }
  avisar("Foto bajada: adjúntala en el chat");
}

/* Copiar al portapapeles, con recambio para cuando el navegador no deja */
function copiarTexto(texto, boton){
  function hecho(){
    if(boton){ var antes=boton.textContent; boton.textContent="Copiado"; 
               setTimeout(function(){ boton.textContent=antes; }, 1800); }
    avisar("Parte copiado");
  }
  if(navigator.clipboard && window.isSecureContext){
    navigator.clipboard.writeText(texto).then(hecho, function(){ copiarAMano(texto, hecho); });
  } else {
    copiarAMano(texto, hecho);
  }
}
function copiarAMano(texto, hecho){
  try{
    var ta=document.createElement("textarea");
    ta.value=texto;
    ta.style.cssText="position:fixed;top:0;left:0;opacity:0";
    document.body.appendChild(ta);
    ta.focus(); ta.select();
    var ok=document.execCommand("copy");
    ta.remove();
    if(ok){ hecho(); return; }
  }catch(e){}
  /* Ultimo recurso: dejar el parte ya seleccionado para copiarlo a mano */
  try{
    var caja=document.getElementById("parteTexto");
    if(caja){
      var rango=document.createRange();
      rango.selectNodeContents(caja);
      var sel=window.getSelection();
      sel.removeAllRanges(); sel.addRange(rango);
      avisar("Te lo dejo seleccionado: pulsa Cmd+C para copiarlo.", true);
      return;
    }
  }catch(e){}
  avisar("No he podido copiarlo. Selecciona el texto a mano.", true);
}

/* ══════════════════════════════════════════════════════════════
   MES: el cuadrante
   ══════════════════════════════════════════════════════════════ */
function verMes(main){
  var dias=diasDe(ui.mes);
  var t=sumaCuentas(dias);
  var vrMes=visaRealDe(dias);
  var cierreMes=recuentoHasta(ui.mes);

  main.innerHTML=
    cabecera("Cuadrante de "+mesLargo(ui.mes),
      "Un día por fila: lo cobrado, lo pagado y cómo quedó el fondo de caja.",
      '<div class="campo"><label class="lbl" for="m_mes">Mes</label>'+
      '<input type="month" id="m_mes" value="'+esc(ui.mes)+'"></div>')+
    '<div class="cifras">'+
      '<div class="cifra"><div class="k">Ventas del mes</div><div class="v acento">'+eur(t.ventas)+'</div>'+
        '<div class="n">'+t.dias+' días anotados</div></div>'+
      '<div class="cifra"><div class="k">Visa</div><div class="v">'+eur(t.visa)+'</div>'+
        '<div class="n">'+(t.ventas>0?num(t.visa/t.ventas*100,0)+"%":"—")+'</div></div>'+
      '<div class="cifra"><div class="k">Efectivo</div><div class="v">'+eur(t.efectivo)+'</div>'+
        '<div class="n">'+(t.ventas>0?num(t.efectivo/t.ventas*100,0)+"%":"—")+'</div></div>'+
      /* En el mes, la casilla que antes repetía la cuenta del % ahora
         enseña lo que de verdad se contó en el cajón. */
      '<div class="cifra"><div class="k">Efectivo real</div><div class="v">'+
        (t.efectivoReal>0.004?eur(t.efectivoReal):"—")+'</div>'+
        '<div class="n"'+(t.efectivoReal>0.004?' style="color:'+colorDiferencia(t.difReal)+'"':"")+'>'+
        (t.efectivoReal>0.004?esc(textoDiferencia(t.difReal))+" contra el efectivo"
                             :"lo que cuentas en el cajón")+'</div></div>'+
      '<div class="cifra"><div class="k">Pagos</div><div class="v malo">'+eur(t.gastos)+'</div>'+
        '<div class="n">pagados de caja</div></div>'+
      casillaVisaReal(vrMes, vrMes
        ? eur(vrMes.visa)+" de visas de "+eur(r2(vrMes.visa+vrMes.efectivo))+" vendidos, en "+
          vrMes.dias+(vrMes.dias===1?" día":" días")+" con efectivo real"
        : "sale cuando escribes el efectivo real")+
      /* El recuento con el que se cierra ESTE mes, no el de hoy: mirando
         un mes de hace medio año salía el saldo de ahora. */
      '<div class="cifra"><div class="k">C. amarilla</div><div class="v amarilla">'+
        eur(cierreMes?r2(+cierreMes.aAmarilla||0):0)+'</div>'+
        '<div class="n">'+(cierreMes?"recuento del "+esc(dmy(cierreMes.fecha)):"sin recuentos")+
        '</div></div>'+
      '<div class="cifra"><div class="k">Sobra amarilla</div><div class="v">'+eur(t.sobrante)+'</div>'+
        '<div class="n">lo que pasó de '+eur(objetivoAmarilla())+'</div></div>'+
    '</div>'+
    '<div class="tarjeta"><div class="tarjeta-cab"><h2>Días</h2>'+
      '<span class="pista">Pulsa un día para abrirlo</span></div>'+
      '<div class="tabla-caja" id="cuadrante"></div></div>'+
    tarjetaCuadreMes(ui.mes)+

    /* La hoja de papel del mes, escaneada. Sirve de respaldo y para
       contrastar cuando un número no cuadra. */
    '<div class="tarjeta" style="margin-top:16px">'+
      '<div class="tarjeta-cab"><h2>La hoja de '+esc(mesLargo(ui.mes))+'</h2>'+
        '<span class="pista">La foto de tu cuadrante en papel</span></div>'+
      '<div class="tarjeta-cuerpo" id="cajaHoja"></div></div>';

  document.getElementById("m_mes").addEventListener("change", function(){
    ui.mes=this.value; ui.dia=this.value+"-01"; pintar();
  });

  pintarHoja();   /* va aparte de la tabla: un mes sin días también puede tener su hoja */

  var caja=document.getElementById("cuadrante");
  if(!dias.length){
    caja.innerHTML='<div class="vacio"><strong>Sin días anotados en '+esc(mesLargo(ui.mes))+'</strong>'+
      'Ve a «Día» y anota el primer cierre.</div>';
    return;
  }
  /* Aquí había dos columnas con la misma invención: «Efectivo», que es
     la cifra guardada, y «Debería haber», que era esa misma cuenta
     rehecha con el % de hoy. Como el % se ha tocado por el camino, la
     segunda marcaba en rojo un desfase todos los días —«faltan 57,60»,
     «faltan 64,20»— que no era dinero que faltara, sino dos cálculos
     hechos con porcentajes distintos. Queda una sola, apagada y con su
     nombre: la cuenta de la app. La de verdad es la del recuento. */
  caja.innerHTML='<table><thead><tr><th>Día</th><th class="num">Visas</th>'+
    '<th class="num">Efectivo<div style="font-weight:400;color:var(--muted);font-size:11px">'+
      (pctVisa()?'el '+num(100-pctVisa(),0)+' % de las visas':'escrito a mano')+'</div></th>'+
    '<th class="num">Efec. real<div style="font-weight:400;color:var(--muted);font-size:11px">'+
      'contado en el cajón</div></th>'+
    '<th class="num">Pagos</th><th class="num">C. amarilla</th><th class="num">Fondo caja</th>'+
    '<th class="num">Sobra am.</th><th class="num">Ventas</th></tr></thead><tbody>'+
    dias.map(function(d){
      var c=cuentasDia(d);
      var esHoy=(d.fecha===hoyISO());
      return '<tr'+(esHoy?' class="hoy"':'')+' style="cursor:pointer" data-dia="'+d.fecha+'">'+
        "<td><strong>"+d.fecha.slice(8)+"</strong> "+
          '<span style="color:var(--muted);font-size:12px">'+diaSemana(d.fecha).slice(0,3)+"</span></td>"+
        '<td class="num">'+eur(c.visa)+"</td>"+
        /* Apagada: no es dinero, es la cuenta. Y si no es la que saldría
           con el % de ahora, se dice, que es lo único que aportaba la
           columna que había al lado. */
        '<td class="num" style="color:var(--muted)">'+eur(c.efectivo)+
          /* La guardada puede no ser la que saldría hoy: o se escribió a
             mano, o ese día el % era otro. Sin saber cuál de las dos, se
             dice lo único cierto: lo que daría el % de ahora. */
          (pctVisa() && c.visa>0 && Math.abs(c.difEfectivo)>=0.005
            ? '<div style="font-size:11px">por el % de hoy: '+eur(c.efectivoPrevisto)+'</div>'
            : "")+"</td>"+
        /* Lo contado esa noche: el único dinero de esta tabla que ha
           tocado alguien. Antes iba en rojo lo que le faltaba contra la
           cifra de al lado, pero eso es medirse contra una suposición. */
        '<td class="num">'+(c.hayReal
          ? "<strong>"+eur(c.efectivoReal)+"</strong>"
          : '<span style="color:var(--muted)">sin contar</span>')+"</td>"+
        '<td class="num"'+(c.gastos>0?' style="color:var(--malo)"':"")+">"+(c.gastos>0?eur(c.gastos):"—")+"</td>"+
        '<td class="num"'+(c.amarilla>0?' style="color:var(--amarilla);font-weight:600"':"")+">"+
          (c.amarilla>0?eur(c.amarilla):"—")+"</td>"+
        '<td class="num">'+(c.fondo>0?eur(c.fondo):"—")+"</td>"+
        '<td class="num">'+(c.sobrante>0.004?"<strong>"+eur(c.sobrante)+"</strong>":"—")+"</td>"+
        '<td class="num">'+eur(c.ventas)+"</td></tr>";
    }).join("")+
    '</tbody><tfoot><tr><td>'+t.dias+' días</td>'+
      '<td class="num">'+eur(t.visa)+'</td>'+
      '<td class="num" style="color:var(--muted)">'+eur(t.efectivo)+'</td>'+
      '<td class="num">'+(t.efectivoReal>0.004?"<strong>"+eur(t.efectivoReal)+"</strong>":"—")+'</td>'+
      /* La amarilla y el fondo son recuentos: sumar los de todos los días
         daría una cifra que no existe en ninguna parte. */
      '<td class="num">'+eur(t.gastos)+'</td>'+
      '<td class="num" style="color:var(--muted)">—</td>'+
      '<td class="num" style="color:var(--muted)">—</td>'+
      '<td class="num">'+eur(t.sobrante)+'</td>'+
      '<td class="num">'+eur(t.ventas)+'</td></tr></tfoot></table>';

  var botonCeros=document.getElementById("cerosMes");
  if(botonCeros) botonCeros.addEventListener("click", function(){ ponerCerosDelMes(ui.mes); });

  var listaCuadre=document.getElementById("cuadreMesLista");
  if(listaCuadre) listaCuadre.querySelectorAll("tr[data-dia]").forEach(function(tr){
    tr.addEventListener("click", function(){
      ui.dia=tr.getAttribute("data-dia"); ui.vista="dia"; pintar();
    });
  });

  caja.querySelectorAll("[data-dia]").forEach(function(tr){
    tr.addEventListener("click", function(){
      ui.dia=tr.getAttribute("data-dia"); ui.vista="dia"; pintar();
    });
  });
}

/* ══════════════════════════════════════════════════════════════
   CÓMO CUADRÓ EL MES
   ══════════════════════════════════════════════════════════════
   El cuadre de un día ya está, pero de uno en uno no se ve nada: hay
   que entrar día por día para saber si el mes va bien. Esto hace la
   cuenta de los treinta y dice las tres cosas que importan:

     - cuántos días cuadran
     - cuántos bailan y cuánto baila en total
     - cuáles no se pueden cuadrar todavía, y qué les falta

   Y un aviso aparte para los días que salen en negativo, que no es un
   descuadre cualquiera: si por las cajas sale menos de cero, es que se
   llevaron dinero y nadie lo apuntó. */
/* Un cajón contado a cero en un día con ventas en metálico no es un
   recuento: es que esa noche nadie contó. Darlo por bueno pintaría de
   rojo el mes entero con descuadres que no existen. */
function cajonSinContar(d, c){
  if(!c.hayReal) return true;
  return (Math.abs(c.efectivoReal)<0.005 && c.ventas>0.005);
}
function cuadreMes(ym){
  var r={ dias:0, cuadran:0, bailan:[], sinContar:[], pendientes:[], negativos:[],
          ceros:0, baila:0, porCajas:0, contado:0 };
  diasDe(ym).forEach(function(d){
    r.dias++;
    var q=cuadreDia(d.fecha), c=cuentasDia(d);
    if(!q || !q.hay){ r.pendientes.push({fecha:d.fecha, falta:(q&&q.falta)||"datos"}); return; }
    r.porCajas=r2(r.porCajas+q.efectivo);
    if(q.efectivo < -0.005) r.negativos.push({fecha:d.fecha, importe:q.efectivo});
    if(cajonSinContar(d,c)){
      if(c.hayReal) r.ceros++;
      r.sinContar.push(d.fecha);
      return;
    }
    r.contado=r2(r.contado+c.efectivoReal);
    var dif=r2(c.efectivoReal-q.efectivo);
    if(Math.abs(dif)<0.005) r.cuadran++;
    else { r.bailan.push({fecha:d.fecha, dif:dif}); r.baila=r2(r.baila+dif); }
  });
  return r;
}

/* Poner un cero en «se saca» a todos los días del mes a los que les
   falte, que es lo que separa un mes entero de poder cuadrarse. El cero
   dice «esa noche no saqué nada», así que se pregunta antes. */
function ponerCerosDelMes(ym){
  var faltan=diasDe(ym).filter(function(d){ return d.retirado==null || d.retirado===""; });
  if(!faltan.length){ avisar("No falta en ningún día de este mes."); return; }
  confirmar("Poner 0 en lo que se saca",
    '<p style="margin:0 0 10px">Hay <strong>'+faltan.length+'</strong> '+
    (faltan.length===1?'día':'días')+' de '+esc(mesLargo(ym))+' sin apuntar lo que se saca al '+
    'cerrar, y sin ese dato el día no puede cuadrar.</p>'+
    '<p style="margin:0">Si esas noches no sacaste nada, pongo un <strong>0</strong> y el mes '+
    'queda listo para cuadrar. Si algún día sí sacaste, lo escribes luego en ese día y ya está.</p>',
    function(){
      faltan.forEach(function(d){ d.retirado=0; });
      guardar(); pintar();
      avisar("Puestos a 0 "+faltan.length+(faltan.length===1?" día":" días")+".");
    }, {aceptar:"Poner 0"});
}

function tarjetaCuadreMes(ym){
  var r=cuadreMes(ym);
  if(!r.dias) return "";
  var conCuenta=r.cuadran+r.bailan.length;
  var faltaSacar=diasDe(ym).filter(function(d){ return d.retirado==null || d.retirado===""; });

  function fila(fecha, texto, color){
    return '<tr data-dia="'+esc(fecha)+'" style="cursor:pointer">'+
      '<td><strong>'+esc(dmy(fecha))+'</strong> '+
      '<span style="color:var(--muted);font-size:12px">'+esc(diaSemana(fecha).slice(0,3))+'</span></td>'+
      '<td'+(color?' style="color:'+color+'"':"")+'>'+texto+'</td></tr>';
  }
  /* Antes esto escupía treinta y una filas diciendo lo mismo. Ahora cada
     motivo va junto, con unos cuantos días de muestra. */
  function grupo(titulo, filas, nota){
    if(!filas.length) return "";
    var muestra=filas.slice(0,8), resto=filas.length-muestra.length;
    return '<tr><td colspan="2" class="lbl" style="padding-top:12px">'+esc(titulo)+
           ' &middot; '+filas.length+(nota?' <span style="text-transform:none;letter-spacing:0">'+
           nota+'</span>':"")+'</td></tr>'+
           muestra.join("")+
           (resto>0 ? '<tr><td colspan="2" class="nota" style="padding:6px 0 0">y '+resto+
                      (resto===1?' día más':' días más')+'.</td></tr>' : "");
  }
  var lista="";
  lista+=grupo("En negativo", r.negativos.map(function(x){
    return fila(x.fecha, 'salen <strong>'+eur(x.importe)+'</strong>: falta apuntar lo que se '+
      'llevaron', "var(--malo)");
  }));
  lista+=grupo("No cuadran", r.bailan.slice()
    .sort(function(a,b){ return Math.abs(b.dif)-Math.abs(a.dif); })
    .map(function(x){
      return fila(x.fecha, (x.dif<0?'faltan ':'sobran ')+'<strong>'+eur(Math.abs(x.dif))+
        '</strong> en el cajón', colorDiferencia(x.dif));
    }));

  /* Los pendientes, por motivo: casi siempre es el mismo para todo el mes. */
  var porMotivo={};
  r.pendientes.forEach(function(x){ (porMotivo[x.falta]=porMotivo[x.falta]||[]).push(x.fecha); });
  Object.keys(porMotivo).forEach(function(motivo){
    lista+=grupo("Falta "+motivo, porMotivo[motivo].map(function(f){
      return fila(f, 'falta '+esc(motivo), "var(--aviso)");
    }));
  });

  lista+=grupo("Sin contar el cajón", r.sinContar.map(function(f){
    return fila(f, 'por las cajas sale la cifra, pero el cajón no se contó', "var(--muted)");
  }), r.ceros ? '('+r.ceros+' con un 0 escrito, que tomo como sin contar)' : "");

  var veredicto;
  if(!conCuenta){
    veredicto='<p class="nota" style="margin:0">Todavía no se puede cuadrar ningún día de este mes. '+
      'Con el recuento de la amarilla, lo que se saca al cerrar y el cajón contado, sale solo.</p>';
  } else if(!r.bailan.length && !r.negativos.length){
    veredicto='<p class="nota" style="margin:0;color:var(--ok)"><strong>El mes cuadra.</strong> '+
      'Los '+r.cuadran+' días que se pueden comprobar dan lo mismo por el cajón que por las cajas.</p>';
  } else {
    /* Cuando casi todos los días bailan para el mismo lado, no son
       treinta descuadres: es uno solo repetido treinta veces, y casi
       siempre es la misma causa. Merece la pena decirlo. */
    var pista="";
    if(r.bailan.length>=3){
      var menos=r.bailan.filter(function(x){ return x.dif<0; });
      var mas=r.bailan.filter(function(x){ return x.dif>0; });
      var lado=(menos.length>=r.bailan.length*0.7) ? menos
             : (mas.length>=r.bailan.length*0.7) ? mas : null;
      if(lado){
        var media=r2(lado.reduce(function(t,x){ return t+Math.abs(x.dif); },0)/lado.length);
        pista=' En '+lado.length+' de los '+r.bailan.length+' pasa lo mismo: '+
          (lado===menos?'falta':'sobra')+' una media de <strong>'+eur(media)+'</strong>. '+
          'Cuando se repite así no suelen ser treinta fallos, sino uno: '+
          (lado===menos
            ? 'algo que sale todos los días y no se apunta, o el cajón contado sin el cambio.'
            : 'el cajón contado con el cambio de la mañana dentro, o algo que entra y no se apunta.');
      }
    }
    veredicto='<p class="nota" style="margin:0">De los '+conCuenta+' días que se pueden comprobar, '+
      '<strong>'+r.cuadran+'</strong> cuadran y <strong>'+r.bailan.length+'</strong> no. '+
      'En total '+(r.baila<0?'faltan ':'sobran ')+'<strong>'+eur(Math.abs(r.baila))+'</strong> '+
      'en el mes, y eso no es lo mismo que el dinero que baila cada día: unos días sobra y otros '+
      'falta, y aquí se restan entre ellos.'+pista+'</p>';
  }

  return '<div class="tarjeta" style="margin-top:16px">'+
    '<div class="tarjeta-cab"><h2>Cómo cuadró el mes</h2>'+
      '<span class="pista">Pulsa un día para abrirlo</span></div>'+
    '<div class="tarjeta-cuerpo">'+
      '<div class="cifras" style="margin-bottom:12px">'+
        '<div class="cifra"><div class="k">Días que cuadran</div>'+
          '<div class="v'+(r.cuadran?' ok':'')+'">'+r.cuadran+'</div>'+
          '<div class="n">de '+conCuenta+' comprobables</div></div>'+
        '<div class="cifra"><div class="k">No cuadran</div>'+
          '<div class="v'+(r.bailan.length?' malo':'')+'">'+r.bailan.length+'</div>'+
          '<div class="n">'+(r.bailan.length?eur(Math.abs(r.baila))+' en total':'ninguno')+'</div></div>'+
        '<div class="cifra"><div class="k">Sin poder cuadrar</div>'+
          '<div class="v">'+(r.pendientes.length+r.sinContar.length)+'</div>'+
          '<div class="n">les falta algún dato</div></div>'+
        '<div class="cifra"><div class="k">Efectivo por las cajas</div>'+
          '<div class="v acento">'+eur(r.porCajas)+'</div>'+
          '<div class="n">lo que suben + pagos + lo que sacas</div></div>'+
      '</div>'+
      veredicto+
      (faltaSacar.length
        ? '<div style="margin-top:10px"><button class="btn sm fuerte" id="cerosMes">'+
          'Poner 0 en los '+faltaSacar.length+' días sin apuntar</button>'+
          '<span class="nota" style="margin-left:8px">si esas noches no sacaste nada</span></div>'
        : "")+
      (lista ? '<div class="tabla-caja" style="margin-top:10px" id="cuadreMesLista">'+
               '<table><tbody>'+lista+'</tbody></table></div>' : "")+
    '</div></div>';
}

/* ══════════════════════════════════════════════════════════════
   COMPARAR
   ══════════════════════════════════════════════════════════════
   Un mes suelto no dice nada: 100.000 € de ventas es mucho o poco según
   lo que hicieras el año pasado por estas fechas. Y en un sitio de
   temporada, comparar agosto con septiembre tampoco vale: hay que
   comparar agosto con AGOSTO.

   Así que aquí van las dos comparaciones que sirven: cada mes contra el
   mes anterior, y cada mes contra el mismo mes del año pasado. Escritas
   y dibujadas, que una cosa se ve en la tabla y la otra en el dibujo.

   Los dibujos son SVG a pelo, sin librerías: son cuatro barras y una
   línea, y traerse media web para eso sería tirar de un cañón. */

function mesesConDatos(){
  var hay={};
  (libro.dias||[]).forEach(function(d){ var m=(d.fecha||"").slice(0,7); if(m) hay[m]=1; });
  return Object.keys(hay).sort();
}
function aniosConDatos(){
  var hay={};
  (libro.dias||[]).forEach(function(d){ var a=(d.fecha||"").slice(0,4); if(a) hay[a]=1; });
  return Object.keys(hay).sort();
}
function nombreMes(ym){
  var a=ym.split("-");
  return MESES[+a[1]-1]+" "+a[0];
}
function nombreMesCorto(ym){
  var a=ym.split("-");
  return MESES[+a[1]-1].slice(0,3)+" "+a[0].slice(2);
}
/* El porcentaje de verdad: qué parte de la venta se cobró con tarjeta.
   No es el % de Ajustes —ése se aplica a las visas— sino el de verdad. */
function pctVisaDe(t){ return t.ventas>0 ? r2(t.visa/t.ventas*100) : null; }
function pctPagosDe(t){ return t.ventas>0 ? r2(t.gastos/t.ventas*100) : null; }

/* Cuánto ha cambiado una cifra respecto a otra, en tanto por ciento.
   Sin cifra de antes no hay variación: no es un 0 %, es que no hay con
   qué comparar, y pintarlo como 0 sería decir que no cambió nada. */
function variacion(ahora, antes){
  if(antes==null || antes===0) return null;
  return r2((ahora-antes)/antes*100);
}
function pintaVariacion(v, alReves){
  if(v==null) return '<span style="color:var(--muted)">—</span>';
  var sube=v>0.05, baja=v<-0.05;
  var col=(!sube&&!baja) ? "var(--muted)"
        : (alReves ? (sube?"var(--malo)":"var(--ok)") : (sube?"var(--ok)":"var(--malo)"));
  return '<span style="color:'+col+';font-weight:600">'+
         (sube?"+":baja?"−":"")+num(Math.abs(v),1)+' %</span>';
}

/* ── Los dibujos ──────────────────────────────────────────────── */
/* Barras apiladas: la visa abajo y el efectivo encima, para que se vea
   de un golpe el tamaño del mes y de qué está hecho. */
function grafBarras(filas, opciones){
  opciones=opciones||{};
  var W=Math.max(340, filas.length*62+40), H=210, base=H-34, techo=16;
  var tope=Math.max.apply(null, filas.map(function(f){
    return f.partes.reduce(function(t,p){ return t+p.valor; },0); }).concat([1]));
  var esc2=function(v){ return (base-techo)*v/tope; };
  var ancho=Math.min(42, (W-40)/filas.length-12);

  var barras=filas.map(function(f, i){
    var x=20+i*((W-40)/filas.length)+((W-40)/filas.length-ancho)/2;
    var y=base, trozos="";
    f.partes.forEach(function(p){
      var h=esc2(p.valor);
      if(h>0.4){ y-=h; trozos+='<rect x="'+x.toFixed(1)+'" y="'+y.toFixed(1)+'" width="'+ancho.toFixed(1)+
        '" height="'+h.toFixed(1)+'" fill="'+p.color+'"><title>'+esc(f.etiqueta+" · "+p.nombre+": "+eur(p.valor))+
        '</title></rect>'; }
    });
    var total=f.partes.reduce(function(t,p){ return t+p.valor; },0);
    return trozos+
      '<text x="'+(x+ancho/2).toFixed(1)+'" y="'+(y-5).toFixed(1)+'" text-anchor="middle" '+
        'font-size="10" font-family="var(--mono)" fill="var(--muted)">'+
        (total>=1000?num(total/1000,1)+"k":num(total,0))+'</text>'+
      '<text x="'+(x+ancho/2).toFixed(1)+'" y="'+(base+14)+'" text-anchor="middle" '+
        'font-size="10" font-family="var(--mono)" fill="var(--muted)">'+esc(f.etiqueta)+'</text>';
  }).join("");

  return '<div class="grafico"><svg viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="xMidYMid meet" '+
    'role="img" aria-label="'+esc(opciones.titulo||"Gráfico")+'">'+
    '<line x1="14" y1="'+base+'" x2="'+(W-14)+'" y2="'+base+'" stroke="var(--linea)" stroke-width="1"/>'+
    barras+'</svg></div>';
}

/* Una línea para el porcentaje: lo que importa aquí no es el tamaño
   sino si sube o baja, y eso una línea lo dice mejor que una barra. */
function grafLinea(filas, opciones){
  opciones=opciones||{};
  var W=Math.max(340, filas.length*62+40), H=170, base=H-34, techo=18;
  var vals=filas.map(function(f){ return f.valor; }).filter(function(v){ return v!=null; });
  if(!vals.length) return "";
  var min=Math.min.apply(null, vals), max=Math.max.apply(null, vals);
  if(max-min<1){ max=max+1; min=min-1; }
  var y=function(v){ return base-(base-techo)*(v-min)/(max-min); };
  var x=function(i){ return 24+i*((W-48)/Math.max(1,filas.length-1)); };

  var puntos=filas.map(function(f,i){ return f.valor==null?null:[x(i), y(f.valor)]; });
  var camino=puntos.filter(Boolean).map(function(p,i){
    return (i?"L":"M")+p[0].toFixed(1)+" "+p[1].toFixed(1); }).join(" ");

  return '<div class="grafico"><svg viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="xMidYMid meet" '+
    'role="img" aria-label="'+esc(opciones.titulo||"Gráfico")+'">'+
    '<line x1="14" y1="'+base+'" x2="'+(W-14)+'" y2="'+base+'" stroke="var(--linea)" stroke-width="1"/>'+
    '<path d="'+camino+'" fill="none" stroke="var(--acento)" stroke-width="2.5" '+
      'stroke-linejoin="round" stroke-linecap="round"/>'+
    filas.map(function(f,i){
      if(f.valor==null) return "";
      return '<circle cx="'+x(i).toFixed(1)+'" cy="'+y(f.valor).toFixed(1)+'" r="4" '+
        'fill="var(--sup)" stroke="var(--acento)" stroke-width="2.5"><title>'+
        esc(f.etiqueta+": "+num(f.valor,1)+" %")+'</title></circle>'+
        '<text x="'+x(i).toFixed(1)+'" y="'+(y(f.valor)-10).toFixed(1)+'" text-anchor="middle" '+
        'font-size="10" font-family="var(--mono)" fill="var(--muted)">'+num(f.valor,0)+'%</text>'+
        '<text x="'+x(i).toFixed(1)+'" y="'+(base+14)+'" text-anchor="middle" '+
        'font-size="10" font-family="var(--mono)" fill="var(--muted)">'+esc(f.etiqueta)+'</text>';
    }).join("")+
    '</svg></div>';
}

/* Enero contra enero, agosto contra agosto. En un sitio de temporada
   ésta es LA comparación: los doce meses en el eje y, dentro de cada
   uno, un palo por año. Así se ve de un golpe si este agosto ha ido
   mejor o peor que los anteriores, que mirando una fila de meses
   seguidos no se ve —lo único que se ve ahí es que en agosto se vende
   más que en octubre, y eso ya se sabe.

   Los meses sin datos se quedan sin palo, a propósito: el hueco dice
   que falta esa hoja, y rellenarlo con un cero diría que ese mes no se
   vendió nada. */
var COLORES_ANIO=["var(--acento)","var(--amarilla)","var(--ok)","var(--malo)","var(--aviso)"];

function grafMesesPorAnio(datos, mide){
  var anios=[]; var valor={};
  datos.forEach(function(d){
    var a=d.ym.slice(0,4), m=+d.ym.slice(5,7);
    if(anios.indexOf(a)<0) anios.push(a);
    valor[a+"-"+m]=medidaDe(d, mide);
  });
  anios.sort();
  if(!anios.length) return "";

  var grupo=Math.max(46, anios.length*17+14);
  var W=Math.max(420, 12*grupo+46), H=232, base=H-38, techo=20;
  var vals=[];
  Object.keys(valor).forEach(function(k){ if(valor[k]!=null) vals.push(valor[k]); });
  var tope=Math.max.apply(null, vals.concat([1]));

  /* Con euros, la barra sale de cero: media barra es media caja y eso
     hay que poder verlo. Con porcentajes no: entre el 77 % y el 96 %
     hay un mundo, pero saliendo de cero los palos quedan todos igual de
     altos y el dibujo no dice nada. Ahí el suelo se pone un poco por
     debajo del más bajo, y al lado se avisa de dónde empieza. */
  var suelo=0;
  if(mide==="pct" && vals.length){
    var min=Math.min.apply(null, vals);
    suelo=Math.max(0, Math.floor((min-4)/5)*5);
  }
  var alto=function(v){
    if(tope<=suelo) return base-techo;
    return (base-techo)*(v-suelo)/(tope-suelo);
  };
  var ancho=Math.min(15, (grupo-10)/anios.length-2);

  var dibujo="";
  for(var m=1;m<=12;m++){
    var x0=30+(m-1)*grupo;
    anios.forEach(function(a, i){
      var v=valor[a+"-"+m];
      if(v==null) return;
      var h=alto(v), x=x0+(grupo-(anios.length*(ancho+2)))/2+i*(ancho+2);
      dibujo+='<rect x="'+x.toFixed(1)+'" y="'+(base-h).toFixed(1)+'" width="'+ancho.toFixed(1)+
        '" height="'+Math.max(0.6,h).toFixed(1)+'" fill="'+COLORES_ANIO[i%COLORES_ANIO.length]+
        '" rx="1.5"><title>'+esc(MESES[m-1]+" "+a+": "+textoMedida(v, mide))+'</title></rect>';
    });
    dibujo+='<text x="'+(x0+grupo/2).toFixed(1)+'" y="'+(base+15)+'" text-anchor="middle" '+
      'font-size="10" font-family="var(--mono)" fill="var(--muted)">'+MESES[m-1].slice(0,3)+'</text>';
  }
  return '<div class="grafico"><svg viewBox="0 0 '+W+' '+H+'" preserveAspectRatio="xMidYMid meet" '+
    'role="img" aria-label="Cada mes, un palo por año">'+
    '<line x1="22" y1="'+base+'" x2="'+(W-14)+'" y2="'+base+'" stroke="var(--linea)" stroke-width="1"/>'+
    (suelo>0
      ? '<text x="22" y="'+(base+15)+'" font-size="9.5" font-family="var(--mono)" '+
        'fill="var(--muted)">'+suelo+'%</text>'
      : "")+
    dibujo+'</svg></div>'+
    leyenda(anios.map(function(a,i){ return {nombre:a, color:COLORES_ANIO[i%COLORES_ANIO.length]}; }))+
    (suelo>0 ? '<p class="nota" style="margin:8px 0 0">Los palos salen desde el '+suelo+
      ' %, no desde cero: si no, del 77 al 96 % se verían todos iguales.</p>' : "");
}

/* Qué se está midiendo. Lo pidió con las cuatro cosas de la hoja, y la
   proporción de tarjeta de propina, que es la que enseña la temporada. */
var MEDIDAS=[
  {id:"ventas",   nombre:"Ventas"},
  {id:"visa",     nombre:"Visa"},
  {id:"efectivo", nombre:"Efectivo"},
  {id:"gastos",   nombre:"Pagos"},
  {id:"porDia",   nombre:"Ventas al día"},
  {id:"pct",      nombre:"% con tarjeta"}
];
function medidaDe(d, mide){
  if(mide==="pct") return d.pct;
  if(mide==="porDia") return d.porDia;
  return d.t[mide];
}
function textoMedida(v, mide){
  if(v==null) return "—";
  return mide==="pct" ? num(v,0)+" %" : eur(v);
}

function leyenda(cosas){
  return '<div class="leyenda">'+cosas.map(function(c){
    return '<span><i style="background:'+c.color+'"></i>'+esc(c.nombre)+'</span>';
  }).join("")+'</div>';
}

/* La variación entre dos meses, en total si son comparables y por día
   si no. Devuelve el HTML ya pintado. */
function variacionMes(d, otro){
  if(!otro || !otro.t.dias || !d.t.dias) return '<span style="color:var(--muted)">—</span>';
  var descuadre=Math.abs(d.t.dias-otro.t.dias)/Math.max(d.t.dias, otro.t.dias);
  if(descuadre>0.2){
    var v=variacion(d.porDia, otro.porDia);
    if(v==null) return '<span style="color:var(--muted)">—</span>';
    return pintaVariacion(v)+'<div style="font-size:10px;color:var(--muted)">al día</div>';
  }
  return pintaVariacion(variacion(d.t.ventas, otro.t.ventas));
}

function verComparar(main){
  var meses=mesesConDatos();
  if(!meses.length){
    main.innerHTML=cabecera("Comparar","Cómo va cada mes contra el anterior y contra el año pasado.")+
      '<div class="tarjeta"><div class="vacio"><strong>Todavía no hay meses que comparar</strong>'+
      'Anota unos cuantos días y aquí empezarán a salir las comparaciones.</div></div>';
    return;
  }
  var datos=meses.map(function(ym){
    var t=sumaCuentas(diasDe(ym));
    return {ym:ym, t:t, pct:pctVisaDe(t), pctPagos:pctPagosDe(t),
            porDia:t.dias>0?r2(t.ventas/t.dias):0};
  });
  var porYm={}; datos.forEach(function(d){ porYm[d.ym]=d; });
  function haceUnAnio(ym){
    var a=ym.split("-");
    return porYm[(+a[0]-1)+"-"+a[1]] || null;
  }

  var anios=aniosConDatos().map(function(a){
    var t=sumaCuentas(diasDe(a));
    return {a:a, t:t, pct:pctVisaDe(t), pctPagos:pctPagosDe(t),
            porDia:t.dias>0?r2(t.ventas/t.dias):0};
  });

  main.innerHTML=
    cabecera("Comparar",
      "Un mes suelto no dice nada. Aquí va contra el mes anterior y, lo que de verdad "+
      "importa en un sitio de temporada, contra el mismo mes del año pasado.")+

    tarjetaSospechas(datos)+
    tarjetaEnCristiano(datos, anios, haceUnAnio)+

    '<div class="tarjeta" style="margin-bottom:16px">'+
      '<div class="tarjeta-cab"><h2>Cada mes, año contra año</h2>'+
        '<span class="pista">enero contra enero, agosto contra agosto</span></div>'+
      '<div class="tarjeta-cuerpo">'+
        '<div class="chips" style="margin:0 0 14px">'+
          MEDIDAS.map(function(x){
            return '<button class="chip" data-mide="'+x.id+'" aria-pressed="'+
                   (ui.compMide===x.id)+'">'+esc(x.nombre)+'</button>';
          }).join("")+
        '</div>'+
        grafMesesPorAnio(datos, ui.compMide)+
        '<p class="nota" style="margin:12px 0 0">Los meses sin palo son los que no tienen hoja '+
        'puesta todavía. Pasando por encima de cada palo sale la cifra.</p>'+
      '</div></div>'+

    '<div class="tarjeta" style="margin-bottom:16px">'+
      '<div class="tarjeta-cab"><h2>Ventas mes a mes, en fila</h2>'+
        '<span class="pista">visa abajo, efectivo encima</span></div>'+
      '<div class="tarjeta-cuerpo">'+
        grafBarras(datos.map(function(d){
          return {etiqueta:nombreMesCorto(d.ym), partes:[
            {nombre:"Visa", valor:d.t.visa, color:"var(--acento)"},
            {nombre:"Efectivo", valor:d.t.efectivo, color:"var(--amarilla)"}]};
        }), {titulo:"Ventas de cada mes"})+
        leyenda([{nombre:"Visa", color:"var(--acento)"},
                 {nombre:"Efectivo", color:"var(--amarilla)"}])+
      '</div></div>'+

    '<div class="tarjeta" style="margin-bottom:16px">'+
      '<div class="tarjeta-cab"><h2>Qué parte se cobra con tarjeta</h2>'+
        '<span class="pista">de la venta de cada mes</span></div>'+
      '<div class="tarjeta-cuerpo">'+
        grafLinea(datos.map(function(d){
          return {etiqueta:nombreMesCorto(d.ym), valor:d.pct}; }),
          {titulo:"Porcentaje de visa"})+
        '<p class="nota" style="margin:10px 0 0">Éste es el de verdad: las visas partido por la '+
        'venta. El de <strong>Ajustes</strong> es otra cosa —se aplica a las visas para calcular '+
        'el efectivo—, y por eso no dan el mismo número.</p>'+
      '</div></div>'+

    '<div class="tarjeta" style="margin-bottom:16px">'+
      '<div class="tarjeta-cab"><h2>Pagos de cada mes</h2>'+
        '<span class="pista">lo que sale de la caja</span></div>'+
      '<div class="tarjeta-cuerpo">'+
        grafBarras(datos.map(function(d){
          return {etiqueta:nombreMesCorto(d.ym), partes:[
            {nombre:"Pagos", valor:d.t.gastos, color:"var(--malo)"}]};
        }), {titulo:"Pagos de cada mes"})+
      '</div></div>'+

    '<div class="tarjeta" style="margin-bottom:16px">'+
      '<div class="tarjeta-cab"><h2>Mes a mes</h2>'+
        '<span class="pista">contra el mes anterior y contra el año pasado</span></div>'+
      '<div class="tabla-caja"><table><thead><tr>'+
        '<th>Mes</th><th class="num">Días</th><th class="num">Visa</th><th class="num">Efectivo</th>'+
        '<th class="num">% visa</th><th class="num">Ventas</th><th class="num">Al día</th>'+
        '<th class="num">Pagos</th><th class="num">% pagos</th>'+
        '<th class="num">vs mes ant.</th><th class="num">vs año pas.</th>'+
      '</tr></thead><tbody>'+
      datos.map(function(d, i){
        var ant=i>0?datos[i-1]:null;
        var pas=haceUnAnio(d.ym);
        return '<tr style="cursor:pointer" data-mes="'+esc(d.ym)+'">'+
          '<td><strong>'+esc(nombreMes(d.ym))+'</strong></td>'+
          '<td class="num">'+d.t.dias+'</td>'+
          '<td class="num">'+eur(d.t.visa)+'</td>'+
          '<td class="num">'+eur(d.t.efectivo)+'</td>'+
          '<td class="num">'+(d.pct==null?"—":num(d.pct,0)+" %")+'</td>'+
          '<td class="num"><strong>'+eur(d.t.ventas)+'</strong></td>'+
          '<td class="num">'+eur(d.porDia)+'</td>'+
          '<td class="num" style="color:var(--malo)">'+eur(d.t.gastos)+'</td>'+
          '<td class="num">'+(d.pctPagos==null?"—":num(d.pctPagos,0)+" %")+'</td>'+
          /* Comparando meses con muy distintos días anotados, el total
             miente —«+3.338 %» contra un mes de un solo día—, así que
             ahí se compara lo del día, y se dice con el signo «/día». */
          '<td class="num">'+variacionMes(d, ant)+'</td>'+
          '<td class="num">'+variacionMes(d, pas)+'</td>'+
        '</tr>';
      }).join("")+
      '</tbody></table></div></div>'+

    '<div class="tarjeta"><div class="tarjeta-cab"><h2>Año contra año</h2>'+
      '<span class="pista">con los días que hay anotados de cada uno</span></div>'+
      '<div class="tabla-caja"><table><thead><tr>'+
        '<th>Año</th><th class="num">Días</th><th class="num">Visa</th><th class="num">Efectivo</th>'+
        '<th class="num">% visa</th><th class="num">Ventas</th><th class="num">Al día</th>'+
        '<th class="num">Pagos</th><th class="num">% pagos</th><th class="num">vs anterior</th>'+
      '</tr></thead><tbody>'+
      anios.map(function(x, i){
        var ant=i>0?anios[i-1]:null;
        return '<tr>'+
          '<td><strong>'+esc(x.a)+'</strong></td>'+
          '<td class="num">'+x.t.dias+'</td>'+
          '<td class="num">'+eur(x.t.visa)+'</td>'+
          '<td class="num">'+eur(x.t.efectivo)+'</td>'+
          '<td class="num">'+(x.pct==null?"—":num(x.pct,0)+" %")+'</td>'+
          '<td class="num"><strong>'+eur(x.t.ventas)+'</strong></td>'+
          '<td class="num">'+eur(x.porDia)+'</td>'+
          '<td class="num" style="color:var(--malo)">'+eur(x.t.gastos)+'</td>'+
          '<td class="num">'+(x.pctPagos==null?"—":num(x.pctPagos,0)+" %")+'</td>'+
          '<td class="num">'+pintaVariacion(ant?variacion(x.t.ventas, ant.t.ventas):null)+'</td>'+
        '</tr>';
      }).join("")+
      '</tbody></table></div>'+
      '<div class="tarjeta-cuerpo"><p class="nota" style="margin:0">Ojo al comparar años: cada uno '+
      'tiene los días que tenga anotados. Si de uno faltan meses, su total no es el del año, es el '+
      'de lo apuntado. La columna de días lo dice.</p></div>'+
    '</div>';

  main.querySelectorAll("[data-mide]").forEach(function(b){
    b.addEventListener("click", function(){
      ui.compMide=b.getAttribute("data-mide"); pintar();
    });
  });
  main.querySelectorAll("[data-mes]").forEach(function(tr){
    tr.addEventListener("click", function(){
      ui.mes=tr.getAttribute("data-mes"); ui.dia=ui.mes+"-01"; ui.vista="mes"; pintar();
    });
  });
}

/* Antes de comparar nada, mirar si hay algún número imposible. Un mes
   que paga más de lo que vende no es un mal mes: es un dedazo, y basta
   uno para que todas las comparaciones de ese año salgan torcidas.
   Pasó de verdad: 772.350 € de pagos un 5 de agosto, que se comieron el
   mes entero. Más vale que salte aquí que estar mirando gráficos que no
   significan nada. */
function tarjetaSospechas(datos){
  return avisoPagosImposibles(datos) + avisoEfectivoRaro(datos);
}

/* El efectivo que se sale de lo normal. Es el aviso que pidió: al meter
   una hoja vieja, lo que más fácil se queda a medias es la columna del
   efectivo, y no se nota mirando los totales —las ventas siguen
   pareciendo buenas— pero sí en la proporción de tarjeta.

   Se compara cada mes con la mediana de los demás, no con la media: un
   mes disparatado arrastra la media y entonces el raro parece normal y
   los normales raros. Y sólo entran los meses con una semana o más:
   con dos días, cualquier proporción es casualidad.

   No dice que esté mal, dice que lo mires. Puede que ese mes se cobrara
   de verdad casi todo con tarjeta. */
function avisoEfectivoRaro(datos){
  var buenos=datos.filter(function(d){ return d.t.dias>=7 && d.pct!=null; });
  if(buenos.length<3) return "";
  function mediana(v){
    var x=v.slice().sort(function(a,b){ return a-b; });
    var m=Math.floor(x.length/2);
    return x.length%2 ? x[m] : r2((x[m-1]+x[m])/2);
  }
  /* Contra la mediana de TODOS, no contra la de los demás: quitando uno
     cada vez, con pocos meses la mediana se mueve tanto que acababa
     marcando cuatro de cinco, y un aviso que salta siempre no lo lee
     nadie. Y diez puntos de margen, que entre invierno y verano la
     proporción cambia sola sin que nada esté mal. */
  var normal=mediana(buenos.map(function(d){ return d.pct; }));
  var raros=buenos.filter(function(d){ return Math.abs(d.pct-normal)>=10; });
  if(!raros.length) return "";
  return '<div class="aviso-caja">'+
    '<strong>El efectivo de '+(raros.length===1?"un mes se sale":"unos meses se sale")+
    ' de lo normal.</strong> En el resto, con tarjeta se cobra alrededor del '+
    num(normal,0)+' %. Aquí no: '+
    raros.map(function(d){
      return esc(nombreMes(d.ym))+' va al '+num(d.pct,0)+' % ('+eur(d.t.efectivo)+
             ' de efectivo sobre '+eur(d.t.ventas)+')';
    }).join("; ")+
    '. Puede que fuera así de verdad, pero es justo lo que pasa cuando la columna del '+
    'efectivo se queda a medias al pasar una hoja. Mira esos meses.</div>';
}

function avisoPagosImposibles(datos){
  var malos=datos.filter(function(d){ return d.t.gastos > d.t.ventas && d.t.ventas>0; });
  if(!malos.length) return "";
  return malos.map(function(d){
    /* El día que se lleva la culpa: el de más pagos de ese mes. */
    var peor=diasDe(d.ym).slice().sort(function(a,b){
      return totalGastos(b)-totalGastos(a); })[0];
    return '<div class="aviso-caja"><strong>'+esc(nombreMes(d.ym))+' tiene algo mal.</strong> '+
      'Los pagos suman '+eur(d.t.gastos)+' y las ventas '+eur(d.t.ventas)+': se pagó '+
      num(d.t.gastos/d.t.ventas,0)+' veces lo que se vendió, y eso no puede ser.'+
      (peor && totalGastos(peor)>d.t.ventas
        ? ' Casi todo está en un solo día, el <strong>'+esc(dmy(peor.fecha))+'</strong>, con '+
          eur(totalGastos(peor))+' de pagos. Míralo, que con un cero de más se tuerce el año entero.'
        : "")+
      ' Mientras esté así, las comparaciones de ese mes no valen.</div>';
  }).join("");
}

/* Lo mismo, en cristiano. La tabla la mira quien quiere el número; esto
   lo lee cualquiera de pasada. */
function tarjetaEnCristiano(datos, anios, haceUnAnio){
  var frases=[];
  var ult=datos[datos.length-1];

  if(datos.length>1){
    var ant=datos[datos.length-2];
    var v=variacion(ult.t.ventas, ant.t.ventas);
    if(v!=null) frases.push("<strong>"+esc(nombreMes(ult.ym))+"</strong> lleva "+
      eur(ult.t.ventas)+" en "+plural(ult.t.dias,"día","días")+", "+
      (Math.abs(v)<0.05 ? "lo mismo que" : (v>0?"un "+num(Math.abs(v),1)+" % más que":
       "un "+num(Math.abs(v),1)+" % menos que"))+" "+esc(nombreMes(ant.ym))+".");
  }

  /* La comparación que de verdad sirve en un sitio de temporada. */
  datos.forEach(function(d){
    var pas=haceUnAnio(d.ym);
    if(!pas || !pas.t.dias || !d.t.dias) return;

    /* Con muy distintos días anotados, comparar los totales miente: un
       mes con un día apuntado sale «un 97 % menos» y no es que fuera
       mal, es que no está entero. En ese caso se compara por día, que
       es lo único que se puede comparar. */
    var descuadre=Math.abs(d.t.dias-pas.t.dias)/Math.max(d.t.dias,pas.t.dias);
    var porDia=(descuadre>0.2);
    var v=porDia ? variacion(d.porDia, pas.porDia) : variacion(d.t.ventas, pas.t.ventas);
    if(v==null) return;

    var t="<strong>"+esc(nombreMes(d.ym))+"</strong> contra "+esc(nombreMes(pas.ym))+": ";
    if(porDia){
      t+=eur(d.porDia)+" al día contra "+eur(pas.porDia)+", "+
        (Math.abs(v)<0.05?"prácticamente igual":
         (v>0?"un "+num(Math.abs(v),1)+" % más":"un "+num(Math.abs(v),1)+" % menos"))+
        " (van por día porque de uno hay "+plural(d.t.dias,"día","días")+
        " y del otro "+plural(pas.t.dias,"día","días")+")";
    } else {
      t+=eur(d.t.ventas)+" contra "+eur(pas.t.ventas)+", "+
        (Math.abs(v)<0.05?"prácticamente igual":
         (v>0?"un "+num(Math.abs(v),1)+" % más":"un "+num(Math.abs(v),1)+" % menos"));
      var vg=variacion(d.t.gastos, pas.t.gastos);
      /* Si uno de los dos meses tiene los pagos disparados, callarse:
         la comparación de pagos no diría nada cierto. */
      var fiable=(d.t.gastos<=d.t.ventas && pas.t.gastos<=pas.t.ventas);
      if(fiable && vg!=null && Math.abs(vg)>=1)
        t+=". Los pagos, un "+num(Math.abs(vg),1)+" % "+(vg>0?"más":"menos")+
           (vg>v+1 ? ", que suben más que las ventas" : "");
    }
    frases.push(t+".");
  });

  /* Dónde está el dinero: si el efectivo cae, no es lo mismo vender lo
     mismo. */
  if(datos.length>1){
    var pr=datos[0], ul=datos[datos.length-1];
    if(pr.pct!=null && ul.pct!=null && Math.abs(ul.pct-pr.pct)>=1){
      frases.push("Con tarjeta se cobra cada vez "+(ul.pct>pr.pct?"más":"menos")+": del "+
        num(pr.pct,0)+" % en "+esc(nombreMes(pr.ym))+" al "+num(ul.pct,0)+" % en "+
        esc(nombreMes(ul.ym))+".");
    }
  }
  var mejor=datos.slice().sort(function(a,b){ return b.porDia-a.porDia; })[0];
  if(mejor && mejor.porDia>0)
    frases.push("El mes que más ha dado por día es <strong>"+esc(nombreMes(mejor.ym))+
      "</strong>, con "+eur(mejor.porDia)+" de media.");

  if(!frases.length) return "";
  return '<div class="tarjeta" style="margin-bottom:16px">'+
    '<div class="tarjeta-cab"><h2>Lo que dicen los números</h2></div>'+
    '<div class="tarjeta-cuerpo"><ul class="en-cristiano">'+
      frases.map(function(f){ return "<li>"+f+"</li>"; }).join("")+
    '</ul></div></div>';
}

/* ══════════════════════════════════════════════════════════════
   LA HOJA DE PAPEL
   ══════════════════════════════════════════════════════════════
   Una foto por mes, guardada con el resto de los datos. Se reduce
   antes de guardarla, pero no tanto como en el álbum de monedas:
   aquí hay que poder leer las cifras escritas a mano.
   ══════════════════════════════════════════════════════════════ */
function hojaDelMes(ym){ return (libro.hojas||{})[ym||ui.mes] || null; }

/* ── La foto del papel de la noche ────────────────────────────────
   El cierre se escribe en un papel antes de pasarlo aquí. Con la foto
   guardada en el propio día, el papel deja de hacer falta: queda el
   original al lado de los números, y se puede mandar con el parte para
   que el otro lo vea tal cual está escrito.
   Va más pequeña que la hoja del mes —900 px— porque son muchas: una
   por noche, y el libro entero sube a GitHub en cada cambio. */
function fotoDelDia(fecha){ var d=diaDe(fecha||ui.dia); return d ? (d.foto||null) : null; }
function contarFotosDia(){ return (libro.dias||[]).filter(function(d){ return d.foto; }).length; }
function pesoFotosDia(){
  var letras=(libro.dias||[]).reduce(function(s,d){ return s+String(d.foto||"").length; },0);
  var bytes=Math.round(letras*0.75);
  return bytes>1048576 ? num(bytes/1048576,1)+" MB" : num(bytes/1024,0)+" kB";
}

function pintarFotoDia(){
  var caja=document.getElementById("cajaFotoDia"); if(!caja) return;
  var foto=fotoDelDia();
  var hayDia=!!diaDe(ui.dia);

  caja.innerHTML = foto
    ? '<div style="display:flex;gap:10px;align-items:flex-start;flex-wrap:wrap">'+
        '<img src="'+esc(foto)+'" alt="El papel del '+esc(dmy(ui.dia))+'" id="fotoDiaImg" '+
        'style="width:96px;height:96px;object-fit:cover;border-radius:8px;'+
        'border:1px solid var(--linea);cursor:zoom-in;display:block">'+
        '<div style="flex:1;min-width:150px">'+
          '<div class="lbl" style="margin-bottom:4px">El papel de esta noche</div>'+
          '<div class="nota" style="margin:0 0 6px">Tócala para verla a lo ancho y ve copiando '+
          'los números aquí debajo.</div>'+
          '<div style="display:flex;gap:6px;flex-wrap:wrap">'+
            '<button type="button" class="btn sm" id="fd_ver">Verla grande</button>'+
            '<button type="button" class="btn suave sm" id="fd_cambiar">Otra foto</button>'+
            '<button type="button" class="btn suave sm malo" id="fd_quitar">Quitarla</button>'+
          '</div>'+
        '</div>'+
      '</div>'+
      '<img src="'+esc(foto)+'" alt="" id="fotoDiaAncha" style="display:none;width:100%;'+
      'margin-top:10px;border-radius:8px;border:1px solid var(--linea);cursor:zoom-out">'+
      '<input type="file" id="fd_archivo" accept="image/*" capture="environment" style="display:none">'
    : (hayDia
        ? '<button type="button" class="btn" id="fd_hacer">📷 Foto del papel</button>'+
          '<span class="nota" style="margin-left:8px">para copiar de ahí los números</span>'+
          '<input type="file" id="fd_archivo" accept="image/*" capture="environment" style="display:none">'
        : '<p class="nota" style="margin:0">Guarda primero el día y luego le haces la foto al papel.</p>');

  var archivo=document.getElementById("fd_archivo");
  if(!archivo) return;
  archivo.addEventListener("change", function(){
    var f=this.files && this.files[0];
    if(!f) return;
    encogerFoto(f, function(dataUrl){
      var d=diaDe(ui.dia);
      if(!d){ avisar("Guarda primero el día.", true); return; }
      d.foto=dataUrl;
      guardar(); pintar();
      avisar("Foto del papel guardada");
    }, 900);
  });

  var hacer=document.getElementById("fd_hacer");
  if(hacer) hacer.addEventListener("click", function(){ archivo.click(); });

  if(!foto) return;
  document.getElementById("fd_cambiar").addEventListener("click", function(){ archivo.click(); });
  document.getElementById("fd_ver").addEventListener("click", verFotoDiaGrande);
  /* Un toque la abre a lo ancho, aquí mismo, encima de las casillas:
     así se lee mientras se escribe, sin tapar el formulario. */
  function abrirAncha(){
    var ancha=document.getElementById("fotoDiaAncha");
    var chica=document.getElementById("fotoDiaImg");
    if(!ancha) return;
    var abierta=(ancha.style.display!=="none");
    ancha.style.display = abierta ? "none" : "block";
    if(chica) chica.style.opacity = abierta ? "1" : ".5";
  }
  document.getElementById("fotoDiaImg").addEventListener("click", abrirAncha);
  var ancha=document.getElementById("fotoDiaAncha");
  if(ancha) ancha.addEventListener("click", abrirAncha);
  document.getElementById("fd_quitar").addEventListener("click", function(){
    confirmar("Quitar la foto del "+dmy(ui.dia),
      '<p style="margin:0">Se borra la foto del papel. Los números del día no se tocan.</p>',
      function(){
        var d=diaDe(ui.dia); if(d) delete d.foto;
        guardar(); pintar(); avisar("Foto quitada");
      }, {aceptar:"Quitar", malo:true});
  });
}

function verFotoDiaGrande(){
  var foto=fotoDelDia(); if(!foto) return;
  var vieja=document.getElementById("dlg"); if(vieja) vieja.remove();
  var d=document.createElement("dialog"); d.id="dlg";
  d.style.maxWidth="min(1000px, calc(100% - 32px))";
  d.innerHTML='<div class="dlg-cab"><h3>El papel del '+esc(dmy(ui.dia))+'</h3>'+
    '<button class="btn suave" data-x>Cerrar</button></div>'+
    '<div class="dlg-cuerpo" style="max-height:80vh"><img src="'+esc(foto)+'" alt="" '+
    'style="width:100%;display:block;border-radius:6px"></div>';
  document.body.appendChild(d);
  d.querySelectorAll("[data-x]").forEach(function(b){
    b.addEventListener("click", function(){ d.close(); d.remove(); });
  });
  d.showModal();
}

function pintarHoja(){
  var caja=document.getElementById("cajaHoja"); if(!caja) return;
  var foto=hojaDelMes();

  caja.innerHTML = foto
    ? '<img src="'+esc(foto)+'" alt="La hoja de '+esc(mesLargo(ui.mes))+'" '+
      'id="hojaFoto" style="width:100%;max-width:620px;border-radius:8px;'+
      'border:1px solid var(--linea);cursor:zoom-in;display:block">'+
      '<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap">'+
        '<button class="btn sm" id="hoja_ver">Verla grande</button>'+
        '<button class="btn sm" id="hoja_cambiar">Cambiar la foto</button>'+
        '<button class="btn sm malo" id="hoja_quitar">Quitarla</button>'+
      '</div>'+
      '<input type="file" id="hoja_archivo" accept="image/*" capture="environment" '+
      'style="display:none">'
    : '<p class="nota" style="margin:0 0 12px">Haz una foto a la hoja del mes y déjala aquí. '+
      'Queda guardada con los datos, así que la tienes en cualquier dispositivo y sirve para '+
      'contrastar cuando un número no cuadre.</p>'+
      '<input type="file" id="hoja_archivo" accept="image/*" capture="environment" '+
      'style="width:auto">';

  var archivo=document.getElementById("hoja_archivo");
  archivo.addEventListener("change", function(){
    var f=this.files && this.files[0];
    if(!f) return;
    encogerFoto(f, function(dataUrl){
      libro.hojas=libro.hojas||{};
      libro.hojas[ui.mes]=dataUrl;
      guardar(); pintar();
      avisar("Hoja de "+mesLargo(ui.mes)+" guardada");
    });
  });

  if(!foto) return;
  document.getElementById("hoja_cambiar").addEventListener("click", function(){ archivo.click(); });
  document.getElementById("hoja_ver").addEventListener("click", verHojaGrande);
  document.getElementById("hojaFoto").addEventListener("click", verHojaGrande);
  document.getElementById("hoja_quitar").addEventListener("click", function(){
    confirmar("Quitar la hoja de "+mesLargo(ui.mes),
      '<p style="margin:0">Se borra la foto. Los días anotados no se tocan.</p>',
      function(){
        if(libro.hojas) delete libro.hojas[ui.mes];
        guardar(); pintar(); avisar("Foto quitada");
      }, {aceptar:"Quitar", malo:true});
  });
}

function verHojaGrande(){
  var foto=hojaDelMes(); if(!foto) return;
  var vieja=document.getElementById("dlg"); if(vieja) vieja.remove();
  var d=document.createElement("dialog"); d.id="dlg";
  d.style.maxWidth="min(1000px, calc(100% - 32px))";
  d.innerHTML='<div class="dlg-cab"><h3>La hoja de '+esc(mesLargo(ui.mes))+'</h3>'+
    '<button class="btn suave" data-x>Cerrar</button></div>'+
    '<div class="dlg-cuerpo" style="max-height:80vh"><img src="'+esc(foto)+'" alt="" '+
    'style="width:100%;display:block;border-radius:6px"></div>';
  document.body.appendChild(d);
  d.querySelectorAll("[data-x]").forEach(function(b){
    b.addEventListener("click", function(){ d.close(); d.remove(); });
  });
  d.showModal();
}

/* La foto se reduce antes de guardarla: 1100 px de lado largo, que es lo
   que hace falta para leer los números a mano sin que el archivo se
   dispare. El libro entero sube a GitHub en cada cambio. */
function encogerFoto(archivo, listo, medida){
  var lector=new FileReader();
  lector.onload=function(){
    var img=new Image();
    img.onload=function(){
      var max=medida||1100;
      var ancho=img.width, alto=img.height;
      if(ancho>alto && ancho>max){ alto=Math.round(alto*max/ancho); ancho=max; }
      else if(alto>=ancho && alto>max){ ancho=Math.round(ancho*max/alto); alto=max; }
      var cv=document.createElement("canvas");
      cv.width=ancho; cv.height=alto;
      var cx=cv.getContext("2d");
      cx.fillStyle="#fff"; cx.fillRect(0,0,ancho,alto);
      cx.drawImage(img,0,0,ancho,alto);
      listo(cv.toDataURL("image/jpeg", medida ? 0.68 : 0.72));
    };
    img.onerror=function(){ avisar("No he podido leer esa imagen.", true); };
    img.src=lector.result;
  };
  lector.onerror=function(){ avisar("No he podido leer ese archivo.", true); };
  lector.readAsDataURL(archivo);
}

/* ══════════════════════════════════════════════════════════════
   AÑO
   ══════════════════════════════════════════════════════════════ */
function verAnio(main){
  var anios=[...new Set((libro.dias||[]).map(function(d){ return (d.fecha||"").slice(0,4); }))]
              .filter(Boolean).sort();
  if(!anios.length) anios=[ui.anio];
  if(anios.indexOf(ui.anio)<0) ui.anio=anios[anios.length-1];

  var porMes=[];
  for(var m=1;m<=12;m++){
    var ym=ui.anio+"-"+p2(m);
    porMes.push({ym:ym, t:sumaCuentas(diasDe(ym)), cierre:recuentoHasta(ym)});
  }
  var total=sumaCuentas(diasDe(ui.anio));
  var cierreAnio=recuentoHasta(ui.anio);
  var mejorMes=porMes.slice().sort(function(a,b){ return b.t.ventas-a.t.ventas; })[0];

  main.innerHTML=
    cabecera("Año "+ui.anio,
      "Cómo ha ido cada mes y cuánto se quedó de más en la amarilla.",
      '<div class="campo"><label class="lbl" for="a_anio">Año</label><select id="a_anio">'+
        anios.map(function(a){ return '<option'+(a===ui.anio?" selected":"")+">"+a+"</option>"; }).join("")+
      '</select></div>')+
    '<div class="cifras">'+
      '<div class="cifra"><div class="k">Ventas del año</div><div class="v acento">'+eur(total.ventas)+'</div>'+
        '<div class="n">'+plural(total.dias,"día","días")+'</div></div>'+
      '<div class="cifra"><div class="k">Visa</div><div class="v">'+eur(total.visa)+'</div></div>'+
      '<div class="cifra"><div class="k">Efectivo</div><div class="v">'+eur(total.efectivo)+'</div></div>'+
      '<div class="cifra"><div class="k">Pagos</div><div class="v malo">'+eur(total.gastos)+'</div></div>'+
      '<div class="cifra"><div class="k">Sobró en la amarilla</div><div class="v">'+
        eur(total.sobrante)+'</div>'+
        '<div class="n">por encima de '+eur(objetivoAmarilla())+' en todo el año</div></div>'+
      '<div class="cifra"><div class="k">Media por día</div>'+
        '<div class="v">'+eur(total.dias>0?r2(total.ventas/total.dias):0)+'</div>'+
        '<div class="n">'+(mejorMes&&mejorMes.t.ventas>0?"mejor: "+MESES[+mejorMes.ym.split("-")[1]-1]:"")+'</div></div>'+
    '</div>'+
    '<div class="tarjeta"><div class="tarjeta-cab"><h2>Mes a mes</h2>'+
      '<span class="pista">Pulsa un mes para ver su cuadrante</span></div>'+
      '<div class="tabla-caja" id="tablaAnio"></div></div>';

  document.getElementById("a_anio").addEventListener("change", function(){ ui.anio=this.value; pintar(); });

  var maximo=Math.max.apply(null, porMes.map(function(p){ return p.t.ventas; }).concat([1]));
  document.getElementById("tablaAnio").innerHTML=
    '<table><thead><tr><th>Mes</th><th class="num">Días</th><th class="num">Visa</th>'+
    '<th class="num">Efectivo</th><th class="num">Ventas</th><th class="num">Gastos</th>'+
    '<th class="num">Sobró</th><th style="width:130px"></th></tr></thead><tbody>'+
    porMes.map(function(p){
      var vacio=p.t.dias===0;
      return '<tr'+(vacio?' style="opacity:.45"':' style="cursor:pointer"')+' data-mes="'+p.ym+'">'+
        "<td><strong>"+MESES[+p.ym.split("-")[1]-1]+"</strong></td>"+
        '<td class="num">'+(p.t.dias||"—")+"</td>"+
        '<td class="num">'+(vacio?"—":eur(p.t.visa))+"</td>"+
        '<td class="num">'+(vacio?"—":eur(p.t.efectivo))+"</td>"+
        '<td class="num"><strong>'+(vacio?"—":eur(p.t.ventas))+"</strong></td>"+
        '<td class="num">'+(vacio?"—":eur(p.t.gastos))+"</td>"+
        /* Lo que se quedó de más en la amarilla ese mes. El recuento
           del cierre no dice nada aquí —es el mismo fondo de siempre—;
           lo que interesa del mes es cuánto se guardó por encima. */
        '<td class="num">'+
          ((vacio||!p.t.sobrante)?"—":eur(p.t.sobrante))+"</td>"+
        '<td><div style="background:var(--sup2);border-radius:4px;height:7px;overflow:hidden">'+
          '<div style="background:var(--acento);height:100%;width:'+(p.t.ventas/maximo*100).toFixed(1)+'%"></div>'+
        "</div></td></tr>";
    }).join("")+
    '</tbody><tfoot><tr><td>Total</td><td class="num">'+total.dias+'</td>'+
    '<td class="num">'+eur(total.visa)+'</td><td class="num">'+eur(total.efectivo)+'</td>'+
    '<td class="num">'+eur(total.ventas)+'</td><td class="num">'+eur(total.gastos)+'</td>'+
    '<td class="num">'+(total.sobrante?eur(total.sobrante):"—")+'</td><td></td></tr></tfoot></table>';

  document.querySelectorAll("#tablaAnio [data-mes]").forEach(function(tr){
    tr.addEventListener("click", function(){
      ui.mes=tr.getAttribute("data-mes"); ui.vista="mes"; pintar();
    });
  });
}

/* ══════════════════════════════════════════════════════════════
   CUADRANTE: todos los totales, mes a mes y año a año, de un vistazo
   ══════════════════════════════════════════════════════════════ */
var CUAD_MEDIDAS=[
  {k:"ventas",   n:"Ventas"},
  {k:"visa",     n:"Visa"},
  {k:"efectivo", n:"Efectivo"},
  {k:"gastos",   n:"Pagos"},
  {k:"neto",     n:"Tras pagos"},
  {k:"sobrante", n:"Sobró amarilla"},
  {k:"dias",     n:"Días"}
];
function verCuadrante(main){
  var anios=aniosConDatos();
  if(!anios.length){
    main.innerHTML=cabecera("Cuadrante","Todavía no hay días anotados.");
    return;
  }
  var mide=ui.cuadMide||"ventas";
  var medida=CUAD_MEDIDAS.filter(function(m){ return m.k===mide; })[0]||CUAD_MEDIDAS[0];
  function fmt(v,k){ return k==="dias" ? (v?num(v):"—") : (v?eur(v):"—"); }

  /* Todas las sumas de una vez: por mes y por año. */
  var porAnio={}, porMes={};
  anios.forEach(function(a){
    porAnio[a]=sumaCuentas(diasDe(a));
    for(var m=1;m<=12;m++){ var ym=a+"-"+p2(m); porMes[ym]=sumaCuentas(diasDe(ym)); }
  });
  var todo=sumaCuentas((libro.dias||[]).filter(function(d){ return d.fecha; }));

  /* ── 1. Por años ── */
  var cols=[["dias","Días"],["visa","Visa"],["efectivo","Efectivo"],["ventas","Ventas"],
            ["gastos","Pagos"],["neto","Tras pagos"],["sobrante","Sobró"]];
  function celdasFila(t, fuerte){
    return cols.map(function(c){
      var v=fmt(t[c[0]],c[0]);
      return '<td class="num"'+(c[0]==="gastos"&&t.gastos?' style="color:var(--malo)"':"")+'>'+
             (c[0]==="ventas"||fuerte?"<strong>"+v+"</strong>":v)+"</td>";
    }).join("")+
    '<td class="num">'+(t.dias?eur(r2(t.ventas/t.dias)):"—")+"</td>";
  }
  var cabCols='<th>Año</th>'+cols.map(function(c){ return '<th class="num">'+c[1]+"</th>"; }).join("")+
              '<th class="num">Media/día</th>';
  var tablaAnios=
    '<table><thead><tr>'+cabCols+'</tr></thead><tbody>'+
    anios.slice().reverse().map(function(a){
      return '<tr style="cursor:pointer" data-anio="'+a+'"><td><strong>'+a+"</strong></td>"+celdasFila(porAnio[a])+"</tr>";
    }).join("")+
    '</tbody>'+(anios.length>1?'<tfoot><tr><td>Todos</td>'+celdasFila(todo,true)+'</tr></tfoot>':"")+'</table>';

  /* ── 2. Meses × años de la cifra elegida ── */
  var mejor={};
  anios.forEach(function(a){
    var top=null;
    for(var m=1;m<=12;m++){ var v=porMes[a+"-"+p2(m)][mide]; if(v && (top==null||v>top)) top=v; }
    mejor[a]=top;
  });
  var matriz=
    '<table><thead><tr><th>Mes</th>'+
      anios.map(function(a){ return '<th class="num">'+a+"</th>"; }).join("")+
    '</tr></thead><tbody>'+
    MESES.map(function(nom,i){
      return "<tr><td><strong>"+nom+"</strong></td>"+
        anios.map(function(a){
          var ym=a+"-"+p2(i+1), t=porMes[ym], v=t[mide];
          if(!t.dias) return '<td class="num" style="color:var(--muted)">—</td>';
          var top=(esMejor(v,mejor[a]));
          return '<td class="num" style="cursor:pointer'+(top?';color:var(--acento);font-weight:700':"")+
                 '" data-mes="'+ym+'" title="'+esc(nombreMes(ym))+(top?" · el mejor del año":"")+'">'+fmt(v,mide)+"</td>";
        }).join("")+"</tr>";
    }).join("")+
    '</tbody><tfoot><tr><td>Total año</td>'+
      anios.map(function(a){ return '<td class="num">'+fmt(porAnio[a][mide],mide)+"</td>"; }).join("")+
    '</tr><tr><td>Media por mes</td>'+
      anios.map(function(a){
        var n=0; for(var m=1;m<=12;m++){ if(porMes[a+"-"+p2(m)].dias) n++; }
        return '<td class="num">'+(n?fmt(r2(porAnio[a][mide]/n),mide):"—")+"</td>";
      }).join("")+
    '</tr></tfoot></table>';
  function esMejor(v,top){ return mide!=="gastos" && mide!=="dias" && top!=null && v===top; }

  /* ── 3. Todo junto: cada mes con todas sus cifras ── */
  var detalle=
    '<table><thead><tr><th>Mes</th>'+cols.map(function(c){ return '<th class="num">'+c[1]+"</th>"; }).join("")+
    '<th class="num">Media/día</th></tr></thead><tbody>'+
    anios.slice().reverse().map(function(a){
      var filas='<tr><td colspan="'+(cols.length+2)+'" style="font-family:var(--titulo);font-size:15px;font-weight:600;padding-top:14px">'+a+"</td></tr>";
      for(var m=1;m<=12;m++){
        var ym=a+"-"+p2(m), t=porMes[ym];
        if(!t.dias) continue;
        filas+='<tr style="cursor:pointer" data-mes="'+ym+'"><td>'+MESES[m-1]+"</td>"+celdasFila(t)+"</tr>";
      }
      return filas+'<tr style="background:var(--acento-suave)"><td><strong>Total '+a+"</strong></td>"+
             celdasFila(porAnio[a],true)+"</tr>";
    }).join("")+
    '</tbody></table>';

  main.innerHTML=
    cabecera("Cuadrante",
      "Todos los totales juntos, mes a mes y por años. Pulsa un mes o un año para abrirlo.")+
    '<div class="tarjeta" style="margin-bottom:18px"><div class="tarjeta-cab"><h2>Por años</h2>'+
      '<span class="pista">'+plural(todo.dias,"día anotado","días anotados")+'</span></div>'+
      '<div class="tabla-caja" id="cuadAnios">'+tablaAnios+'</div></div>'+
    '<div class="tarjeta" style="margin-bottom:18px"><div class="tarjeta-cab"><h2>Mes a mes: '+esc(medida.n)+'</h2>'+
      '<div class="chips">'+CUAD_MEDIDAS.map(function(m){
        return '<button class="chip" data-mide="'+m.k+'" aria-pressed="'+(m.k===mide)+'">'+m.n+"</button>";
      }).join("")+'</div></div>'+
      '<div class="tabla-caja" id="cuadMatriz">'+matriz+'</div></div>'+
    '<div class="tarjeta"><div class="tarjeta-cab"><h2>Todo junto</h2>'+
      '<span class="pista">Cada mes con todas sus cifras y el total de cada año</span></div>'+
      '<div class="tabla-caja" id="cuadDetalle">'+detalle+'</div></div>';

  main.querySelectorAll("[data-mide]").forEach(function(b){
    b.addEventListener("click", function(){ ui.cuadMide=b.getAttribute("data-mide"); pintar(); });
  });
  main.querySelectorAll("[data-mes]").forEach(function(e){
    e.addEventListener("click", function(){
      ui.mes=e.getAttribute("data-mes"); ui.dia=ui.mes+"-01"; ui.vista="mes"; pintar();
    });
  });
  main.querySelectorAll("[data-anio]").forEach(function(e){
    e.addEventListener("click", function(){ ui.anio=e.getAttribute("data-anio"); ui.vista="anio"; pintar(); });
  });
}

/* ══════════════════════════════════════════════════════════════
   CAJA AMARILLA
   ══════════════════════════════════════════════════════════════ */
function verAmarilla(main){
  var guardado=amarillaGuardado(), objetivo=objetivoAmarilla(), falta=faltaAmarilla();
  /* Cada cierre es un recuento de lo que había ese día, no una entrada:
     por eso se enseña como nivel y no se suma con los demás. */
  var deCierres=(libro.dias||[])
    .filter(function(d){ return d.aAmarilla!=null && d.aAmarilla!==""; })
    .map(function(d){ return {fecha:d.fecha, tipo:"nivel", origen:"cierre",
                              importe:+d.aAmarilla||0, motivo:"Recuento del día",
                              sobra:sobraAmarilla(d)}; });
  var deFuera=(libro.aportaciones||[]).map(function(a){
    return {id:a.id, fecha:a.fecha, tipo:"entrada", origen:"fuera",
            importe:+a.importe||0, motivo:a.motivo||"Aportación"};
  });
  var salidas=(libro.retiradas||[]).map(function(r){
    return {id:r.id, fecha:r.fecha, tipo:"salida", origen:"salida",
            importe:+r.importe||0, motivo:r.motivo||""};
  });
  var movimientos=deCierres.concat(deFuera).concat(salidas)
    .sort(function(a,b){ return (b.fecha||"").localeCompare(a.fecha||""); });

  /* Lo que ha sobrado este mes: la suma de lo que entró por encima del
     objetivo, que es lo único de la amarilla que sí se acumula. */
  var sobraMes=r2((libro.dias||[])
    .filter(function(d){ return (d.fecha||"").slice(0,7)===ui.mes; })
    .reduce(function(s,d){ return s+sobraAmarilla(d); },0));
  var cuando=fechaAmarilla();

  main.innerHTML=
    (objetivo<=0
      ? '<div class="aviso-caja">Todavía no le has puesto objetivo. Sin él no se puede saber '+
        'cuánto sobra cada día ni cuánto falta para completarlo. '+
        '<button class="btn sm" id="am_objetivo0" style="margin-left:6px">Ponerlo ahora</button></div>'
      : "")+
    cabecera("Caja amarilla",
      "Lo que hay dentro lo cuentas tú y lo anotas en el cierre de cada día. "+
      "Aquí ves el último recuento y todo lo que ha ido pasando.",
      '<button class="btn" id="am_objetivo">Cambiar objetivo</button>'+
      '<button class="btn malo" id="am_cero">Poner a cero</button>'+
      '<button class="btn" id="am_sacar">Sacar dinero</button>'+
      '<button class="btn fuerte" id="am_meter">Meter dinero</button>')+

    '<div class="tarjeta" style="margin-bottom:16px"><div class="tarjeta-cuerpo">'+
      '<div style="display:flex;justify-content:space-between;align-items:baseline;flex-wrap:wrap;gap:14px">'+
        '<div><div class="lbl">'+(cuando?"Último recuento · "+esc(dmy(cuando)):"Hay guardado")+'</div>'+
          '<div style="font-size:38px;font-weight:600;color:var(--amarilla);'+
          'font-variant-numeric:tabular-nums;line-height:1.1">'+eur(guardado)+'</div></div>'+
        '<div style="text-align:right">'+
          (falta>0
            ? '<div class="lbl">Falta para llegar a '+eur(objetivo)+'</div>'+
              '<div style="font-size:24px;font-weight:600">'+eur(falta)+'</div>'
            : '<span class="chapa ok" style="font-size:13px;padding:5px 12px">Fondo completo</span>'+
              (guardado>objetivo?'<div class="n" style="margin-top:6px;color:var(--muted)">'+
                eur(r2(guardado-objetivo))+' por encima del objetivo</div>':""))+
        '</div>'+
      '</div>'+
      '<div class="barra-fondo" style="height:14px">'+
        '<i style="width:'+(objetivo>0?Math.min(100,guardado/objetivo*100).toFixed(1):0)+'%"></i></div>'+
      '<div style="display:flex;justify-content:space-between;font-size:12px;color:var(--muted);margin-top:6px">'+
        '<span>0 €</span><span>Objetivo '+eur(objetivo)+'</span></div>'+
    '</div></div>'+

    '<div class="cifras">'+
      '<div class="cifra"><div class="k">Ha sobrado este mes</div><div class="v amarilla">'+eur(sobraMes)+'</div>'+
        '<div class="n">'+esc(mesLargo(ui.mes))+', por encima de '+eur(objetivo)+'</div></div>'+
      '<div class="cifra"><div class="k">Días con recuento</div><div class="v">'+deCierres.length+'</div>'+
        '<div class="n">anotados en los cierres</div></div>'+
      '<div class="cifra"><div class="k">Metido de fuera</div><div class="v">'+eur(amarillaDeFuera())+'</div>'+
        '<div class="n">'+plural(deFuera.length,"apunte","apuntes")+', sólo como registro</div></div>'+
      '<div class="cifra"><div class="k">Retiradas</div><div class="v malo">'+eur(amarillaSacado())+'</div>'+
        '<div class="n">'+plural(salidas.length,"apunte","apuntes")+', sólo como registro</div></div>'+
    '</div>'+

    '<div class="tarjeta"><div class="tarjeta-cab"><h2>Movimientos</h2></div>'+
      '<div class="tabla-caja" id="tablaAmarilla"></div></div>';

  document.getElementById("am_objetivo").addEventListener("click", cambiarObjetivo);
  var atajo=document.getElementById("am_objetivo0");
  if(atajo) atajo.addEventListener("click", cambiarObjetivo);
  document.getElementById("am_cero").addEventListener("click", ponerAmarillaACero);
  document.getElementById("am_sacar").addEventListener("click", sacarDeAmarilla);
  document.getElementById("am_meter").addEventListener("click", meterEnAmarilla);

  var caja=document.getElementById("tablaAmarilla");
  caja.innerHTML = !movimientos.length
    ? '<div class="vacio"><strong>Todavía no hay movimientos</strong>'+
      'Cada día que guardes algo en el cierre, aparecerá aquí.</div>'
    : '<table><thead><tr><th>Fecha</th><th>Concepto</th><th>Qué es</th><th class="num">Hay dentro</th>'+
      '<th class="num">Sobra</th><th></th></tr></thead><tbody>'+
      movimientos.slice(0,60).map(function(m){
        var quees = m.origen==="cierre" ? '<span class="chapa amarilla">Recuento</span>'
                  : m.origen==="fuera"  ? '<span class="chapa neutra">Metido de fuera</span>'
                  :                       '<span class="chapa malo">Sacado</span>';
        return "<tr><td>"+esc(dmy(m.fecha))+"</td><td>"+esc(m.motivo)+"</td><td>"+quees+"</td>"+
          '<td class="num"'+(m.tipo==="nivel"?' style="color:var(--amarilla)"':' style="color:var(--muted)"')+
            ">"+(m.tipo==="nivel"?"<strong>"+eur(m.importe)+"</strong>":eur(m.importe))+"</td>"+
          '<td class="num">'+(m.tipo==="nivel" && m.sobra>0 ? eur(m.sobra) : "—")+"</td>"+
          "<td>"+(m.origen==="cierre"
            ? '<span style="color:var(--muted);font-size:12px">en el cierre</span>'
            : '<div class="acciones-fila"><button class="btn suave sm malo" data-mdel="'+m.origen+'|'+m.id+'">Borrar</button></div>')+
          "</td></tr>";
      }).join("")+"</tbody></table>";

  caja.querySelectorAll("[data-mdel]").forEach(function(b){
    b.addEventListener("click", function(){
      var partes=b.getAttribute("data-mdel").split("|");
      if(partes[0]==="fuera"){
        libro.aportaciones=(libro.aportaciones||[]).filter(function(a){ return a.id!==partes[1]; });
        avisar("Aportación borrada");
      } else {
        libro.retiradas=(libro.retiradas||[]).filter(function(r){ return r.id!==partes[1]; });
        avisar("Retirada borrada");
      }
      guardar(); pintar();
    });
  });
}

function cambiarObjetivo(){
  abrirVentana("Objetivo de la caja amarilla",
    '<p class="nota">Cuánto tiene que haber guardado en la amarilla. '+
    'De ahí sale lo que sobra cada día: lo que entra cuando ya está completa.</p>'+
    '<div class="campo" style="max-width:200px"><label class="lbl" for="ob_val">Objetivo (€)</label>'+
    '<input type="number" id="ob_val" class="grande" min="0" step="10" value="'+
    esc(objetivoAmarilla()||"")+'" placeholder="1500"></div>'+
    (objetivoAmarilla()<=0
      ? '<p class="nota" style="margin:10px 0 0">Lo habitual aquí son <strong>1.500 €</strong>. '+
        '<button type="button" class="btn sm" id="ob_1500" style="margin-left:4px">Poner 1.500</button></p>'
      : ""),
    function(){
      libro.ajustes.objetivoAmarilla=numero("ob_val");
      guardar(); pintar(); avisar("Objetivo: "+eur(objetivoAmarilla()));
    });

  var rapido=document.getElementById("ob_1500");
  if(rapido) rapido.addEventListener("click", function(){
    document.getElementById("ob_val").value=1500;
  });
}

/* Reponer la amarilla con dinero que no sale de la caja del día:
   del banco, del bolsillo, de donde sea. No toca el cierre diario. */
function meterEnAmarilla(){
  var guardado=amarillaGuardado(), falta=faltaAmarilla();
  abrirVentana("Meter dinero en la caja amarilla",
    '<p class="nota">Para dejar constancia de una reposición con dinero que '+
    '<strong>no sale de la caja del día</strong>. Queda apuntada aquí, pero el saldo de la '+
    'amarilla sale del recuento que anotes en el cierre: acuérdate de subirlo allí.</p>'+
    (falta>0
      ? '<div class="aviso-caja" style="background:var(--amarilla-suave);border-color:var(--amarilla-linea);'+
        'color:var(--amarilla)">Ahora hay '+eur(guardado)+'. Faltan <strong>'+eur(falta)+
        '</strong> para llegar a '+eur(objetivoAmarilla())+'.</div>'
      : '<div class="aviso-caja" style="background:var(--ok-suave);border-color:var(--ok);color:var(--ok)">'+
        'El fondo ya está completo ('+eur(guardado)+').</div>')+
    '<div class="rejilla">'+
      '<div class="campo"><label class="lbl" for="me_fecha">Fecha</label>'+
        '<input type="date" id="me_fecha" value="'+esc(hoyISO())+'"></div>'+
      '<div class="campo"><label class="lbl" for="me_imp">Importe (€)</label>'+
        '<input type="number" id="me_imp" class="grande" min="0" step="0.01" value="'+
        (falta>0?esc(falta):"")+'"></div>'+
      '<div class="campo" style="grid-column:1/-1"><label class="lbl" for="me_mot">De dónde sale</label>'+
        '<input id="me_mot" placeholder="Del banco, aportación propia, devolución…"></div>'+
    '</div>'+
    (falta>0?'<p class="nota" style="margin-top:12px">Viene puesto lo que falta para completar el fondo; '+
      'cámbialo si metes otra cantidad.</p>':""),
    function(){
      var imp=numero("me_imp");
      if(!imp){ avisar("Pon el importe.", true); return true; }
      libro.aportaciones=libro.aportaciones||[];
      libro.aportaciones.push({id:uid(), fecha:valor("me_fecha")||hoyISO(),
                               importe:imp, motivo:valor("me_mot")||"Aportación"});
      guardar(); pintar();
      var restante=faltaAmarilla();
      avisar(restante>0 ? "Metidos "+eur(imp)+". Faltan "+eur(restante)+"."
                        : "Metidos "+eur(imp)+". Fondo completo.");
    }, {aceptar:"Meter"});
}

/* Poner la amarilla a cero es, sencillamente, anotar un recuento de 0 €
   hoy: como la caja amarilla es lo que se cuenta cada día, dejarla vacía
   es un recuento más. La retirada queda apuntada al lado como registro
   de adónde fue el dinero. */
function ponerAmarillaACero(){
  var guardado=amarillaGuardado();
  if(guardado<=0){ avisar("El último recuento ya es de 0 €.", true); return; }

  abrirVentana("Poner la caja amarilla a cero",
    '<p style="margin:0 0 12px">El último recuento, del '+esc(dmy(fechaAmarilla()))+
    ', es de <strong>'+eur(guardado)+'</strong>. Se anota un recuento de '+
    '<strong>0 €</strong> con fecha de hoy y la amarilla queda vacía.</p>'+
    '<div class="campo" style="margin-bottom:12px">'+
      '<label class="lbl" for="c_motivo">Adónde ha ido el dinero</label>'+
      '<input id="c_motivo" value="Vaciado de la caja amarilla" '+
      'placeholder="Ingreso en el banco, se lo lleva Juan…"></div>'+
    '<label style="display:flex;gap:8px;align-items:center;cursor:pointer">'+
      '<input type="checkbox" id="c_apunte" style="width:auto" checked>'+
      '<span>Dejarlo apuntado como retirada de '+eur(guardado)+'</span></label>'+
    '<p class="nota" style="margin:12px 0 0">Los cierres de los días anteriores no se tocan: '+
    'cada uno guarda el recuento que tenía.</p>',
    function(){
      var hoy=hoyISO();
      var d=diaDe(hoy);
      if(d){ d.aAmarilla=0; }
      else { libro.dias.push({id:uid(), fecha:hoy, visa:0, efectivo:0, gastos:0,
                              detalle:[], aAmarilla:0, fondoCaja:0, nota:""}); }
      if(marcado("c_apunte")){
        libro.retiradas=libro.retiradas||[];
        libro.retiradas.push({id:uid(), fecha:hoy, importe:guardado,
                              motivo:valor("c_motivo")||"Vaciado de la caja amarilla"});
      }
      guardar(); pintar();
      avisar("Amarilla a cero. Anotado el recuento de hoy.");
    }, {aceptar:"Poner a cero", malo:true});
}

function sacarDeAmarilla(fecha, importe){
  var guardado=amarillaGuardado();
  abrirVentana("Sacar de la caja amarilla",
    '<p class="nota">En el último recuento había <strong>'+eur(guardado)+'</strong>. '+
    'Esto queda apuntado como registro de adónde va el dinero; el saldo sale del '+
    'recuento que anotes en el cierre del día.</p>'+
    '<div class="rejilla">'+
      '<div class="campo"><label class="lbl" for="sa_fecha">Fecha</label>'+
        '<input type="date" id="sa_fecha" value="'+esc(fecha||hoyISO())+'"></div>'+
      '<div class="campo"><label class="lbl" for="sa_imp">Importe (€)</label>'+
        '<input type="number" id="sa_imp" min="0" step="0.01"'+
        (importe?' value="'+r2(importe)+'"':"")+'></div>'+
      '<div class="campo" style="grid-column:1/-1"><label class="lbl" for="sa_mot">Motivo</label>'+
        '<input id="sa_mot" placeholder="Ingreso en el banco, pago a proveedor…"></div>'+
    '</div>',
    function(){
      var imp=numero("sa_imp");
      if(!imp){ avisar("Pon el importe.", true); return true; }
      libro.retiradas.push({id:uid(), fecha:valor("sa_fecha")||hoyISO(),
                            importe:imp, motivo:valor("sa_mot")||"Retirada"});
      guardar(); pintar();
      avisar("Anotada la salida de "+eur(imp)+". Ajusta el recuento en el cierre del día.");
    }, {aceptar:"Sacar"});
}

/* ══════════════════════════════════════════════════════════════
   AJUSTES
   ══════════════════════════════════════════════════════════════ */
/* ═════════════════════════════════════════════════════════════
   SIN RETIRAR
   ═════════════════════════════════════════════════════════════ */
function verTramos(main){
  var lista=tramosOrdenados(), abierto=tramoAbierto(), objetivo=objetivoAmarilla();
  var cAbierto=abierto?cuentasTramo(abierto):null;
  /* Aquí es donde el % deja de ser una suposición: en estos días el
     efectivo sale de dinero contado, no de una regla de tres. */
  var medido=medidoEnTramos();
  var puesto=pctVisa();

  main.innerHTML=
    (objetivo<=0
      ? '<div class="aviso-caja">La amarilla no tiene objetivo, y sin él no se sabe qué parte es '+
        'fondo y qué parte sobra. Pónselo en la pestaña de la caja amarilla.</div>'
      : "")+
    cabecera("Sin retirar",
      "Los días que el dinero se queda dentro porque no hay quien lo saque. Cada tramo va "+
      "aparte, con su fondo y con todo lo que se ha ido quedando encima.",
      (abierto
        ? '<button class="btn" id="tr_editar">Cambiar fechas</button>'+
          '<button class="btn fuerte" id="tr_cerrar">Cerrarlo y entregar</button>'
        : '<button class="btn fuerte" id="tr_nuevo">Empezar un tramo</button>'))+

    '<div class="cifras">'+
      '<div class="cifra"><div class="k">Esperando entrega</div>'+
        '<div class="v amarilla">'+(cAbierto&&cAbierto.encima!=null?eur(cAbierto.encima):"—")+'</div>'+
        '<div class="n">'+(abierto
          ? (cAbierto.encima!=null
              ? "por encima del fondo de "+eur(cAbierto.fondo)
              : "aún no has anotado ningún recuento")
          : "ahora mismo no hay ningún tramo abierto")+'</div></div>'+
      '<div class="cifra"><div class="k">Días sin retirar</div>'+
        '<div class="v">'+(abierto?cAbierto.nDias:0)+'</div>'+
        '<div class="n">'+(abierto
          ? "desde el "+esc(dmy(abierto.desde))
          : "—")+'</div></div>'+
      '<div class="cifra"><div class="k">Tramos guardados</div><div class="v">'+lista.length+'</div>'+
        '<div class="n">'+plural(lista.filter(function(t){return !!t.hasta;}).length,"cerrado","cerrados")+'</div></div>'+
      '<div class="cifra"><div class="k">Ya entregado</div><div class="v">'+eur(entregadoEnTramos())+'</div>'+
        '<div class="n">de los tramos cerrados</div></div>'+
      '<div class="cifra"><div class="k">Metálico por 100 € de visa</div>'+
        '<div class="v"'+(medido?' style="color:var(--acento)"':"")+'>'+
        (medido?num(medido.porVisa,1)+" €":"—")+'</div>'+
        '<div class="n">'+(medido
          ? "medido en "+plural(medido.nDias,"día","días")+" · tienes puesto "+
            num(100-puesto,0)+" €"
          : "hace falta un tramo con recuentos a los dos lados")+'</div></div>'+
    '</div>'+

    (medido && medido.ajuste>0 && medido.ajuste<100 && Math.abs(medido.ajuste-puesto)>=0.5
      ? '<div class="aviso-caja">En estos días no salió un euro de la caja, así que el efectivo '+
        'no hay que suponerlo: sale de lo que subieron las dos cajas más lo pagado. '+
        '<strong>'+eur(medido.efectivo)+'</strong> de metálico contra <strong>'+
        eur(medido.visas)+'</strong> de visas, en '+plural(medido.nDias,"día","días")+'. '+
        'O sea que por cada 100 € de visa entran '+num(medido.porVisa,1)+' € en metálico, '+
        'y tú tienes puesto '+num(100-puesto,0)+'. En la casilla de Ajustes eso es un <strong>'+
        num(medido.ajuste,0)+' %</strong>. '+
        '<button class="btn sm" id="tr_usarPct" style="margin-left:4px">Usar el '+
        num(medido.ajuste,0)+' %</button>'+
        '<div style="margin-top:6px;font-size:12px">De la venta entera, en visa va el '+
        num(medido.enVisa,0)+' %.</div></div>'
      : "")+

    '<div id="listaTramos"></div>';

  var bPct=document.getElementById("tr_usarPct");
  if(bPct) bPct.addEventListener("click", function(){
    var nuevo=Math.round(medido.ajuste);
    if(!(nuevo>0 && nuevo<100)){ avisar("Esa cifra no vale para la casilla del %.", true); return; }
    libro.ajustes.pctVisa=nuevo; guardar(); pintar();
    avisar("Guardado: el efectivo saldrá del "+num(100-nuevo,0)+"% de las visas");
  });

  var bNuevo=document.getElementById("tr_nuevo");
  if(bNuevo) bNuevo.addEventListener("click", empezarTramo);
  var bCerrar=document.getElementById("tr_cerrar");
  if(bCerrar) bCerrar.addEventListener("click", function(){ cerrarTramo(abierto); });
  var bEditar=document.getElementById("tr_editar");
  if(bEditar) bEditar.addEventListener("click", function(){ editarTramo(abierto); });

  var caja=document.getElementById("listaTramos");
  caja.innerHTML = !lista.length
    ? '<div class="tarjeta"><div class="vacio"><strong>Todavía no hay ningún tramo</strong>'+
      'Cuando el dinero se vaya a quedar dentro unos días, empieza uno y esos días quedan '+
      'apartados aquí con su cuenta.</div></div>'
    : lista.map(tarjetaTramo).join("");

  /* Pinchar una fila lleva al cierre de ese día, como en el mes. */
  caja.querySelectorAll("tr[data-dia]").forEach(function(tr){
    tr.style.cursor="pointer";
    tr.addEventListener("click", function(){
      ui.dia=tr.getAttribute("data-dia"); ui.vista="dia"; pintar();
    });
  });
  caja.querySelectorAll("[data-tr]").forEach(function(b){
    b.addEventListener("click", function(){
      var partes=b.getAttribute("data-tr").split("|");
      var t=(libro.tramos||[]).filter(function(x){ return x.id===partes[1]; })[0];
      if(!t) return;
      if(partes[0]==="cerrar") cerrarTramo(t);
      else if(partes[0]==="editar") editarTramo(t);
      else if(partes[0]==="reabrir") reabrirTramo(t);
      else borrarTramo(t);
    });
  });
}

function tarjetaTramo(t){
  var c=cuentasTramo(t);
  var m=medidoTramo(t);
  var abierto=!t.hasta;
  var titulo=dmy(t.desde)+(t.hasta ? " – "+dmy(t.hasta) : " – sigue abierto");

  /* La tabla enseña el nivel de cada noche y lo que ha subido respecto a
     la anterior. No hay ninguna suma de recuentos: sumarlos daría una
     cifra que no existe. */
  var anterior=c.partida;
  var filas=c.dias.map(function(d){
    var cd=cuentasDia(d);
    var hay=(d.aAmarilla!=null && d.aAmarilla!=="") ? r2(+d.aAmarilla||0) : null;
    var sube=(hay!=null && anterior!=null) ? r2(hay-anterior) : null;
    if(hay!=null) anterior=hay;
    return '<tr data-dia="'+esc(d.fecha)+'"><td>'+esc(dmy(d.fecha))+'</td>'+
      '<td class="num">'+eur(cd.ventas)+'</td>'+
      '<td class="num"'+(hay!=null?' style="color:var(--amarilla)"':'')+'>'+
        (hay!=null?"<strong>"+eur(hay)+"</strong>":"—")+'</td>'+
      '<td class="num">'+(sube==null?"—":(sube>0?"+":"")+eur(sube))+'</td>'+
      '<td>'+esc(d.nota||"")+'</td></tr>';
  }).join("");

  return '<div class="tarjeta" style="margin-bottom:16px">'+
    '<div class="tarjeta-cab">'+
      '<h2>'+esc(titulo)+'</h2>'+
      '<div class="pista">'+(t.motivo?esc(t.motivo)+" · ":"")+
        plural(c.nDias,"día anotado","días anotados")+
        (abierto?' <span class="chapa amarilla">Abierto</span>'
                :' <span class="chapa ok">Cerrado</span>')+'</div>'+
    '</div>'+
    '<div class="tarjeta-cuerpo">'+
      '<div class="cifras" style="margin:0 0 14px">'+
        '<div class="cifra"><div class="k">Fondo</div><div class="v">'+eur(c.fondo)+'</div>'+
          '<div class="n">esto no se toca</div></div>'+
        '<div class="cifra"><div class="k">Hay dentro</div>'+
          '<div class="v amarilla">'+(c.dentro!=null?eur(c.dentro):"—")+'</div>'+
          '<div class="n">'+(c.fecha?"recuento del "+esc(dmy(c.fecha)):"sin recuento anotado")+'</div></div>'+
        '<div class="cifra"><div class="k">'+(t.hasta&&t.entregado?"Se entregó":"Por encima del fondo")+'</div>'+
          '<div class="v">'+(t.hasta&&t.entregado!=null&&t.entregado!==""
              ? eur(+t.entregado||0)
              : (c.encima!=null?eur(c.encima):"—"))+'</div>'+
          '<div class="n">'+(t.hasta&&t.fechaEntrega
              ? "el "+esc(dmy(t.fechaEntrega))
              : "es lo que hay que entregar")+'</div></div>'+
        '<div class="cifra"><div class="k">Ha subido</div>'+
          '<div class="v">'+(c.subido!=null?(c.subido>0?"+":"")+eur(c.subido):"—")+'</div>'+
          '<div class="n">'+(c.partida!=null
              ? "empezó con "+eur(c.partida)
              : "no hay recuento de antes")+'</div></div>'+
      '</div>'+
      '<p class="nota" style="margin:0 0 12px">Ventas del tramo: <strong>'+eur(c.ventas)+'</strong>. '+
      'Lo de la amarilla es el recuento de cada noche, así que no se suma: la cifra buena es la '+
      'última, y lo que hay que entregar es lo que pasa del fondo.</p>'+
      /* Y aquí el efectivo sin suponer nada. Las ventas de ahí arriba
         llevan el metálico calculado con el %; éste sale del dinero. */
      (m && m.vale
        ? '<p class="nota" style="margin:0 0 12px">Y como aquí no salió un euro de la caja, el '+
          'efectivo de estos días sale contado, no del %: <strong>'+eur(m.efectivo)+'</strong> '+
          'de metálico contra <strong>'+eur(m.visas)+'</strong> de visas, o sea <strong>'+
          num(m.porVisa,1)+' € de metálico por cada 100 € de visa</strong>. Con el % que tienes '+
          'puesto serían '+num(100-pctVisa(),0)+' €.</p>'
        : '<p class="nota" style="margin:0 0 12px">Para sacar el efectivo contado de este tramo '+
          'hacen falta recuentos de la amarilla a los dos lados: el de la noche de antes de '+
          'empezar y el de la última noche.</p>')+
      '<div class="tabla-caja">'+
        (filas
          ? '<table><thead><tr><th>Fecha</th><th class="num">Ventas</th>'+
            '<th class="num">Hay dentro</th><th class="num">Sube</th><th>Nota</th></tr></thead>'+
            '<tbody>'+filas+'</tbody></table>'
          : '<div class="vacio"><strong>Ningún día anotado en estas fechas</strong>'+
            'En cuanto guardes un cierre dentro del tramo, sale aquí.</div>')+
      '</div>'+
      '<div class="acciones-fila" style="margin-top:14px">'+
        '<button class="btn suave sm" data-tr="editar|'+esc(t.id)+'">Cambiar fechas</button>'+
        (abierto
          ? '<button class="btn sm fuerte" data-tr="cerrar|'+esc(t.id)+'">Cerrarlo y entregar</button>'
          : '<button class="btn suave sm" data-tr="reabrir|'+esc(t.id)+'">Reabrir</button>')+
        '<button class="btn suave sm malo" data-tr="borrar|'+esc(t.id)+'">Borrar</button>'+
      '</div>'+
    '</div></div>';
}

function empezarTramo(){
  var yaHay=tramoAbierto();
  if(yaHay){
    avisar("Ya hay un tramo abierto desde el "+dmy(yaHay.desde)+". Ciérralo primero.", true);
    return;
  }
  abrirVentana("Empezar un tramo sin retirar",
    '<p class="nota">Desde este día el dinero se queda dentro de la amarilla. Los cierres se '+
    'anotan igual que siempre; aquí solo quedan apartados para saber cuánto hay que entregar '+
    'cuando se pueda sacar.</p>'+
    '<div class="rejilla">'+
      '<div class="campo"><label class="lbl" for="tr_desde">Desde</label>'+
        '<input type="date" id="tr_desde" value="'+esc(hoyISO())+'"></div>'+
      '<div class="campo" style="grid-column:1/-1"><label class="lbl" for="tr_motivo">Por qué</label>'+
        '<input id="tr_motivo" placeholder="El jefe fuera, sin órdenes de sacar…"></div>'+
    '</div>',
    function(){
      var desde=valor("tr_desde");
      if(!desde){ avisar("Pon el día en que empieza.", true); return true; }
      libro.tramos=libro.tramos||[];
      libro.tramos.push({id:uid(), desde:desde, hasta:"", motivo:valor("tr_motivo"),
                         entregado:null, fechaEntrega:null});
      guardar(); pintar();
      avisar("Tramo empezado el "+dmy(desde));
    }, {aceptar:"Empezar"});
}

function editarTramo(t){
  if(!t) return;
  abrirVentana("Cambiar las fechas del tramo",
    '<p class="nota">Los días del tramo son los cierres que caen entre las dos fechas. '+
    'Déjalo sin fecha de fin si todavía sigue.</p>'+
    '<div class="rejilla">'+
      '<div class="campo"><label class="lbl" for="te_desde">Desde</label>'+
        '<input type="date" id="te_desde" value="'+esc(t.desde||"")+'"></div>'+
      '<div class="campo"><label class="lbl" for="te_hasta">Hasta</label>'+
        '<input type="date" id="te_hasta" value="'+esc(t.hasta||"")+'"></div>'+
      '<div class="campo" style="grid-column:1/-1"><label class="lbl" for="te_motivo">Por qué</label>'+
        '<input id="te_motivo" value="'+esc(t.motivo||"")+'"></div>'+
    '</div>',
    function(){
      var desde=valor("te_desde"), hasta=valor("te_hasta");
      if(!desde){ avisar("Pon el día en que empieza.", true); return true; }
      if(hasta && hasta<desde){ avisar("La fecha de fin es anterior a la de inicio.", true); return true; }
      t.desde=desde; t.hasta=hasta; t.motivo=valor("te_motivo");
      guardar(); pintar(); avisar("Tramo cambiado");
    });
}

function cerrarTramo(t){
  if(!t) return;
  var c=cuentasTramo(t);
  var sugerido=(c.encima!=null?c.encima:0);
  abrirVentana("Cerrar el tramo y entregar",
    '<p class="nota">'+
      (c.dentro!=null
        ? 'En el último recuento del tramo, el del '+esc(dmy(c.fecha))+', había <strong>'+
          eur(c.dentro)+'</strong>. Quitando el fondo de '+eur(c.fondo)+', por encima quedan '+
          '<strong>'+eur(sugerido)+'</strong>.'
        : 'En este tramo no hay ningún recuento anotado, así que la cifra la pones tú.')+
    '</p>'+
    '<div class="rejilla">'+
      '<div class="campo"><label class="lbl" for="tc_hasta">Último día</label>'+
        '<input type="date" id="tc_hasta" value="'+esc(hoyISO())+'"></div>'+
      '<div class="campo"><label class="lbl" for="tc_imp">Se entrega (€)</label>'+
        '<input type="number" id="tc_imp" min="0" step="0.01" value="'+esc(sugerido||"")+'"></div>'+
    '</div>'+
    '<p class="nota" style="margin:10px 0 0">Queda apuntado también como salida de la amarilla, '+
    'para que el historial cuadre. Acuérdate de anotar en el cierre de ese día el recuento '+
    'que quede dentro después de sacarlo.</p>',
    function(){
      var hasta=valor("tc_hasta")||hoyISO();
      if(hasta<(t.desde||"")){ avisar("Ese día es anterior al principio del tramo.", true); return true; }
      var imp=numero("tc_imp");
      t.hasta=hasta; t.entregado=imp; t.fechaEntrega=hasta;
      if(imp>0){
        libro.retiradas=libro.retiradas||[];
        libro.retiradas.push({id:uid(), fecha:hasta, importe:imp,
                              motivo:"Entregado al cerrar el tramo"+(t.motivo?" · "+t.motivo:"")});
      }
      guardar(); pintar();
      avisar(imp>0 ? "Tramo cerrado y anotada la entrega de "+eur(imp)
                   : "Tramo cerrado, sin entrega anotada");
    }, {aceptar:"Cerrar"});
}

function reabrirTramo(t){
  if(!t) return;
  if(tramoAbierto()){ avisar("Ya hay otro tramo abierto. Ciérralo primero.", true); return; }
  confirmar("Reabrir el tramo",
    '<p class="nota">Vuelve a quedar sin fecha de fin y el dinero sigue contando como no '+
    'retirado. La salida que se apuntó en la amarilla no se borra: si no la quieres, '+
    'quítala desde la caja amarilla.</p>',
    function(){
      t.hasta=""; t.entregado=null; t.fechaEntrega=null;
      guardar(); pintar(); avisar("Tramo reabierto");
    }, {aceptar:"Reabrir"});
}

function borrarTramo(t){
  if(!t) return;
  confirmar("Borrar el tramo",
    '<p class="nota">Se borra solo la agrupación: los cierres de esos días y lo que hay en '+
    'la amarilla se quedan como están.</p>',
    function(){
      libro.tramos=(libro.tramos||[]).filter(function(x){ return x.id!==t.id; });
      guardar(); pintar(); avisar("Tramo borrado");
    }, {aceptar:"Borrar", malo:true});
}

/* ══════════════════════════════════════════════════════════════
   DINERO ADELANTADO
   ══════════════════════════════════════════════════════════════
   Hay días que Valeriano o Luis ponen dinero suyo para pagar un pedido
   y lo recuperan cuando se puede. No es dinero de la caja ni entra en
   las cuentas del día: es una deuda de la caja con esa persona. Aquí se
   apunta lo que pone cada uno y lo que se le va devolviendo, y queda a
   la vista lo que se le debe todavía. */
var GENTE_ADELANTOS=["Valeriano","Luis"];
function quienesAdelantan(){
  var l=GENTE_ADELANTOS.slice();
  (libro.adelantos||[]).forEach(function(a){ if(a.quien && l.indexOf(a.quien)<0) l.push(a.quien); });
  return l;
}
/* Con mes ("2026-12") sólo cuenta los apuntes de ese mes. */
function debeA(quien, mes){
  return r2((libro.adelantos||[]).reduce(function(s,a){
    if(a.quien!==quien) return s;
    if(mes && (a.fecha||"").slice(0,7)!==mes) return s;
    return s+(a.tipo==="devuelve" ? -(+a.importe||0) : (+a.importe||0));
  },0));
}
function verAdelantos(main){
  var gente=quienesAdelantan();
  var lista=(libro.adelantos||[]).slice().sort(function(a,b){ return (b.fecha||"").localeCompare(a.fecha||""); });
  var total=r2(gente.reduce(function(s,q){ return s+Math.max(0,debeA(q)); },0));
  main.innerHTML=
    cabecera("Dinero adelantado",
      "Lo que pone alguien de su bolsillo para pagar pedidos y que la caja le devuelve cuando se puede.",
      '<button class="btn fuerte" id="ad_pone">+ Ha puesto dinero</button>')+
    '<div class="cifras">'+
      gente.map(function(q){
        var d=debeA(q);
        return '<div class="cifra"><div class="k">Se le debe a '+esc(q)+'</div>'+
          '<div class="v"'+(d>0?' style="color:var(--malo,#b3261e)"':'')+'>'+eur(Math.max(0,d))+'</div>'+
          '<div class="n">'+(d>0
            ? '<button class="btn sm" data-ad-dev="'+esc(q)+'">Devolverle</button>'
            : (d<0 ? "se le ha devuelto "+eur(-d)+" de más" : "no se le debe nada"))+'</div></div>';
      }).join("")+
      '<div class="cifra"><div class="k">Total pendiente</div><div class="v">'+eur(total)+'</div>'+
        '<div class="n">lo que la caja debe devolver</div></div>'+
    '</div>'+
    '<div class="tarjeta">'+(lista.length
      ? '<div class="tabla-caja"><table><thead><tr><th>Fecha</th><th>Quién</th><th>Qué</th><th>Para qué</th>'+
        '<th class="num">Importe</th><th></th></tr></thead><tbody>'+
        lista.map(function(a){
          var dev=a.tipo==="devuelve";
          return '<tr><td>'+esc(dmy(a.fecha))+'</td><td>'+esc(a.quien)+'</td>'+
            '<td>'+(dev?'Se le devuelve':'Pone dinero')+'</td><td>'+esc(a.motivo||"")+'</td>'+
            '<td class="num" style="font-weight:600;color:'+(dev?'var(--ok,#1e7a3c)':'var(--malo,#b3261e)')+'">'+
              (dev?'− ':'+ ')+eur(+a.importe||0)+'</td>'+
            '<td class="num" style="white-space:nowrap"><button class="btn suave sm" data-ad-ed="'+a.id+'">Cambiar</button> '+
              '<button class="btn suave sm" data-ad-borrar="'+a.id+'" title="Borrar">✕</button></td></tr>';
        }).join("")+'</tbody></table></div>'
      : '<div class="vacio"><strong>No hay nada apuntado</strong>'+
        'Cuando alguien pague un pedido con su dinero, pulsa «Ha puesto dinero». '+
        'Cuando se le devuelva, pulsa «Devolverle» debajo de su nombre.</div>')+
    '</div>';
  document.getElementById("ad_pone").addEventListener("click", function(){ editarAdelanto(null, "pone"); });
  main.querySelectorAll("[data-ad-dev]").forEach(function(b){
    b.addEventListener("click", function(){ editarAdelanto(null, "devuelve", b.getAttribute("data-ad-dev")); });
  });
  main.querySelectorAll("[data-ad-borrar]").forEach(function(b){
    b.addEventListener("click", function(){ borrarAdelanto(b.getAttribute("data-ad-borrar"), pintar); });
  });
  main.querySelectorAll("[data-ad-ed]").forEach(function(b){
    b.addEventListener("click", function(){
      var a=(libro.adelantos||[]).filter(function(x){ return x.id===b.getAttribute("data-ad-ed"); })[0];
      if(a) editarAdelanto(a, a.tipo);
    });
  });
}
/* En el día: lo que se ha puesto o devuelto ese día y lo que se debe a
   cada uno, para que se vea al cerrar y salga en el parte. */
function adelantosDelDia(fecha){
  return (libro.adelantos||[]).filter(function(a){ return a.fecha===fecha; });
}
function pendientesAdelantos(mes){
  return quienesAdelantan().map(function(q){ return {quien:q, debe:debeA(q, mes)}; })
                           .filter(function(x){ return x.debe>0.004; });
}
function tarjetaAdelantosDia(fecha){
  var hoy=adelantosDelDia(fecha), pend=pendientesAdelantos((fecha||"").slice(0,7));
  return '<div class="tarjeta" id="tarjetaAdelantos" style="margin-bottom:16px">'+
    '<div class="tarjeta-cab"><h2>💶 Dinero adelantado</h2>'+
      '<span style="display:flex;gap:8px;flex-wrap:wrap">'+
        '<button class="btn sm" id="dad_pone">+ Alguien ha puesto dinero</button>'+
        (pend.length?'<button class="btn sm" id="dad_dev">Devolver</button>':'')+
      '</span></div>'+
    '<div class="tarjeta-cuerpo">'+
      (hoy.length
        ? hoy.map(function(a){
            var dev=a.tipo==="devuelve";
            return '<div style="display:flex;justify-content:space-between;gap:10px;padding:4px 0">'+
              '<span>'+(dev?'Se le devuelve a ':'Pone ')+'<b>'+esc(a.quien)+'</b>'+(a.motivo?' · '+esc(a.motivo):'')+'</span>'+
              '<span style="display:flex;gap:10px;align-items:center;white-space:nowrap">'+
                '<b style="color:'+(dev?'var(--ok,#1e7a3c)':'var(--malo,#b3261e)')+'">'+eur(+a.importe||0)+'</b>'+
                '<button class="btn suave sm" data-dad-borrar="'+a.id+'" title="Borrar">✕</button></span></div>';
          }).join("")
        : '<p class="nota" style="margin:0 0 4px">Este día nadie ha puesto ni recuperado dinero.</p>')+
      (pend.length
        ? '<p class="nota" style="margin:8px 0 0">Pendiente de devolver este mes: '+
          pend.map(function(x){ return '<b>'+esc(x.quien)+' '+eur(x.debe)+'</b>'; }).join(" · ")+'</p>'
        : '')+
    '</div></div>';
}
function engancharAdelantosDia(main, fecha){
  /* Sólo se repinta esta tarjeta: si se repintara el día entero, se
     perdería lo que estés escribiendo en el cierre sin guardar. */
  function repintar(){
    var t=document.getElementById("tarjetaAdelantos"); if(!t) return;
    var n=document.createElement("div"); n.innerHTML=tarjetaAdelantosDia(fecha);
    t.replaceWith(n.firstChild); engancharAdelantosDia(document, fecha);
  }
  var bp=main.querySelector("#dad_pone");
  if(bp) bp.addEventListener("click", function(){ editarAdelanto(null, "pone", "", fecha, repintar); });
  main.querySelectorAll("[data-dad-borrar]").forEach(function(b){
    b.addEventListener("click", function(){ borrarAdelanto(b.getAttribute("data-dad-borrar"), repintar); });
  });
  var bd=main.querySelector("#dad_dev");
  if(bd) bd.addEventListener("click", function(){
    var pend=pendientesAdelantos();
    editarAdelanto(null, "devuelve", pend.length?pend[0].quien:"", fecha, repintar);
  });
}

function borrarAdelanto(id, luego){
  var a=(libro.adelantos||[]).filter(function(x){ return x.id===id; })[0]; if(!a) return;
  confirmar("Borrar apunte",
    '<p>¿Borrar «'+(a.tipo==="devuelve"?"Se le devuelve a ":"Pone ")+esc(a.quien)+': '+eur(+a.importe||0)+'» del '+esc(dmy(a.fecha))+'?</p>',
    function(){
      libro.adelantos=(libro.adelantos||[]).filter(function(x){ return x.id!==id; });
      guardar(); luego(); avisar("Apunte borrado");
    }, {aceptar:"Borrar", malo:true});
}
function editarAdelanto(a, tipo, quien, fecha, luego){
  var nuevo=!a, dev=tipo==="devuelve";
  a=a||{fecha:fecha||hoyISO(), quien:quien||"", importe:"", motivo:"", tipo:tipo};
  if(nuevo && dev && a.quien){ var pend=debeA(a.quien); if(pend>0) a.importe=pend; }
  var gente=quienesAdelantan();
  abrirVentana(dev ? "Devolver dinero" : "Ha puesto dinero",
    '<div class="rejilla">'+
      '<div class="campo"><label class="lbl" for="ad_q">'+(dev?"A quién":"Quién lo pone")+'</label>'+
        '<select id="ad_q">'+gente.map(function(g){ return '<option'+(g===a.quien?" selected":"")+'>'+esc(g)+'</option>'; }).join("")+
        '<option value="__otro">Otra persona…</option></select>'+
        '<input id="ad_otro" placeholder="Nombre" style="display:none;margin-top:6px"></div>'+
      '<div class="campo"><label class="lbl" for="ad_f">Fecha</label>'+
        '<input type="date" id="ad_f" value="'+esc(a.fecha)+'"></div>'+
      '<div class="campo"><label class="lbl" for="ad_imp">Importe (€)</label>'+
        '<input type="number" id="ad_imp" class="grande" min="0" step="0.01" value="'+esc(a.importe)+'"></div>'+
      '<div class="campo"><label class="lbl" for="ad_mot">'+(dev?"Nota":"Para qué")+'</label>'+
        '<input id="ad_mot" value="'+esc(a.motivo)+'" placeholder="'+(dev?"De la caja amarilla, en efectivo…":"Pedido de Comercial Mateu…")+'"></div>'+
    '</div>'+
    (dev && nuevo && a.importe ? '<p class="nota" style="margin-top:12px">Viene puesto todo lo que se le debe; cámbialo si se le devuelve solo una parte.</p>' : '')+
    (!nuevo ? '<p style="margin-top:14px"><button class="btn malo sm" id="ad_borrar">Borrar este apunte</button></p>' : ''),
    function(){
      var q=valor("ad_q"); if(q==="__otro") q=valor("ad_otro");
      var imp=numero("ad_imp");
      if(!q){ avisar("Pon quién.", true); return true; }
      if(!imp){ avisar("Pon el importe.", true); return true; }
      a.quien=q; a.fecha=valor("ad_f")||hoyISO(); a.importe=imp; a.motivo=valor("ad_mot"); a.tipo=tipo;
      if(nuevo){ a.id=uid(); libro.adelantos=libro.adelantos||[]; libro.adelantos.push(a); }
      guardar(); if(luego) luego(); else pintar();
      var d=debeA(q);
      avisar(d>0 ? "Apuntado. Se le debe a "+q+": "+eur(d) : "Apuntado. A "+q+" ya no se le debe nada.");
    }, {aceptar: dev ? "Devolver" : "Apuntar"});
  var sel=document.getElementById("ad_q"), otro=document.getElementById("ad_otro");
  sel.addEventListener("change", function(){ otro.style.display = sel.value==="__otro" ? "block" : "none"; if(sel.value==="__otro") otro.focus(); });
  var bb=document.getElementById("ad_borrar");
  if(bb) bb.addEventListener("click", function(){
    libro.adelantos=(libro.adelantos||[]).filter(function(x){ return x!==a; });
    guardar(); var dl=document.getElementById("dlg"); if(dl){ dl.close(); dl.remove(); } if(luego) luego(); else pintar();
    avisar("Apunte borrado");
  });
}

function verAjustes(main){
  main.innerHTML=
    cabecera("Ajustes", "El nombre que sale en el parte y a quién se lo mandas.")+
    '<div class="tarjeta" style="max-width:560px"><div class="tarjeta-cuerpo">'+
      '<div class="rejilla">'+
        '<div class="campo" style="grid-column:1/-1"><label class="lbl" for="aj_nom">Nombre del restaurante</label>'+
          '<input id="aj_nom" value="'+esc(libro.ajustes.nombre||"")+'"></div>'+
        '<div class="campo"><label class="lbl" for="aj_obj">Objetivo de la caja amarilla (€)</label>'+
          '<input type="number" id="aj_obj" min="0" step="10" value="'+esc(objetivoAmarilla())+'"></div>'+
        '<div class="campo"><label class="lbl" for="aj_fondo">Fondo de caja habitual (€)</label>'+
          '<input type="number" id="aj_fondo" min="0" step="0.01" value="'+esc(libro.ajustes.fondoHabitual||"")+'"'+
          ' placeholder="349"></div>'+
        '<div class="campo"><label class="lbl" for="aj_visa">Ventas que se pagan con visa (%)</label>'+
          '<input type="number" id="aj_visa" min="0" max="99" step="1" '+
          'value="'+esc(libro.ajustes.pctVisa!=null?libro.ajustes.pctVisa:80)+'" placeholder="80"></div>'+
      '</div>'+
      '<p class="nota" style="margin:12px 0 0">El fondo habitual es el cambio que sueles dejar en la caja. '+
      'Viene puesto en cada día nuevo y lo cambias si un día dejas otra cantidad.</p>'+
      '<p class="nota" style="margin:8px 0 0">Con el <strong>% de visa</strong> la app rellena sola la '+
      'casilla del <strong style="color:var(--tinta)">efectivo</strong>: el '+
      num(100-(pctVisa()||80),0)+'% de lo cobrado con tarjeta. Las visas no se tocan; el metálico es '+
      'ese porcentaje de ellas. Es una referencia de la media, no una cuenta exacta: hay días que se '+
      'salen, y por eso esa cifra sale siempre apagada y nunca en el parte de la noche. La buena es '+
      'la del recuento del cajón.</p>'+
      /* El número medido, para que el de la casilla deje de ser un
         supuesto heredado. La cuenta entera está en «Sin retirar». */
      (function(){
        var m=medidoEnTramos();
        if(!m || !(m.ajuste>0 && m.ajuste<100)) return "";
        return '<p class="nota" style="margin:8px 0 0">Medido en los días sin retirar ('+
          plural(m.nDias,"día","días")+'): por cada 100 € de visa entran <strong>'+
          num(m.porVisa,1)+' €</strong> en metálico, que en esta casilla es un <strong>'+
          num(m.ajuste,0)+' %</strong>. Ahora tienes '+num(pctVisa(),0)+'. '+
          'La cuenta, en <strong style="color:var(--tinta)">Sin retirar</strong>.</p>';
      })()+

      '<p class="nota" style="margin:18px 0 8px"><strong style="color:var(--tinta)">A quién se manda el parte</strong> '+
      '— pon a toda la gente que quieras; al enviar eliges a cuál de ellos.</p>'+
      '<div id="aj_gente"></div>'+
      '<button class="btn suave" id="aj_mas" style="margin-top:8px">+ Añadir a alguien</button>'+
      '<p class="nota" style="margin:14px 0 0">Escribe el teléfono entero, empezando por el país: '+
      '<span class="mono">+376</span> Andorra, <span class="mono">+34</span> España. '+
      'Es el mismo número que ves en la ficha del contacto en WhatsApp. '+
      'El primero de la lista es el que sale marcado al abrir el parte. '+
      'Si no pones a nadie, tendrás que elegir el chat a mano cada vez.</p>'+
      '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:14px">'+
        '<button class="btn fuerte" id="aj_guardar">Guardar</button>'+
      '</div>'+
    '</div></div>'+

    '<div class="tarjeta" style="max-width:560px;margin-top:16px">'+
      '<div class="tarjeta-cab"><h2>Cómo se calcula</h2></div>'+
      '<div class="tarjeta-cuerpo" style="font-size:13px;color:var(--muted);line-height:1.7">'+
        '<p style="margin:0 0 8px"><strong style="color:var(--tinta)">Sobra c. amarilla</strong> es '+
        'el dinero que entra en la amarilla cuando ya están los '+eur(objetivoAmarilla())+'. '+
        'La app te lo sugiere —lo que pase del objetivo— pero lo pones tú.</p>'+
        '<p style="margin:0 0 8px"><strong style="color:var(--tinta)">Fondo de caja</strong> es el dinero que '+
        'no se retira, y está en dos sitios: la <strong style="color:var(--tinta)">caja amarilla</strong>, '+
        'que se va guardando hasta el objetivo, y la '+
        '<strong style="color:var(--tinta)">caja registradora</strong>, el cambio para el día siguiente. '+
        'Los dos los pones tú; no son un resultado.</p>'+
        '<p style="margin:0 0 8px"><strong style="color:var(--tinta)">Ventas</strong> = visas + efectivo, '+
        'y ese efectivo es el que pone la app, así que las ventas llevan dentro esa suposición.</p>'+
        '<p style="margin:0 0 8px"><strong style="color:var(--tinta)">Efectivo</strong> = el '+
        num(100-(pctVisa()||80),0)+'% de las visas del día. No es dinero contado: es lo que saldría si '+
        'ese día se cumpliera la media. <strong style="color:var(--tinta)">Efec. real</strong> es el '+
        'recuento del cajón, y ése sí es dinero.</p>'+
        '<p style="margin:0"><strong style="color:var(--tinta)">Caja amarilla</strong> = el recuento de '+
        'la última noche que la contaste. No se van sumando los días: se anota lo que hay dentro y '+
        'eso es el saldo. En el mes y en el año se enseña el recuento con el que se cerró.</p>'+
      '</div></div>'+

    /* Zona de borrado. Va la ultima y aparte, para no tropezarse con
       ella, y cada boton dice antes cuanto se lleva por delante. */
    '<div class="tarjeta" style="max-width:560px;margin-top:16px;border-color:var(--malo)">'+
      '<div class="tarjeta-cab"><h2 style="color:var(--malo)">Borrar</h2>'+
        '<span class="pista">No tiene vuelta atrás</span></div>'+
      '<div class="tarjeta-cuerpo">'+
        '<p class="nota" style="margin:0 0 14px">Lo borrado se va también de GitHub, '+
        'y no hay forma de recuperarlo desde aquí.</p>'+
        '<div style="display:flex;flex-direction:column;gap:10px">'+
          '<div><button class="btn malo" id="b_hojas">Quitar las fotos de las hojas</button>'+
            '<div class="nota" style="margin-top:4px">'+
            (contarHojas()
              ? plural(contarHojas(),"hoja guardada","hojas guardadas")+', '+pesoHojas()+
                '. Los días anotados se quedan.'
              : "no hay ninguna foto guardada")+'</div></div>'+
          '<div><button class="btn malo" id="b_fotosdia">Quitar las fotos de los papeles</button>'+
            '<div class="nota" style="margin-top:4px">'+
            (contarFotosDia()
              ? plural(contarFotosDia(),"foto de una noche","fotos de noches")+', '+pesoFotosDia()+
                '. Los números de esos días se quedan.'
              : "no hay ninguna foto de papel guardada")+'</div></div>'+
          '<div><button class="btn malo" id="b_dias">Borrar los días</button>'+
            '<div class="nota" style="margin-top:4px">'+
            (contarDias()? plural(contarDias(),"cierre anotado","cierres anotados")
                          : "no hay ningún día")+'</div></div>'+
          '<div><button class="btn malo" id="b_amar">Borrar los movimientos de la amarilla</button>'+
            '<div class="nota" style="margin-top:4px">'+
            (contarMovimientos()? plural(contarMovimientos(),"entrada o salida","entradas y salidas")
                                : "no hay movimientos")+
            '. Lo que se apartó cada día va con los cierres.</div></div>'+
          '<div style="border-top:1px solid var(--linea);padding-top:12px">'+
            '<button class="btn malo fuerte" id="b_todo">Poner todo a cero</button>'+
            '<div class="nota" style="margin-top:4px">Días y movimientos. '+
            'Los ajustes —objetivo, teléfono, fondo habitual— se quedan.</div></div>'+
        '</div>'+
      '</div></div>';

  /* La lista se edita sobre un borrador: así añadir o quitar a alguien
     no se lleva por delante lo que haya escrito sin guardar. */
  var borrador=(libro.ajustes.gente||[]).map(function(g){
    return {id:g.id||uid(), nombre:g.nombre||"", telefono:g.telefono||""};
  });
  if(!borrador.length) borrador.push({id:uid(), nombre:"", telefono:""});

  function leerBorrador(){
    borrador.forEach(function(g){
      var n=document.getElementById("g_nom_"+g.id), t=document.getElementById("g_tel_"+g.id);
      if(n) g.nombre=n.value;
      if(t) g.telefono=t.value;
    });
  }

  /* Mientras escribe, le enseñamos el número tal cual lo verá WhatsApp,
     y el botón de probar abre ese chat sin mandar nada: así se sabe si
     el problema es el número o el parte. */
  function avisoNumero(escrito){
    /* Si el movil ha colado un correo o un nombre, decirlo claro: al
       quitarle las letras quedaria un numero inventado. */
    if(/[a-zA-Z@]/.test(escrito))
      return '<strong style="color:var(--malo)">Eso no es un teléfono.</strong> '+
             'Parece que el móvil ha rellenado el campo por su cuenta. Borra lo que hay '+
             'y escribe sólo el número, empezando por el país.';
    var tel=soloNumero(escrito);
    if(!tel) return "Sin número no se le puede mandar el parte: tendrías que elegir el chat a mano.";
    var crudo=String(escrito).replace(/\D/g,"");
    return 'Se abrirá <strong>wa.me/'+esc(tel)+'</strong>. Pulsa <strong>Probar el número</strong>: '+
      'si abre el chat correcto, ya está.'+
      (crudo!==tel ? ' <strong>Le he quitado el 00 del principio</strong>, que es lo mismo '+
                     'que el + y WhatsApp no lo admite.' : "")+
      (tel.length<8 ? ' <strong>Parece corto: ¿le falta el país?</strong>' : "");
  }
  function refrescarFila(g){
    var t=document.getElementById("g_tel_"+g.id);
    var pie=document.getElementById("g_pie_"+g.id);
    var probar=document.getElementById("g_probar_"+g.id);
    if(!t || !pie) return;
    var limpio=/[a-zA-Z@]/.test(t.value) ? "" : soloNumero(t.value);
    pie.innerHTML=avisoNumero(t.value);
    if(probar){
      probar.setAttribute("href", limpio ? "https://wa.me/"+limpio : "#");
      probar.style.opacity = limpio ? "" : ".4";
      probar.style.pointerEvents = limpio ? "" : "none";
    }
  }
  function pintarGente(){
    var caja=document.getElementById("aj_gente"); if(!caja) return;
    caja.innerHTML=borrador.map(function(g,i){
      return '<div style="border:1px solid var(--linea);border-radius:10px;padding:12px;margin-bottom:8px">'+
        '<div class="rejilla">'+
          '<div class="campo"><label class="lbl" for="g_nom_'+g.id+'">Nombre</label>'+
            '<input id="g_nom_'+g.id+'" value="'+esc(g.nombre)+'" placeholder="Valeriano"></div>'+
          '<div class="campo" style="grid-column:span 2">'+
            '<label class="lbl" for="g_tel_'+g.id+'">Teléfono con el código del país</label>'+
            /* type=tel e inputmode: en el movil sale el teclado de numeros y
               el autorrelleno ofrece telefonos. Sin esto ofrecia el correo, y
               si lo aceptas te queda una arroba donde va el numero. */
            '<input id="g_tel_'+g.id+'" class="mono" type="tel" inputmode="tel" autocomplete="tel" '+
            'value="'+esc(g.telefono)+'" placeholder="+376 800100"></div>'+
        '</div>'+
        '<div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-top:8px">'+
          '<a class="btn suave sm" id="g_probar_'+g.id+'" href="#" target="_blank" rel="noopener" '+
          'style="text-decoration:none">Probar el número</a>'+
          '<button class="btn suave sm malo" data-quitar="'+g.id+'">Quitar</button>'+
          (i===0 ? '<span class="chapa neutra">Sale marcado al enviar</span>' : "")+
        '</div>'+
        '<p class="nota" style="margin:8px 0 0" id="g_pie_'+g.id+'"></p>'+
      '</div>';
    }).join("");
    borrador.forEach(function(g){
      ["g_nom_","g_tel_"].forEach(function(pre){
        var e=document.getElementById(pre+g.id);
        if(e) e.addEventListener("input", function(){ refrescarFila(g); });
      });
      refrescarFila(g);
    });
    caja.querySelectorAll("[data-quitar]").forEach(function(b){
      b.addEventListener("click", function(){
        leerBorrador();
        var fuera=b.getAttribute("data-quitar");
        borrador=borrador.filter(function(x){ return x.id!==fuera; });
        /* Nunca se queda sin ninguna fila: si no, no habria donde escribir. */
        if(!borrador.length) borrador.push({id:uid(), nombre:"", telefono:""});
        pintarGente();
      });
    });
  }
  pintarGente();
  document.getElementById("aj_mas").addEventListener("click", function(){
    leerBorrador();
    borrador.push({id:uid(), nombre:"", telefono:""});
    pintarGente();
    var ultimo=document.getElementById("g_nom_"+borrador[borrador.length-1].id);
    if(ultimo) ultimo.focus();
  });

  document.getElementById("b_hojas").addEventListener("click", function(){
    if(!contarHojas()){ avisar("No hay ninguna foto guardada.", true); return; }
    confirmar("Quitar las fotos de las hojas",
      '<p style="margin:0 0 10px">'+segunCuantos(contarHojas(),
        "Se va <strong>la única foto</strong>",
        "Se van <strong>las "+contarHojas()+" fotos</strong>")+
      ' de las hojas de papel ('+pesoHojas()+').</p>'+
      '<p class="nota" style="margin:0">Los días anotados no se tocan.</p>',
      function(){
        libro.hojas={}; guardar(); pintar(); avisar("Fotos quitadas");
      }, {aceptar:"Quitar", malo:true});
  });

  document.getElementById("b_fotosdia").addEventListener("click", function(){
    if(!contarFotosDia()){ avisar("No hay ninguna foto de papel guardada.", true); return; }
    confirmar("Quitar las fotos de los papeles",
      '<p style="margin:0 0 10px">'+segunCuantos(contarFotosDia(),
        "Se va <strong>la única foto</strong>",
        "Se van <strong>las "+contarFotosDia()+" fotos</strong>")+
      ' de los papeles de cada noche ('+pesoFotosDia()+').</p>'+
      '<p class="nota" style="margin:0">Los números de esos días no se tocan.</p>',
      function(){
        (libro.dias||[]).forEach(function(d){ delete d.foto; });
        guardar(); pintar(); avisar("Fotos quitadas");
      }, {aceptar:"Quitar", malo:true});
  });

  document.getElementById("b_dias").addEventListener("click", function(){
    if(!contarDias()){ avisar("No hay ningún día que borrar.", true); return; }
    confirmar("Borrar los días",
      '<p style="margin:0 0 10px">'+
      conArticulo(contarDias(),"Se borra <strong>el cierre del día</strong>",
                  "Se borran <strong>los "+contarDias()+" cierres</strong>")+
      ', con sus visas, su efectivo y sus pagos.</p>'+
      '<p class="nota" style="margin:0">Las entradas y salidas de la amarilla se quedan.</p>',
      function(){
        libro.dias=[]; guardar(); pintar(); avisar("Días borrados");
      }, {aceptar:"Borrar los días", malo:true});
  });

  document.getElementById("b_amar").addEventListener("click", function(){
    if(!contarMovimientos()){ avisar("No hay movimientos que borrar.", true); return; }
    confirmar("Borrar los movimientos de la amarilla",
      '<p style="margin:0 0 10px">'+
      conArticulo(contarMovimientos(),"Se borra <strong>el único movimiento</strong>",
                  "Se borran <strong>las "+contarMovimientos()+" entradas y salidas</strong>")+
      ' que anotaste a mano.</p>'+
      '<p class="nota" style="margin:0">Lo que se apartó cada día no está aquí: '+
      'eso va con los cierres.</p>',
      function(){
        libro.aportaciones=[]; libro.retiradas=[];
        guardar(); pintar(); avisar("Movimientos borrados");
      }, {aceptar:"Borrar", malo:true});
  });

  /* Para el borrado entero pedimos que lo escriba: un clic de mas no
     puede llevarse el año entero. */
  document.getElementById("b_todo").addEventListener("click", function(){
    abrirVentana("Poner todo a cero",
      '<p style="margin:0 0 10px">Se van <strong>'+plural(contarDias(),"cierre","cierres")+'</strong> y '+
      '<strong>'+plural(contarMovimientos(),"movimiento","movimientos")+'</strong> de la amarilla. '+
      'La caja se queda como el primer día.</p>'+
      '<p class="nota" style="margin:0 0 12px">Los ajustes se quedan como están.</p>'+
      '<div class="campo"><label class="lbl" for="b_palabra">Escribe BORRAR para confirmarlo</label>'+
        '<input id="b_palabra" class="mono" placeholder="BORRAR" autocomplete="off"></div>',
      function(){
        if(valor("b_palabra").toUpperCase()!=="BORRAR"){
          avisar("Escribe BORRAR para confirmarlo.", true);
          return true;   /* deja la ventana abierta */
        }
        libro.dias=[]; libro.aportaciones=[]; libro.retiradas=[];
        guardar(); pintar(); avisar("Caja a cero");
      }, {aceptar:"Poner todo a cero", malo:true});
  });

  document.getElementById("aj_guardar").addEventListener("click", function(){
    libro.ajustes.nombre=valor("aj_nom");
    libro.ajustes.objetivoAmarilla=numero("aj_obj");
    leerBorrador();
    var conLetras=borrador.filter(function(g){ return /[a-zA-Z@]/.test(g.telefono||""); })[0];
    if(conLetras){
      avisar("El teléfono de "+nombreDe(conLetras)+" lleva letras o una arroba. "+
             "Déjalo sólo en números.", true);
      return;
    }
    /* Las filas vacias no se guardan, y el numero queda ya escrito como
       lo quiere WhatsApp: con el + y sin espacios. */
    libro.ajustes.gente=borrador.filter(function(g){
      return String(g.nombre||"").trim() || soloNumero(g.telefono);
    }).map(function(g){
      var limpio=soloNumero(g.telefono);
      return {id:g.id, nombre:String(g.nombre||"").trim(), telefono:limpio?"+"+limpio:""};
    });
    libro.ajustes.fondoHabitual=numero("aj_fondo");
    libro.ajustes.pctVisa=numero("aj_visa");
    guardar(); pintar();
    var cuantos=gente().length;
    avisar(cuantos===0 ? "Ajustes guardados"
      : cuantos===1 ? "El parte irá a "+nombreDestino()+" "+telefonoBonito()
      : "El parte se lo podrás mandar a "+cuantos+" personas");
  });
}

/* El ajuste viejo guardaba prefijo y teléfono por separado. Se juntan
   una sola vez, y sólo cuando el número es corto de verdad —seis cifras,
   que es lo que mide uno de Andorra—; si ya era largo, se queda como
   estaba, que para eso funcionaba. */
function unificarTelefono(){
  var a=libro.ajustes; if(!a || a.prefijo===undefined) return;
  var pre=String(a.prefijo||"").replace(/\D/g,"");
  var tel=String(a.telefono||"").replace(/\D/g,"");
  if(tel && pre && tel.length<=6 && tel.indexOf(pre)!==0){ tel=pre+tel; a.telefono="+"+tel; }
  else a.telefono=tel;   /* sin poner un + que no sabemos si le toca */
  delete a.prefijo;
  if(tel) guardar();
}

/* Un numero apuntado con el 00 delante no le vale a WhatsApp. Se limpia
   una vez, para no tener que acordarse de arreglarlo a mano. */
function quitarCeros(){
  var a=libro.ajustes; if(!a) return;
  var bueno=soloNumero(a.telefono);
  if(bueno && String(a.telefono||"").replace(/\D/g,"")!==bueno){
    a.telefono="+"+bueno;
    guardar();
  }
}

/* Antes solo se podia guardar a una persona. Ese destinatario pasa a ser
   el primero de la lista, y los campos viejos se quedan donde estan por
   si un movil todavia tiene abierta la version anterior de la app. */
function unificarGente(){
  var a=libro.ajustes; if(!a) return;
  if(Array.isArray(a.gente)) return;
  a.gente=[];
  if(String(a.destinatario||"").trim() || soloNumero(a.telefono)){
    a.gente.push({id:uid(), nombre:a.destinatario||"", telefono:a.telefono||""});
  }
  guardar();
}

/* ══════════════════════════════════════════════════════════════ */
cargar();
unificarTelefono();
quitarCeros();
unificarGente();
pintar();

})();
