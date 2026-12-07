// ── DATOS HISTÓRICOS COMPLETOS CON SUMINISTROS REALES ─────────────────────────
const DATA_VERSION = 5; // fuerza recarga: elimina cuota de meses anteriores a 2026-05

// Helper: m(mes, alq, otros, elecD, elecCob, calA, calAct, calP, calCon, calCob, aguaA, aguaAct, aguaP, aguaCon, aguaCob)
function mk(mes,alq,otros, ed,ec, cA,cAct,cP,cCon,cCob, aA,aAct,aP,aCon,aCob){
  const calCons=cAct!=null?Math.max(0,cAct-cA):0;
  const aguaCons=aAct!=null?Math.max(0,aAct-aA):0;
  const tot=alq+(ec||0)+(cCob||0)+(aCob||0);
  return {mes,alq,otros:otros||0,
    elec_directo:ed||0, elec_con:ed||0, elec_cob:ec||0,
    cal_ant:cA||0, cal_act:cAct||0, cal_preu:cP||0, cal_cons:calCons, cal_con:cCon||0, cal_cob:cCob||0,
    agua_ant:aA||0, agua_act:aAct||0, agua_preu:aP||0, agua_cons:aguaCons, agua_con:aCon||0, agua_cob:aCob||0,
    total:Math.round(tot*100)/100};
}

const MESES_INIT = [];

// Valores de partida. Todo esto se rellena desde Configuracion y viaja
// en los datos privados, nunca en este archivo, que es publico.
const CFG_DEFAULT = {
  inq:'', alq:0, cuota:0, cuotaDesde:'',
  calPreu:0, aguaPreu:0, elecPreu:0,
  cal:0, agua:0, elec:0,
  cierre:'Muchas gracias 🙏',
  invCompra:0, invNotario:0, invImpuesto:0, invCatastro:0,
  invInicial:0, invReforma:0, depRecibido:0
};


const GASTOS_INIT = [];

// Inversion: se calcula con lo que haya en Configuracion
function invCompra(){
  return (cfg.invCompra||0)+(cfg.invNotario||0)+(cfg.invImpuesto||0)+(cfg.invCatastro||0);
}
function invReformas(){ return (cfg.invInicial||0)+(cfg.invReforma||0); }
function invTotal(){    return invCompra()+invReformas(); }
function depRecibido(){ return cfg.depRecibido||0; }

// ── STORAGE ───────────────────────────────────────────────────────────────────
const LS={
  get:k=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}},
  set:(k,v)=>localStorage.setItem(k,JSON.stringify(v))
};

// Primera vez en este dispositivo: sembrar solo las claves que falten.
// Nunca se sobreescribe nada que ya exista.
if(localStorage.getItem('piso_meses')  === null) LS.set('piso_meses',  MESES_INIT);
if(localStorage.getItem('piso_cfg')    === null) LS.set('piso_cfg',    CFG_DEFAULT);
if(localStorage.getItem('piso_gastos') === null) LS.set('piso_gastos', GASTOS_INIT);
if(localStorage.getItem('piso_data_version') === null) LS.set('piso_data_version', DATA_VERSION);

let cfg       = LS.get('piso_cfg')    || CFG_DEFAULT;
let meses     = LS.get('piso_meses')  || MESES_INIT;
let gastos    = LS.get('piso_gastos') || GASTOS_INIT;
let inquilinos= LS.get('piso_inq')    || [];

const INQ_REALES = [];
// Inquilinos reales si no hay datos
if(!LS.get('piso_inq')) LS.set('piso_inq', inquilinos);


// ── NAV ───────────────────────────────────────────────────────────────────────
const TABS = ['dashboard','recibo','recibos','gastos','inquilinos','inversion','config','casa'];
function show(tab){
  TABS.forEach(t=>document.getElementById('tab-'+t).style.display=t===tab?'':'none');
  document.querySelectorAll('nav button').forEach((b,i)=>{ b.classList.toggle('active',TABS[i]===tab);
    if(TABS[i]===tab && b.scrollIntoView) try{ b.scrollIntoView({inline:'center',block:'nearest'}); }catch(e){} });
  /* Arriba pone de qué casa se trata: el piso de alquiler o la de Andorra */
  const logo=document.querySelector('header .logo');
  if(logo) logo.innerHTML = tab==='casa' ? '🏡 Casa <span>Andorra</span>' : '🏠 Piso <span>Soldeu</span>';
  if(tab==='dashboard')  renderDash();
  if(tab==='recibo')     initRecibo();
  if(tab==='recibos')    renderRecibos();
  if(tab==='gastos')     renderGastos();
  if(tab==='inquilinos') renderInquilinos();
  if(tab==='inversion')  renderInversion();
  if(tab==='config')     loadCfg();
  if(tab==='casa')       renderCasa();
}

// ── DASHBOARD ─────────────────────────────────────────────────────────────────
function renderDash(){
  const totAlq  = meses.reduce((s,m)=>s+m.total,0);
  const totOtros= meses.reduce((s,m)=>s+(m.otros||0),0);
  const totGas  = gastos.reduce((s,g)=>s+g.imp,0);
  const ben     = totAlq+totOtros-totGas;

  const mOrd=[...meses].sort((a,b)=>a.mes.localeCompare(b.mes));
  const sinAclarar=gastos.filter(gastoSinNombre).length;
  const inqHoy=inqDelDia(new Date().toISOString().slice(0,10));
  document.getElementById('metrics').innerHTML=`
    <div class="metric"><div class="metric-label">Alquileres cobrados</div><div class="metric-value text-success">${fmt(totAlq)} €</div>
      <div class="metric-sub">${mOrd.length} recibos${mOrd.length?' · desde '+fmtMes(mOrd[0].mes).toLowerCase():''}</div></div>
    <div class="metric"><div class="metric-label">Otros ingresos</div><div class="metric-value text-info">${fmt(totOtros)} €</div>
      <div class="metric-sub">${meses.filter(m=>(m.otros||0)>0).length} apuntes</div></div>
    <div class="metric"><div class="metric-label">Gastos</div><div class="metric-value text-danger">${fmt(totGas)} €</div>
      <div class="metric-sub">${gastos.length} gastos${sinAclarar?' · <span style="color:var(--warn)">⚠️ '+sinAclarar+' sin aclarar</span>':''}</div></div>
    <div class="metric"><div class="metric-label">Beneficio</div><div class="metric-value ${ben>=0?'text-success':'text-danger'}">${fmt(ben)} €</div>
      <div class="metric-sub">${inqHoy?'Ahora: '+inqHoy.nombre+' · '+fmt(inqHoy.alq)+' €/mes':'Piso vacío ahora'}</div></div>`;

  const years=[...new Set(meses.map(m=>m.mes.slice(0,4)))].sort();
  const anualRows=years.map(y=>{
    const ms=meses.filter(m=>m.mes.startsWith(y));
    const gs=gastos.filter(g=>g.fecha.startsWith(y));
    const yAlq=ms.reduce((s,m)=>s+m.total,0);
    const yOtr=ms.reduce((s,m)=>s+(m.otros||0),0);
    const yGas=gs.reduce((s,g)=>s+g.imp,0);
    const yBen=yAlq+yOtr-yGas;
    return `<tr class="yr-row">
      <td>${y}</td>
      <td class="tr">${fmt(yAlq)} €</td>
      <td class="tr col-opt ${yOtr>0?'text-info':'text-muted'}">${fmt(yOtr)} €</td>
      <td class="tr text-danger">${fmt(yGas)} €</td>
      <td class="tr ${yBen>=0?'text-success':'text-danger'}">${fmt(yBen)} €</td>
    </tr>`;
  }).join('');
  document.getElementById('tabla-anual').innerHTML=`
    <table><thead><tr><th>Año</th><th class="tr">Alquiler</th><th class="tr col-opt">Otros ing.</th><th class="tr">Gastos</th><th class="tr">Beneficio</th></tr></thead>
    <tbody>${anualRows}</tbody></table>`;

  const sorted=[...meses].sort((a,b)=>b.mes.localeCompare(a.mes));
  document.getElementById('tabla-meses').innerHTML=sorted.length===0?'<div class="empty">Sin registros aún.</div>':
    `<table><thead><tr><th>Mes</th><th class="col-opt">Inquilino</th><th class="tr">Alquiler</th><th class="tr col-opt">Consumos</th><th class="tr col-opt">Otros</th><th class="tr">Total</th><th></th></tr></thead>
    <tbody>${sorted.map(m=>{
      const sum=m.cal_cob+m.agua_cob+m.elec_cob;
      return `<tr class="fila-ficha" onclick="if(!event.target.closest('button'))fichaMes('${m.mes}')" title="Ver todo de este mes">
        <td class="fw500" style="white-space:nowrap">${fmtMes(m.mes)}</td>
        <td class="col-opt text-muted">${inqDelMes(m.mes)}</td>
        <td class="tr">${fmt(m.alq)} €</td>
        <td class="tr text-muted col-opt">${fmt(sum)} €</td>
        <td class="tr col-opt ${(m.otros||0)>0?'text-info':'text-muted'}" title="${m.otros_desc||''}">${fmt(m.otros||0)} €</td>
        <td class="tr fw500">${fmt(m.total)} €</td>
        <td style="text-align:right"><button class="btn-ghost" onclick="delMes('${m.mes}')">×</button></td>
      </tr>`;
    }).join('')}</tbody></table>`;

  const gs=[...gastos].sort((a,b)=>b.fecha.localeCompare(a.fecha));
  document.getElementById('tabla-gastos-dash').innerHTML=gs.length===0?'<div class="empty">Sin gastos.</div>':
    `<table><thead><tr><th>Fecha</th><th class="col-opt">Tipo</th><th>Qué es</th><th class="tr">Importe</th></tr></thead>
    <tbody>${gs.map(g=>`<tr class="fila-ficha" onclick="fichaGasto(${g.id})" title="Ver todo de este gasto">
      <td class="text-muted" style="white-space:nowrap">${fmtFecha(g.fecha)}</td>
      <td class="col-opt" style="white-space:nowrap">${etiquetaTipo(g)}</td>
      <td>${descGasto(g)}</td>
      <td class="tr text-danger">${fmt(g.imp)} €</td>
    </tr>`).join('')}</tbody></table>
    <div class="total-row"><span class="text-muted" style="font-size:12px">Total acumulado</span><span class="text-danger fw500">${fmt(totGas)} €</span></div>`;
}

// ── INVERSIÓN ─────────────────────────────────────────────────────────────────
function renderDesgloseInversion(){
  const filaHtml = (etiqueta, valor, destacada) =>
    `<div class="inv-row"${destacada?' style="border-top:2px solid var(--border);margin-top:4px;padding-top:10px"':''}>`
    + `<span class="${destacada?'fw500':'text-muted'}">${etiqueta}</span>`
    + `<span class="${destacada?'fw500':''}"${destacada?' style="font-size:16px"':''}>${fmt(valor)} €</span></div>`;

  const compra = document.getElementById('inv-compra-box');
  if(compra){
    compra.innerHTML =
      filaHtml('Precio de compra', cfg.invCompra||0)
      + filaHtml('Notario', cfg.invNotario||0)
      + filaHtml('Impuesto de compra', cfg.invImpuesto||0)
      + filaHtml('Catastro', cfg.invCatastro||0)
      + filaHtml('Total coste compra', invCompra(), true)
      + (depRecibido()>0
          ? `<div style="background:var(--accent-bg);border-radius:8px;padding:10px 12px;margin-top:12px;display:flex;justify-content:space-between;font-size:14px">
               <span style="color:var(--accent)">Deposito inquilino recibido</span>
               <span style="color:var(--accent);font-weight:500">− ${fmt(depRecibido())} €</span></div>`
          : '');
  }

  const reformas = document.getElementById('inv-reformas-box');
  if(reformas){
    reformas.innerHTML =
      filaHtml('Inversion inicial', cfg.invInicial||0)
      + filaHtml('Reforma y amueblado', cfg.invReforma||0)
      + filaHtml('Total reformas', invReformas(), true)
      + `<div class="inv-row" style="font-size:15px"><span class="fw500">TOTAL INVERTIDO</span>`
      + `<span class="fw500" style="font-size:17px">${fmt(invTotal())} €</span></div>`;
  }
}

function renderInversion(){
  renderDesgloseInversion();
  const totAlq=meses.reduce((s,m)=>s+m.total+(m.otros||0),0);
  const totGas=gastos.reduce((s,g)=>s+g.imp,0);
  const ben=totAlq-totGas;
  const capRecuperado=Math.max(0,ben+depRecibido());
  const TOTAL=invTotal();
  const pendiente=Math.max(0,TOTAL-capRecuperado);
  const roi=TOTAL>0?(capRecuperado/TOTAL*100):0;
  const pctRec=TOTAL>0?Math.min(100,capRecuperado/TOTAL*100):0;

  // Calcular años estimados para recuperar
  const numAnios=[...new Set(meses.map(m=>m.mes.slice(0,4)))].length;
  const benAnualMed=numAnios>0?ben/numAnios:900*12;
  const anosEst=benAnualMed>0?pendiente/benAnualMed:Infinity;

  document.getElementById('inv-metrics').innerHTML=`
    <div class="metric"><div class="metric-label">ROI acumulado</div><div class="metric-value ${roi>=0?'text-success':'text-danger'}">${roi.toFixed(1)}%</div></div>
    <div class="metric"><div class="metric-label">Capital recuperado</div><div class="metric-value text-success">${fmt(capRecuperado)} €</div></div>
    <div class="metric"><div class="metric-label">Capital pendiente</div><div class="metric-value text-danger">${fmt(pendiente)} €</div></div>
    <div class="metric"><div class="metric-label">Beneficio neto</div><div class="metric-value ${ben>=0?'text-success':'text-danger'}">${fmt(ben)} €</div></div>`;

  document.getElementById('ii-total').textContent=fmt(TOTAL)+' €';
  document.getElementById('ii-ing').textContent=fmt(totAlq)+' €';
  document.getElementById('ii-gas').textContent=fmt(totGas)+' €';
  document.getElementById('ii-ben').textContent=fmt(ben)+' €';
  document.getElementById('ii-pend').textContent=fmt(pendiente)+' €';

  document.getElementById('inv-proy').innerHTML=`
    <div style="font-size:22px;font-weight:500;margin-bottom:4px;color:${pendiente>0?'var(--warn)':'var(--accent)'}">${pendiente>0?'~'+anosEst.toFixed(1)+' años más':'¡Inversión recuperada!'}</div>
    <div style="font-size:13px;color:var(--muted);margin-bottom:16px">Estimado con ${fmt(benAnualMed)} €/año de beneficio neto medio</div>
    <div style="background:var(--surface2);border-radius:8px;height:10px;overflow:hidden;margin-bottom:6px">
      <div style="background:var(--accent);height:100%;width:${pctRec.toFixed(1)}%;border-radius:8px;transition:width .6s"></div>
    </div>
    <div style="font-size:12px;color:var(--muted)">${pctRec.toFixed(1)}% del total invertido recuperado · ${fmt(capRecuperado)} € de ${fmt(TOTAL)} €</div>`;
}

// Calcula saldo acumulado de todos los meses anteriores al indicado
// + = inquilino tiene a favor   − = inquilino debe
function toggleEditSaldo(){
  const box=document.getElementById('saldo-editable');
  const btn=document.getElementById('btn-edit-saldo');
  const abierto=box.style.display!=='none';
  box.style.display=abierto?'none':'block';
  btn.textContent=abierto?'✏️ Modificar saldo':'✕ Cerrar';
  if(!abierto){
    // Pre-rellenar con el valor actual
    const actual=parseFloat(document.getElementById('saldo-ant').dataset.valor||0);
    document.getElementById('saldo-manual').value=actual!==0?actual:'';
  }
}

function aplicarSaldoManual(){
  const val=parseFloat(document.getElementById('saldo-manual').value)||0;
  document.getElementById('saldo-ant').dataset.valor=val;
  document.getElementById('saldo-ant').dataset.manual='1';
  actualizarDisplaySaldo(val);
  calcular();
}

function resetSaldo(){
  document.getElementById('saldo-ant').dataset.manual='';
  document.getElementById('saldo-manual').value='';
  // Recalcular automático
  const mesSel=document.getElementById('r-mes').value;
  const saldo=calcularSaldoAcumulado(mesSel);
  document.getElementById('saldo-ant').dataset.valor=saldo;
  actualizarDisplaySaldo(saldo);
  const desde=cfg.cuotaDesde||'0000-00';
  const mesesAnt=[...meses].filter(m=>m.mes<mesSel&&m.mes>=desde).sort((a,b)=>a.mes.localeCompare(b.mes));
  document.getElementById('saldo-origen').textContent=
    mesesAnt.length>0?'Calculado automáticamente desde '+fmtMes(mesesAnt[0].mes)+' ('+mesesAnt.length+' meses)':'Sin meses anteriores con cuota';
  calcular();
}

function actualizarDisplaySaldo(saldo){
  const spd=document.getElementById('saldo-prev-display');
  spd.textContent=(saldo>0?'+ ':saldo<0?'− ':'')+fmt(Math.abs(saldo))+' €';
  spd.style.color=saldo>0?'var(--accent)':saldo<0?'var(--danger)':'var(--muted)';
  document.getElementById('cuota-mes-display').textContent='+ '+fmt(cfg.cuota||0)+' €';
}


/* La cuota que le tocaba a ese mes. Antes de la fecha en que empezó a
   cobrarse no hay cuota, aunque en Configuración haya una puesta: si no,
   los meses viejos salían con 100 € que nunca se cobraron y el recibo no
   cuadraba con su propio total guardado. */
function cuotaDelMes(m){
  if(!m) return 0;
  const desde = cfg.cuotaDesde || '';
  if(desde && m.mes < desde) return 0;
  return (m.cuota!=null) ? m.cuota : (cfg.cuota||0);
}

function calcularSaldoAcumulado(hastaExcluido){
  const desde = cfg.cuotaDesde || '0000-00'; // si no hay fecha, cuenta todo
  const ordenados=[...meses]
    .filter(m => (!hastaExcluido || m.mes < hastaExcluido) && m.mes >= desde)
    .sort((a,b)=>a.mes.localeCompare(b.mes));
  let saldo=0;
  for(const m of ordenados){
    /* Cada recibo guarda la cuota con la que se emitio. Solo los meses
       antiguos, que no la llevan, usan la de Configuracion. Con != null
       una cuota de 0 € guardada cuenta como 0 y no como la de hoy. */
    const c=(m.cuota!=null)?m.cuota:(cfg.cuota||0);
    const consumo=(m.cal_cob||0)+(m.agua_cob||0)+(m.elec_cob||0);
    /* lo abonado al inquilino sale del fondo */
    saldo+=c-consumo-(m.abono||0);
  }
  return Math.round(saldo*100)/100;
}

// ── RECIBO ────────────────────────────────────────────────────────────────────
function initRecibo(){
  const now=new Date();
  const mesSel=now.toISOString().slice(0,7);
  document.getElementById('r-mes').value=mesSel;
  document.getElementById('r-alq').value=cfg.alq||'';
  // Mostrar cuota configurada
  const cuotaEl=document.getElementById('cuota-display');
  if(cuotaEl) cuotaEl.textContent=fmt(cfg.cuota||0)+' €';
  ['cal','agua'].forEach(k=>{
    document.getElementById('p-'+k).value=cfg[k]||0;
    const ultimos=[...meses].filter(m=>m[k+'_act']!=null&&m[k+'_act']!==''&&m[k+'_act']!==0)
                             .sort((a,b)=>b.mes.localeCompare(a.mes));
    const last=ultimos[0];
    document.getElementById(k+'-ant').value=last?last[k+'_act']:'';
    document.getElementById(k+'-act').value='';
    const preuCfg=cfg[k+'Preu'];
    document.getElementById(k+'-preu').value=preuCfg||(last?last[k+'_preu']:'')||'';
    set(k+'-cons','');set('r-'+k,'');set(k+'-cob','');
  });
  document.getElementById('p-elec').value=cfg.elec||0;
  document.getElementById('elec-directo').value=cfg.elecPreu||'';
  document.getElementById('r-abono').value='';
  set('elec-cob','');
  ['r-der-desc','r-der-imp','r-otr-desc','r-otr-imp'].forEach(id=>{ const el=document.getElementById(id); if(el) el.value=''; });

  // Saldo acumulado automático (salvo que haya uno manual activo)
  const saldoEl=document.getElementById('saldo-ant');
  const esManual=saldoEl.dataset.manual==='1';
  const saldo=esManual?parseFloat(saldoEl.dataset.valor||0):calcularSaldoAcumulado(mesSel);
  const desde=cfg.cuotaDesde||'0000-00';
  const mesesAnt=[...meses].filter(m=>m.mes<mesSel&&m.mes>=desde).sort((a,b)=>a.mes.localeCompare(b.mes));

  saldoEl.dataset.valor=saldo;
  actualizarDisplaySaldo(saldo);
  if(!esManual){
    document.getElementById('saldo-origen').textContent=
      mesesAnt.length>0?'Calculado desde '+fmtMes(mesesAnt[0].mes)+' ('+mesesAnt.length+' meses)':'Sin meses anteriores con cuota';
  }
  calcular();
}
/* El margen de cada suministro sale del propio recibo, no de
   Configuracion. En los años de atras no era el mismo cada mes —la luz
   al 10%, la calefaccion al 20, 30 o 50— y sin poder escribirlo aqui no
   habia forma de meter el historico. Lo de Configuracion es solo lo que
   viene puesto al empezar un recibo nuevo. */
