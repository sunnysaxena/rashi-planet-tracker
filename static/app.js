const symbols = {"Sun":"☉","Moon":"☽","Mars":"♂","Mercury":"☿","Jupiter":"♃","Venus":"♀","Saturn":"♄","Rahu (Mean)":"☊","Ketu (Mean)":"☋"};
const rashiNames = ["Aries (Mesha)","Taurus (Vrishabha)","Gemini (Mithuna)","Cancer (Karka)","Leo (Simha)","Virgo (Kanya)","Libra (Tula)","Scorpio (Vrishchika)","Sagittarius (Dhanu)","Capricorn (Makara)","Aquarius (Kumbha)","Pisces (Meena)"];
const rashiShort = ["Mesha","Vrishabha","Mithuna","Karka","Simha","Kanya","Tula","Vrishchika","Dhanu","Makara","Kumbha","Meena"];
const rashiGlyphs = ["♈","♉","♊","♋","♌","♍","♎","♏","♐","♑","♒","♓"];
const $ = id => document.getElementById(id);
let latestPositions = [];
let selectedPlanet = null;
let savedBirthChart = null;
let savedCurrentChart = null;
let selectedBirthChart = "birth";
let selectedRashiIndex = null;

function localInputValue(){
  const now = new Date(), offset = now.getTimezoneOffset()*60000;
  return new Date(now-offset).toISOString().slice(0,16);
}
// Pause/resume the lightweight CSS animation by clicking the cosmic illustration.
(function setupCosmicMotion(){
  const illustration=document.getElementById('cosmicIllustration');
  if(!illustration)return;
  let playing=localStorage.getItem('rashi-cosmic-motion')!=='off';
  const apply=()=>{
    const paused=!playing||document.hidden;
    document.body.classList.toggle('motion-paused',paused);
    illustration.setAttribute('aria-pressed',String(!playing));
    illustration.setAttribute('aria-label',playing?'Pause cosmic animation':'Resume cosmic animation');
    illustration.title=playing?'Click to pause cosmic animation':'Click to resume cosmic animation';
  };
  const toggle=()=>{playing=!playing;localStorage.setItem('rashi-cosmic-motion',playing?'on':'off');apply();};
  illustration.addEventListener('click',toggle);
  illustration.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();toggle();}});
  document.addEventListener('visibilitychange',apply);
  apply();
})();

async function checkEphemerisHealth(){
  const pill=$('ephemerisStatus');if(!pill)return;
  try{
    const response=await fetch('/api/health');
    const data=await response.json();
    pill.classList.toggle('ephemeris-error',!response.ok||!data.ephemeris_available);
    pill.querySelector('b').textContent=data.ephemeris_available?'EPHEMERIS ACTIVE':'EPHEMERIS ISSUE';
    pill.querySelector('small').textContent=data.ephemeris_available?'Swiss Ephemeris · '+(data.ephemeris_version||'Ready'):(data.message||'Check installation');
  }catch(error){
    pill.classList.add('ephemeris-error');
    pill.querySelector('b').textContent='EPHEMERIS UNAVAILABLE';
    pill.querySelector('small').textContent='Cannot reach calculation service';
  }
}