function pctRecibo(k){
  const el=document.getElementById('p-'+k);
  if(!el) return cfg[k]||0;
  const v=parseFloat(String(el.value).replace(',','.'));
  return isFinite(v)?v:(cfg[k]||0);
}
/* El margen con el que se emitio un recibo: el guardado, y si es de los
   de antes, el que se deduce de lo que costo y lo que se cobro. */
function pctGuardado(m,k){
  if(!m) return cfg[k]||0;
  if(m[k+'_pct']!=null) return m[k+'_pct'];
  const real=m[k+'_con']||0, cob=m[k+'_cob']||0;
  return real>0 ? Math.round((cob/real-1)*1000)/10 : (cfg[k]||0);
}

function calcular(){
  const alq=n('r-alq');

  // Calefacción y agua: por lecturas
  function suministroLect(pref, pctKey){
    const ant=n(pref+'-ant'), act=n(pref+'-act'), preu=n(pref+'-preu');
    const cons=Math.max(0, act-ant);
    const costeReal=cons*preu;
    const costeCob=costeReal*(1+pctRecibo(pctKey)/100);
    set(pref+'-cons', fmtNum(cons));
    set('r-'+pref, fmt(costeReal)+' €');
    set(pref+'-cob', fmt(costeCob)+' €');
    return {ant,act,preu,cons,costeReal,costeCob,modo:'lect'};
  }

  // Electricidad: precio directo
  function suministroDirecto(pctKey){
    const costeReal=n('elec-directo');
    const costeCob=costeReal*(1+pctRecibo(pctKey)/100);
    set('elec-cob', fmt(costeCob)+' €');
    return {costeReal,costeCob,modo:'directo'};
  }

  const cal  = suministroLect('cal',  'cal');
  const agua = suministroLect('agua', 'agua');
  const elec = suministroDirecto('elec');

  const cuota = cfg.cuota || 0;
  const totalConsumo = cal.costeCob + agua.costeCob + elec.costeCob;
  const liquidacion = cuota - totalConsumo;
  const saldoAnt = parseFloat(document.getElementById('saldo-ant').dataset.valor||0);
  const origenSaldo = document.getElementById('saldo-origen').textContent;
  /* Abono: dinero del fondo que se le devuelve al inquilino, descontado de este recibo */
  const abono = Math.max(0, n('r-abono'));
  const total = alq + cuota - abono;
  const dispAb=document.getElementById('abono-disp');
  if(dispAb){ const hay=saldoAnt+cuota-totalConsumo; dispAb.textContent = hay>0.004 ? 'Hay '+fmt(hay)+' € en el fondo'+(abono>hay+0.004?' · ¡abonas más de lo que hay!':'') : 'El fondo no tiene saldo a favor'; dispAb.style.color = abono>hay+0.004 ? 'var(--danger)' : 'var(--accent)'; }
  document.getElementById('total-r').textContent = fmt(total) + ' €';

  // Actualizar panel saldo en tiempo real
  const cd=document.getElementById('consumo-display');
  if(cd){ cd.textContent=(totalConsumo>0?'- ':'')+fmt(totalConsumo)+' €'; cd.style.color=totalConsumo>0?'var(--danger)':'var(--muted)'; }
  const saldoTotal = saldoAnt + cuota - totalConsumo - abono;
  const std=document.getElementById('saldo-total-display');
  if(std){
    std.textContent=(saldoTotal>0?'+ ':saldoTotal<0?'- ':'')+fmt(Math.abs(saldoTotal))+' €';
    std.style.color=saldoTotal>0?'var(--accent)':saldoTotal<0?'var(--danger)':'var(--muted)';
  }

  // ── RECIBO PARA WHATSAPP (con formato markdown de WhatsApp) ─────────────
  const mes = document.getElementById('r-mes').value;
  const inq = cfg.inq || '(Inquilino)';

  let lines = [];

  // CABECERA
  lines.push('🏠 *RECIBO DE ALQUILER*');
  lines.push('📅 *' + fmtMes(mes).toUpperCase() + '*');
  lines.push('👤 Inquilino: *' + inq + '*');
  lines.push('');

  // BLOQUE 1 — PAGO DEL MES
  lines.push('*─────────────────────────────*');
  lines.push('💰 *IMPORTE A PAGAR*');
  lines.push('*─────────────────────────────*');
  lines.push('🏡 Alquiler mensual:       *' + fmt(alq) + ' €*');
  lines.push('📦 Fondo gastos consumo:   *' + fmt(cuota) + ' €*');
  if(abono>0) lines.push('↩️ Abono del fondo:        *- ' + fmt(abono) + ' €*');
  lines.push('*─────────────────────────────*');
  lines.push('✅ *TOTAL:   ' + fmt(alq + cuota - abono) + ' €*');
  lines.push('');

  // BLOQUE 2 — CUENTA CONSUMO
  const saldoFavorAnterior = saldoAnt;
  const totalFavor = saldoFavorAnterior + cuota;
  const saldoFinal = totalFavor - totalConsumo - abono;
  const desde = cfg.cuotaDesde || '0000-00';
  const mesesAnteriores = [...meses].filter(m => m.mes < mes && m.mes >= desde);
  const numMeses = mesesAnteriores.length;

  lines.push('*─────────────────────────────*');
  lines.push('📊 *ESTADO CUENTA CONSUMO*');
  lines.push('*─────────────────────────────*');
  lines.push('📥 Ingreso mensual:        *' + fmt(cuota) + ' €/mes*');
  if(numMeses > 0){
    lines.push('📋 Total ingresado (' + numMeses + ' mes' + (numMeses !== 1 ? 'es' : '') + '): *' + fmt(numMeses * cuota) + ' €*');
  }
  lines.push('');

  if(Math.abs(saldoFavorAnterior) >= 0.01){
    if(saldoFavorAnterior > 0){
      lines.push('⬅️ Saldo anterior _[inquilino]_:');
      lines.push('     *+ ' + fmt(saldoFavorAnterior) + ' €*');
    } else {
      lines.push('⬅️ Saldo anterior _[propietario]_:');
      lines.push('     *+ ' + fmt(Math.abs(saldoFavorAnterior)) + ' €*');
    }
  } else {
    lines.push('⬅️ Saldo anterior:       *0,00 €*');
  }
  lines.push('➕ Ingreso ' + fmtMes(mes) + ':    *+ ' + fmt(cuota) + ' €*');
  lines.push('📊 Total disponible:      *' + fmt(totalFavor) + ' €*');

  /* Los consumos salen siempre, aunque ese mes sean 0 */
  lines.push('');
  lines.push('🔻 *Consumos del mes:*');
  lines.push('   🔥 Calefacción:    *- ' + fmt(cal.costeCob||0) + ' €*');
  lines.push('   💧 Agua caliente:  *- ' + fmt(agua.costeCob||0) + ' €*');
  lines.push('   ⚡ Electricidad:   *- ' + fmt(elec.costeCob||0) + ' €*');
  lines.push('   Total consumos:    *- ' + fmt(totalConsumo) + ' €*');
  if(abono>0){ lines.push(''); lines.push('↩️ Abonado al inquilino:  *- ' + fmt(abono) + ' €*'); }

  lines.push('');
  lines.push('*─────────────────────────────*');
  if(saldoFinal > 0.004){
    lines.push('✅ *SALDO A FAVOR DEL INQUILINO*');
    lines.push('   *+ ' + fmt(saldoFinal) + ' €*');
  } else if(saldoFinal < -0.004){
    lines.push('⚠️ *SALDO A FAVOR DEL PROPIETARIO*');
    lines.push('   *+ ' + fmt(Math.abs(saldoFinal)) + ' €*');
  } else {
    lines.push('✅ *SALDO AL DÍA* · 0,00 €');
  }
  lines.push('*─────────────────────────────*');
  lines.push('');
  lines.push('_' + (cfg.cierre || 'Muchas gracias 🙏') + '_');

  document.getElementById('preview').textContent = lines.join('\n');
  // Dibujar factura visual
  dibujarFactura(getDatosFactura());

  // ── PANEL PRIVADO ────────────────────────────────────────────────────────
  const mC = cal.costeCob - cal.costeReal;
  const mA = agua.costeCob - agua.costeReal;
  const mE = elec.costeCob - elec.costeReal;
  document.getElementById('margen-preview').innerHTML = `
    <table style="font-size:13px;width:100%">
      <tr><td style="color:var(--muted)">🔥 Calefacción (${fmtNum(cal.cons)} uds × ${fmtP(cal.preu)} €)</td><td class="tr text-success">+${fmt(mC)} €</td></tr>
      <tr><td style="color:var(--muted)">💧 Agua caliente (${fmtNum(agua.cons)} uds × ${fmtP(agua.preu)} €)</td><td class="tr text-success">+${fmt(mA)} €</td></tr>
      <tr><td style="color:var(--muted)">⚡ Electricidad (${fmt(elec.costeReal)} €)</td><td class="tr text-success">+${fmt(mE)} €</td></tr>
      <tr style="border-top:1px solid var(--border)">
        <td style="padding-top:8px;font-weight:500">Margen suministros</td>
        <td class="tr text-success fw500" style="padding-top:8px">+${fmt(mC+mA+mE)} €</td>
      </tr>
      <tr style="border-top:1px solid var(--border)">
        <td style="padding-top:8px;color:var(--muted)">Cuota cobrada</td>
        <td class="tr" style="padding-top:8px">${fmt(cuota)} €</td>
      </tr>
      <tr><td style="color:var(--muted)">Consumo real</td><td class="tr text-danger">- ${fmt(totalConsumo)} €</td></tr>
      ${saldoAnt!==0?`<tr><td style="color:var(--muted)">Saldo arrastrado (${origenSaldo||'mes ant.'})</td>
        <td class="tr" style="color:${saldoAnt>0?'var(--danger)':'var(--accent)'}">
          ${saldoAnt>0?'+':''}${fmt(saldoAnt)} €</td></tr>`:''}
      <tr style="border-top:1px solid var(--border)">
        <td style="padding-top:8px;font-weight:500">Liquidación este mes</td>
        <td class="tr fw500" style="padding-top:8px;color:${liquidacion>=0?'var(--accent)':'var(--danger)'}">
          ${liquidacion>=0?'✅ +'+fmt(liquidacion):'⚠️ −'+fmt(Math.abs(liquidacion))} €
        </td>
      </tr>
    </table>`;
}
function fmtNum(x){const v=Math.round((x||0)*1000)/1000;return String(v).replace('.',',')}
function fmtP(x){return(x||0).toFixed(4)}
function guardarRecibo(){
  const mes=document.getElementById('r-mes').value;
  if(!mes)return alert('Selecciona un mes.');
  const alq=n('r-alq');
  /* Si has tocado "Modificar saldo", manda lo que hayas escrito; si no,
     se calcula sumando los meses anteriores. */
  const saldoEl=document.getElementById('saldo-ant');
  const manual=saldoEl && saldoEl.dataset.manual==='1';
  const saldoAnt=manual?(parseFloat(saldoEl.dataset.valor)||0):calcularSaldoAcumulado(mes);
  const cuota=cfg.cuota||0;

  function getLect(pref,pctKey){
    const ant=n(pref+'-ant'),act=n(pref+'-act'),preu=n(pref+'-preu');
    const cons=Math.max(0,act-ant);
    const costeReal=cons*preu;
    const pct=pctRecibo(pctKey);
    const costeCob=costeReal*(1+pct/100);
    return {ant,act,preu,cons,con:costeReal,cob:costeCob,pct:pct};
  }
  const cal=getLect('cal','cal');
  const agua=getLect('agua','agua');
  const elecDir=n('elec-directo');
  const elecPct=pctRecibo('elec');
  const elecCob=elecDir*(1+elecPct/100);
  const totalConsumo=cal.cob+agua.cob+elecCob;
  const liquidacion=cuota-totalConsumo;
  const abono=Math.max(0, n('r-abono'));
  const total=alq+cuota-abono;

  /* El margen se guarda con el recibo: asi un mes de 2024 conserva el
     suyo aunque el de Configuracion cambie manana. */
  const rec={mes,alq,cuota,saldo_ant:saldoAnt,saldo_manual:!!manual,liquidacion,
    cal_ant:cal.ant,cal_act:cal.act,cal_preu:cal.preu,cal_cons:cal.cons,cal_con:cal.con,cal_cob:cal.cob,cal_pct:cal.pct,
    agua_ant:agua.ant,agua_act:agua.act,agua_preu:agua.preu,agua_cons:agua.cons,agua_con:agua.con,agua_cob:agua.cob,agua_pct:agua.pct,
    elec_directo:elecDir,elec_con:elecDir,elec_cob:elecCob,elec_pct:elecPct,
    abono,total};
  /* Lo de este mes que no es del inquilino: la derrama va a Gastos y el
     otro ingreso al mes, con su concepto, para que se sepa qué es. */
  const derImp=Math.max(0,n('r-der-imp')), derDesc=(document.getElementById('r-der-desc').value||'').trim();
  const otrImp=Math.max(0,n('r-otr-imp')), otrDesc=(document.getElementById('r-otr-desc').value||'').trim();
  if(derImp>0 && !derDesc) return alert('Escribe qué es la derrama o el recibo de la comunidad.');
  if(otrImp>0 && !otrDesc) return alert('Escribe qué es el otro ingreso.');
  rec.otros=otrImp; if(otrImp>0) rec.otros_desc=otrDesc;

  const idx=meses.findIndex(m=>m.mes===mes);
  if(idx>=0){
    if(!confirm('Ya existe un recibo para '+fmtMes(mes)+'. ¿Sobreescribir?'))return;
    meses[idx]=rec;
  } else {
    meses.push(rec);
  }
  LS.set('piso_meses',meses);
  const gi=gastos.findIndex(g=>g.recibo===mes && g.origen==='derrama');
  if(derImp>0){
    const g={id:gi>=0?gastos[gi].id:Date.now(), fecha:gi>=0?gastos[gi].fecha:mes+'-01', desc:derDesc, imp:derImp, tipo:'comunidad',
             notas:'Apuntado con el recibo de '+fmtMes(mes), recibo:mes, origen:'derrama'};
    if(gi>=0) gastos[gi]=g; else gastos.push(g);
  } else if(gi>=0) gastos.splice(gi,1);
  LS.set('piso_gastos',gastos);
  flash('flash-recibo');
}
function copiarTexto(texto, btnEl){
  // Intento 1: API moderna (funciona en https)
  if(navigator.clipboard && window.isSecureContext){
    navigator.clipboard.writeText(texto).then(()=>{
      if(btnEl){const orig=btnEl.textContent;btnEl.textContent='✓ ¡Copiado!';setTimeout(()=>btnEl.textContent=orig,2000);}
    }).catch(()=>copiarFallback(texto,btnEl));
    return;
  }
  copiarFallback(texto,btnEl);
}
function copiarFallback(texto, btnEl){
  // Método alternativo: textarea temporal + execCommand
  const ta=document.createElement('textarea');
  ta.value=texto;
  ta.style.cssText='position:fixed;top:0;left:0;opacity:0;pointer-events:none';
  document.body.appendChild(ta);
  ta.focus();ta.select();
  try{
    document.execCommand('copy');
    if(btnEl){const orig=btnEl.textContent;btnEl.textContent='✓ ¡Copiado!';setTimeout(()=>btnEl.textContent=orig,2000);}
  } catch(e){
    alert('No se pudo copiar automáticamente.\n\nSelecciona el texto del recibo y cópialo con Ctrl+C (o Cmd+C en Mac).');
  }
  document.body.removeChild(ta);
}
function copiar(){
  const texto=document.getElementById('preview').textContent;
  const btn=document.querySelector('#tab-recibo .btn-secondary');
  copiarTexto(texto,btn);
  flash('flash-copy');
}
function copiarRecibo(tid){
  const el=document.getElementById(tid);
  if(!el)return;
  const btn=el.nextElementSibling?.querySelector('button');
  copiarTexto(el.textContent,btn);
  el.style.background='var(--accent-bg)';
  setTimeout(()=>el.style.background='',1500);
}function borrarRecibo(mes){
  meses=meses.filter(function(m){return m.mes!==mes;});
  LS.set('piso_meses',meses);
  renderRecibos();
}
function delMes(mes){
  if(!confirm('¿Eliminar recibo de '+fmtMes(mes)+'?'))return;
  meses=meses.filter(m=>m.mes!==mes);
  LS.set('piso_meses',meses);
  renderDash();
}

// ── MIS RECIBOS ───────────────────────────────────────────────────────────────
function textoReciboCompleto(m){
  const SEP='═══════════════════════════════════';
  const sep='───────────────────────────────────';
  const W=33;
  const inq=cfg.inq||'(Inquilino)';
  const cuota=(m.cuota!=null)?m.cuota:(cfg.cuota||0);
  function R(label,val){return label+' '.repeat(Math.max(1,W-label.length))+val;}

  let lines=[];

  // CABECERA
  lines.push('🏠 *RECIBO DE ALQUILER*');
  lines.push('📅 *' + fmtMes(m.mes).toUpperCase() + '*');
  lines.push('👤 Inquilino: *' + inq + '*');
  lines.push('');

  // BLOQUE 1 — PAGO
  lines.push('*─────────────────────────────*');
  lines.push('💰 *IMPORTE A PAGAR*');
  lines.push('*─────────────────────────────*');
  lines.push('🏡 Alquiler mensual:       *' + fmt(m.alq) + ' €*');
  lines.push('📦 Fondo gastos consumo:   *' + fmt(cuota) + ' €*');
  if(m.abono>0) lines.push('↩️ Abono del fondo:        *- ' + fmt(m.abono) + ' €*');
  lines.push('*─────────────────────────────*');
  lines.push('✅ *TOTAL:   ' + fmt(m.alq + cuota - (m.abono||0)) + ' €*');
  lines.push('');

  // BLOQUE 2 — CUENTA CONSUMO
  /* Lo que se le envio al inquilino no puede cambiar despues: se usa el
     saldo guardado en el recibo, no el que saldria hoy. */
  const saldoFavAnt = (m.saldo_ant!=null) ? m.saldo_ant : calcularSaldoAcumulado(m.mes);
  const totalConsumo=(m.cal_cob||0)+(m.agua_cob||0)+(m.elec_cob||0);
  const totalFavor=saldoFavAnt+cuota;
  const saldoFinal=totalFavor-totalConsumo-(m.abono||0);
  const desdeRec = cfg.cuotaDesde || '0000-00';
  const mesesAntRec=[...meses].filter(r=>r.mes<m.mes && r.mes>=desdeRec);
  const numMesesRec=mesesAntRec.length;

  lines.push('*─────────────────────────────*');
  lines.push('📊 *ESTADO CUENTA CONSUMO*');
  lines.push('*─────────────────────────────*');
  lines.push('📥 Ingreso mensual:        *' + fmt(cuota) + ' €/mes*');
  if(numMesesRec>0){
    lines.push('📋 Total ingresado (' + numMesesRec + ' mes' + (numMesesRec!==1?'es':'') + '): *' + fmt(numMesesRec*cuota) + ' €*');
  }
  lines.push('');
  if(Math.abs(saldoFavAnt)>=0.01){
    if(saldoFavAnt>0){
      lines.push('⬅️ Saldo anterior _[inquilino]_:');
      lines.push('     *+ ' + fmt(saldoFavAnt) + ' €*');
    } else {
      lines.push('⬅️ Saldo anterior _[propietario]_:');
      lines.push('     *+ ' + fmt(Math.abs(saldoFavAnt)) + ' €*');
    }
  } else {
    lines.push('⬅️ Saldo anterior:       *0,00 €*');
  }
  lines.push('➕ Ingreso ' + fmtMes(m.mes) + ':    *+ ' + fmt(cuota) + ' €*');
  lines.push('📊 Total disponible:      *' + fmt(totalFavor) + ' €*');

  /* Los consumos salen siempre, aunque ese mes sean 0 */
  lines.push('');
  lines.push('🔻 *Consumos del mes:*');
  lines.push('   🔥 Calefacción:    *- ' + fmt(m.cal_cob||0) + ' €*');
  lines.push('   💧 Agua caliente:  *- ' + fmt(m.agua_cob||0) + ' €*');
  lines.push('   ⚡ Electricidad:   *- ' + fmt(m.elec_cob||0) + ' €*');
  lines.push('   Total consumos:    *- ' + fmt(totalConsumo) + ' €*');
  if(m.abono>0){ lines.push(''); lines.push('↩️ Abonado al inquilino:  *- ' + fmt(m.abono) + ' €*'); }

  lines.push('');
  lines.push('*─────────────────────────────*');
  if(saldoFinal>0.004){
    lines.push('✅ *SALDO A FAVOR DEL INQUILINO*');
    lines.push('   *+ ' + fmt(saldoFinal) + ' €*');
  } else if(saldoFinal<-0.004){
    lines.push('⚠️ *SALDO A FAVOR DEL PROPIETARIO*');
    lines.push('   *+ ' + fmt(Math.abs(saldoFinal)) + ' €*');
  } else {
    lines.push('✅ *SALDO AL DÍA* · 0,00 €');
  }
  lines.push('*─────────────────────────────*');
  lines.push('');
  lines.push('_' + (cfg.cierre||'Muchas gracias 🙏') + '_');
  return lines.join('\n');
}

function editarRecibo(mes){
  const m=meses.find(r=>r.mes===mes);
  if(!m) return;

  // Ir a la pestaña de nuevo recibo
  show('recibo');

  // Rellenar campos principales
  document.getElementById('r-mes').value=m.mes;
  document.getElementById('r-alq').value=m.alq||'';

  // Calefacción
  document.getElementById('cal-ant').value=m.cal_ant||'';
  document.getElementById('cal-act').value=m.cal_act||'';
  document.getElementById('cal-preu').value=m.cal_preu||'';

  // Agua
  document.getElementById('agua-ant').value=m.agua_ant||'';
  document.getElementById('agua-act').value=m.agua_act||'';
  document.getElementById('agua-preu').value=m.agua_preu||'';

  // Electricidad
  document.getElementById('elec-directo').value=m.elec_directo||'';
  document.getElementById('r-abono').value=m.abono||'';
  { const g=gastos.find(x=>x.recibo===mes && x.origen==='derrama');
    document.getElementById('r-der-desc').value=g?g.desc:''; document.getElementById('r-der-imp').value=g?g.imp:'';
    document.getElementById('r-otr-desc').value=m.otros_desc||''; document.getElementById('r-otr-imp').value=m.otros||''; }

  // Saldo anterior guardado del recibo — marcar como manual
  const saldoAnt=m.saldo_ant!=null?m.saldo_ant:calcularSaldoAcumulado(mes);
  const saldoEl=document.getElementById('saldo-ant');
  saldoEl.dataset.valor=saldoAnt;
  saldoEl.dataset.manual='1';   /* el del recibo guardado, no se recalcula */
  document.getElementById('saldo-manual').value=saldoAnt;
  document.getElementById('saldo-editable').style.display='block';
  document.getElementById('btn-edit-saldo').textContent='✕ Cerrar';
  actualizarDisplaySaldo(saldoAnt);

  // Márgenes
  ['cal','agua','elec'].forEach(k=>document.getElementById('p-'+k).value=pctGuardado(m,k));
  document.getElementById('cuota-mes-display').textContent='+ '+fmt(cfg.cuota||0)+' €';
  document.getElementById('saldo-origen').textContent='Saldo del recibo guardado (editable)';

  calcular();
  // Aviso visual
  setTimeout(()=>{
    const el=document.getElementById('flash-recibo');
    el.textContent='✏️ Editando recibo de '+fmtMes(mes)+' — modifica y pulsa "Guardar recibo"';
    el.style.display='block'; el.style.background='var(--warn-bg)'; el.style.color='var(--warn)';
    setTimeout(()=>{el.style.display='none'; el.style.background=''; el.style.color='';},5000);
  },300);
}


function verRecibo(mes){
  const m=meses.find(r=>r.mes===mes);
  document.getElementById('modal-texto').textContent=textoReciboCompleto(m);
  document.getElementById('modal-titulo').textContent='Recibo de '+fmtMes(mes);
  const wa=document.getElementById('modal-wa');
  if(wa) wa.onclick=function(){ whatsappRecibo(mes); };
  document.getElementById('modal-recibo').style.display='block';
  document.body.style.overflow='hidden';
}
function cerrarModal(){
  document.getElementById('modal-recibo').style.display='none';
  document.body.style.overflow='';
}

function renderRecibos(){
  const sorted=[...meses].sort((a,b)=>b.mes.localeCompare(a.mes));

  const years=[...new Set(sorted.map(m=>m.mes.slice(0,4)))].sort((a,b)=>b-a);
  const sel=document.getElementById('rec-filtro-año');
  const prev=sel.value||'todos';
  sel.innerHTML='<option value="todos">Todos los años</option>'+years.map(y=>`<option value="${y}">${y}</option>`).join('');
  sel.value=years.includes(prev)?prev:'todos';

  const filtro=sel.value;
  const lista=filtro==='todos'?sorted:sorted.filter(m=>m.mes.startsWith(filtro));

  if(lista.length===0){
    document.getElementById('recibos-lista').innerHTML='<div class="card"><div class="empty">No hay recibos guardados aún.</div></div>';
    return;
  }

  // Agrupar por año
  const porAño={};
  lista.forEach(m=>{const y=m.mes.slice(0,4);if(!porAño[y])porAño[y]=[];porAño[y].push(m);});

  let html='';
  Object.keys(porAño).sort((a,b)=>b-a).forEach(y=>{
    const ms=porAño[y];
    const totAño=ms.reduce((s,m)=>s+m.total,0);
    html+=`<div style="margin-bottom:2rem">
      <div style="display:flex;justify-content:space-between;align-items:baseline;margin-bottom:10px">
        <div style="font-family:var(--serif);font-size:17px">${y}</div>
        <div style="font-size:13px;color:var(--muted)">Total cobrado: <strong style="color:var(--accent)">${fmt(totAño)} €</strong></div>
      </div>
      <div class="card" style="padding:0;overflow:hidden">
        <table class="rec-tabla" style="width:100%;border-collapse:collapse;font-size:13px">
          <thead><tr style="background:var(--surface2)">
            <th style="padding:10px 16px;text-align:left;font-size:11px;color:var(--muted);font-weight:500;text-transform:uppercase;letter-spacing:.05em">Mes</th>
            <th style="padding:10px 16px;text-align:right;font-size:11px;color:var(--muted);font-weight:500;text-transform:uppercase;letter-spacing:.05em">Alquiler</th>
            <th style="padding:10px 16px;text-align:right;font-size:11px;color:var(--muted);font-weight:500;text-transform:uppercase;letter-spacing:.05em">Cuota</th>
            <th style="padding:10px 16px;text-align:right;font-size:11px;color:var(--muted);font-weight:500;text-transform:uppercase;letter-spacing:.05em">Total</th>
            <th style="padding:10px 16px;text-align:right;font-size:11px;color:var(--muted);font-weight:500;text-transform:uppercase;letter-spacing:.05em">Fondo consumos</th>
            <th style="padding:10px 16px"></th>
          </tr></thead>
          <tbody>`;
    ms.forEach(m=>{
      const cuota=cuotaDelMes(m);
      const totalConsumo=(m.cal_cob||0)+(m.agua_cob||0)+(m.elec_cob||0);
      /* El saldo que se emitio manda. El de hoy solo sirve para avisar
         de que algo cambio despues de enviar el recibo. */
      const saldoEmitido=(m.saldo_ant!=null)?m.saldo_ant:calcularSaldoAcumulado(m.mes);
      const saldoHoy=calcularSaldoAcumulado(m.mes);
      const descuadre=(m.saldo_ant!=null)&&Math.abs(saldoHoy-saldoEmitido)>0.004;
      const saldoFavAnt=saldoEmitido;
      const saldoFinal=saldoFavAnt+cuota-totalConsumo;
      const saldoHtml=saldoFinal>0.004
        ?`<span style="color:var(--accent);font-weight:500">✅ +${fmt(saldoFinal)} € → inquilino</span>`
        :saldoFinal<-0.004
        ?`<span style="color:var(--danger);font-weight:500">⚠️ +${fmt(Math.abs(saldoFinal))} € → propietario</span>`
        :`<span style="color:var(--muted)">Al día</span>`;
      const avisoDescuadre=descuadre
        ? `<div style="font-size:11px;color:var(--warn);margin-top:2px" title="El saldo de partida guardado era ${fmt(saldoEmitido)} € y hoy saldría ${fmt(saldoHoy)} €, porque se han tocado meses anteriores">⚠︎ recalculado hoy: ${fmt(saldoHoy + cuota - totalConsumo)} €</div>`
        : '';
      html+=`<tr class="rec-row">
        <td class="rec-mes" onclick="fichaMes('${m.mes}')" title="Ver todo de este mes"><span class="rec-mes-t">${fmtMes(m.mes)}</span><span class="rec-inq">${inqDelMes(m.mes)}</span></td>
        <td class="tr" data-l="Alquiler">${fmt(m.alq)} €</td>
        <td class="tr" data-l="Cuota">${fmt(cuota)} €</td>
        <td class="tr fw500" data-l="Total">${fmt(m.alq+cuota)} €</td>
        <td class="tr rec-saldo" data-l="Fondo">${saldoHtml}${avisoDescuadre}</td>
        <td class="rec-acc">
          <div class="rec-btns">
            <button class="btn btn-primary btn-wa" onclick="whatsappRecibo('${m.mes}')" title="Enviar la factura por WhatsApp">📱 WhatsApp</button>
            <button class="btn btn-secondary btn-ic" onclick="verRecibo('${m.mes}')" title="Ver el recibo">👁<span> Ver</span></button>
            <button class="btn btn-secondary btn-ic" onclick="facturaPropietario('${m.mes}')" title="Factura detallada solo para mí">🔒<span> Mi copia</span></button>
            <button class="btn btn-secondary btn-ic" style="color:var(--info)" onclick="editarRecibo('${m.mes}')" title="Editar">✏️<span> Editar</span></button>
            <button class="btn btn-ghost" style="font-size:13px;padding:5px 8px;border:1px solid var(--border);color:var(--danger)" onclick="this.dataset.c=this.dataset.c||0;this.dataset.c++;if(this.dataset.c==1){this.textContent='¿Seguro?';setTimeout(()=>{this.textContent='🗑';this.dataset.c=0;},3000);}else{borrarRecibo('${m.mes}');}">🗑</button>
          </div>
        </td>
      </tr>`;
    });
    html+=`</tbody></table></div></div>`;
  });
  document.getElementById('recibos-lista').innerHTML=html;
}

// ── INQUILINOS ────────────────────────────────────────────────────────────────
function guardarInquilino(){
  const nombre=document.getElementById('inq-nombre').value.trim();
  const entrada=document.getElementById('inq-entrada').value;
  if(!nombre||!entrada)return alert('Nombre y fecha de entrada son obligatorios.');
  const inq={
    id:Date.now(),
    nombre,
    tel:document.getElementById('inq-tel').value.trim(),
    censo:document.getElementById('inq-censo').value.trim(),
    entrada,
    salida:document.getElementById('inq-salida').value,
    alq:parseFloat(document.getElementById('inq-alq').value)||0,
    dep:parseFloat(document.getElementById('inq-dep').value)||0,
    depDev:parseFloat(document.getElementById('inq-dep-dev').value)||0,
    notas:document.getElementById('inq-notas').value.trim(),
  };
  inquilinos.push(inq);
  LS.set('piso_inq',inquilinos);
  ['inq-nombre','inq-tel','inq-censo','inq-entrada','inq-salida','inq-alq','inq-dep','inq-dep-dev','inq-notas'].forEach(id=>document.getElementById(id).value='');
  flash('flash-inq');
  renderInquilinos();
}

function delInquilino(id){
  if(!confirm('¿Eliminar este inquilino?'))return;
  inquilinos=inquilinos.filter(i=>i.id!==id);
  LS.set('piso_inq',inquilinos);
  renderInquilinos();
}

function renderInquilinos(){
  // Construir opciones de año: años presentes + pasados + 2 futuros
  const ahora=new Date().getFullYear();
  const añosInq=inquilinos.flatMap(i=>{
    const yE=i.entrada?+i.entrada.slice(0,4):ahora;
    const yS=i.salida?+i.salida.slice(0,4):ahora;
    return [yE,yS];
  });
  const minYear=Math.min(...añosInq, 2023);
  const maxYear=Math.max(...añosInq, ahora)+2;
  const sel=document.getElementById('inq-filtro-año');
  const prevVal=sel.value||String(ahora);
  sel.innerHTML='<option value="todos">Todos los años</option>'+
    Array.from({length:maxYear-minYear+1},(_,i)=>{
      const y=minYear+i;
      const tag=y===ahora?' (actual)':y>ahora?' (futuro)':y===ahora-1?' (anterior)':'';
      return `<option value="${y}">${y}${tag}</option>`;
    }).join('');
  sel.value=prevVal in Object.fromEntries([['todos','todos'],...Array.from({length:maxYear-minYear+1},(_,i)=>[String(minYear+i),1])])?prevVal:String(ahora);

  const filtro=sel.value;

  const filtrados=inquilinos.filter(i=>{
    if(filtro==='todos')return true;
    const yF=+filtro;
    const yE=i.entrada?+i.entrada.slice(0,4):null;
    const yS=i.salida?+i.salida.slice(0,4):null;
    if(yE&&yS) return yF>=yE&&yF<=yS;
    if(yE&&!yS) return yF>=yE;
    return true;
  }).sort((a,b)=>b.entrada.localeCompare(a.entrada));

  const lista=document.getElementById('inq-lista');
  if(filtrados.length===0){lista.innerHTML='<div class="card"><div class="empty">No hay inquilinos en este período.</div></div>';document.getElementById('inq-resumen-box').innerHTML='';return;}

  lista.innerHTML=filtrados.map(i=>{
    const activo=!i.salida||new Date(i.salida)>=new Date();
    const depPend=i.dep-i.depDev;
    return `<div class="card" style="margin-bottom:1rem">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:12px">
        <div>
          <div style="font-weight:500;font-size:15px">${i.nombre}</div>
          ${i.tel?`<div style="font-size:13px;color:var(--muted)">${i.tel}</div>`:''}
        </div>
        <div style="display:flex;gap:8px;align-items:center">
          <span class="badge" style="${activo?'background:var(--accent-bg);color:var(--accent)':'background:var(--surface2);color:var(--muted)'}">${activo?'Activo':'Finalizado'}</span>
          <button class="btn-ghost" onclick="delInquilino(${i.id})">×</button>
        </div>
      </div>
      <table style="font-size:13px;width:100%">
        ${i.censo?`<tr><td style="color:var(--muted);padding:4px 0">Nº Censo / Doc.</td><td style="text-align:right;padding:4px 0;font-family:var(--mono)">${i.censo}</td></tr>`:''}
        <tr><td style="color:var(--muted);padding:4px 0">Entrada</td><td style="text-align:right;padding:4px 0">${fmtFecha(i.entrada)}</td></tr>
        <tr><td style="color:var(--muted);padding:4px 0">Salida</td><td style="text-align:right;padding:4px 0">${i.salida?fmtFecha(i.salida):'<span style="color:var(--accent)">En curso</span>'}</td></tr>
        <tr><td style="color:var(--muted);padding:4px 0">Alquiler mensual</td><td style="text-align:right;padding:4px 0;font-weight:500">${fmt(i.alq)} €</td></tr>
        <tr><td style="color:var(--muted);padding:4px 0">Depósito recibido</td><td style="text-align:right;padding:4px 0 text-success">${fmt(i.dep)} €</td></tr>
        <tr><td style="color:var(--muted);padding:4px 0">Depósito devuelto</td><td style="text-align:right;padding:4px 0">${fmt(i.depDev)} €</td></tr>
        <tr style="border-top:1px solid var(--border)"><td style="padding-top:8px;font-weight:500">Depósito pendiente</td><td style="text-align:right;padding-top:8px;font-weight:500;color:${depPend>0?'var(--accent)':'var(--muted)'}">${fmt(depPend)} €</td></tr>
      </table>
      ${i.notas?`<div style="margin-top:10px;font-size:12px;color:var(--muted);background:var(--surface2);padding:8px 10px;border-radius:6px">${i.notas}</div>`:''}
    </div>`;
  }).join('');

  // Resumen
  const totalDep=filtrados.reduce((s,i)=>s+i.dep,0);
  const totalDev=filtrados.reduce((s,i)=>s+i.depDev,0);
  const depPend=totalDep-totalDev;
  document.getElementById('inq-resumen-box').innerHTML=`
    <div class="card-title" style="font-size:14px;margin-bottom:10px">Resumen ${filtro==='todos'?'total':filtro}</div>
    <table style="font-size:13px;width:100%">
      <tr><td style="color:var(--muted);padding:4px 0">Inquilinos en este período</td><td style="text-align:right;font-weight:500">${filtrados.length}</td></tr>
      <tr><td style="color:var(--muted);padding:4px 0">Total depósitos recibidos</td><td style="text-align:right;color:var(--accent);font-weight:500">${fmt(totalDep)} €</td></tr>
      <tr><td style="color:var(--muted);padding:4px 0">Total depósitos devueltos</td><td style="text-align:right">${fmt(totalDev)} €</td></tr>
      <tr style="border-top:1px solid var(--border)"><td style="padding-top:8px;font-weight:500">Depósitos pendientes</td><td style="text-align:right;padding-top:8px;font-weight:500;color:${depPend>0?'var(--accent)':'var(--muted)'}">${fmt(depPend)} €</td></tr>
    </table>`;
}

function fmtFecha(s){if(!s)return'—';const[y,m,d]=s.split('-');return d+'/'+m+'/'+y}

// ── GASTOS ────────────────────────────────────────────────────────────────────
const TIPOS_GASTO = {
  comunidad:   {nombre:'Comunidad',                  corto:'Comunidad',   icono:'🏢'},
  suministros: {nombre:'Suministros del propietario',corto:'Suministros', icono:'💡'},
  seguro:      {nombre:'Seguro',                     corto:'Seguro',      icono:'🛡️'},
  impuestos:   {nombre:'Impuestos y tasas',          corto:'Impuestos',   icono:'🏛️'},
  reparacion:  {nombre:'Reparación y mantenimiento', corto:'Reparación',  icono:'🔧'},
  gestion:     {nombre:'Gestión y administración',   corto:'Gestión',     icono:'📋'},
  otros:       {nombre:'Otros gastos',               corto:'Otros',       icono:'📦'}
};
function tipoDe(g){ return TIPOS_GASTO[g.tipo] ? g.tipo : 'otros'; }
/* En las tablas el nombre largo se come el ancho: ahi va el corto, con
   el completo en el tooltip. */
function etiquetaTipo(g){
  const t = TIPOS_GASTO[tipoDe(g)];
  return '<span title="'+t.nombre+'">'+t.icono+' '+t.corto+'</span>';
}

function guardarGasto(){
  const fecha=document.getElementById('g-fecha').value;
  const desc=document.getElementById('g-desc').value.trim();
  const imp=parseFloat(document.getElementById('g-imp').value);
  if(!fecha||!desc||isNaN(imp)||imp<=0)return alert('Rellena todos los campos correctamente.');
  const tipo=(document.getElementById('g-tipo')||{}).value||'otros';
  gastos.push({id:Date.now(),fecha,desc,imp,tipo});
  LS.set('piso_gastos',gastos);
  document.getElementById('g-desc').value='';document.getElementById('g-imp').value='';
  flash('flash-gasto');renderGastos();
}
function renderGastos(){
  const todos=[...gastos].sort((a,b)=>b.fecha.localeCompare(a.fecha));

  // Filtro por tipo, con lo que haya de verdad registrado
  const sel=document.getElementById('g-filtro');
  if(sel){
    const previo=sel.value||'todos';
    const presentes=[...new Set(todos.map(tipoDe))];
    sel.innerHTML='<option value="todos">Todos los tipos</option>'+
      Object.keys(TIPOS_GASTO).filter(k=>presentes.includes(k))
        .map(k=>`<option value="${k}">${TIPOS_GASTO[k].icono} ${TIPOS_GASTO[k].nombre}</option>`).join('');
    sel.value=[...presentes,'todos'].includes(previo)?previo:'todos';
    if(!sel.dataset.listo){ sel.dataset.listo='1'; sel.addEventListener('change',renderGastos); }
  }
  const filtro=sel?sel.value:'todos';
  const sorted=filtro==='todos'?todos:todos.filter(g=>tipoDe(g)===filtro);
  const total=sorted.reduce((s,g)=>s+g.imp,0);

  // Resumen por tipo: de una ojeada, en qué se va el dinero
  const caja=document.getElementById('resumen-gastos');
  if(caja){
    const porTipo={};
    todos.forEach(g=>{ const t=tipoDe(g); (porTipo[t]=porTipo[t]||{n:0,imp:0}); porTipo[t].n++; porTipo[t].imp+=g.imp; });
    const totalTodos=todos.reduce((s,g)=>s+g.imp,0);
    const claves=Object.keys(porTipo).sort((a,b)=>porTipo[b].imp-porTipo[a].imp);
    caja.innerHTML=claves.length===0?'<div class="empty">Sin gastos todavía.</div>':
      claves.map(k=>{
        const pct=totalTodos>0?(porTipo[k].imp/totalTodos*100):0;
        return `<div style="margin-bottom:10px;cursor:pointer" onclick="filtrarGastos('${k}')" title="Ver solo estos">
          <div style="display:flex;justify-content:space-between;align-items:baseline;font-size:13px;margin-bottom:3px">
            <span>${TIPOS_GASTO[k].icono} ${TIPOS_GASTO[k].nombre}
              <span class="text-muted" style="font-size:11.5px">· ${porTipo[k].n}</span></span>
            <span class="fw500 text-danger">${fmt(porTipo[k].imp)} €</span>
          </div>
          <div style="background:var(--surface2);border-radius:4px;height:5px;overflow:hidden">
            <div style="background:var(--danger);height:100%;width:${pct.toFixed(1)}%;border-radius:4px"></div>
          </div>
        </div>`;
      }).join('')+
      `<div class="total-row" style="margin-top:12px"><span class="text-muted" style="font-size:12px">Total acumulado</span>
       <span class="text-danger fw500">${fmt(totalTodos)} €</span></div>`;
  }

  renderSaldoMensual();

  document.getElementById('lista-gastos').innerHTML=sorted.length===0?'<div class="empty">Sin gastos de este tipo.</div>':
    `<table><thead><tr><th>Fecha</th><th class="col-opt">Tipo</th><th>Qué es</th><th class="tr">Importe</th><th></th></tr></thead>
    <tbody>${sorted.map(g=>`<tr class="fila-ficha" onclick="if(!event.target.closest('button'))fichaGasto(${g.id})" title="Ver todo de este gasto">
      <td class="text-muted" style="white-space:nowrap">${fmtFecha(g.fecha)}</td>
      <td class="col-opt" style="white-space:nowrap">${etiquetaTipo(g)}</td>
      <td>${descGasto(g)}</td>
      <td class="tr text-danger" style="white-space:nowrap">${fmt(g.imp)} €</td>
      <td style="text-align:right"><button class="btn-ghost" onclick="delGasto(${g.id})">×</button></td>
    </tr>`).join('')}</tbody></table>
    <div class="total-row"><span class="text-muted" style="font-size:12px">${filtro==='todos'?'Total gastos':'Total de este tipo'}</span><span class="text-danger fw500">${fmt(total)} €</span></div>`;
}