function setDefaults(){
  $("datetime").value = localInputValue();
  const today = new Date(), end = today.toISOString().slice(0,10);
  const startDate = new Date(today); startDate.setDate(startDate.getDate()-90);
  $("endDate").value = end; $("startDate").value = startDate.toISOString().slice(0,10);
}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}
function planetClass(name){return name.startsWith("Rahu")||name.startsWith("Ketu")?"node":name.toLowerCase();}
async function loadPositions(){
  $("status").innerHTML='<span class="status-dot"></span> Calculating sidereal planetary positions…';
  $("calculateBtn").disabled=true;
  try{
    const params=new URLSearchParams({datetime:$("datetime").value,timezone:$("timezone").value});
    const response=await fetch(`/api/positions?${params}`), data=await response.json();
    if(!response.ok) throw new Error(data.error||"Could not calculate positions.");
    latestPositions=data.positions; renderPositions(latestPositions);
    $("status").innerHTML=`<span class="status-dot"></span> Calculated for ${escapeHtml(new Date(data.datetime_local).toLocaleString())} · ${escapeHtml(data.ayanamsa)} ayanamsa`;
    loadDurations(params);
  }catch(err){$("status").textContent=err.message;}
  finally{$("calculateBtn").disabled=false;}
}
function renderPositions(positions){
  $("planetGrid").innerHTML=positions.map(p=>`
    <article class="planet-card ${selectedPlanet===p.planet?'selected':''}" data-planet="${escapeHtml(p.planet)}" tabindex="0" role="button" aria-label="Highlight ${escapeHtml(p.planet)} on zodiac wheel">
      <div class="planet-top"><div><div class="planet-name">${escapeHtml(p.planet)}</div><div class="sanskrit">${escapeHtml(p.sanskrit)}</div></div><div class="planet-visual ${planetClass(p.planet)}">${symbols[p.planet]||"✦"}</div></div>
      <div class="rashi-name">${escapeHtml(p.rashi)}</div><div class="degree">${escapeHtml(p.formatted)}</div>
      <div class="planet-meta"><span>Longitude ${Number(p.longitude).toFixed(3)}°</span><span class="motion ${p.motion==="Retrograde"?"retro":""}">${escapeHtml(p.motion)}</span></div>
    </article>`).join("");
  document.querySelectorAll(".planet-card").forEach(card=>{
    const select=()=>{selectedPlanet=card.dataset.planet;renderPositions(positions);drawWheel(positions);};
    card.addEventListener("click",select);
    card.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();select();}});
  });
  const grouped=Array.from({length:12},()=>[]);
  positions.forEach(p=>grouped[p.sign_index].push(p.planet.replace(" (Mean)","")));
  $("rashiGrid").innerHTML=rashiNames.map((name,i)=>`
    <article class="rashi-card"><span class="rashi-glyph">${rashiGlyphs[i]}</span><div class="rashi-title">${escapeHtml(name)}<span class="rashi-number">${String(i+1).padStart(2,"0")}</span></div>
    <div class="placements">${grouped[i].length?grouped[i].map(p=>`<span class="chip">${escapeHtml(p)}</span>`).join(""):'<span class="no-planet">No planets currently</span>'}</div></article>`).join("");
  drawWheel(positions);

}
function readableDate(value){
  if(!value)return "Not available";
  return new Date(value).toLocaleString(undefined,{year:"numeric",month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"});
}
function durationLabel(seconds){
  if(seconds===null||seconds===undefined)return "Not available";
  let mins=Math.max(0,Math.floor(seconds/60)),days=Math.floor(mins/1440);mins%=1440;
  const hours=Math.floor(mins/60),minutes=mins%60;
  const parts=[];if(days)parts.push(`${days}d`);if(hours||days)parts.push(`${hours}h`);parts.push(`${minutes}m`);
  return parts.join(" ");
}
async function loadDurations(positionParams){
  $("stayGrid").innerHTML='<div class="empty">Calculating sign entry and next exit…</div>';
  try{
    const response=await fetch(`/api/rashi-duration?${positionParams}`);
    const data=await response.json();
    if(!response.ok)throw new Error(data.error||"Could not calculate Rashi stay duration.");
    $("stayGrid").innerHTML=data.durations.map(item=>`
      <article class="stay-card">
        <div class="stay-top"><div><b>${escapeHtml(item.planet)}</b><small>${escapeHtml(item.sanskrit)}</small></div><span class="stay-sign">${escapeHtml(item.rashi)}</span></div>
        <div class="stay-stat"><small>TIME IN THIS RASHI</small><strong>${escapeHtml(durationLabel(item.time_in_rashi_seconds))}</strong></div>
        <div class="stay-progress"><span style="width:${item.total_stay_seconds?Math.max(2,Math.min(100,item.time_in_rashi_seconds/item.total_stay_seconds*100)):0}%"></span></div>
        <div class="stay-dates"><div><small>Entered</small><span>${escapeHtml(readableDate(item.entered_at))}</span></div><div><small>Next Rashi change</small><span>${escapeHtml(readableDate(item.exits_at))}</span></div></div>
        <div class="stay-remaining"><span>Estimated time remaining</span><b>${escapeHtml(durationLabel(item.time_remaining_seconds))}</b></div>
      </article>`).join("");
  }catch(err){$("stayGrid").innerHTML=`<div class="empty">${escapeHtml(err.message)}</div>`;}
}
function setTheme(theme){
  document.documentElement.dataset.theme=theme;
  $("sunThemeBtn").classList.toggle("active",theme==="sun");
  $("moonThemeBtn").classList.toggle("active",theme==="moon");
  document.querySelector('meta[name="theme-color"]').content=theme==="sun"?"#f4ead8":"#f4f6fa";
  try{localStorage.setItem("rashi-theme",theme);}catch(e){}
}
$("sunThemeBtn").addEventListener("click",()=>setTheme("sun"));
$("moonThemeBtn").addEventListener("click",()=>setTheme("moon"));
try{setTheme(localStorage.getItem("rashi-theme")||"moon");}catch(e){setTheme("moon");}

function polar(cx,cy,r,deg){const a=(deg-90)*Math.PI/180;return [cx+r*Math.cos(a),cy+r*Math.sin(a)];}
function ringSector(cx,cy,r1,r2,start,end){
  const a=polar(cx,cy,r2,start),b=polar(cx,cy,r2,end),c=polar(cx,cy,r1,end),d=polar(cx,cy,r1,start);
  return `M ${a[0]} ${a[1]} A ${r2} ${r2} 0 0 1 ${b[0]} ${b[1]} L ${c[0]} ${c[1]} A ${r1} ${r1} 0 0 0 ${d[0]} ${d[1]} Z`;
}
function drawWheel(positions){
  const svg=$("zodiacWheel"); if(!svg)return;
  if(!svg.dataset.rashiClickBound){
    const selectSector=event=>{
      const sector=event.target.closest("[data-rashi-index]");
      if(!sector)return;
      selectedRashiIndex=Number(sector.dataset.rashiIndex);
      drawWheel(latestPositions);
    };
    svg.addEventListener("click",selectSector);
    svg.addEventListener("keydown",event=>{if((event.key==="Enter"||event.key===" ")&&event.target.matches("[data-rashi-index]")){event.preventDefault();selectSector(event);}});
    svg.dataset.rashiClickBound="1";
  }
  const cx=320,cy=320,outer=286,inner=204,labelR=246,markerR=164;
  const signFills=["#1b3557","#203b60"];
  const colors=["#f3c879","#dceaff","#f08f70","#8ed9dc","#c8a8f0","#c6d5ed","#e9bd75","#bca2eb","#80d3e0"];
  let out=`<defs>
    <radialGradient id="wheelBg" cx="48%" cy="42%" r="68%"><stop offset="0" stop-color="#142944"/><stop offset=".72" stop-color="#0b1b31"/><stop offset="1" stop-color="#071426"/></radialGradient>
    <linearGradient id="rim" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f2d69d"/><stop offset=".5" stop-color="#8dcbd6"/><stop offset="1" stop-color="#c99b63"/></linearGradient>
    <filter id="markerGlow" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="4" result="blur"/><feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <filter id="softShadow" x="-30%" y="-30%" width="160%" height="160%"><feDropShadow dx="0" dy="2" stdDeviation="2" flood-color="#020916" flood-opacity=".55"/></filter>
  </defs>`;
  out+=`<circle cx="${cx}" cy="${cy}" r="302" fill="none" stroke="url(#rim)" stroke-opacity=".58" stroke-width="1.5"/>
    <circle cx="${cx}" cy="${cy}" r="294" fill="none" stroke="#d9c18d" stroke-opacity=".24" stroke-width="1" stroke-dasharray="1 5"/>
    <circle cx="${cx}" cy="${cy}" r="${outer}" fill="url(#wheelBg)" stroke="url(#rim)" stroke-width="2"/>`;
  // Degree ticks around the outer rim.
  for(let d=0;d<360;d+=5){
    const major=d%30===0,[x1,y1]=polar(cx,cy,outer-2,d),[x2,y2]=polar(cx,cy,outer-(major?13:6),d);
    out+=`<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${major?'#f1d7a2':'#a9c5d8'}" stroke-opacity="${major?'.85':'.34'}" stroke-width="${major?1.5:.8}"/>`;
  }
  for(let i=0;i<12;i++){
    const start=i*30,end=(i+1)*30,mid=start+15,[tx,ty]=polar(cx,cy,labelR,mid);
    out+=`<path class="wheel-rashi-sector ${selectedRashiIndex===i?'is-selected':''}" data-rashi-index="${i}" tabindex="0" role="button" aria-label="Select ${rashiShort[i]} Rashi" d="${ringSector(cx,cy,inner,outer,start,end)}" fill="${signFills[i%2]}" stroke="${selectedRashiIndex===i?'#f3c879':'#7dcbd9'}" stroke-opacity="${selectedRashiIndex===i?'.95':'.35'}" stroke-width="${selectedRashiIndex===i?3:1.1}"><title>${rashiNames[i]} · select to inspect</title></path>`;
    const [bx,by]=polar(cx,cy,inner,start);
    out+=`<line x1="${cx}" y1="${cy}" x2="${bx}" y2="${by}" stroke="#9bd9e3" stroke-opacity=".38" stroke-width="1"/>`;
    // Constellation-like line art is decorative, not a measured star chart.
    const starAngles=[start+5,start+12,start+20,start+26];
    const starRadii=[inner-20,inner-48,inner-30,inner-55];
    const pts=starAngles.map((a,j)=>polar(cx,cy,starRadii[j],a));
    out+=`<path d="M ${pts[0][0]} ${pts[0][1]} L ${pts[1][0]} ${pts[1][1]} L ${pts[2][0]} ${pts[2][1]} L ${pts[3][0]} ${pts[3][1]}" fill="none" stroke="#9bd5e4" stroke-opacity=".32" stroke-width="1.15"/>`;
    pts.forEach(([x,y],j)=>out+=`<circle cx="${x}" cy="${y}" r="${j===1?2.5:1.8}" fill="#d7edf0" opacity=".82"/>`);
    out+=`<text x="${tx}" y="${ty-8}" fill="#f4d9a7" stroke="#142a45" stroke-width=".5" paint-order="stroke" text-anchor="middle" font-size="29" font-family="'Segoe UI Symbol','Noto Sans Symbols 2',serif">${rashiGlyphs[i]}&#xfe0e;</text>
      <text x="${tx}" y="${ty+16}" fill="#d1deed" text-anchor="middle" font-size="10" letter-spacing=".35" font-family="'DM Sans',sans-serif">${rashiShort[i]}</text>`;
  }
  out+=`<circle cx="${cx}" cy="${cy}" r="${inner-2}" fill="url(#wheelBg)" stroke="#e1c58f" stroke-opacity=".62" stroke-width="1.4"/>
    <circle cx="${cx}" cy="${cy}" r="${inner-16}" fill="none" stroke="#72cbd9" stroke-opacity=".16" stroke-dasharray="2 8"/>
    <circle cx="${cx}" cy="${cy}" r="116" fill="none" stroke="#e2c58e" stroke-opacity=".16" stroke-width="1"/>
    <circle cx="${cx}" cy="${cy}" r="4" fill="#e9c783"/>
    <text x="${cx}" y="${cy-35}" text-anchor="middle" fill="#e9c783" font-size="13" letter-spacing="3" font-family="Manrope">LAHIRI</text>
    <text x="${cx}" y="${cy+3}" text-anchor="middle" fill="#f5f0e5" font-size="31" font-weight="800" letter-spacing="1" font-family="Manrope">RASHI</text>
    <text x="${cx}" y="${cy+28}" text-anchor="middle" fill="#a8bbd0" font-size="11" letter-spacing="1.4" font-family="DM Sans">SIDEREAL ZODIAC</text>`;
  (positions||[]).forEach((p,i)=>{
    const angle=Number(p.longitude),active=selectedPlanet===p.planet;
    const radius=markerR+(i%3)*13,[x,y]=polar(cx,cy,radius,angle);
    const labelRadius=radius-19,[lx,ly]=polar(cx,cy,labelRadius,angle);
    const name=p.planet.replace(" (Mean)","");
    const labelWidth=Math.max(34,name.length*5.4+13);
    out+=`<line x1="${cx}" y1="${cy}" x2="${x}" y2="${y}" stroke="${colors[i%colors.length]}" stroke-opacity="${active?'.9':'.32'}" stroke-width="${active?2.1:1}"/>`;
    out+=`<circle cx="${x}" cy="${y}" r="${active?9.5:7}" fill="${colors[i%colors.length]}" stroke="#071426" stroke-width="2.4" ${active?'filter="url(#markerGlow)"':''}><title>${escapeHtml(p.planet)} · ${angle.toFixed(3)}°</title></circle>`;
    out+=`<g filter="url(#softShadow)"><rect x="${lx-labelWidth/2}" y="${ly-9}" width="${labelWidth}" height="17" rx="8.5" fill="#08182b" fill-opacity=".94" stroke="${colors[i%colors.length]}" stroke-opacity=".72" stroke-width=".8"/><text x="${lx}" y="${ly+2.8}" text-anchor="middle" fill="#f4f0e8" font-size="8.5" font-weight="600" font-family="DM Sans">${escapeHtml(name)}</text></g>`;
  });
  svg.setAttribute("viewBox","0 0 640 640");
  svg.innerHTML=out;
  const info=$("wheelRashiInfo");
  if(info){
    if(selectedRashiIndex===null){info.textContent="Select any Rashi sector to see its planetary placements.";}
    else{
      const inSign=(positions||[]).filter(p=>Number(p.sign_index)===selectedRashiIndex);
      info.innerHTML=`<strong>${escapeHtml(rashiNames[selectedRashiIndex])}</strong><span>${inSign.length?inSign.map(p=>`${escapeHtml(p.planet.replace(" (Mean)",""))} · ${escapeHtml(p.formatted)}`).join(" &nbsp; | &nbsp; "):"No planets currently placed in this Rashi."}</span>`;
    }
  }
}

function shortPlanet(name){
  return name.replace(" (Mean)","").replace("Mercury","Merc").replace("Jupiter","Jup").replace("Saturn","Sat");
}
function makeChandraChart(chart){
  const moon=chart.positions.find(p=>p.planet==="Moon");
  const moonSign=moon.sign_index;
  return {...chart, chart_type:"Chandra Kundli", lagna:{...chart.lagna,sign_index:moonSign,rashi:rashiNames[moonSign]},
    positions:chart.positions.map(p=>({...p,house:((p.sign_index-moonSign+12)%12)+1}))};
}
function renderKundli(chart,targetId="kundliChart"){
  const groups=Array.from({length:12},()=>[]);
  chart.positions.forEach(p=>groups[p.house-1].push(shortPlanet(p.planet)));
  // Spacious North Indian layout. Every planet is rendered on its own line
  // and abbreviated consistently so labels remain inside their house.
  const housePoints=[[380,118],[198,105],[115,218],[198,300],[115,382],[198,495],[380,482],[562,495],[645,382],[562,300],[645,218],[562,105]];
  const signs=Array.from({length:12},(_,i)=>rashiShort[(chart.lagna.sign_index+i)%12]);
  let out=`<svg viewBox="0 0 760 600" role="img" aria-label="North Indian ${chart.chart_type||"birth"} Rashi chart" xmlns="http://www.w3.org/2000/svg">
    <rect x="20" y="20" width="720" height="560" rx="5" class="kundli-frame"/>
    <path d="M20 20 L740 580 M740 20 L20 580 M380 20 L740 300 L380 580 L20 300 Z" class="kundli-lines"/>
    <path d="M20 20 L380 300 L740 20 M740 580 L380 300 L20 580" class="kundli-inner-lines"/>
    <circle cx="380" cy="300" r="3" class="kundli-center"/>
  `;
  housePoints.forEach((pt,i)=>{
    const [x,y]=pt, planets=groups[i], count=planets.length;
    const font=count>5?10.5:count>3?11.5:13;
    const lineHeight=count>5?13:15;
    const total=count*lineHeight;
    const startY=y+24-total/2+lineHeight/2;
    const label=`<text x="${x}" y="${y-35}" text-anchor="middle" class="kundli-house">${i+1}${i===0?' · Lagna':''}</text>
      <text x="${x}" y="${y-17}" text-anchor="middle" class="kundli-sign">${escapeHtml(signs[i])}</text>`;
    const planetLines=planets.length?planets.map((name,j)=>`<text x="${x}" y="${startY+j*lineHeight}" text-anchor="middle" class="kundli-planets" style="font-size:${font}px">${escapeHtml(name)}</text>`).join(""):`<text x="${x}" y="${y+24}" text-anchor="middle" class="kundli-empty">—</text>`;
    out+=`<g>${label}${planetLines}</g>`;
  });
  out+='</svg>';
  const target=$(targetId); if(target)target.innerHTML=out;
}
function showBirthChart(type){
  if(!savedBirthChart)return;
  selectedBirthChart=type;
  document.querySelectorAll('[data-birth-chart]').forEach(btn=>btn.classList.toggle('active',btn.dataset.birthChart===type));
  let chart, purpose='D1 · Birth Rashi chart using the natal Ascendant.';
  if(type==='moon'){
    chart=makeChandraChart(savedBirthChart);
    purpose='Chandra Kundli · Whole-sign houses counted from the birth Moon Rashi.';
  }else if(type==='birth'){
    chart=savedBirthChart;
  }else{
    chart=savedBirthChart.divisional_charts?.[type];
    purpose=chart?.purpose||'Parashari divisional chart.';
  }
  if(!chart){$('birthStatus').textContent=`${type} chart data is unavailable. Recalculate the birth chart.`;return;}
  renderKundli(chart,'kundliChart');
  $('birthChartCaption').textContent=type==='moon'?'Whole-sign houses counted from the birth Moon Rashi':`Whole-sign houses counted from ${type==='birth'?'birth Lagna':`${type} Lagna (${chart.lagna.rashi})`}`;
  $('vargaPurpose').textContent=purpose;
  $('d60Warning').hidden=type!=='D60';
}
document.querySelectorAll('[data-birth-chart]').forEach(btn=>btn.addEventListener('click',()=>showBirthChart(btn.dataset.birthChart)));
function renderBirthComparison(transits){
  if(!savedBirthChart||!transits)return;
  const natal=savedBirthChart.positions;
  const rows=natal.map(n=>{
    const t=transits.find(x=>x.planet===n.planet);
    const changed=t&&t.sign_index!==n.sign_index;
    return `<tr><td>${escapeHtml(n.planet)}</td><td>${escapeHtml(n.rashi)}</td><td>${escapeHtml(n.nakshatra.name)} · Pada ${n.nakshatra.pada}</td><td>${n.house}</td><td>${escapeHtml(t?.rashi||'—')}</td><td><span class="compare-state ${changed?'changed':'same'}">${changed?'Different Rashi':'Same Rashi'}</span></td></tr>`;
  }).join('');
  $('comparisonTable').innerHTML=`<div class="table-scroll"><table class="birth-table"><thead><tr><th>Planet</th><th>Birth Rashi</th><th>Birth Nakshatra</th><th>Birth house</th><th>Current Rashi</th><th>Comparison</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}
function saveFormValues(prefix,ids){
  try{const data={};ids.forEach(id=>data[id]=$(id).value);localStorage.setItem(prefix,JSON.stringify(data));}catch(e){}
}
function restoreFormValues(prefix,ids){
  try{const data=JSON.parse(localStorage.getItem(prefix)||'{}');ids.forEach(id=>{if(data[id]!==undefined&&$(id))$(id).value=data[id];});}catch(e){}
}
const birthFields=['birthDatetime','birthTimezone','birthPlace','birthLatitude','birthLongitude'];
const currentFields=['currentDatetime','currentTimezone','currentPlace','currentLatitude','currentLongitude'];
function renderShadbala(data){
  if(!data||!Array.isArray(data.planets))return;
  const rows=data.planets;
  $('shadbalaSummary').innerHTML=`<div><strong>${rows.length}</strong><span>Classical planets scored</span></div><div><strong>6</strong><span>Strength components</span></div><div><strong>60</strong><span>Virupas per Rupa</span></div>`;
  const keys=[['sthana','Sthana'],['dig','Dig'],['kala','Kala'],['cheshta','Cheshta'],['naisargika','Naisargika'],['drik','Drik']];
  $('shadbalaTable').innerHTML=`<div class="table-scroll"><table class="birth-table shadbala-table"><thead><tr><th>Planet</th><th>Sthana</th><th>Dig</th><th>Kala</th><th>Cheshta</th><th>Naisargika</th><th>Drik</th><th>Total Rupas</th><th>Required</th><th>Status</th></tr></thead><tbody>${rows.map((p,i)=>`<tr class="shadbala-row" data-shadbala-index="${i}" tabindex="0"><td><strong>${escapeHtml(p.planet)}</strong></td>${keys.map(([k])=>`<td>${Number(p.components[k]).toFixed(1)}</td>`).join('')}<td><strong>${Number(p.total_rupas).toFixed(2)}</strong></td><td>${Number(p.required_rupas).toFixed(1)}</td><td><span class="shadbala-status ${p.ratio_percent>=100?'meets':'below'}">${p.ratio_percent>=100?'Meets':'Below'}</span></td></tr>`).join('')}</tbody></table></div>`;
  const show=i=>{const p=rows[i];if(!p)return;const labels={uchcha:'Uchcha',saptavargaja:'Saptavargaja',ojhayugma:'Ojhayugma',kendradi:'Kendrādi',drekkana:'Drekkana',nathonnata:'Nathonnata',paksha:'Paksha',tribhaga:'Tribhaga',vara:'Vara lord',hora:'Hora lord',ayana:'Ayana'};$('shadbalaDetails').innerHTML=`<div class="shadbala-detail-head"><h4>${escapeHtml(p.planet)} · Component breakdown</h4><strong>${p.total_rupas.toFixed(2)} Rupas · ${p.ratio_percent.toFixed(1)}% of minimum</strong></div><div class="shadbala-detail-grid">${keys.map(([k,label])=>`<div><span>${label}</span><b>${p.components[k].toFixed(2)} Virupas</b></div>`).join('')}</div><h5>Sthana Bala details</h5><div class="shadbala-detail-grid">${Object.entries(p.subcomponents).map(([k,v])=>`<div><span>${labels[k]||k}</span><b>${Number(v).toFixed(2)}</b></div>`).join('')}</div><h5>Seven-varga dignity scores</h5><div class="shadbala-detail-grid">${p.varga_detail.map(v=>`<div><span>${v.division}</span><b>${v.points.toFixed(1)}</b></div>`).join('')}</div><h5>Aspect contributions</h5><p>${p.aspect_detail.length?p.aspect_detail.map(a=>`${escapeHtml(a.from)} ${a.virupas>0?'+':''}${a.virupas.toFixed(1)}`).join(' · '):'No qualifying close aspects under the selected orb.'}</p>`;};
  document.querySelectorAll('.shadbala-row').forEach(row=>{const select=()=>{document.querySelectorAll('.shadbala-row').forEach(r=>r.classList.toggle('selected',r===row));show(Number(row.dataset.shadbalaIndex));};row.addEventListener('click',select);row.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select();}});});
  if(rows.length)show(0);
  $('shadbalaNote').textContent=data.note;
}


async function loadSaturnPeriods(){
  if(!savedBirthChart)return;
  const moon=savedBirthChart.positions.find(p=>p.planet==='Moon');
  if(!moon)return;
  const observation=$('currentDatetime').value||localInputValue();
  const timezone=$('currentTimezone').value.trim()||$('birthTimezone').value.trim()||'Asia/Kolkata';
  $('saturnTrackerStatus').textContent='Calculating Saturn sign transitions and retrograde re-entries…';
  $('saturnTrackerSummary').innerHTML='';$('saturnTrackerTimeline').innerHTML='';
  try{
    const response=await fetch('/api/saturn-periods',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({moon_longitude:moon.longitude,datetime:observation,timezone})});
    const data=await response.json();if(!response.ok)throw new Error(data.error||'Could not calculate Saturn periods.');
    const active=data.active;
    $('saturnTrackerSummary').innerHTML=`<div class="saturn-stat"><small>NATAL MOON RASHI</small><strong>${escapeHtml(data.moon_rashi)}</strong></div><div class="saturn-stat"><small>SATURN RASHI</small><strong>${escapeHtml(data.saturn_rashi)}</strong></div><div class="saturn-stat"><small>STATUS AT SELECTED DATE</small><strong class="${active?'saturn-active':'saturn-clear'}">${active?`${escapeHtml(active.kind)} · ${escapeHtml(active.phase)}`:'No Sade Sati / Dhaiya'}</strong></div>`;
    $('saturnTrackerStatus').textContent=`Calculated for ${new Date(data.observation).toLocaleString()} · 30-year window · Lahiri sidereal.`;
    if(!data.periods.length){$('saturnTrackerTimeline').innerHTML='<div class="empty">No Sade Sati or Dhaiya intervals found in this calculation window.</div>';return;}
    $('saturnTrackerTimeline').innerHTML=data.periods.map(period=>`<article class="saturn-period ${period.active?'active':''}"><div class="saturn-period-top"><span class="saturn-kind ${period.kind==='Sade Sati'?'sade':'dhaiya'}">${escapeHtml(period.kind)}</span>${period.active?'<span class="saturn-now">ACTIVE</span>':''}</div><h4>${escapeHtml(period.phase)}</h4><p>${escapeHtml(period.saturn_sign)}</p><div class="saturn-period-dates">${formatDashaDate(period.start)} – ${formatDashaDate(period.end)}</div><small>${escapeHtml(period.explanation)}</small></article>`).join('');
  }catch(err){$('saturnTrackerStatus').textContent=err.message;}
}

const rashiSpiritualGuides=[
  {lord:'Mars (Mangal)',worship:'Lord Hanuman or Lord Shiva',day:'Tuesday (Mangalwar)'},
  {lord:'Venus (Shukra)',worship:'Goddess Lakshmi',day:'Friday (Shukrawar)'},
  {lord:'Mercury (Budh)',worship:'Lord Ganesha or Lord Vishnu',day:'Wednesday (Budhwar)'},
  {lord:'Moon (Chandra)',worship:'Lord Shiva',day:'Monday (Somwar)'},
  {lord:'Sun (Surya)',worship:'Lord Surya or Lord Shiva',day:'Sunday (Ravivar)'},
  {lord:'Mercury (Budh)',worship:'Lord Ganesha or Lord Vishnu',day:'Wednesday (Budhwar)'},
  {lord:'Venus (Shukra)',worship:'Goddess Lakshmi',day:'Friday (Shukrawar)'},
  {lord:'Mars (Mangal)',worship:'Lord Hanuman or Lord Shiva',day:'Tuesday (Mangalwar)'},
  {lord:'Jupiter (Guru)',worship:'Lord Vishnu or Brihaspati',day:'Thursday (Guruvar)'},
  {lord:'Saturn (Shani)',worship:'Lord Shiva, Lord Hanuman, or Shani Dev',day:'Saturday (Shanivar)'},
  {lord:'Saturn (Shani)',worship:'Lord Shiva, Bhairav, or Shani Dev',day:'Saturday (Shanivar)'},
  {lord:'Jupiter (Guru)',worship:'Lord Vishnu or Brihaspati',day:'Thursday (Guruvar)'}
];
function rashiGuideMarkup(moonRashi){
  const index=rashiNames.findIndex(name=>name===moonRashi);
  if(index<0)return '';
  const guide=rashiSpiritualGuides[index];
  return `<div class="rashi-guide-card"><small>YOUR JANMA RASHI · TRADITIONAL GUIDE</small><strong>${escapeHtml(moonRashi)}</strong><span><b>Rashi lord:</b> ${escapeHtml(guide.lord)}</span><span><b>Traditional worship:</b> ${escapeHtml(guide.worship)}</span><span><b>Associated weekday:</b> ${escapeHtml(guide.day)}</span><em>These are traditional associations and optional worship suggestions. Practices may vary by family, region and sampradaya.</em></div>`;
}

async function calculateBirthChart(){
  const payload={datetime:$('birthDatetime').value,timezone:$('birthTimezone').value.trim(),latitude:$('birthLatitude').value,longitude:$('birthLongitude').value};
  if(!payload.datetime||!payload.timezone||payload.latitude===''||payload.longitude===''){$('birthStatus').textContent='Please enter birth date/time, time zone, latitude and longitude.';return;}
  saveFormValues('rashi-birth-details',birthFields);
  $('birthCalculateBtn').disabled=true;$('birthStatus').textContent='Calculating Janma Kundli and Chandra Kundli with Swiss Ephemeris…';
  try{
    const response=await fetch('/api/birth-chart',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    const chart=await response.json();if(!response.ok)throw new Error(chart.error||'Birth chart calculation failed.');
    savedBirthChart=chart;
    $('birthSummary').hidden=false;$('birthSummary').innerHTML=`<div><small>LAGNA</small><strong>${escapeHtml(chart.lagna.rashi)}</strong><span>${chart.lagna.degree}° ${chart.lagna.minute}' · ${escapeHtml(chart.lagna.nakshatra.name)}</span></div><div><small>MOON RASHI</small><strong>${escapeHtml(chart.moon_rashi)}</strong><span>Janma Rashi</span></div><div><small>BIRTH DETAILS</small><strong>${escapeHtml($('birthPlace').value||'Birthplace coordinates')}</strong><span>${escapeHtml(new Date(chart.birth_datetime).toLocaleString())}</span></div>${rashiGuideMarkup(chart.moon_rashi)}`;
    $('birthResults').hidden=false;$('birthComparison').hidden=false;showBirthChart(selectedBirthChart);renderLifeAnalysis(selectedLifeTab);$('lifeAnalysisStatus').textContent='Life analysis generated from your saved birth chart and relevant divisional charts.';
    $('birthPlanetTable').innerHTML=`<div class="table-scroll"><table class="birth-table"><thead><tr><th>Planet</th><th>Rashi</th><th>Degree</th><th>Nakshatra</th><th>House</th><th>Motion</th></tr></thead><tbody>${chart.positions.map(p=>`<tr><td>${escapeHtml(p.planet)}</td><td>${escapeHtml(p.rashi)}</td><td>${escapeHtml(p.formatted)}</td><td>${escapeHtml(p.nakshatra.name)} · ${p.nakshatra.pada}</td><td>${p.house}</td><td>${escapeHtml(p.motion)}</td></tr>`).join('')}</tbody></table></div>`;
    renderShadbala(chart.shadbala);
    await loadSaturnPeriods();
    if(savedCurrentChart)renderBirthComparison(savedCurrentChart.positions);
    $('birthStatus').textContent='Birth chart calculated · Lahiri sidereal · Whole-sign houses. Both Janma Kundli and Chandra Kundli are ready.';
    generateLifeInsights();
  }catch(err){$('birthStatus').textContent=err.message;}
  finally{$('birthCalculateBtn').disabled=false;}
}
$('birthCalculateBtn').addEventListener('click',calculateBirthChart);
function setCurrentTime(){
  $('currentDatetime').value=localInputValue();
  $('currentTimezone').value=$('timezone').value||'Asia/Kolkata';
}
async function calculateCurrentChart(){
  const payload={datetime:$('currentDatetime').value,timezone:$('currentTimezone').value.trim(),latitude:$('currentLatitude').value,longitude:$('currentLongitude').value};
  if(!payload.datetime||!payload.timezone||payload.latitude===''||payload.longitude===''){$('currentChartStatus').textContent='Enter observation date/time, time zone, latitude and longitude.';return;}
  saveFormValues('rashi-current-location',currentFields);
  $('currentChartBtn').disabled=true;$('currentChartStatus').textContent='Calculating current Lagna and planetary houses…';
  try{
    const response=await fetch('/api/current-chart',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
    const chart=await response.json();if(!response.ok)throw new Error(chart.error||'Current chart calculation failed.');
    savedCurrentChart=chart;
    $('currentChartResults').hidden=false;
    renderKundli(chart,'currentKundliChart');
    $('currentChartCaption').textContent=`Whole-sign houses from current Lagna · ${escapeHtml(chart.lagna.rashi)} · ${escapeHtml(new Date(chart.birth_datetime).toLocaleString())}`;
    $('currentPlanetTable').innerHTML=`<div class="table-scroll"><table class="birth-table"><thead><tr><th>Planet</th><th>Rashi</th><th>Degree</th><th>Nakshatra</th><th>Current house</th><th>Motion</th></tr></thead><tbody>${chart.positions.map(p=>`<tr><td>${escapeHtml(p.planet)}</td><td>${escapeHtml(p.rashi)}</td><td>${escapeHtml(p.formatted)}</td><td>${escapeHtml(p.nakshatra.name)} · ${p.nakshatra.pada}</td><td>${p.house}</td><td>${escapeHtml(p.motion)}</td></tr>`).join('')}</tbody></table></div>`;
    $('currentChartStatus').textContent=`Current chart calculated for ${escapeHtml($('currentPlace').value||'selected coordinates')} · ${escapeHtml(chart.lagna.rashi)} Lagna · Lahiri sidereal.`;
    if(savedBirthChart){$('birthComparison').hidden=false;renderBirthComparison(chart.positions);await loadSaturnPeriods();renderLifeAnalysis(selectedLifeTab);}
    generateLifeInsights();
  }catch(err){$('currentChartStatus').textContent=err.message;}
  finally{$('currentChartBtn').disabled=false;}
}
$('currentNowBtn').addEventListener('click',setCurrentTime);
$('currentChartBtn').addEventListener('click',calculateCurrentChart);
function formatDashaDate(value){
  const d=new Date(value);
  return Number.isNaN(d.getTime())?'Date unavailable':d.toLocaleDateString(undefined,{day:'2-digit',month:'short',year:'numeric'});
}
function dashaHouseTone(house){
  if(!house)return 'House context unavailable';
  if([1,4,5,9,10,11].includes(house))return 'Potentially supportive house themes';
  if([6,8,12].includes(house))return 'More demanding or transformative themes';
  if([3,7].includes(house))return 'Effort-led or mixed themes';
  return 'Resources, family and values themes';
}
function renderDashaTimeline(){
  const data=savedBirthChart?.vimshottari_dasha;
  if(!data||!savedCurrentChart){$('dashaPanel').hidden=true;return;}
  const reference=new Date(savedCurrentChart.birth_datetime);
  const refTime=reference.getTime();
  const periods=data.periods||[];
  const antardashaCount=periods.reduce((total,period)=>total+(period.antardashas||[]).length,0);
  const pratyantardashaCount=periods.reduce((total,period)=>total+(period.antardashas||[]).reduce((subTotal,antar)=>subTotal+(antar.pratyantardashas||[]).length,0),0);
  $('dashaSummary').innerHTML=`<div class="dasha-summary-heading"><strong>Dasha calculation summary</strong><span>Generated periods in this chart</span></div><div class="dasha-count-grid"><div><strong>${periods.length}</strong><span>Mahadashas</span></div><div><strong>${antardashaCount}</strong><span>Antardashas</span></div><div><strong>${pratyantardashaCount}</strong><span>Pratyantardashas</span></div></div>`;
  const active=periods.find(p=>refTime>=new Date(p.start).getTime()&&refTime<new Date(p.end).getTime());
  const activeAntar=active?.antardashas?.find(a=>refTime>=new Date(a.start).getTime()&&refTime<new Date(a.end).getTime());
  const activePraty=activeAntar?.pratyantardashas?.find(p=>refTime>=new Date(p.start).getTime()&&refTime<new Date(p.end).getTime());
  const durationLabel=(start,end)=>{
    const ms=Math.max(0,new Date(end).getTime()-new Date(start).getTime());
    const days=Math.floor(ms/86400000), years=Math.floor(days/365.2425), months=Math.floor((days-years*365.2425)/30.44);
    return [years?`${years} yr`:null,months?`${months} mo`:null,`${Math.max(0,Math.floor(days-years*365.2425-months*30.44))} days`].filter(Boolean).join(' ');
  };
  if(active){
    const left=durationLabel(reference.toISOString(),active.end);
    const total=Math.max(1,new Date(active.end)-new Date(active.start));
    const elapsed=Math.min(total,Math.max(0,refTime-new Date(active.start).getTime()));
    const progress=(elapsed/total*100).toFixed(1);
    $('dashaCurrent').innerHTML=`<div class="dasha-current-card"><div><small>CURRENT MAHADASHA</small><strong>${escapeHtml(active.lord)}</strong><span>${formatDashaDate(active.start)} – ${formatDashaDate(active.end)}</span></div><div><small>CURRENT ANTARDASHA</small><strong>${escapeHtml(activeAntar?.lord||'Not available')}</strong><span>${activeAntar?`${formatDashaDate(activeAntar.start)} – ${formatDashaDate(activeAntar.end)}`:'Sub-period unavailable'}</span></div><div><small>CURRENT PRATYANTARDASHA</small><strong>${escapeHtml(activePraty?.lord||'Not available')}</strong><span>${activePraty?`${formatDashaDate(activePraty.start)} – ${formatDashaDate(activePraty.end)}`:'Sub-period unavailable'}</span></div><div><small>MAHADASHA TIME LEFT</small><strong>${escapeHtml(left)}</strong><span>${progress}% elapsed at selected observation date</span></div></div><div class="dasha-progress"><span style="width:${progress}%"></span></div><p class="dasha-current-theme">${escapeHtml(active.theme)} ${active.natal_house?`Natal ${escapeHtml(active.lord)} is placed in the ${active.natal_house}${ordinal(active.natal_house)} house (${escapeHtml(active.natal_rashi)}): ${escapeHtml(dashaHouseTone(active.natal_house).toLowerCase())}.`:''}</p>`;
  }else{
    $('dashaCurrent').innerHTML='<div class="dasha-current-card"><div><small>SELECTED OBSERVATION DATE</small><strong>No period in generated range</strong><span>Choose a date within the generated Vimshottari cycle.</span></div></div>';
  }
  $('dashaTimeline').innerHTML=periods.map(p=>{
    const start=new Date(p.start).getTime(),end=new Date(p.end).getTime();
    const state=refTime>=start&&refTime<end?'present':refTime>=end?'past':'future';
    const beforeBirth=new Date(savedBirthChart.birth_datetime).getTime()>start?' · begins before birth':'';
    const sub=p.antardashas.map(a=>{
      const subState=refTime>=new Date(a.start).getTime()&&refTime<new Date(a.end).getTime()?'current-sub':'';
      const praty=a.pratyantardashas.map(d=>{
        const pdState=refTime>=new Date(d.start).getTime()&&refTime<new Date(d.end).getTime()?'current-praty':'';
        return `<div class="dasha-pratyrow ${pdState}"><strong>${escapeHtml(p.lord)} – ${escapeHtml(a.lord)} – ${escapeHtml(d.lord)}</strong><span>${formatDashaDate(d.start)} – ${formatDashaDate(d.end)}</span></div>`;
      }).join('');
      return `<details class="dasha-antar ${subState}"><summary><strong>${escapeHtml(p.lord)} – ${escapeHtml(a.lord)}</strong><span>${formatDashaDate(a.start)} – ${formatDashaDate(a.end)}</span></summary><div class="dasha-pratylist">${praty}</div></details>`;
    }).join('');
    return `<article class="dasha-period ${state}"><div class="dasha-period-top"><div><span class="dasha-state">${state.toUpperCase()}</span><h4>${escapeHtml(p.lord)} Mahadasha</h4></div><strong>${p.years} years</strong></div><p>${formatDashaDate(p.start)} – ${formatDashaDate(p.end)}${beforeBirth}</p><p class="dasha-theme">${escapeHtml(p.theme)}</p><div class="dasha-meta">${p.natal_house?`Natal placement: ${p.natal_house}${ordinal(p.natal_house)} house · ${escapeHtml(p.natal_rashi)} · `:''}${escapeHtml(dashaHouseTone(p.natal_house))}</div><details class="dasha-antar-wrap"><summary>View 9 Antardashas and 81 Pratyantardashas</summary><div class="dasha-sublist">${sub}</div></details></article>`;
  }).join('');
  $('dashaPanel').hidden=false;
}
function generateLifeInsights(){
  if(!savedBirthChart||!savedCurrentChart){
    $('insightsStatus').textContent='Calculate your birth chart and current chart to see the comparison-based interpretation.';
    $('insightsGrid').innerHTML='';renderDashaTimeline();return;
  }
  const natalLagna=savedBirthChart.lagna.sign_index;
  const natalMoon=savedBirthChart.positions.find(p=>p.planet==='Moon').sign_index;
  const transits=savedCurrentChart.positions;
  const names=transits.map(p=>({...p,lagnaHouse:((p.sign_index-natalLagna+12)%12)+1,moonHouse:((p.sign_index-natalMoon+12)%12)+1}));
  const themes=[
    {title:'Career & responsibilities',houses:[6,10,11],text:'Traditional Jyotish associates these houses with work, duties, achievement and networks. The listed transits can describe areas receiving attention, not guarantee a job or promotion.'},
    {title:'Money & resources',houses:[2,5,9,11],text:'These houses are traditionally linked with savings, learning/speculation, fortune and gains. Treat this as a reflective theme, not a financial forecast.'},
    {title:'Relationships & family',houses:[2,4,5,7,8,11],text:'These houses are traditionally considered in family life, affection, partnership, intimacy and social support. Actual outcomes depend on many factors beyond transits.'},
    {title:'Personal energy & inner life',houses:[1,4,8,12],text:'These houses are traditionally associated with identity, emotional foundations, change, rest and introspection. Use this as a prompt for self-awareness.'}
  ];
  const cards=themes.map(theme=>{
    const active=names.filter(p=>theme.houses.includes(p.lagnaHouse));
    const list=active.length?active.map(p=>`${p.planet.replace(' (Mean)','')} in ${p.lagnaHouse}${ordinal(p.lagnaHouse)} house (${p.rashi})`).join(' · '):'No major classical transit placements in this house group at the selected moment.';
    return `<article class="insight-card"><h3>${theme.title}</h3><p>${theme.text}</p><div class="insight-planets">${escapeHtml(list)}</div></article>`;
  }).join('');
  const moonLines=names.filter(p=>[1,4,7,10].includes(p.moonHouse)).map(p=>`${p.planet.replace(' (Mean)','')} · ${p.moonHouse}${ordinal(p.moonHouse)} from natal Moon`).join(' · ');
  $('insightsGrid').innerHTML=cards+`<article class="insight-card insight-wide"><h3>Current life-phase overview</h3><p>Your birth Moon is in <strong>${escapeHtml(savedBirthChart.moon_rashi)}</strong> and your birth Ascendant is <strong>${escapeHtml(savedBirthChart.lagna.rashi)}</strong>. Current transits are being viewed from both reference points. The strongest current Moon-based placements are: ${escapeHtml(moonLines||'No planets occupy the angular houses from the natal Moon at this moment.')}. Review the individual placements alongside your lived circumstances; a single transit is never a complete prediction.</p></article>`;
  $('insightsStatus').textContent=`Interpretation generated for ${escapeHtml(new Date(savedCurrentChart.birth_datetime).toLocaleString())} using birth Lagna and Moon references.`;
  renderDashaTimeline();
}
const lifeTopics={
  marriage:{title:'Marriage & Relationships',houses:[7,2,11],varga:'D9',vargaName:'Navamsa',focus:'The 7th house and its lord are the primary partnership factors. The 2nd and 11th houses add family continuity and social fulfilment context. Venus is reviewed as a relationship significator; Jupiter is included as a traditional supporting factor.',planets:['Venus','Jupiter'],houseLabels:{7:'Partnership and marriage',2:'Family formation and shared values',11:'Networks and fulfilment'},note:'A single placement cannot establish whether or when someone will marry. Review the 7th-house condition, its lord, Venus, D9 and the running Dasha together.'},
  children:{title:'Children & Progeny',houses:[5,9],varga:'D7',vargaName:'Saptamsa',focus:'The 5th house and its lord are the central traditional factors for children and continuity. Jupiter is considered alongside the D7 Saptamsa chart; the 9th house may add supporting context.',planets:['Jupiter'],houseLabels:{5:'Children, creativity and continuity',9:'Support, blessings and guidance'},note:'This section only describes classical astrological symbolism. It cannot determine fertility, pregnancy, the number or sex of children, or medical outcomes.'},
  family:{title:'Family & Home Life',houses:[2,4,9],varga:'D12',vargaName:'Dwadashamsa',focus:'The 2nd house is traditionally connected with family resources and lineage; the 4th with home, mother and emotional foundations. The Moon and D12 chart add further context, while the 9th can be reviewed for elders and inherited traditions.',planets:['Moon','Jupiter'],houseLabels:{2:'Family, lineage and resources',4:'Home, comfort and emotional foundations',9:'Elders, mentors and family traditions'},note:'Family relationships are shaped by real circumstances and choices. Astrological combinations should be treated as reflective themes, not fixed outcomes.'},
  career:{title:'Career & Profession',houses:[10,6,2,11,7],varga:'D10',vargaName:'Dashamsa',focus:'The 10th house and its lord are central to profession and public work. The 6th can describe service and daily duties; the 7th business and clients; the 2nd and 11th resources and gains. D10 and the Sun, Saturn, Mercury and Jupiter provide additional traditional context.',planets:['Sun','Saturn','Mercury','Jupiter'],houseLabels:{10:'Profession, responsibilities and reputation',6:'Service, employment and daily work',7:'Business, clients and partnerships',2:'Income, skills and accumulated resources',11:'Gains, networks and professional goals'},note:'Job versus business is not decided by one house or planet. Compare the 6th, 7th and 10th houses, their lords, D10 and active Dasha before drawing a cautious conclusion.'}
};
let selectedLifeTab='marriage';
const signLords=['Mars','Venus','Mercury','Moon','Sun','Mercury','Venus','Mars','Jupiter','Saturn','Saturn','Jupiter'];
function lifePlanetName(name){return String(name||'').replace(' (Mean)','');}
function lifeHouseInfo(chart,house){
  if(!chart)return null;
  const sign=(Number(chart.lagna.sign_index)+house-1)%12;
  const lord=signLords[sign];
  const lordPlanet=(chart.positions||[]).find(p=>lifePlanetName(p.planet)===lord);
  const occupants=(chart.positions||[]).filter(p=>Number(p.house)===house).map(p=>lifePlanetName(p.planet));
  return {house,sign,lord,lordPlanet,occupants};
}
function lifeDashaAt(dateValue){
  const periods=savedBirthChart?.vimshottari_dasha?.periods||[];
  const t=new Date(dateValue).getTime();
  const md=periods.find(p=>t>=new Date(p.start).getTime()&&t<new Date(p.end).getTime());
  const ad=md?.antardashas?.find(p=>t>=new Date(p.start).getTime()&&t<new Date(p.end).getTime());
  const pd=ad?.pratyantardashas?.find(p=>t>=new Date(p.start).getTime()&&t<new Date(p.end).getTime());
  return {md,ad,pd};
}
function renderLifeAnalysis(topic=selectedLifeTab){
  selectedLifeTab=topic;
  document.querySelectorAll('[data-life-tab]').forEach(btn=>{
    const active=btn.dataset.lifeTab===topic;
    btn.classList.toggle('active',active);btn.setAttribute('aria-selected',String(active));
  });
  const target=$('lifeAnalysisContent');
  if(!savedBirthChart){target.innerHTML='<div class="empty">Calculate your birth chart first. Your birth details will be reused automatically.</div>';return;}
  const cfg=lifeTopics[topic];if(!cfg)return;
  const d1=savedBirthChart;
  const houses=cfg.houses.map(h=>lifeHouseInfo(d1,h)).filter(Boolean);
  const houseRows=houses.map(h=>{
    const lordPlacement=h.lordPlanet?`${h.lord} in ${h.lordPlanet.house}${ordinal(h.lordPlanet.house)} house · ${h.lordPlanet.rashi}`:`${h.lord} placement unavailable`;
    return `<div class="life-house-row"><div><small>${h.house}${ordinal(h.house)} HOUSE · ${escapeHtml(cfg.houseLabels[h.house]||'Supporting house')}</small><strong>${escapeHtml(rashiNames[h.sign])}</strong></div><div><span>Lord: ${escapeHtml(lordPlacement)}</span><span>Occupants: ${escapeHtml(h.occupants.length?h.occupants.join(', '):'None')}</span></div></div>`;
  }).join('');
  const varga=d1.divisional_charts?.[cfg.varga];
  const vargaHouses=(varga?.positions||[]).filter(p=>cfg.houses.includes(Number(p.house)));
  const vargaSummary=varga?`<div class="life-varga"><div><small>${cfg.varga} · ${escapeHtml(cfg.vargaName)}</small><strong>Lagna: ${escapeHtml(varga.lagna.rashi)}</strong></div><p>${vargaHouses.length?vargaHouses.map(p=>`${escapeHtml(lifePlanetName(p.planet))} in ${p.house}${ordinal(p.house)} house (${escapeHtml(p.rashi)})`).join(' · '):'No listed planets occupy the selected focus houses in this divisional chart.'}</p></div>`:'<div class="life-varga">Divisional chart data is unavailable. Recalculate the birth chart.</div>';
  const significators=cfg.planets.map(name=>{
    const p=d1.positions.find(x=>lifePlanetName(x.planet)===name);
    return p?`<span class="life-planet-chip"><b>${escapeHtml(name)}</b><small>${p.house}${ordinal(p.house)} house · ${escapeHtml(p.rashi)} · ${escapeHtml(p.motion)}</small></span>`:`<span class="life-planet-chip"><b>${escapeHtml(name)}</b><small>Not available</small></span>`;
  }).join('');
  const observation=savedCurrentChart?.birth_datetime||new Date().toISOString();
  const dasha=lifeDashaAt(observation);
  const dashaSummary=dasha.md?`${dasha.md.lord} Mahadasha · ${dasha.ad?.lord||'Antardasha unavailable'} Antardasha · ${dasha.pd?.lord||'Pratyantardasha unavailable'} Pratyantardasha`:'No active Dasha period found for the selected date.';
  const dashaDate=savedCurrentChart?.birth_datetime?`Selected Current Rashi Chart date: ${new Date(observation).toLocaleString()}`:'Using the current date until a Current Rashi Chart date is selected.';
  target.innerHTML=`<div class="life-analysis-intro"><div><div class="eyebrow">${escapeHtml(cfg.varga)}-SUPPORTED REVIEW</div><h3>${escapeHtml(cfg.title)}</h3><p>${escapeHtml(cfg.focus)}</p></div></div><div class="life-analysis-grid"><article class="life-analysis-card"><h4>Birth-chart houses & lords</h4><div class="life-house-list">${houseRows}</div></article><article class="life-analysis-card"><h4>${cfg.varga} divisional chart</h4>${vargaSummary}<h4 class="life-subhead">Key significators in D1</h4><div class="life-planet-chips">${significators}</div></article></div><div class="life-dasha-card"><div><small>VIMSHOTTARI DASHA CONTEXT</small><strong>${escapeHtml(dashaSummary)}</strong><span>${escapeHtml(dashaDate)}</span></div><p>${escapeHtml(cfg.note)}</p></div>`;
}
document.querySelectorAll('[data-life-tab]').forEach(btn=>btn.addEventListener('click',()=>renderLifeAnalysis(btn.dataset.lifeTab)));
function ordinal(n){return n===1?'st':n===2?'nd':n===3?'rd':'th';}

async function loadTransits(){
  const from=$("startDate").value,to=$("endDate").value;
  if(!from||!to){$("transitResults").innerHTML='<div class="empty">Please select both dates.</div>';return;}
  $("transitBtn").disabled=true;$("transitResults").innerHTML='<div class="empty">Searching planetary ingresses…</div>';
  try{
    const params=new URLSearchParams({start:from,end:to,timezone:$("timezone").value});
    const response=await fetch(`/api/transits?${params}`),data=await response.json();
    if(!response.ok)throw new Error(data.error||"Unable to load transit history.");
    if(!data.events.length){$("transitResults").innerHTML='<div class="empty">No Rashi changes found in this date range.</div>';return;}
    $("transitResults").innerHTML=data.events.map(e=>`<div class="transit-row"><strong>${escapeHtml(e.planet)}</strong><span>${escapeHtml(e.from_rashi)}</span><span>→ ${escapeHtml(e.to_rashi)}</span><span>${new Date(e.datetime).toLocaleString()}</span></div>`).join("");
  }catch(err){$("transitResults").innerHTML=`<div class="empty">${escapeHtml(err.message)}</div>`;}
  finally{$("transitBtn").disabled=false;}
}
$("calculateBtn").addEventListener("click",loadPositions);
$("nowBtn").addEventListener("click",()=>{$("datetime").value=localInputValue();loadPositions();});
$("transitBtn").addEventListener("click",loadTransits);
setDefaults();
checkEphemerisHealth();
restoreFormValues('rashi-birth-details',birthFields);
restoreFormValues('rashi-current-location',currentFields);
if(!$('currentDatetime').value)setCurrentTime();
if(!$('currentTimezone').value)$('currentTimezone').value=$('timezone').value||'Asia/Kolkata';
loadPositions();
if(birthFields.every(id=>$(id).value.trim()!==''))calculateBirthChart();
if(currentFields.every(id=>$(id).value.trim()!==''))calculateCurrentChart();