/* El mes a mes: lo que se cobró con el recibo de ese mes, lo que se fue
   en gastos, y la diferencia. Es lo que de verdad queda en el bolsillo,
   que no se veía en ninguna parte: la lista de gastos iba toda seguida. */
function renderSaldoMensual(){
  const caja=document.getElementById('saldo-mensual');
  if(!caja) return;

  const filas={};
  function fila(mes){
    return filas[mes] || (filas[mes]={mes:mes, cobrado:0, gastado:0, recibo:false});
  }
  meses.forEach(m=>{
    const f=fila(m.mes);
    /* Lo cobrado es el recibo entero: alquiler más la cuota de consumo */
    f.cobrado = (m.alq||0)+cuotaDelMes(m)-(m.abono||0);
    f.recibo=true;
  });
  gastos.forEach(g=>{
    const mes=(g.fecha||'').slice(0,7);
    if(!mes) return;
    fila(mes).gastado += g.imp||0;
  });

  const orden=Object.keys(filas).sort((a,b)=>b.localeCompare(a));
  if(!orden.length){ caja.innerHTML='<div class="empty">Todavía no hay recibos ni gastos.</div>'; return; }

  const mesActual=new Date().toISOString().slice(0,7);
  const totCobrado=orden.reduce((s,k)=>s+filas[k].cobrado,0);
  const totGastado=orden.reduce((s,k)=>s+filas[k].gastado,0);

  caja.innerHTML=
    `<table><thead><tr><th>Mes</th><th class="tr">Cobrado</th><th class="tr">Gastos</th>
      <th class="tr">Saldo del mes</th></tr></thead><tbody>`+
    orden.slice(0,24).map(k=>{
      const f=filas[k];
      const saldo=f.cobrado-f.gastado;
      const esteMes=(k===mesActual);
      return `<tr${esteMes?' style="background:var(--surface2)"':''}>
        <td style="white-space:nowrap">${fmtMes(k)}${esteMes?' <span class="text-muted" style="font-size:11px">· este mes</span>':''}
          ${f.recibo?'':' <span class="text-muted" style="font-size:11px">· sin recibo</span>'}</td>
        <td class="tr" style="white-space:nowrap">${f.cobrado?fmt(f.cobrado)+' €':'—'}</td>
        <td class="tr text-danger" style="white-space:nowrap">${f.gastado?fmt(f.gastado)+' €':'—'}</td>
        <td class="tr fw500" style="white-space:nowrap;color:${saldo<0?'var(--danger)':'var(--accent)'}">
          ${saldo>=0?'':'− '}${fmt(Math.abs(saldo))} €</td></tr>`;
    }).join('')+
    `</tbody></table>
    <div class="total-row"><span class="text-muted" style="font-size:12px">
      ${orden.length>24?'Últimos 24 meses en la tabla · totales de todo':'Total'}</span>
      <span class="fw500" style="color:${(totCobrado-totGastado)<0?'var(--danger)':'var(--accent)'}">
      ${fmt(totCobrado-totGastado)} €</span></div>
    <p class="text-muted" style="font-size:11.5px;margin:8px 0 0">
      Cobrado es el recibo del mes, alquiler más la cuota de consumo. Los gastos son los de
      esta misma pantalla, por su fecha. El saldo es la diferencia: lo que queda tras pagar
      lo del piso.</p>`;
}

function filtrarGastos(tipo){
  const sel=document.getElementById('g-filtro');
  if(!sel) return;
  sel.value=(sel.value===tipo)?'todos':tipo;   // volver a pulsar quita el filtro
  renderGastos();
}
function delGasto(id){
  if(!confirm('¿Eliminar este gasto?'))return;
  gastos=gastos.filter(g=>g.id!==id);LS.set('piso_gastos',gastos);renderGastos();
}

function loadCfg(){
  document.getElementById('c-inq').value        = cfg.inq||'';
  document.getElementById('c-alq').value        = cfg.alq||'';
  document.getElementById('c-cuota').value      = cfg.cuota!=null ? cfg.cuota : 100;
  document.getElementById('c-cuota-desde').value= cfg.cuotaDesde||'';
  document.getElementById('c-cal-preu').value   = cfg.calPreu||'';
  document.getElementById('c-agua-preu').value  = cfg.aguaPreu||'';
  document.getElementById('c-elec-preu').value  = cfg.elecPreu||'';
  document.getElementById('c-cal').value        = cfg.cal||'';
  document.getElementById('c-agua').value       = cfg.agua||'';
  document.getElementById('c-elec').value       = cfg.elec||'';
  document.getElementById('c-cierre').value     = cfg.cierre||'Muchas gracias 🙏';
  document.getElementById('c-invCompra').value = cfg.invCompra||'';
  document.getElementById('c-invNotario').value = cfg.invNotario||'';
  document.getElementById('c-invImpuesto').value = cfg.invImpuesto||'';
  document.getElementById('c-invCatastro').value = cfg.invCatastro||'';
  document.getElementById('c-invInicial').value = cfg.invInicial||'';
  document.getElementById('c-invReforma').value = cfg.invReforma||'';
  document.getElementById('c-depRecibido').value = cfg.depRecibido||'';
}
function guardarCfg(){
  cfg=Object.assign({}, cfg, {
    inq:        document.getElementById('c-inq').value.trim(),
    alq:        parseFloat(document.getElementById('c-alq').value)||0,
    cuota:      parseFloat(document.getElementById('c-cuota').value)||0,
    cuotaDesde: document.getElementById('c-cuota-desde').value||'',
    calPreu:    parseFloat(document.getElementById('c-cal-preu').value)||0,
    aguaPreu:   parseFloat(document.getElementById('c-agua-preu').value)||0,
    elecPreu:   parseFloat(document.getElementById('c-elec-preu').value)||0,
    cal:        parseFloat(document.getElementById('c-cal').value)||0,
    agua:       parseFloat(document.getElementById('c-agua').value)||0,
    elec:       parseFloat(document.getElementById('c-elec').value)||0,
    cierre:     document.getElementById('c-cierre').value||'Muchas gracias 🙏',
    invCompra: parseFloat(document.getElementById('c-invCompra').value)||0,
    invNotario: parseFloat(document.getElementById('c-invNotario').value)||0,
    invImpuesto: parseFloat(document.getElementById('c-invImpuesto').value)||0,
    invCatastro: parseFloat(document.getElementById('c-invCatastro').value)||0,
    invInicial: parseFloat(document.getElementById('c-invInicial').value)||0,
    invReforma: parseFloat(document.getElementById('c-invReforma').value)||0,
    depRecibido: parseFloat(document.getElementById('c-depRecibido').value)||0,
  });
  LS.set('piso_cfg',cfg);flash('flash-cfg');
  renderDesgloseInversion();
}

// ── COPIA DE SEGURIDAD ────────────────────────────────────────────────────────
// ── GUARDAR ARCHIVOS (funciona en local y en la version web) ─────────────────
// En la version web las descargas las media el visor: pide confirmacion al abrir.
// En local (doble clic en el Mac) se usa el metodo de siempre.
async function guardarArchivo(filename, data, fallback){
  var dl = null;
  try { if (window.claude && window.claude.use) dl = await window.claude.use('downloads'); } catch(e){}
  if (!dl) { fallback(); return true; }
  try { await dl.save({filename: filename, data: data}); return true; }
  catch(err){
    var code = err && err.code;
    if (code === 'declined') return false;
    if (code === 'unavailable' || code === 'not_granted' || code === 'capability_disabled' || code === 'capability_removed'){
      fallback(); return true;
    }
    alert('No se pudo guardar el archivo: ' + ((err && err.message) || 'error desconocido'));
    return false;
  }
}

function exportarDatos(){
  const datos = {
    version: DATA_VERSION,
    fecha: new Date().toISOString().slice(0,10),
    cfg, meses, gastos, inquilinos
  };
  const json   = JSON.stringify(datos, null, 2);
  const hoy    = new Date().toISOString().slice(0,10);
  const nombre = 'piso-soldeu-backup-' + hoy + '.json';
  function local(){
    const blob = new Blob([json], {type:'application/json'});
    const url  = URL.createObjectURL(blob);
    const a    = document.createElement('a');
    a.href = url; a.download = nombre;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }
  guardarArchivo(nombre, json, local).then(function(ok){ if(ok) flash('flash-export'); });
}

function importarDatos(event){
  const file = event.target.files[0];
  if(!file) return;
  const reader = new FileReader();
  reader.onload = function(e){
    try {
      const datos = JSON.parse(e.target.result);
      // Validar que tiene la estructura correcta
      if(!datos.meses || !datos.gastos || !datos.cfg){
        throw new Error('Estructura inválida');
      }
      LS.set('piso_cfg',       datos.cfg);
      LS.set('piso_meses',     datos.meses);
      LS.set('piso_gastos',    datos.gastos);
      LS.set('piso_inq',       datos.inquilinos || []);
      LS.set('piso_data_version', datos.version || DATA_VERSION);
      flash('flash-import');
      // Recargar datos en memoria y refrescar vista
      cfg        = datos.cfg;
      meses      = datos.meses;
      gastos     = datos.gastos;
      inquilinos = datos.inquilinos || [];
      setTimeout(()=>{ renderDash(); }, 1500);
    } catch(err) {
      flash('flash-import-err');
    }
    // Limpiar el input para poder volver a importar el mismo archivo
    event.target.value = '';
  };
  reader.readAsText(file);
}

/* El gasto de consumo de cada mes desde que hay fondo (calefacción +
   agua caliente + luz), para que el inquilino vea lo gastado mes a mes. */
function historialConsumo(hastaMes){
  const desde=cfg.cuotaDesde||'0000-00';
  return [...meses].filter(r=>r.mes<hastaMes && r.mes>=desde).sort((a,b)=>a.mes<b.mes?-1:1)
    .map(r=>({mes:r.mes, gasto:(r.cal_cob||0)+(r.agua_cob||0)+(r.elec_cob||0)}));
}
function lineasHistorial(lines, hastaMes, gastoEste){
  const h=historialConsumo(hastaMes);
  lines.push('');
  lines.push('📉 *Gasto mensual de consumo:*');
  h.forEach(r=>lines.push('   ' + fmtMes(r.mes) + ':  *' + fmt(r.gasto) + ' €*'));
  lines.push('   ' + fmtMes(hastaMes) + ':  *' + fmt(gastoEste) + ' €*');
  const tot=h.reduce((a,r)=>a+r.gasto,0)+gastoEste;
  lines.push('   Total gastado (' + (h.length+1) + ' meses):  *' + fmt(tot) + ' €*');
}

// ── FACTURA VISUAL PROFESIONAL ────────────────────────────────────────────────
/* Recibo simple: solo conceptos y total, sin la cuenta de consumos (ni
   gastos del mes ni saldo anterior). Se elige al mandarlo. */
/* Al inquilino: alquiler + consumo + total, y debajo la cuenta de
   consumos del mes con el saldo.
   La completa de siempre es para Lito: se le guarda al mandar. */
var reciboSimple=true;
function ponerReciboSimple(v){
  reciboSimple=!!v;
  document.querySelectorAll('.chk-simple').forEach(c=>{ c.checked=reciboSimple; });
  try{ dibujarFactura(getDatosFactura()); }catch(e){}
}
/* Una hoja blanca como las de una gestoría: cabecera con el nombre del
   piso y el número de recibo, quién paga y de qué periodo, la tabla de
   conceptos con el total, y debajo la cuenta de consumos. Un solo color,
   lineas finas y sin dibujitos. Se pinta en un lienzo alto y al final se
   recorta a lo que ocupe. */
function dibujarFactura(datos, lienzo){
  const cv=lienzo||document.getElementById('factura-canvas');
  if(!cv) return;
  const SC=2, W=620, H=1500+34*((datos.historial||[]).length+1);
  cv.width=W*SC; cv.height=H*SC;
  cv.style.width=W+'px';
  const c=cv.getContext('2d');
  c.scale(SC,SC);

  const AC='#1f4d3a', ACL='#eef4f0';           // verde oscuro y su fondo
  const DK='#1b1f1d', MD='#4d5551', LT='#8a918d', LN='#e3e6e4';
  const RD='#a33a2c';
  const L=56, R=W-56, CW=R-L;
  const FUENTE='-apple-system,BlinkMacSystemFont,"Helvetica Neue",Arial,sans-serif';
  function f(sz,wt){ c.font=(wt||400)+' '+sz+'px '+FUENTE; }
  function t(txt,x,yy,col,sz,wt,al,esp){
    f(sz,wt); c.fillStyle=col; c.textAlign=al||'left';
    if(esp && c.letterSpacing!==undefined) c.letterSpacing=esp+'px';
    c.fillText(txt,x,yy);
    if(c.letterSpacing!==undefined) c.letterSpacing='0px';
    c.textAlign='left';
  }
  function ln(yy,col,lw,x1,x2){ c.beginPath(); c.strokeStyle=col||LN; c.lineWidth=lw||1;
    c.moveTo(x1||L,yy+.5); c.lineTo(x2||R,yy+.5); c.stroke(); }
  function rect(x,yy,w,h,col){ c.fillStyle=col; c.fillRect(x,yy,w,h); }
  const eur=v=>fmtMil(v)+' €';

  // Hoja
  rect(0,0,W,H,'#ffffff');
  rect(0,0,W,6,AC);

  // ── Cabecera
  let y=58;
  t('PISO SOLDEU',L,y,AC,13,700,'left',2.4);
  t('Soldeu · Andorra',L,y+20,LT,11.5,400);
  t('RECIBO',R,y+4,DK,28,300,'right',3);
  const num=(datos.codigo||'').replace('-','/');
  t('Nº '+(num||'—'),R,y+26,MD,12,500,'right');
  y+=54; ln(y,LN);

  // ── Datos
  y+=30;
  const col2=L+CW*0.55;
  t('ARRENDATARIO',L,y,LT,9.5,700,'left',1.4);
  t('PERIODO',col2,y,LT,9.5,700,'left',1.4);
  t('FECHA DE EMISIÓN',R,y,LT,9.5,700,'right',1.4);
  y+=22;
  t(datos.inq,L,y,DK,16,600);
  t(datos.mes,col2,y,DK,14,500);
  t(new Date().toLocaleDateString('es-ES',{day:'2-digit',month:'2-digit',year:'numeric'}),R,y,DK,14,500,'right');

  // ── Conceptos
  y+=44;
  rect(L,y,CW,32,ACL);
  t('CONCEPTO',L+14,y+20,AC,9.5,700,'left',1.4);
  t('IMPORTE',R-14,y+20,AC,9.5,700,'right',1.4);
  y+=32;
  function concepto(txt,sub,val){
    y+=30; t(txt,L+14,y,DK,14,500);
    if(sub){ t(sub,L+14,y+17,LT,11.5,400); }
    t(eur(val),R-14,y,DK,14,500,'right');
    y+=sub?28:14; ln(y,LN);
  }
  concepto('Alquiler mensual','Vivienda · '+datos.mes,datos.alq);
  concepto('Gastos de consumo',null,datos.cuota);
  if(datos.abono>0){
    y+=30; t('Abono del fondo de consumos',L+14,y,DK,14,500);
    t('Devolución de saldo a favor',L+14,y+17,LT,11.5,400);
    t('− '+eur(datos.abono),R-14,y,AC,14,600,'right');
    y+=28; ln(y,LN);
  }

  // Total
  y+=18;
  const xt=L+CW*0.40;
  rect(xt,y,R-xt,54,AC);
  t('TOTAL A PAGAR',xt+16,y+33,'rgba(255,255,255,.75)',10,700,'left',1.4);
  t(eur(datos.alq+datos.cuota-(datos.abono||0)),R-14,y+35,'#ffffff',22,700,'right');
  y+=54;

  // ── Cuenta de consumos (el recibo simple no la lleva)
  /* La cuenta de consumos con el saldo sale en todas: la del inquilino
     y mi copia (Lito la quiere también en la que llega al cliente). */
  {
  y+=52;
  t('CUENTA DE CONSUMOS',L,y,AC,10.5,700,'left',1.6);
  y+=10; ln(y,AC,1.2);
  function linea(txt,val,col,neg,fuerte){
    y+=28;
    t(txt,L,y,fuerte?DK:MD,13,fuerte?600:400);
    t((neg?'− ':'')+eur(Math.abs(val)),R,y,col||DK,13,fuerte?700:500,'right');
    y+=10;
  }
  const ant=datos.saldoFavAnt;
  linea('Saldo anterior'+(ant<-0.004?' (a favor del propietario)':''), ant, ant<-0.004?RD:DK, ant<-0.004);
  linea('Aportación del mes', datos.cuota, DK);
  linea('Calefacción', datos.cal||0, (datos.cal>0)?RD:MD, datos.cal>0);
  linea('Agua caliente', datos.agua||0, (datos.agua>0)?RD:MD, datos.agua>0);
  linea('Electricidad', datos.elec||0, (datos.elec>0)?RD:MD, datos.elec>0);
  if(datos.abono>0) linea('Abonado al arrendatario', datos.abono, RD, true);
  y+=6; ln(y,LN);
  const sf=datos.saldoFinal, pos=sf>0.004, neg=sf<-0.004;
  y+=12;
  rect(L,y,CW,44,pos?ACL:(neg?'#f8ecea':'#f3f4f3'));
  t(pos?'Saldo a favor del arrendatario':neg?'Saldo a favor del propietario':'Cuenta al día',L+14,y+28,pos?AC:(neg?RD:MD),13.5,700);
  t(eur(Math.abs(sf)),R-14,y+28,pos?AC:(neg?RD:MD),15,700,'right');
  y+=44;
  if(datos.paraMi===true){
  /* Gasto mensual de consumo, mes a mes (solo en mi copia) */
  y+=44;
  t('GASTO MENSUAL DE CONSUMO',L,y,AC,10.5,700,'left',1.6);
  y+=10; ln(y,AC,1.2);
  const hist=historialConsumo(datos.codigo).concat([{mes:datos.codigo, gasto:datos.totalConsumo||0}]);
  let totH=0;
  hist.forEach(r=>{ totH+=r.gasto; y+=26; t(fmtMes(r.mes),L,y,MD,12.5,400); t(eur(r.gasto),R,y,DK,12.5,500,'right'); y+=8; });
  y+=6; ln(y,LN);
  y+=26; t('Total gastado ('+hist.length+' mes'+(hist.length!==1?'es':'')+')',L,y,DK,13,600); t(eur(totH),R,y,DK,13,700,'right');
  y+=8;
  }
  if(datos.numMeses>0){
    y+=22;
    t('El fondo de consumos se regulariza con el gasto real. Meses acumulados: '+datos.numMeses+'.',L,y,LT,11,400);
  }
  }

  // ── Pie
  y+=48; ln(y,LN);
  y+=26;
  t(datos.cierre,L,y,MD,12.5,400);
  t('Piso Soldeu · Recibo '+(num||''),R,y,LT,10.5,400,'right');
  y+=26;
  rect(0,y,W,6,AC);
  y+=6;

  // Recortar al alto real. Tocar cv.height borra el lienzo: se copia antes.
  const realH=y;
  const altoFinal=Math.round(realH*SC);
  if(altoFinal>0 && altoFinal!==cv.height){
    const copia=document.createElement('canvas');
    copia.width=cv.width; copia.height=altoFinal;
    copia.getContext('2d').drawImage(cv,0,0);
    cv.height=altoFinal;
    cv.getContext('2d').drawImage(copia,0,0);
  }
  cv.style.height=realH+'px';
}

/* Guardar MI factura completa (con cuenta de consumos y saldo). */
function guardarMiFacturaCompleta(){
  const mes=document.getElementById('r-mes').value||'factura';
  descargarBlob(blobDeFactura(Object.assign({},getDatosFactura(),{simple:false,paraMi:true})), 'MI-COPIA-completa-'+mes+'.png');
}

function descargarFactura(){
  const canvas=document.getElementById('factura-canvas');
  if(!canvas) return;
  const mes=document.getElementById('r-mes').value||'factura';
  const nombre='recibo-'+mes+'.png';
  function local(){
    const a=document.createElement('a');
    a.download=nombre;
    a.href=canvas.toDataURL('image/png');
    a.click();
  }
  canvas.toBlob(function(blob){
    if(!blob){ local(); return; }
    guardarArchivo(nombre, blob, local);
  },'image/png');
}

async function compartirFactura(){
  const canvas=document.getElementById('factura-canvas');
  if(!canvas) return;
  canvas.toBlob(async blob=>{
    const file=new File([blob],'recibo.png',{type:'image/png'});
    try{
      await navigator.share({files:[file],title:'Recibo de alquiler'});
    } catch(e){ descargarFactura(); }
  },'image/png');
}

/* Botón grande de la sección "Factura para WhatsApp": manda la factura
   que se está viendo, eligiendo a quién. */
function enviarFacturaWhatsApp(){
  const canvas=document.getElementById('factura-canvas');
  if(!canvas) return;
  const mes=document.getElementById('r-mes').value||'';
  const d=getDatosFactura();
  const simple=blobDeFactura(Object.assign({},d,{simple:true}));
  const completa=blobDeFactura(Object.assign({},d,{simple:false,paraMi:true}));
  elegirDestino({mes}, simple, 'recibo-'+(mes||'factura')+'.png', esAparatoDeDedo(), completa);
}

function activarCompartir(){
  if(navigator.canShare && navigator.share){
    const btn=document.getElementById('btn-compartir');
    if(btn) btn.style.display='';
  }
}

/* Los mismos datos que getDatosFactura(), pero de un recibo del
   historial en vez del formulario. */
function datosFacturaDeRecibo(m){
  const cuota=(m.cuota!=null)?m.cuota:(cfg.cuota||0);
  const saldoAnt=(m.saldo_ant!=null)?m.saldo_ant:calcularSaldoAcumulado(m.mes);
  const cal=m.cal_cob||0, agua=m.agua_cob||0, elec=m.elec_cob||0;
  const totalConsumo=cal+agua+elec;
  const desde=cfg.cuotaDesde||'0000-00';
  const numMeses=[...meses].filter(r=>r.mes<m.mes&&r.mes>=desde).length;
  const totalFavor=saldoAnt+cuota;
  return {
    mes:fmtMes(m.mes), codigo:m.mes, inq:cfg.inq||'(Inquilino)',
    alq:m.alq||0, cuota, saldoFavAnt:saldoAnt, numMeses, abono:m.abono||0,
    cal, agua, elec, totalConsumo, totalFavor, historial:historialConsumo(m.mes),
    saldoFinal:totalFavor-totalConsumo-(m.abono||0),
    cierre:cfg.cierre||'Muchas gracias 🙏', simple:reciboSimple
  };
}

/* Dibuja la factura en un lienzo aparte y la devuelve como imagen.
   Se hace TODO de forma sincrona (toDataURL, no toBlob) para no perder
   el gesto del usuario: si entre su clic y el window.open hay un await,
   el navegador bloquea la ventana y no se abre nada. */
function imagenDeRecibo(m){
  const cv=document.createElement('canvas');
  dibujarFactura(datosFacturaDeRecibo(m), cv);
  const datos=cv.toDataURL('image/png');
  const base64=datos.split(',')[1];
  const bin=atob(base64);
  const bytes=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++) bytes[i]=bin.charCodeAt(i);
  return new Blob([bytes], {type:'image/png'});
}

/* Pinta una factura en un lienzo aparte y la da como imagen. */
function blobDeFactura(datos){
  const cv=document.createElement('canvas');
  dibujarFactura(datos, cv);
  const b=cv.toDataURL('image/png').split(',')[1], bin=atob(b), bytes=new Uint8Array(bin.length);
  for(let i=0;i<bin.length;i++) bytes[i]=bin.charCodeAt(i);
  return new Blob([bytes],{type:'image/png'});
}
function descargarBlob(blob, nombre){
  const url=URL.createObjectURL(blob), a=document.createElement('a');
  a.href=url; a.download=nombre; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url), 4000);
}

/* El telefono del inquilino que este viviendo ahora, si lo hay. */
function telefonoInquilino(){
  const vivos=(inquilinos||[]).filter(i=>!i.salida||new Date(i.salida)>=new Date());
  const con=(vivos.length?vivos:(inquilinos||[])).filter(i=>i.tel&&i.tel.trim());
  if(!con.length) return '';
  return soloNumero(con[0].tel);
}

/* Deja el numero como lo quiere WhatsApp: solo cifras y empezando por el
   pais. El 00 de toda la vida y el + son lo mismo, pero WhatsApp solo
   entiende la version pelada; con 00376341459 no hay ningun numero. Y al
   prefijo solo se recurre con seis cifras, que es lo que mide uno de
   Andorra: antes se lo ponia a cualquiera de hasta nueve, y a un numero
   espanol le encajaba un 376 delante. */
function soloNumero(bruto){
  let t=String(bruto||'').replace(/[^\d+]/g,'');
  if(!t) return '';
  if(t.charAt(0)==='+') return t.slice(1).replace(/\D/g,'');
  t=t.replace(/\D/g,'');
  if(t.indexOf('00')===0 && t.length>4) return t.slice(2);
  return t.length===6 ? '376'+t : t;
}

function textoWhatsApp(m){
  const d=datosFacturaDeRecibo(m);
  const nom=nombreInq();
  const sf=d.saldoFinal;
  const l=['Hola '+nom+',', '',
           'Te envío el recibo del alquiler de *'+d.mes.toLowerCase()+'*.', '',
           '*Total a pagar: '+fmtMil(d.alq+d.cuota-(d.abono||0))+' €*',
           'Alquiler '+fmtMil(d.alq)+' € + gastos de consumo '+fmtMil(d.cuota)+' €'+(d.abono>0?' − abono del fondo '+fmtMil(d.abono)+' €':''), '',
           reciboSimple ? null
         : sf>0.004 ? 'Cuenta de consumos: saldo a tu favor de '+fmtMil(sf)+' €.'
         : sf<-0.004 ? 'Cuenta de consumos: saldo pendiente de '+fmtMil(Math.abs(sf))+' €.'
         : 'Cuenta de consumos al día.',
           reciboSimple ? null : '', 'Tienes el detalle en el recibo adjunto.',
           (cfg.cierre||'Muchas gracias').replace(/\s*🙏\s*/g,'').trim()+'.'];
  return l.filter(x=>x!==null).join('\n').replace(/\.\.$/,'.');
}

/* Manda la factura por WhatsApp, eligiendo a quién: a mí o al inquilino
   (Paula). Sale una ventana con los dos, cada uno con su número, que se
   puede cambiar ahí mismo y se queda guardado. En el ordenador la imagen
   se descarga para arrastrarla al chat (ni wa.me ni WhatsApp Web admiten
   adjuntos); en el móvil hay además un botón para compartirla con la
   imagen dentro. */
function whatsappRecibo(mes){
  const m=meses.find(r=>r.mes===mes);
  if(!m){ alert('No encuentro ese recibo.'); return; }
  const nombre='recibo-'+mes+'.png';
  let blob=null;
  try{ blob=imagenDeRecibo(m); }
  catch(err){ alert('No he podido generar la factura: '+err.message); return; }

  const movil=esAparatoDeDedo();

  /* Eliges tú a quién le llega: un inquilino, tú, u otro número.
     Al inquilino la simple; la completa se guarda para mí. */
  const dd=datosFacturaDeRecibo(m);
  let simple=blob, completa=null;
  try{ simple=blobDeFactura(Object.assign({},dd,{simple:true}));
       completa=blobDeFactura(Object.assign({},dd,{simple:false,paraMi:true})); }catch(e){}
  elegirDestino(m, simple, nombre, movil, completa);
  return;

  if(!movil){
    const url=URL.createObjectURL(blob);
    const a=document.createElement('a');
    a.href=url; a.download=nombre;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(()=>URL.revokeObjectURL(url), 4000);
  }
  ventanaWhatsApp(m, blob, nombre, movil);
}

/* Lista para elegir a quién mandar la factura. Un toque y se envía:
   en el ordenador se descarga la factura y se abre el chat de esa persona;
   en el móvil sale compartir con la factura dentro y el saludo con su nombre. */
function elegirDestino(m, blob, nombre, movil, completa){
  const previo=document.getElementById('wa-destino'); if(previo) previo.remove();
  const esc=s=>String(s||'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const lista=[];
  /* Salen los inquilinos que viven ahora (aunque no tengan teléfono:
     se pide al tocarlos) y los antiguos que sí lo tengan. */
  (inquilinos||[]).forEach(i=>{
    const vivo=!i.salida||new Date(i.salida)>=new Date();
    const tel=soloNumero(i.tel||'') || (vivo?soloNumero(cfg.inqTel||''):'');
    if(vivo||tel) lista.push({nombre:i.nombre, tel, vivo, ref:i});
  });
  if(!lista.some(p=>p.vivo) && (cfg.inq||'').trim())
    lista.push({nombre:cfg.inq.trim(), tel:soloNumero(cfg.inqTel||''), vivo:true});
  lista.sort((a,b)=>(b.vivo-a.vivo));
  const ultimo=cfg.waUltimo||'';
  lista.sort((a,b)=>(b.tel===ultimo)-(a.tel===ultimo));
  lista.push({nombre:'A mí', tel:miTelefono(), yo:true});

  const caja=document.createElement('div');
  caja.id='wa-destino';
  caja.style.cssText='position:fixed;inset:0;z-index:2000;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:16px';
  caja.innerHTML=
    '<div style="background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:18px;width:min(420px,100%);max-height:90vh;overflow:auto;font-size:14px">'+
    '<div style="font-weight:600;font-size:16px;margin-bottom:10px">Recibo de '+fmtMes(m.mes)+'</div>'+
    (completa?'<div style="color:var(--muted);font-size:12.5px;margin-bottom:6px">¿Qué factura?</div>'+
    '<div style="display:flex;gap:8px;margin-bottom:14px">'+
      '<button type="button" data-tipo="simple" style="flex:1;padding:12px 8px;border-radius:10px;border:2px solid var(--border);background:transparent;color:inherit;font-size:15px;cursor:pointer">Simple<br><span style="font-size:11.5px;font-weight:400">alquiler + consumo</span></button>'+
      '<button type="button" data-tipo="completa" style="flex:1;padding:12px 8px;border-radius:10px;border:2px solid var(--border);background:transparent;color:inherit;font-size:15px;cursor:pointer">Completa<br><span style="font-size:11.5px;font-weight:400">con consumos y saldo</span></button>'+
    '</div>':'')+
    '<div style="color:var(--muted);font-size:12.5px;margin-bottom:6px">¿A quién?</div>'+
    lista.map((p,k)=>
      '<button class="btn btn-primary btn-full" data-k="'+k+'" style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;padding:14px;text-align:left;background:#25D366;color:#0b3d24;font-size:15px">'+
        '<span><b>'+esc(p.nombre)+'</b>'+(p.vivo?' <span style="font-size:12px;opacity:.75">· actual</span>':'')+'</span>'+
        '<span style="color:#0b3d24;opacity:.75;font-size:12.5px">'+(p.tel?esc(bonitoTel(p.tel)):'sin teléfono')+'</span></button>').join('')+
    '<div id="wa-pedir" style="display:none;margin:4px 0 10px;padding:10px;border:2px solid #25D366;border-radius:10px">'+
      '<div id="wa-pedir-txt" style="font-weight:600;margin-bottom:6px"></div>'+
      '<input id="wa-pedir-tel" type="tel" inputmode="tel" placeholder="+376 300 000" style="width:100%;margin-bottom:8px;font-size:16px;padding:8px">'+
      '<div id="wa-pedir-err" style="color:#a33a2c;font-size:12.5px;margin-bottom:6px"></div>'+
      '<button class="btn btn-primary btn-full" id="wa-pedir-ok" style="background:#25D366;color:#0b3d24;padding:12px">Guardar y enviar</button></div>'+
    '<button class="btn btn-secondary btn-full" id="wa-otro-abrir" style="margin-top:4px;font-size:13px">➕ Otra persona (escribir teléfono)</button>'+
    '<div id="wa-otro-caja" style="display:none;margin-top:6px;padding-top:10px;border-top:1px solid var(--border)">'+
      '<input id="wa-otro-nom" placeholder="Nombre" style="width:100%;margin-bottom:6px">'+
      '<input id="wa-otro-tel" type="tel" inputmode="tel" placeholder="Teléfono, ej. +376 300 000" style="width:100%;margin-bottom:8px">'+
      '<div id="wa-otro-err" style="color:var(--danger,#a33a2c);font-size:12.5px;margin-bottom:6px"></div>'+
      '<button class="btn btn-secondary btn-full" id="wa-otro">Enviar a este número</button>'+
    '</div>'+
    '<button class="btn btn-secondary btn-full" id="wa-dest-cerrar" style="margin-top:10px">Cancelar</button></div>';
  document.body.appendChild(caja);

  let guardadaCompleta='';
  let tipo='simple';
  function ponerTipo(t){
    tipo=t;
    caja.querySelectorAll('[data-tipo]').forEach(b=>{
      const on=b.getAttribute('data-tipo')===t;
      b.style.borderColor=on?'#25D366':'var(--border)';
      b.style.background=on?'rgba(37,211,102,.15)':'transparent';
      b.style.fontWeight=on?'700':'500';
    });
  }
  caja.querySelectorAll('[data-tipo]').forEach(b=>b.onclick=()=>ponerTipo(b.getAttribute('data-tipo')));
  ponerTipo('simple');
  function enviar(nom, tel, yo){
    if(!tel){ const e=document.getElementById('wa-otro-err'); if(e) e.textContent='Escribe el teléfono.'; return; }
    cfg.waUltimo=tel; LS.set('piso_cfg', cfg);
    caja.remove();
    const nomCompleta='recibo-completo-'+(m.mes||'factura')+'.png';
    /* Se manda la que elijas: simple (sin saldo) o completa. */
    if(tipo==='completa' && completa){ blob=completa; nombre=nomCompleta; }
    if(movil){
      /* Móvil: la factura a pantalla completa. Botón Compartir (si el
         navegador deja) y, si no, mantener el dedo sobre la imagen. */
      facturaEnPantalla(blob, nombre, nom, tel);
      return;
    }
    /* Ordenador: PRIMERO se copia la factura (esperando a que termine;
       si se abre WhatsApp antes, el navegador pierde el foco y cancela la
       copia). Luego sale una ventana con los botones para abrir el chat. */
    const p=(navigator.clipboard && window.ClipboardItem)
      ? navigator.clipboard.write([new ClipboardItem({'image/png':blob})]).then(()=>true, ()=>false)
      : Promise.resolve(false);
    p.then(copiada=>{
      /* Siempre se descarga también: si pegar no funciona, se arrastra. */
      {
        const url=URL.createObjectURL(blob), a=document.createElement('a');
        a.href=url; a.download=nombre; document.body.appendChild(a); a.click(); a.remove();
        setTimeout(()=>URL.revokeObjectURL(url), 4000);
      }
      ventanaAbrirChat(nom, tel, copiada, nombre, guardadaCompleta);
    });
  }

  caja.querySelectorAll('[data-k]').forEach(b=>b.onclick=()=>{
    const p=lista[+b.getAttribute('data-k')];
    if(p.tel){ enviar(p.nombre, p.tel, p.yo); return; }
    /* Falta su teléfono: se pide aquí mismo y se guarda para siempre. */
    const box=document.getElementById('wa-pedir');
    box.style.display='block';
    document.getElementById('wa-pedir-txt').textContent='Teléfono de '+p.nombre+' (solo esta vez, se guarda)';
    const inp=document.getElementById('wa-pedir-tel'); inp.focus();
    document.getElementById('wa-pedir-ok').onclick=()=>{
      const t=soloNumero(inp.value);
      if(!t || t.length<6){ document.getElementById('wa-pedir-err').textContent='Escribe el teléfono.'; return; }
      p.tel=t;
      if(p.ref){ p.ref.tel=bonitoTel(t); try{ LS.set('piso_inq', inquilinos); }catch(e){} }
      if(p.vivo){ cfg.inqTel=t; try{ LS.set('piso_cfg', cfg); }catch(e){} }
      try{ if(typeof guardarEnRepo==='function') guardarEnRepo(); }catch(e){}
      enviar(p.nombre, t, false);
    };
  });
  document.getElementById('wa-otro').onclick=()=>
    enviar(document.getElementById('wa-otro-nom').value, soloNumero(document.getElementById('wa-otro-tel').value), false);
  document.getElementById('wa-otro-abrir').onclick=function(){ this.style.display='none'; document.getElementById('wa-otro-caja').style.display='block'; document.getElementById('wa-otro-nom').focus(); };
  document.getElementById('wa-dest-cerrar').onclick=()=>caja.remove();
  caja.addEventListener('click', e=>{ if(e.target===caja) caja.remove(); });
}

/* Móvil: la factura grande en pantalla para compartirla como foto. */
function facturaEnPantalla(blob, nombre, nom, tel){
  const previo=document.getElementById('wa-movil'); if(previo) previo.remove();
  const url=URL.createObjectURL(blob);
  let file=null, puede=false;
  try{ file=new File([blob], nombre, {type:'image/png'});
       puede=!!(navigator.share && navigator.canShare && navigator.canShare({files:[file]})); }catch(e){}
  const caja=document.createElement('div');
  caja.id='wa-movil';
  caja.style.cssText='position:fixed;inset:0;z-index:2100;background:#111;display:flex;flex-direction:column;padding:12px;gap:10px';
  caja.innerHTML=
    (puede?'<button id="wa-m-share" style="background:#25D366;color:#0b3d24;border:0;border-radius:12px;padding:16px;font-size:18px;font-weight:700">📤 Compartir por WhatsApp</button>':'')+
    '<div style="color:#fff;font-size:15px;line-height:1.45;text-align:center">'+
      (puede?'Pulsa el botón verde → <b>WhatsApp</b> → elige <b>'+String(nom||'el contacto').replace(/</g,'&lt;')+'</b> → Enviar.<br><span style="color:#aaa;font-size:13px">Si no sale: mantén el dedo sobre la factura → Compartir → WhatsApp.</span>'
             :'<b>Mantén el dedo sobre la factura</b> → <b>Compartir</b> → <b>WhatsApp</b> → elige <b>'+String(nom||'el contacto').replace(/</g,'&lt;')+'</b> → Enviar.')+
    '</div>'+
    '<div style="flex:1;overflow:auto"><img src="'+url+'" alt="Factura" style="width:100%;display:block;border-radius:8px;-webkit-touch-callout:default;user-select:auto"></div>'+
    '<button id="wa-m-cerrar" style="background:#333;color:#fff;border:0;border-radius:12px;padding:13px;font-size:16px">Cerrar</button>';
  document.body.appendChild(caja);
  const sh=document.getElementById('wa-m-share');
  if(sh) sh.onclick=()=>{ navigator.share({files:[file]}).catch(()=>{}); };
  document.getElementById('wa-m-cerrar').onclick=()=>{ caja.remove(); setTimeout(()=>URL.revokeObjectURL(url),1000); };
}

/* Segundo paso: la factura ya está copiada; abre el chat y pega. */
function ventanaAbrirChat(nom, tel, copiada, nombre, guardadaCompleta){
  const mac=/Mac|iPhone|iPad/.test(navigator.platform||navigator.userAgent);
  const pegar=mac?'⌘ Cmd + V':'Ctrl + V';
  const previo=document.getElementById('wa-paso2'); if(previo) previo.remove();
  const caja=document.createElement('div');
  caja.id='wa-paso2';
  caja.style.cssText='position:fixed;inset:0;z-index:2000;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;padding:16px';
  caja.innerHTML=
    '<div style="background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:18px;width:min(420px,100%);font-size:14.5px;line-height:1.5">'+
    '<div style="font-weight:600;font-size:16px;margin-bottom:10px">'+
      (copiada?'✅ Ya está copiada: lo ha hecho la app por ti':'⬇️ Factura descargada')+'</div>'+
    '<div style="margin-bottom:14px">'+
      (copiada
        ? 'Abre el chat de <b>'+String(nom||bonitoTel(tel)).replace(/</g,'&lt;')+'</b>, haz clic donde se escribe, pulsa <b>'+pegar+'</b> y <b>Enviar</b>.<br><span style="color:var(--muted);font-size:13px">Si al pegar no sale nada: está también en <b>Descargas</b> como <b>'+nombre+'</b>; arrástrala al chat.</span>'
        : 'Abre el chat, arrastra <b>'+nombre+'</b> (está en Descargas) y pulsa <b>Enviar</b>.')+'</div>'+
    (guardadaCompleta?'<div style="margin:-6px 0 14px;color:var(--muted);font-size:13px">📁 Tu factura completa está guardada en Descargas: <b>'+guardadaCompleta+'</b></div>':'')+
    '<a class="btn btn-primary btn-full" href="whatsapp://send?phone='+tel+'" style="display:block;text-align:center;background:#25D366;color:#0b3d24;padding:13px;font-size:15px;margin-bottom:8px;text-decoration:none">📱 Abrir en la app de WhatsApp</a>'+
    '<a class="btn btn-secondary btn-full" href="https://web.whatsapp.com/send?phone='+tel+'" target="_blank" rel="noopener" style="display:block;text-align:center;margin-bottom:8px;text-decoration:none">🌐 Abrir en WhatsApp Web</a>'+
    '<button class="btn btn-secondary btn-full" id="wa-paso2-cerrar">Cerrar</button></div>';
  document.body.appendChild(caja);
  document.getElementById('wa-paso2-cerrar').onclick=()=>caja.remove();
  caja.addEventListener('click', e=>{ if(e.target===caja) caja.remove(); });
}

function avisoPegar(copiada, nombre){
  const mac=/Mac|iPhone|iPad/.test(navigator.platform||navigator.userAgent);
  const t=document.createElement('div');
  t.style.cssText='position:fixed;left:50%;bottom:24px;transform:translateX(-50%);z-index:2100;'+
    'background:#0b3d24;color:#fff;padding:14px 18px;border-radius:12px;font-size:15px;'+
    'box-shadow:0 10px 30px rgba(0,0,0,.35);max-width:92vw;text-align:center;line-height:1.5';
  t.innerHTML=copiada
    ? '✅ Factura copiada. En el chat de WhatsApp pulsa <b>'+(mac?'⌘ Cmd + V':'Ctrl + V')+'</b> y luego <b>Enviar</b>.'
    : '⬇️ Factura descargada (<b>'+nombre+'</b>). Arrástrala al chat de WhatsApp y pulsa <b>Enviar</b>.';
  document.body.appendChild(t);
  setTimeout(()=>t.remove(), 12000);
  t.onclick=()=>t.remove();
}

/* Movil o tableta: pantalla de dedo. En el Mac el puntero es fino
   aunque el navegador presuma de saber compartir archivos. */
function esAparatoDeDedo(){
  try{
    return (navigator.maxTouchPoints||0) > 1 &&
           window.matchMedia('(pointer: coarse)').matches;
  }catch(e){ return false; }
}

function nombreInq(){ return ((cfg.inq||'').trim().split(/\s+/)[0]) || 'Inquilino'; }
function miTelefono(){ return soloNumero(cfg.miTel||'') || '376341459'; }
function telDelInq(){ return soloNumero(cfg.inqTel||'') || telefonoInquilino(); }
function guardarTel(clave, valor){
  cfg[clave]=valor; LS.set('piso_cfg', cfg);
}
function bonitoTel(n){
  n=soloNumero(n);
  if(n.indexOf('376')===0 && n.length===9) return '+376 '+n.slice(3,6)+' '+n.slice(6);
  if(n.indexOf('34')===0 && n.length===11) return '+34 '+n.slice(2,5)+' '+n.slice(5,8)+' '+n.slice(8);
  return n ? '+'+n : '';
}

/* La ventana de envio: a quién, con su número, y el texto a la vista. */
function ventanaWhatsApp(m, blob, nombre, movil){
  const previo=document.getElementById('wa-aviso');
  if(previo) previo.remove();
  const inq=nombreInq();
  const textoPara=(quien)=>{
    const t=textoWhatsApp(m);
    /* Al mio me llegan los de todos al mismo chat: arriba, de quién es. */
    return quien==='yo' ? 'Para '+(cfg.inq||inq)+':\n\n'+t : t;
  };
  let quien='inq';

  const caja=document.createElement('div');
  caja.id='wa-aviso';
  caja.style.cssText='position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);z-index:2000;'+
    'background:var(--surface);border:1px solid var(--border);border-radius:14px;padding:18px 20px;'+
    'box-shadow:0 24px 60px -20px rgba(0,0,0,.45);width:min(480px,92vw);font-size:13.5px';
  const fila=(id, etiqueta, num)=>
    '<label data-quien="'+id+'" style="display:flex;align-items:center;gap:10px;padding:10px 12px;'+
      'border:1.5px solid var(--border);border-radius:10px;margin-bottom:8px;cursor:pointer">'+
      '<input type="radio" name="wa-quien" value="'+id+'" style="width:auto;margin:0;accent-color:#25D366">'+
      '<b style="min-width:70px">'+etiqueta+'</b>'+
      '<input type="tel" inputmode="tel" data-tel="'+id+'" value="'+(num?bonitoTel(num):'')+'" '+
        'placeholder="+376 300 000" style="flex:1;min-width:0;padding:6px 9px;border:1px solid var(--border);'+
        'border-radius:7px;background:var(--bg);color:inherit;font-size:13.5px"></label>';
  caja.innerHTML=
    '<div style="font-weight:600;font-size:15px;margin-bottom:10px">Mandar el recibo de '+fmtMes(m.mes)+'</div>'+
    '<div style="color:var(--muted);margin-bottom:8px">¿A quién?</div>'+
    fila('yo','A mí', miTelefono())+
    fila('inq','A '+inq, telDelInq())+
    '<label style="display:flex;align-items:center;gap:9px;margin:4px 0 2px;cursor:pointer;font-size:13px">'+
      '<input type="checkbox" class="chk-simple" id="wa-simple" style="width:auto;margin:0"'+(reciboSimple?' checked':'')+'>'+
      '<span><b>Recibo simple</b> · sin gastos ni saldo anterior</span></label>'+
    '<div style="white-space:pre-wrap;background:var(--bg);border:1px solid var(--border);'+
      'border-radius:10px;padding:10px;max-height:28vh;overflow:auto;margin:6px 0 10px;'+
      'font-size:12.5px" id="wa-texto"></div>'+
    '<div id="wa-nota" style="color:var(--muted);font-size:12.5px;margin-bottom:10px">'+
      (movil ? '' : 'La factura ya está descargada (<strong>'+nombre+'</strong>): arrástrala al chat.')+'</div>'+
    '<div style="display:flex;gap:8px;flex-wrap:wrap">'+
      '<button class="btn btn-primary" id="wa-abrir" style="background:#25D366;color:#0b3d24">Abrir WhatsApp</button>'+
      (movil ? '<button class="btn btn-secondary" id="wa-compartir">Compartir con la factura</button>'
             : '<button class="btn btn-secondary" id="wa-web">Abrir en el navegador</button>')+
      '<button class="btn btn-secondary" id="wa-copiar">Copiar el texto</button>'+
      '<button class="btn btn-secondary" id="wa-cerrar">Cerrar</button></div>';
  document.body.appendChild(caja);

  document.getElementById('wa-simple').addEventListener('change', function(){
    ponerReciboSimple(this.checked);
    try{ blob=imagenDeRecibo(m); }catch(e){}
    if(!movil){
      const url=URL.createObjectURL(blob), a=document.createElement('a');
      a.href=url; a.download=nombre; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(()=>URL.revokeObjectURL(url), 4000);
      document.getElementById('wa-nota').innerHTML='Descargada la factura '+(reciboSimple?'simple':'completa')+
        ' (<strong>'+nombre+'</strong>): arrástrala al chat.';
    }
    document.getElementById('wa-texto').textContent=textoPara(quien);
  });
  function elegir(q){
    quien=q;
    caja.querySelectorAll('[data-quien]').forEach(l=>{
      const on=l.getAttribute('data-quien')===q;
      l.style.borderColor=on?'#25D366':'var(--border)';
      l.style.background=on?'rgba(37,211,102,.08)':'transparent';
      l.querySelector('input[type=radio]').checked=on;
    });
    document.getElementById('wa-texto').textContent=textoPara(q);
  }
  function numDe(q){
    const campo=caja.querySelector('[data-tel="'+q+'"]');
    const v=campo.value||'';
    if(/[a-zA-Z@]/.test(v)) return '';
    return soloNumero(v);
  }
  caja.querySelectorAll('[data-quien]').forEach(l=>{
    l.addEventListener('click', e=>{ elegir(l.getAttribute('data-quien')); });
  });
  caja.querySelectorAll('[data-tel]').forEach(c=>{
    c.addEventListener('change', ()=>{
      const q=c.getAttribute('data-tel');
      guardarTel(q==='yo'?'miTel':'inqTel', soloNumero(c.value));
    });
  });
  function abrir(web){
    const num=numDe(quien);
    if(!num){
      const c=caja.querySelector('[data-tel="'+quien+'"]');
      c.style.borderColor='var(--danger)'; c.focus();
      document.getElementById('wa-nota').innerHTML='<span style="color:var(--danger)">Pon el número de '+
        (quien==='yo'?'tu móvil':inq)+', empezando por el país.</span>';
      return;
    }
    guardarTel(quien==='yo'?'miTel':'inqTel', num);
    const t=encodeURIComponent(textoPara(quien));
    window.open(web ? 'https://web.whatsapp.com/send?phone='+num+'&text='+t
                    : 'https://wa.me/'+num+'?text='+t, '_blank', 'noopener');
  }
  document.getElementById('wa-abrir').onclick=()=>abrir(false);
  const web=document.getElementById('wa-web'); if(web) web.onclick=()=>abrir(true);
  const comp=document.getElementById('wa-compartir');
  if(comp) comp.onclick=function(){
    try{
      const file=new File([blob], nombre, {type:'image/png'});
      if(navigator.canShare && navigator.share && navigator.canShare({files:[file]})){
        navigator.share({files:[file], text:textoPara(quien), title:'Recibo '+fmtMes(m.mes)}).catch(()=>{});
        return;
      }
    }catch(e){}
    abrir(false);
  };
  document.getElementById('wa-cerrar').onclick=()=>caja.remove();
  document.getElementById('wa-copiar').onclick=function(){
    const boton=this, texto=textoPara(quien);
    const fin=()=>{ boton.textContent='Copiado'; setTimeout(()=>boton.textContent='Copiar el texto',1800); };
    try{ navigator.clipboard.writeText(texto).then(fin, fin); }
    catch(e){ fin(); }
  };
  elegir('inq');
}

/* ── MI COPIA: factura detallada solo para el propietario ───────────────
   Aparte de la del inquilino (esa no se toca). Lleva todo: lecturas,
   precio, coste real, margen, lo cobrado, lo ganado y la cuenta del fondo
   de consumos con su saldo. Es para guardarla uno, no para mandarla. */
function datosPropietario(m){
  const cuota=cuotaDelMes(m);
  const saldoAnt=(m.saldo_ant!=null)?m.saldo_ant:calcularSaldoAcumulado(m.mes);
  const sum=k=>{
    const lect=(k!=='elec');
    const real=m[k+'_con']||0, cob=m[k+'_cob']||0;
    return {k, lect,
      ant:m[k+'_ant']||0, act:m[k+'_act']||0, cons:m[k+'_cons']||0, preu:m[k+'_preu']||0,
      real, cob, pct:pctGuardado(m,k), gan:cob-real};
  };
  const s=[sum('cal'),sum('agua'),sum('elec')];
  const real=s.reduce((a,x)=>a+x.real,0), cob=s.reduce((a,x)=>a+x.cob,0);
  return {m, mes:fmtMes(m.mes), codigo:m.mes, inq:inqDelMes(m.mes),
    alq:m.alq||0, otros:m.otros||0, cuota, s, real, cob, ganMargen:cob-real,
    saldoAnt, abono:m.abono||0, saldoFinal:saldoAnt+cuota-cob-(m.abono||0)};
}

/* Quién vivía en el piso ese mes (el último que entró), según Inquilinos. */
function inqDelMes(mes){
  const ini=mes+'-01', fin=mes+'-31';
  const ahi=(inquilinos||[]).filter(i=>i.entrada && i.entrada<=fin && (!i.salida || i.salida>=ini))
    .sort((a,b)=>b.entrada.localeCompare(a.entrada));
  return ahi.length ? ahi[0].nombre : (cfg.inq||'(Inquilino)');
}

function dibujarPropietario(d, cv){
  const SC=2, W=680, H=1800+34*(historialConsumo(d.codigo).length+1);
  cv.width=W*SC; cv.height=H*SC; cv.style.width=W+'px';
  const c=cv.getContext('2d'); c.scale(SC,SC);
  const AC='#1f4d3a', ACL='#eef4f0', DK='#1b1f1d', MD='#4d5551', LT='#8a918d', LN='#e3e6e4';
  const RD='#a33a2c', AM='#8a5a00', AML='#fbf3e2';
  const L=48, R=W-48, CW=R-L;
  const FUENTE='-apple-system,BlinkMacSystemFont,"Helvetica Neue",Arial,sans-serif';
  function t(txt,x,yy,col,sz,wt,al,esp){
    c.font=(wt||400)+' '+sz+'px '+FUENTE; c.fillStyle=col; c.textAlign=al||'left';
    if(esp && c.letterSpacing!==undefined) c.letterSpacing=esp+'px';
    c.fillText(txt,x,yy);
    if(c.letterSpacing!==undefined) c.letterSpacing='0px';
    c.textAlign='left';
  }
  function ln(yy,col,lw){ c.beginPath(); c.strokeStyle=col||LN; c.lineWidth=lw||1;
    c.moveTo(L,yy+.5); c.lineTo(R,yy+.5); c.stroke(); }
  function rect(x,yy,w,h,col){ c.fillStyle=col; c.fillRect(x,yy,w,h); }
  const eur=v=>fmtMil(v)+' €';
  const signo=v=>(v<-0.004?'− ':'')+eur(Math.abs(v));
  function titulo(txt){ y+=46; t(txt,L,y,AC,10.5,700,'left',1.6); y+=10; ln(y,AC,1.2); }
  function fila(txt,val,col,fuerte,sub){
    y+=28; t(txt,L,y,fuerte?DK:MD,13,fuerte?600:400);
    if(sub) t(sub,L+250,y,LT,11.5,400);
    t(val,R,y,col||DK,13,fuerte?700:500,'right'); y+=10;
  }

  rect(0,0,W,H,'#ffffff'); rect(0,0,W,6,AC);
  let y=56;
  t('PISO SOLDEU',L,y,AC,13,700,'left',2.4);
  t('Copia del propietario',L,y+20,LT,11.5,400);
  t('DETALLE',R,y+4,DK,28,300,'right',3);
  t(d.mes,R,y+26,MD,12,500,'right');
  y+=40;
  rect(L,y,CW,30,AML);
  t('USO INTERNO · NO ENVIAR AL INQUILINO',L+CW/2,y+20,AM,10.5,700,'center',1.4);
  y+=30;
  y+=30;
  t('ARRENDATARIO',L,y,LT,9.5,700,'left',1.4);
  t('FECHA',R,y,LT,9.5,700,'right',1.4);
  y+=22;
  t(d.inq,L,y,DK,16,600);
  t(new Date().toLocaleDateString('es-ES',{day:'2-digit',month:'2-digit',year:'numeric'}),R,y,DK,14,500,'right');

  // Lo que paga el inquilino
  titulo('LO QUE PAGA EL INQUILINO');
  fila('Alquiler',eur(d.alq));
  if(d.cuota>0) fila('Fondo de consumos',eur(d.cuota));
  if(d.otros) fila('Otros',eur(d.otros));
  y+=4; ln(y,LN);
  fila('Total del recibo',eur(d.m.total!=null?d.m.total:d.alq+d.cuota+d.otros),AC,true);

  // Consumos: tabla
  titulo('CONSUMOS DEL MES');
  const X={con:L, lec:L+150, prc:L+300, real:L+400, mg:L+465, cob:R};
  y+=26;
  [['CONCEPTO',X.con,'left'],['LECTURAS',X.lec,'left'],['PRECIO',X.prc,'right'],
   ['COSTE',X.real,'right'],['MARGEN',X.mg+28,'right'],['COBRADO',X.cob,'right']]
    .forEach(([s,x,al])=>t(s,x,y,LT,9,700,al,1.1));
  y+=8; ln(y,LN);
  const NOM={cal:'Calefacción',agua:'Agua caliente',elec:'Electricidad'};
  d.s.forEach(x=>{
    y+=26;
    t(NOM[x.k],X.con,y,DK,13,500);
    if(x.lect){
      t(fmtNum(x.ant)+' → '+fmtNum(x.act),X.lec,y,MD,12,400);
      t(fmtNum(x.cons)+' uds',X.lec,y+16,LT,11,400);
      t(x.preu?x.preu.toFixed(4).replace('.',','):'—',X.prc,y,MD,12,400,'right');
    } else {
      t('factura',X.lec,y,LT,12,400);
      t('—',X.prc,y,LT,12,400,'right');
    }
    t(eur(x.real),X.real,y,MD,12.5,400,'right');
    t('+'+fmtNum(x.pct)+'%',X.mg+28,y,LT,12,400,'right');
    t(eur(x.cob),X.cob,y,DK,13,600,'right');
    y+=x.lect?22:10; ln(y,LN);
  });
  fila('Total consumos',eur(d.real)+'  →  '+eur(d.cob),DK,true);

  // Beneficio
  titulo('LO QUE GANO ESTE MES');
  fila('Alquiler',eur(d.alq+d.otros));
  fila('Margen sobre consumos',signo(d.ganMargen),d.ganMargen<-0.004?RD:AC);
  y+=4; ln(y,LN);
  y+=12; rect(L,y,CW,46,AC);
  t('BENEFICIO DEL MES',L+14,y+29,'rgba(255,255,255,.8)',10.5,700,'left',1.4);
  t(signo(d.alq+d.otros+d.ganMargen),R-14,y+30,'#ffffff',20,700,'right');
  y+=46;

  // Fondo de consumos
  if(d.cuota>0 || Math.abs(d.saldoAnt)>0.004){
    titulo('CUENTA DEL FONDO DE CONSUMOS');
    fila('Saldo anterior',signo(d.saldoAnt));
    fila('Aportación del mes','+ '+eur(d.cuota));
    fila('Consumos cobrados','− '+eur(d.cob),RD);
    y+=4; ln(y,LN);
    const sf=d.saldoFinal, pos=sf>0.004, neg=sf<-0.004;
    y+=12; rect(L,y,CW,44,pos?ACL:(neg?'#f8ecea':'#f3f4f3'));
    t(pos?'Saldo a favor del inquilino':neg?'Saldo a mi favor':'Cuenta al día',L+14,y+28,pos?AC:(neg?RD:MD),13.5,700);
    t(eur(Math.abs(sf)),R-14,y+28,pos?AC:(neg?RD:MD),15,700,'right');
    y+=44;
    y+=22; t('Es dinero del inquilino que guardo para sus consumos: no es beneficio.',L,y,LT,11,400);
  }

  /* Gasto mensual de consumo, mes a mes (solo en mi copia) */
  y+=44;
  t('GASTO MENSUAL DE CONSUMO',L,y,AC,10.5,700,'left',1.6);
  y+=10; ln(y,AC,1.2);
  const hist=historialConsumo(d.codigo).concat([{mes:d.codigo, gasto:d.cob||0}]);
  let totH=0;
  hist.forEach(r=>{ totH+=r.gasto; y+=26; t(fmtMes(r.mes),L,y,MD,12.5,400); t(eur(r.gasto),R,y,DK,12.5,500,'right'); y+=8; });
  y+=6; ln(y,LN);
  y+=26; t('Total gastado ('+hist.length+' mes'+(hist.length!==1?'es':'')+')',L,y,DK,13,600); t(eur(totH),R,y,DK,13,700,'right');
  y+=8;

  y+=40; ln(y,LN); y+=24;
  t('Piso Soldeu · copia interna · '+d.codigo,L,y,LT,10.5,400);
  y+=22; rect(0,y,W,6,AC); y+=6;

  const altoFinal=Math.round(y*SC);
  if(altoFinal!==cv.height){
    const copia=document.createElement('canvas');
    copia.width=cv.width; copia.height=altoFinal;
    copia.getContext('2d').drawImage(cv,0,0);
    cv.height=altoFinal; cv.getContext('2d').drawImage(copia,0,0);
  }
  cv.style.height=y+'px';
}

function facturaPropietario(mes){
  const m=meses.find(r=>r.mes===mes);
  if(!m){ alert('No encuentro ese recibo.'); return; }
  const previo=document.getElementById('prop-modal'); if(previo) previo.remove();
  const fondo=document.createElement('div');
  fondo.id='prop-modal';
  fondo.style.cssText='position:fixed;inset:0;z-index:2000;background:rgba(0,0,0,.55);overflow:auto;padding:24px 12px';
  fondo.innerHTML='<div style="max-width:700px;margin:0 auto;background:var(--surface);border-radius:14px;padding:16px">'+
    '<div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:space-between;align-items:center;margin-bottom:12px">'+
      '<b style="font-size:15px">🔒 Mi copia · '+fmtMes(mes)+'</b>'+
      '<div style="display:flex;gap:8px"><button class="btn btn-primary" id="prop-bajar">⬇️ Descargar</button>'+
      '<button class="btn btn-secondary" id="prop-cerrar">Cerrar</button></div></div>'+
    '<div style="overflow:auto"><canvas id="prop-canvas" style="max-width:100%;height:auto;display:block;margin:0 auto;border:1px solid var(--border);border-radius:6px"></canvas></div></div>';
  document.body.appendChild(fondo);
  const cv=document.getElementById('prop-canvas');
  try{ dibujarPropietario(datosPropietario(m), cv); }
  catch(err){ alert('No he podido hacer la copia: '+err.message); fondo.remove(); return; }
  cv.style.width='100%'; cv.style.maxWidth='680px'; cv.style.height='auto';
  const cerrar=()=>fondo.remove();
  document.getElementById('prop-cerrar').onclick=cerrar;
  fondo.addEventListener('click',e=>{ if(e.target===fondo) cerrar(); });
  document.getElementById('prop-bajar').onclick=function(){
    const nombre='mi-copia-'+mes+'.png';
    const local=()=>{ const a=document.createElement('a'); a.download=nombre; a.href=cv.toDataURL('image/png'); a.click(); };
    cv.toBlob(b=>{ if(!b){ local(); return; } guardarArchivo(nombre, b, local); },'image/png');
  };
}

function getDatosFactura(){
  const mes=document.getElementById('r-mes').value;
  const alq=n('r-alq');
  const cuota=cfg.cuota||0;
  const saldoAnt=calcularSaldoAcumulado(mes);
  /* OJO: los campos "-cob" son texto ya formateado ("8,15 €"). Si se leen
     con parseFloat se pierden los centimos (8,15 -> 8). Se recalcula. */
  function cobLect(pref,pctKey){
    const cons=Math.max(0, n(pref+'-act')-n(pref+'-ant'));
    return cons*n(pref+'-preu')*(1+(cfg[pctKey]||0)/100);
  }
  const cal=cobLect('cal','cal');
  const agua=cobLect('agua','agua');
  const elec=n('elec-directo')*(1+(cfg.elec||0)/100);
  const totalConsumo=cal+agua+elec;
  const desde=cfg.cuotaDesde||'0000-00';
  const mesesAnt=[...meses].filter(m=>m.mes<mes&&m.mes>=desde);
  const abono=Math.max(0, n('r-abono'));
  const totalFavor=saldoAnt+cuota;
  const saldoFinal=totalFavor-totalConsumo-abono;
  return {
    mes:fmtMes(mes), codigo:mes, inq:cfg.inq||'(Inquilino)',
    alq,cuota,saldoFavAnt:saldoAnt,numMeses:mesesAnt.length,abono,
    cal,agua,elec,totalConsumo,totalFavor,saldoFinal,historial:historialConsumo(mes),
    cierre:cfg.cierre||'Muchas gracias 🙏', simple:reciboSimple
  };
}

// ── UTILS ─────────────────────────────────────────────────────────────────────
function n(id){return parseFloat(document.getElementById(id).value)||0}
function set(id,v){document.getElementById(id).value=v}
function fmt(x){
  /* es-ES no pone el punto en los números de 4 cifras (9850,00): aquí sí,
     para que todos los importes se lean igual. */
  const v=Math.round((x||0)*100)/100, neg=v<0, a=Math.abs(v).toFixed(2).split('.');
  return (neg?'-':'')+a[0].replace(/\B(?=(\d{3})+(?!\d))/g,'.')+','+a[1];
}
/* Con punto de miles también en los de cuatro cifras: 1.050,00 y no 1050,00. */
function fmtMil(x){ return fmt(x).replace(/^(-?\d+)(\d{3}),/, function(_,a,b){ return a.replace(/\B(?=(\d{3})+$)/g,'.')+'.'+b+','; }); }
function fmtMes(s){if(!s)return'';const[y,m]=s.split('-');return['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre'][+m-1]+' '+y}
function flash(id){const el=document.getElementById(id);el.style.display='block';setTimeout(()=>el.style.display='none',3000)}

// ── INIT ──────────────────────────────────────────────────────────────────────
renderDash();
activarCompartir();


// ── FICHA: al tocar un gasto o un mes, todo lo que tiene ──────────────────────
/* Los gastos que se cargaron con nombre provisional no dicen qué son: se
   marcan para que se vea que falta escribirlo. */
function gastoSinNombre(g){ const d=(g.desc||'').trim(); return !d || /ítem|item \d|total año/i.test(d) || /^gasto \d{4}$/i.test(d); }
/* Los gastos cargados al principio llevaban delante «Gasto 2025 — …»: si
   lo de detrás ya dice qué es, se queda solo eso y se le pone su tipo. */
(function limpiarNombresViejos(){
  let cambia=false;
  gastos.forEach(g=>{
    const m=/^Gasto \d{4}\s*[—–-]\s*(.+)$/i.exec(g.desc||'');
    if(!m || /ítem|item \d/i.test(m[1])) return;
    g.desc=m[1].charAt(0).toUpperCase()+m[1].slice(1);
    if(!g.tipo || g.tipo==='otros'){
      if(/reforma|obra|repara/i.test(g.desc)) g.tipo='reparacion';
      else if(/impuesto|tasa/i.test(g.desc)) g.tipo='impuestos';
      else if(/gesti|administra/i.test(g.desc)) g.tipo='gestion';
    }
    cambia=true;
  });
  if(cambia) LS.set('piso_gastos',gastos);
})();
function descGasto(g){
  const e=t=>String(t==null?'':t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  return e(g.desc)+(gastoSinNombre(g)?' <span style="color:var(--warn);font-size:11.5px;white-space:nowrap">⚠️ falta decir qué es</span>':'')+
    (g.notas?'<div class="text-muted" style="font-size:11.5px">'+e(g.notas)+'</div>':'');
}
function diaSemana(s){ if(!s) return ''; const d=new Date(s+'T12:00:00'); return ['domingo','lunes','martes','miércoles','jueves','viernes','sábado'][d.getDay()]; }
function inqDelDia(fecha){
  const ahi=(inquilinos||[]).filter(i=>i.entrada && i.entrada<=fecha && (!i.salida || i.salida>=fecha))
    .sort((a,b)=>b.entrada.localeCompare(a.entrada));
  return ahi.length ? ahi[0] : null;
}
function abrirFicha(titulo, html){
  let m=document.getElementById('modal-ficha');
  if(!m){
    m=document.createElement('div'); m.id='modal-ficha';
    m.style.cssText='display:none;position:fixed;inset:0;background:rgba(0,0,0,.45);z-index:1000;padding:1.2rem;overflow-y:auto';
    m.innerHTML='<div style="background:var(--surface);border-radius:var(--rl);max-width:560px;margin:2vh auto;padding:1.4rem 1.5rem;box-shadow:0 20px 60px rgba(0,0,0,.25)">'+
      '<div style="display:flex;align-items:center;gap:10px;margin-bottom:12px"><div id="ficha-titulo" style="font-family:var(--serif);font-size:20px;flex:1"></div>'+
      '<button class="btn btn-secondary" style="padding:5px 12px" onclick="cerrarFicha()">✕</button></div><div id="ficha-cuerpo"></div></div>';
    m.addEventListener('click',e=>{ if(e.target===m) cerrarFicha(); });
    document.addEventListener('keydown',e=>{ if(e.key==='Escape' && m.style.display==='block') cerrarFicha(); });
    document.body.appendChild(m);
  }
  document.getElementById('ficha-titulo').textContent=titulo;
  document.getElementById('ficha-cuerpo').innerHTML=html;
  m.style.display='block'; document.body.style.overflow='hidden';
}
function cerrarFicha(){ const m=document.getElementById('modal-ficha'); if(m) m.style.display='none'; document.body.style.overflow=''; }
function filaF(et, val, cls){ return '<tr><td class="text-muted" style="padding:6px 0;width:46%">'+et+'</td><td class="'+(cls||'')+'" style="padding:6px 0;text-align:right">'+val+'</td></tr>'; }
function bloqueF(titulo, filas){ return '<div style="font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin:16px 0 4px">'+titulo+'</div><table style="width:100%;font-size:14px;border-collapse:collapse">'+filas+'</table>'; }

function fichaGasto(id){
  const g=gastos.find(x=>x.id===id); if(!g) return;
  const e=t=>String(t==null?'':t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
  const t=TIPOS_GASTO[tipoDe(g)], y=g.fecha.slice(0,4), mes=g.fecha.slice(0,7);
  const delAnio=gastos.filter(x=>x.fecha.startsWith(y)), totAnio=delAnio.reduce((a,x)=>a+x.imp,0);
  const mismoTipo=gastos.filter(x=>x.id!==g.id && tipoDe(x)===tipoDe(g)).sort((a,b)=>b.fecha.localeCompare(a.fecha));
  const inq=inqDelDia(g.fecha), rec=meses.find(m=>m.mes===mes);
  const ingAnio=meses.filter(m=>m.mes.startsWith(y)).reduce((a,m)=>a+m.total+(m.otros||0),0);
  let h='';
  if(gastoSinNombre(g)) h+='<div style="background:var(--warn-bg);color:var(--warn);border-radius:8px;padding:10px 12px;font-size:13.5px;margin-bottom:6px">⚠️ Este gasto no dice qué es. Escríbelo abajo en «Qué es» y pulsa Guardar.</div>';
  const form='<div style="background:var(--surface2);border-radius:10px;padding:12px;margin-bottom:6px"><div style="font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin:0 0 6px">Cambiar este gasto</div>'+
    '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">'+
    '<label style="grid-column:1/-1;font-size:12px;color:var(--muted)">Qué es<input type="text" id="fg-desc" value="'+e(g.desc)+'"></label>'+
    '<label style="font-size:12px;color:var(--muted)">Tipo<select id="fg-tipo" style="width:100%;border:1px solid var(--border);border-radius:8px;padding:8px 10px;font-size:14px;background:var(--surface);color:var(--text)">'+
      Object.keys(TIPOS_GASTO).map(k=>'<option value="'+k+'"'+(k===tipoDe(g)?' selected':'')+'>'+TIPOS_GASTO[k].icono+' '+TIPOS_GASTO[k].nombre+'</option>').join('')+'</select></label>'+
    '<label style="font-size:12px;color:var(--muted)">Día<input type="date" id="fg-fecha" value="'+e(g.fecha)+'"></label>'+
    '<label style="font-size:12px;color:var(--muted)">Importe (€)<input type="number" step="0.01" id="fg-imp" value="'+g.imp+'"></label>'+
    '<label style="grid-column:1/-1;font-size:12px;color:var(--muted)">Notas (proveedor, factura, para qué fue…)<input type="text" id="fg-notas" value="'+e(g.notas||'')+'"></label>'+
    '</div><div style="display:flex;gap:8px;margin-top:14px"><button class="btn btn-secondary" style="flex:1" onclick="cerrarFicha()">Cerrar</button>'+
    '<button class="btn btn-primary" style="flex:2" onclick="guardarFichaGasto('+g.id+')">Guardar</button></div></div>';
  h+=form;
  h+=bloqueF('El gasto',
    filaF('Importe','<b class="text-danger">'+fmt(g.imp)+' €</b>')+
    filaF('Día',fmtFecha(g.fecha)+' <span class="text-muted">('+diaSemana(g.fecha)+')</span>')+
    filaF('Tipo',t.icono+' '+t.nombre)+
    filaF('Qué es',e(g.desc))+
    (g.notas?filaF('Notas',e(g.notas)):''));
  h+=bloqueF('En ese momento',
    filaF('Inquilino',inq?e(inq.nombre)+(inq.alq?' <span class="text-muted">('+fmt(inq.alq)+' €/mes)</span>':''):'<span class="text-muted">el piso estaba vacío</span>')+
    filaF('Recibo de '+fmtMes(mes),rec?fmt(rec.total)+' €':'<span class="text-muted">no hay</span>')+
    filaF('Gastos de '+y,fmt(totAnio)+' € <span class="text-muted">('+delAnio.length+')</span>')+
    filaF('Este gasto es del año',totAnio>0?(g.imp/totAnio*100).toFixed(1).replace('.',',')+' %':'—')+
    filaF('Ingresos de '+y,fmt(ingAnio)+' €','text-success'));
  if(mismoTipo.length) h+=bloqueF('Más gastos del mismo tipo ('+mismoTipo.length+')',
    mismoTipo.slice(0,8).map(x=>'<tr style="cursor:pointer" onclick="fichaGasto('+x.id+')"><td style="padding:5px 0" class="text-muted">'+fmtFecha(x.fecha)+'</td><td style="padding:5px 8px">'+e(x.desc)+'</td><td style="padding:5px 0;text-align:right" class="text-danger">'+fmt(x.imp)+' €</td></tr>').join(''));
  abrirFicha('Gasto del '+fmtFecha(g.fecha), h);
  /* Directo a escribir: el cursor en «Qué es» con el texto viejo seleccionado */
  const inp=document.getElementById('fg-desc');
  if(inp) setTimeout(()=>{ try{ inp.focus(); inp.select(); }catch(e){} },60);
}
function guardarFichaGasto(id){
  const g=gastos.find(x=>x.id===id); if(!g) return;
  const desc=document.getElementById('fg-desc').value.trim(), fecha=document.getElementById('fg-fecha').value;
  const imp=parseFloat(document.getElementById('fg-imp').value);
  if(!desc||!fecha||isNaN(imp)||imp<=0) return alert('Pon qué es, el día y el importe.');
  g.desc=desc; g.fecha=fecha; g.imp=imp; g.tipo=document.getElementById('fg-tipo').value;
  const n=document.getElementById('fg-notas').value.trim(); if(n) g.notas=n; else delete g.notas;
  LS.set('piso_gastos',gastos); cerrarFicha(); renderGastos(); renderDash();
}

function fichaMes(mes){
  const m=meses.find(r=>r.mes===mes); if(!m) return;
  const inq=inqDelMes(mes), cuota=cuotaDelMes(m), y=mes.slice(0,4);
  const gm=gastos.filter(g=>g.fecha.startsWith(mes));
  const saldoAnt=(m.saldo_ant!=null)?m.saldo_ant:(cuota?calcularSaldoAcumulado(mes):null);
  const pct=p=>p?' <span class="text-muted">(+'+p+' %)</span>':'';
  let h=bloqueF('El recibo',
    filaF('Inquilino',inq)+
    filaF('Alquiler',fmt(m.alq)+' €')+
    (cuota?filaF('Cuota de consumos',fmt(cuota)+' €'):'')+
    ((m.otros||0)?filaF('Otro ingreso'+(m.otros_desc?': '+m.otros_desc.replace(/[&<>"]/g,''):''),fmt(m.otros)+' €','text-info'):'')+
    filaF('<b>Total cobrado</b>','<b class="text-success">'+fmt(m.total+(m.otros||0))+' €</b>'));
  const hayCal=m.cal_act||m.cal_ant, hayAg=m.agua_act||m.agua_ant, hayEl=m.elec_directo||m.elec_con;
  if(hayCal||hayAg||hayEl){
    let f='';
    if(hayCal) f+=filaF('🔥 Calefacción','lectura '+m.cal_ant+' → '+m.cal_act+' = <b>'+fmt(m.cal_cons)+'</b> a '+String(m.cal_preu).replace('.',',')+' €')+
                 filaF('&nbsp;&nbsp;cuesta / se cobra',fmt(m.cal_con)+' € / '+fmt(m.cal_cob)+' €'+pct(m.cal_pct));
    if(hayAg) f+=filaF('💧 Agua caliente','lectura '+m.agua_ant+' → '+m.agua_act+' = <b>'+fmt(m.agua_cons)+'</b> a '+String(m.agua_preu).replace('.',',')+' €')+
                filaF('&nbsp;&nbsp;cuesta / se cobra',fmt(m.agua_con)+' € / '+fmt(m.agua_cob)+' €'+pct(m.agua_pct));
    if(hayEl) f+=filaF('⚡ Electricidad','factura '+fmt(m.elec_directo||m.elec_con)+' €')+
                filaF('&nbsp;&nbsp;se cobra',fmt(m.elec_cob)+' €'+pct(m.elec_pct));
    f+=filaF('<b>Total consumos</b>','<b>'+fmt((m.cal_cob||0)+(m.agua_cob||0)+(m.elec_cob||0))+' €</b>');
    h+=bloqueF('Consumos',f);
  }
  if(cuota){
    h+=bloqueF('Fondo de consumos (los '+fmt(cuota)+' € al mes)',
      (saldoAnt!=null?filaF('Saldo que había antes',fmt(saldoAnt)+' €'):'')+
      (m.liquidacion!=null?filaF('Lo que sobra o falta este mes',(m.liquidacion>=0?'+':'−')+fmt(Math.abs(m.liquidacion))+' €',m.liquidacion>=0?'text-success':'text-danger'):'')+
      (saldoAnt!=null&&m.liquidacion!=null?filaF('<b>Saldo después</b>','<b>'+fmt(saldoAnt+m.liquidacion)+' €</b>'):''));
  }
  h+=bloqueF('Gastos de este mes'+(gm.length?' ('+gm.length+')':''),
    gm.length?gm.map(g=>'<tr style="cursor:pointer" onclick="fichaGasto('+g.id+')"><td style="padding:5px 0" class="text-muted">'+fmtFecha(g.fecha)+'</td><td style="padding:5px 8px">'+descGasto(g)+'</td><td style="padding:5px 0;text-align:right" class="text-danger">'+fmt(g.imp)+' €</td></tr>').join('')
      :'<tr><td class="text-muted" style="padding:5px 0">Ninguno</td></tr>');
  const gTot=gm.reduce((a,g)=>a+g.imp,0);
  h+=bloqueF('Resultado del mes', filaF('Cobrado − gastos','<b class="'+((m.total+(m.otros||0)-gTot)>=0?'text-success':'text-danger')+'">'+fmt(m.total+(m.otros||0)-gTot)+' €</b>'));
  h+='<div style="display:flex;gap:8px;margin-top:16px;flex-wrap:wrap"><button class="btn btn-secondary" style="flex:1" onclick="cerrarFicha()">Cerrar</button>'+
    '<button class="btn btn-secondary" style="flex:1" onclick="cerrarFicha();verRecibo(\''+mes+'\')">👁 Ver recibo</button>'+
    '<button class="btn btn-secondary" style="flex:1;color:var(--info)" onclick="cerrarFicha();editarRecibo(\''+mes+'\')">✏️ Editar</button></div>';
  abrirFicha(fmtMes(mes), h);
}


// ── MI CASA: el piso donde vivo ───────────────────────────────────────────────
/* Va aparte del piso de alquiler: aquí no hay inquilinos ni recibos, solo
   lo que cuesta la casa, cada gasto con qué es, y los seguros. */
const TIPOS_CASA = {
  hipoteca:   {n:'Hipoteca o alquiler',          i:'🏦', c:'Hipoteca'},
  comunidad:  {n:'Comunidad',                    i:'🏢', c:'Comunidad'},
  seguro:     {n:'Seguros',                      i:'🛡️', c:'Seguros'},
  luz:        {n:'Luz',                          i:'💡', c:'Luz'},
  agua:       {n:'Agua',                         i:'💧', c:'Agua'},
  calefaccion:{n:'Calefacción / gasoil / gas',   i:'🔥', c:'Calefacción'},
  internet:   {n:'Internet, teléfono y TV',      i:'📶', c:'Internet'},
  impuestos:  {n:'Impuestos y tasas (comú, IBI, basuras)', i:'🏛️', c:'Impuestos'},
  reparacion: {n:'Reparaciones y mantenimiento', i:'🔧', c:'Reparaciones'},
  equipamiento:{n:'Muebles y electrodomésticos', i:'🛋️', c:'Muebles'},
  limpieza:   {n:'Limpieza y hogar',             i:'🧽', c:'Limpieza'},
  otros:      {n:'Otros',                        i:'📦', c:'Otros'}
};
const TIPOS_SEGURO = {hogar:'Hogar', vida:'Vida', salud:'Salud', coche:'Coche', decesos:'Decesos', rc:'Responsabilidad civil', otro:'Otro'};
const PERIODOS = {una:'Una vez', mes:'Cada mes', bim:'Cada 2 meses', tri:'Cada 3 meses', sem:'Cada 6 meses', anio:'Cada año'};
const VECES_ANIO = {una:0, mes:12, bim:6, tri:4, sem:2, anio:1};
let casa = LS.get('piso_casa') || {nombre:'Casa de Andorra', direccion:'Andorra', notas:'', gastos:[], seguros:[]};
casa.gastos = casa.gastos || []; casa.seguros = casa.seguros || [];
function guardarCasa(){ LS.set('piso_casa', casa); }
const escC = t=>String(t==null?'':t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function tipoCasa(g){ return TIPOS_CASA[g.tipo] ? g.tipo : 'otros'; }
function hoyISO(){ return new Date().toISOString().slice(0,10); }
function diasHasta(f){ return Math.round((new Date(f+'T12:00:00') - new Date(hoyISO()+'T12:00:00'))/864e5); }

function renderCasa(){
  document.getElementById('casa-titulo').textContent = casa.nombre || 'Casa de Andorra';
  document.getElementById('casa-sub').textContent = casa.direccion || '';
  const selT=document.getElementById('cg-tipo');
  if(!selT.options.length) selT.innerHTML=Object.keys(TIPOS_CASA).map(k=>`<option value="${k}">${TIPOS_CASA[k].i} ${TIPOS_CASA[k].n}</option>`).join('');
  const fe=document.getElementById('cg-fecha'); if(!fe.value) fe.value=hoyISO();

  const y=String(new Date().getFullYear());
  const gs=casa.gastos;
  const delAnio=gs.filter(g=>g.fecha.startsWith(y)).reduce((a,g)=>a+g.imp,0);
  const hace12=new Date(); hace12.setFullYear(hace12.getFullYear()-1); const d12=hace12.toISOString().slice(0,10);
  const ult12=gs.filter(g=>g.fecha>d12).reduce((a,g)=>a+g.imp,0);
  /* Lo fijo: el último de cada cosa que se repite, pasado a lo que sale al mes */
  const fijos={}; gs.filter(g=>g.periodo && g.periodo!=='una').sort((a,b)=>a.fecha.localeCompare(b.fecha))
    .forEach(g=>{ fijos[(g.tipo||'')+'|'+(g.prov||g.desc).toLowerCase()]=g; });
  let alMes=Object.values(fijos).reduce((a,g)=>a+g.imp*VECES_ANIO[g.periodo]/12,0);
  casa.seguros.forEach(s=>{ if(s.prima) alMes+=s.prima*(VECES_ANIO[s.periodo||'anio']||1)/12; });
  const vencen=casa.seguros.filter(s=>s.vence).map(s=>({s,d:diasHasta(s.vence)})).filter(x=>x.d>=-30).sort((a,b)=>a.d-b.d);
  const prox=vencen[0];
  document.getElementById('casa-metricas').innerHTML=`
    <div class="metric"><div class="metric-label">Gastado en ${y}</div><div class="metric-value text-danger">${fmt(delAnio)} €</div>
      <div class="metric-sub">${gs.filter(g=>g.fecha.startsWith(y)).length} gastos</div></div>
    <div class="metric"><div class="metric-label">Al mes (últimos 12)</div><div class="metric-value">${fmt(ult12/12)} €</div>
      <div class="metric-sub">${fmt(ult12)} € en 12 meses</div></div>
    <div class="metric"><div class="metric-label">Gastos fijos al mes</div><div class="metric-value text-info">${fmt(alMes)} €</div>
      <div class="metric-sub">recibos que se repiten y seguros</div></div>
    <div class="metric"><div class="metric-label">Próximo vencimiento</div><div class="metric-value" style="font-size:18px">${prox?escC(TIPOS_SEGURO[prox.s.tipo]||prox.s.tipo)+' · '+fmtFecha(prox.s.vence):'—'}</div>
      <div class="metric-sub">${prox?(prox.d<0?'<span style="color:var(--danger)">venció hace '+(-prox.d)+' días</span>':prox.d<=30?'<span style="color:var(--warn)">en '+prox.d+' días</span>':'en '+prox.d+' días'):'sin seguros con fecha'}</div></div>`;

  // Seguros
  document.getElementById('casa-seguros').innerHTML = casa.seguros.length===0
    ? '<div class="empty">Aún no hay seguros. Pulsa «+ Añadir seguro» y apunta la compañía, la póliza y cuándo vence.</div>'
    : casa.seguros.slice().sort((a,b)=>(a.vence||'9').localeCompare(b.vence||'9')).map(s=>{
        const d=s.vence?diasHasta(s.vence):null;
        const aviso=d==null?'':d<0?'<span style="color:var(--danger)">venció</span>':d<=30?'<span style="color:var(--warn)">vence en '+d+' días</span>':'vence '+fmtFecha(s.vence);
        return `<div class="fila-ficha" onclick="casaFichaSeguro(${s.id})" style="display:flex;justify-content:space-between;gap:10px;padding:10px 6px;border-bottom:1px solid var(--border);border-radius:6px">
          <div><div class="fw500">🛡️ ${escC(TIPOS_SEGURO[s.tipo]||s.tipo)} · ${escC(s.compania||'')}</div>
          <div class="text-muted" style="font-size:12.5px">${s.poliza?'Póliza '+escC(s.poliza)+' · ':''}${aviso}${s.cubre?'<br>'+escC(s.cubre):''}</div></div>
          <div class="tr" style="white-space:nowrap">${s.prima?fmt(s.prima)+' €':''}<div class="text-muted" style="font-size:12px">${s.prima?PERIODOS[s.periodo||'anio'].toLowerCase():''}</div></div></div>`;
      }).join('');

  // Por tipo
  const porTipo={}; gs.forEach(g=>{ const t=tipoCasa(g); porTipo[t]=(porTipo[t]||0)+g.imp; });
  const tot=gs.reduce((a,g)=>a+g.imp,0), cl=Object.keys(porTipo).sort((a,b)=>porTipo[b]-porTipo[a]);
  document.getElementById('casa-portipo').innerHTML = cl.length===0 ? '<div class="empty">Sin gastos todavía.</div>' :
    cl.map(k=>`<div style="margin-bottom:10px;cursor:pointer" onclick="document.getElementById('casa-f-tipo').value='${k}';renderCasa()">
      <div style="display:flex;justify-content:space-between;font-size:13px;margin-bottom:3px"><span>${TIPOS_CASA[k].i} ${TIPOS_CASA[k].n}</span><span class="fw500 text-danger">${fmt(porTipo[k])} €</span></div>
      <div style="background:var(--surface2);border-radius:4px;height:5px;overflow:hidden"><div style="background:var(--danger);height:100%;width:${(porTipo[k]/tot*100).toFixed(1)}%"></div></div></div>`).join('')+
    `<div class="total-row" style="margin-top:12px"><span class="text-muted" style="font-size:12px">Total apuntado</span><span class="text-danger fw500">${fmt(tot)} €</span></div>`;

  // Lista con filtros
  const sa=document.getElementById('casa-f-anio'), st=document.getElementById('casa-f-tipo');
  const pa=sa.value||'todos', pt=st.value||'todos';
  const anios=[...new Set(gs.map(g=>g.fecha.slice(0,4)))].sort().reverse();
  sa.innerHTML='<option value="todos">Todos los años</option>'+anios.map(a=>`<option>${a}</option>`).join(''); sa.value=anios.includes(pa)?pa:'todos';
  st.innerHTML='<option value="todos">Todos los tipos</option>'+Object.keys(TIPOS_CASA).filter(k=>porTipo[k]).map(k=>`<option value="${k}">${TIPOS_CASA[k].i} ${TIPOS_CASA[k].n}</option>`).join('');
  st.value=(pt==='todos'||porTipo[pt])?pt:'todos';
  const l=gs.filter(g=>(sa.value==='todos'||g.fecha.startsWith(sa.value))&&(st.value==='todos'||tipoCasa(g)===st.value)).sort((a,b)=>b.fecha.localeCompare(a.fecha));
  const tl=l.reduce((a,g)=>a+g.imp,0);
  document.getElementById('casa-lista').innerHTML = l.length===0 ? '<div class="empty">No hay gastos con este filtro.</div>' :
    `<table><thead><tr><th>Día</th><th class="col-opt">Tipo</th><th>Qué es</th><th class="col-opt">Proveedor</th><th class="col-opt">Se paga</th><th class="tr">Importe</th></tr></thead><tbody>`+
    l.map(g=>`<tr class="fila-ficha" onclick="casaFichaGasto(${g.id})">
      <td class="text-muted" style="white-space:nowrap">${fmtFecha(g.fecha)}</td>
      <td class="col-opt" style="white-space:nowrap">${TIPOS_CASA[tipoCasa(g)].i} ${TIPOS_CASA[tipoCasa(g)].c}</td>
      <td>${escC(g.desc)}${g.notas?'<div class="text-muted" style="font-size:11.5px">'+escC(g.notas)+'</div>':''}</td>
      <td class="col-opt text-muted">${escC(g.prov||'')}</td>
      <td class="col-opt text-muted" style="white-space:nowrap">${PERIODOS[g.periodo||'una']}</td>
      <td class="tr text-danger">${fmt(g.imp)} €</td></tr>`).join('')+
    `</tbody></table><div class="total-row"><span class="text-muted" style="font-size:12px">${l.length} gastos</span><span class="text-danger fw500">${fmt(tl)} €</span></div>`;
}

function casaGuardarGasto(){
  const v=id=>document.getElementById(id).value;
  const fecha=v('cg-fecha'), imp=parseFloat(v('cg-imp')), desc=v('cg-desc').trim();
  if(!fecha||!desc||isNaN(imp)||imp<=0) return alert('Pon el día, qué es y el importe.');
  casa.gastos.push({id:Date.now(), fecha, imp, desc, tipo:v('cg-tipo'), prov:v('cg-prov').trim(), periodo:v('cg-per'), notas:v('cg-notas').trim()});
  guardarCasa();
  ['cg-imp','cg-desc','cg-prov','cg-notas'].forEach(id=>document.getElementById(id).value='');
  flash('flash-casa'); renderCasa();
}

function casaFichaGasto(id){
  const g=casa.gastos.find(x=>x.id===id); if(!g) return;
  const t=TIPOS_CASA[tipoCasa(g)], y=g.fecha.slice(0,4);
  const mismo=casa.gastos.filter(x=>x.id!==g.id && tipoCasa(x)===tipoCasa(g)).sort((a,b)=>b.fecha.localeCompare(a.fecha));
  const totTipoAnio=casa.gastos.filter(x=>tipoCasa(x)===tipoCasa(g)&&x.fecha.startsWith(y)).reduce((a,x)=>a+x.imp,0);
  let h=bloqueF('El gasto',
    filaF('Importe','<b class="text-danger">'+fmt(g.imp)+' €</b>')+
    filaF('Día',fmtFecha(g.fecha)+' <span class="text-muted">('+diaSemana(g.fecha)+')</span>')+
    filaF('Tipo',t.i+' '+t.n)+filaF('Qué es',escC(g.desc))+
    (g.prov?filaF('Proveedor',escC(g.prov)):'')+
    filaF('Se paga',PERIODOS[g.periodo||'una']+(VECES_ANIO[g.periodo]?' <span class="text-muted">('+fmt(g.imp*VECES_ANIO[g.periodo])+' € al año)</span>':''))+
    (g.notas?filaF('Notas',escC(g.notas)):'')+
    filaF(t.n+' en '+y,fmt(totTipoAnio)+' €'));
  if(mismo.length) h+=bloqueF('Más gastos del mismo tipo ('+mismo.length+')',
    mismo.slice(0,8).map(x=>'<tr style="cursor:pointer" onclick="casaFichaGasto('+x.id+')"><td style="padding:5px 0" class="text-muted">'+fmtFecha(x.fecha)+'</td><td style="padding:5px 8px">'+escC(x.desc)+'</td><td style="padding:5px 0;text-align:right" class="text-danger">'+fmt(x.imp)+' €</td></tr>').join(''));
  h+=casaFormGasto(g)+
    '<div style="display:flex;gap:8px;margin-top:14px"><button class="btn btn-secondary" style="color:var(--danger)" onclick="casaBorrar(\'gastos\','+g.id+',this)">🗑 Borrar</button>'+
    '<button class="btn btn-secondary" style="flex:1" onclick="cerrarFicha()">Cerrar</button>'+
    '<button class="btn btn-primary" style="flex:2" onclick="casaGuardarFichaGasto('+g.id+')">Guardar</button></div>';
  abrirFicha('Gasto del '+fmtFecha(g.fecha), h);
}
function casaFormGasto(g){
  const L=(et,html,full)=>'<label style="font-size:12px;color:var(--muted)'+(full?';grid-column:1/-1':'')+'">'+et+html+'</label>';
  return '<div style="font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin:18px 0 6px">Cambiar</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">'+
    L('Qué es','<input type="text" id="fc-desc" value="'+escC(g.desc)+'">',1)+
    L('Tipo','<select id="fc-tipo" class="casa-sel">'+Object.keys(TIPOS_CASA).map(k=>'<option value="'+k+'"'+(k===tipoCasa(g)?' selected':'')+'>'+TIPOS_CASA[k].i+' '+TIPOS_CASA[k].n+'</option>').join('')+'</select>')+
    L('Se paga','<select id="fc-per" class="casa-sel">'+Object.keys(PERIODOS).map(k=>'<option value="'+k+'"'+(k===(g.periodo||'una')?' selected':'')+'>'+PERIODOS[k]+'</option>').join('')+'</select>')+
    L('Día','<input type="date" id="fc-fecha" value="'+escC(g.fecha)+'">')+
    L('Importe (€)','<input type="number" step="0.01" id="fc-imp" value="'+g.imp+'">')+
    L('Proveedor','<input type="text" id="fc-prov" value="'+escC(g.prov||'')+'">',1)+
    L('Notas','<input type="text" id="fc-notas" value="'+escC(g.notas||'')+'">',1)+'</div>';
}
function casaGuardarFichaGasto(id){
  const g=casa.gastos.find(x=>x.id===id); if(!g) return;
  const v=k=>document.getElementById(k).value;
  const imp=parseFloat(v('fc-imp'));
  if(!v('fc-desc').trim()||!v('fc-fecha')||isNaN(imp)||imp<=0) return alert('Pon qué es, el día y el importe.');
  Object.assign(g,{desc:v('fc-desc').trim(), tipo:v('fc-tipo'), periodo:v('fc-per'), fecha:v('fc-fecha'), imp, prov:v('fc-prov').trim(), notas:v('fc-notas').trim()});
  guardarCasa(); cerrarFicha(); renderCasa();
}
/* Borrar pide dos toques, como en el resto de la app */
function casaBorrar(lista,id,btn){
  if(btn.dataset.c!=='1'){ btn.dataset.c='1'; btn.textContent='¿Seguro?'; setTimeout(()=>{btn.dataset.c='';btn.textContent='🗑 Borrar';},3000); return; }
  casa[lista]=casa[lista].filter(x=>x.id!==id); guardarCasa(); cerrarFicha(); renderCasa();
}

function casaFichaSeguro(id){
  const s=id?casa.seguros.find(x=>x.id===id):{id:0,tipo:'hogar',periodo:'anio'};
  if(!s) return;
  const L=(et,html,full)=>'<label style="font-size:12px;color:var(--muted)'+(full?';grid-column:1/-1':'')+'">'+et+html+'</label>';
  let h='';
  if(id){
    const d=s.vence?diasHasta(s.vence):null;
    const pagos=casa.gastos.filter(g=>tipoCasa(g)==='seguro' && ((s.compania&&(g.prov||'').toLowerCase().includes(s.compania.toLowerCase()))||(s.poliza&&(g.notas||'').includes(s.poliza))));
    h+=bloqueF('El seguro',
      filaF('Tipo',escC(TIPOS_SEGURO[s.tipo]||s.tipo))+filaF('Compañía',escC(s.compania||'—'))+
      (s.poliza?filaF('Nº de póliza',escC(s.poliza)):'')+
      (s.prima?filaF('Prima',fmt(s.prima)+' € '+PERIODOS[s.periodo||'anio'].toLowerCase()+' <span class="text-muted">('+fmt(s.prima*(VECES_ANIO[s.periodo||'anio']||1))+' € al año)</span>'):'')+
      (s.vence?filaF('Vence',fmtFecha(s.vence)+(d<0?' <span style="color:var(--danger)">(venció)</span>':' <span class="text-muted">(en '+d+' días)</span>')):'')+
      (s.tel?filaF('Teléfono de asistencia','<a href="tel:'+escC(s.tel)+'">'+escC(s.tel)+'</a>'):'')+
      (s.cubre?filaF('Qué cubre',escC(s.cubre)):'')+(s.notas?filaF('Notas',escC(s.notas)):''));
    if(pagos.length) h+=bloqueF('Pagos apuntados ('+pagos.length+')', pagos.sort((a,b)=>b.fecha.localeCompare(a.fecha)).map(x=>'<tr style="cursor:pointer" onclick="casaFichaGasto('+x.id+')"><td style="padding:5px 0" class="text-muted">'+fmtFecha(x.fecha)+'</td><td style="padding:5px 8px">'+escC(x.desc)+'</td><td style="padding:5px 0;text-align:right" class="text-danger">'+fmt(x.imp)+' €</td></tr>').join(''));
  }
  h+='<div style="font-size:12px;letter-spacing:.06em;text-transform:uppercase;color:var(--muted);margin:'+(id?'18px':'0')+' 0 6px">'+(id?'Cambiar':'Datos del seguro')+'</div><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">'+
    L('Tipo','<select id="fs-tipo" class="casa-sel">'+Object.keys(TIPOS_SEGURO).map(k=>'<option value="'+k+'"'+(k===s.tipo?' selected':'')+'>'+TIPOS_SEGURO[k]+'</option>').join('')+'</select>')+
    L('Compañía','<input type="text" id="fs-comp" value="'+escC(s.compania||'')+'" placeholder="Ej.: Andorrana, Assegurances…">')+
    L('Nº de póliza','<input type="text" id="fs-pol" value="'+escC(s.poliza||'')+'">')+
    L('Vence / se renueva','<input type="date" id="fs-vence" value="'+escC(s.vence||'')+'">')+
    L('Prima (€)','<input type="number" step="0.01" id="fs-prima" value="'+(s.prima||'')+'">')+
    L('Se paga','<select id="fs-per" class="casa-sel">'+['mes','tri','sem','anio'].map(k=>'<option value="'+k+'"'+(k===(s.periodo||'anio')?' selected':'')+'>'+PERIODOS[k]+'</option>').join('')+'</select>')+
    L('Teléfono de asistencia','<input type="text" id="fs-tel" value="'+escC(s.tel||'')+'">',1)+
    L('Qué cubre','<input type="text" id="fs-cubre" value="'+escC(s.cubre||'')+'" placeholder="Ej.: continente y contenido, daños por agua, RC">',1)+
    L('Notas','<input type="text" id="fs-notas" value="'+escC(s.notas||'')+'">',1)+'</div>'+
    '<div style="display:flex;gap:8px;margin-top:14px">'+(id?'<button class="btn btn-secondary" style="color:var(--danger)" onclick="casaBorrar(\'seguros\','+id+',this)">🗑 Borrar</button>':'')+
    '<button class="btn btn-secondary" style="flex:1" onclick="cerrarFicha()">Cerrar</button>'+
    '<button class="btn btn-primary" style="flex:2" onclick="casaGuardarSeguro('+(id||0)+')">Guardar</button></div>';
  abrirFicha(id?'Seguro de '+(TIPOS_SEGURO[s.tipo]||s.tipo).toLowerCase():'Nuevo seguro', h);
}
function casaGuardarSeguro(id){
  const v=k=>document.getElementById(k).value.trim();
  if(!v('fs-comp')) return alert('Pon al menos la compañía.');
  const d={tipo:v('fs-tipo'), compania:v('fs-comp'), poliza:v('fs-pol'), vence:v('fs-vence'), prima:parseFloat(v('fs-prima'))||0,
           periodo:v('fs-per'), tel:v('fs-tel'), cubre:v('fs-cubre'), notas:v('fs-notas')};
  if(id){ Object.assign(casa.seguros.find(x=>x.id===id), d); } else casa.seguros.push(Object.assign({id:Date.now()}, d));
  guardarCasa(); cerrarFicha(); renderCasa();
}
function casaEditarDatos(){
  abrirFicha('Datos de la casa',
    '<div style="display:grid;gap:10px">'+
    '<label style="font-size:12px;color:var(--muted)">Nombre<input type="text" id="cd-nom" value="'+escC(casa.nombre||'')+'"></label>'+
    '<label style="font-size:12px;color:var(--muted)">Dirección<input type="text" id="cd-dir" value="'+escC(casa.direccion||'')+'"></label>'+
    '<label style="font-size:12px;color:var(--muted)">Notas<input type="text" id="cd-not" value="'+escC(casa.notas||'')+'"></label></div>'+
    '<div style="display:flex;gap:8px;margin-top:14px"><button class="btn btn-secondary" style="flex:1" onclick="cerrarFicha()">Cerrar</button>'+
    '<button class="btn btn-primary" style="flex:2" onclick="casa.nombre=document.getElementById(\'cd-nom\').value.trim()||\'Casa de Andorra\';casa.direccion=document.getElementById(\'cd-dir\').value.trim();casa.notas=document.getElementById(\'cd-not\').value.trim();guardarCasa();cerrarFicha();renderCasa()">Guardar</button></div>');
}
