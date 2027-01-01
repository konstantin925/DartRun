'use strict';
// The line diagram follows the five confirmed events. Only the street view plots GPS.
const RunMap = (() => {
  const icons = {
    order: 'M7 4H4v17h16V4h-3M9 2h6v5H9zM8 14l3 3 5-6',
    store: 'M4 11v10h16V11M2 9l2-6h16l2 6a3.3 3.3 0 0 1-6.6 0 3.4 3.4 0 0 1-6.8 0A3.3 3.3 0 0 1 2 9ZM9 21v-7h6v7',
    site: 'M3 16a9 9 0 0 1 6-9m6 0a9 9 0 0 1 6 9M9 12V4h6v8M2 16h20v4H2z',
    check: 'M4 12l5 5L20 6',
    line: 'M6 17h3l6-10h3M6 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0M22 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
    streets:'M2 5l7-3 6 3 7-3v17l-7 3-6-3-7 3zM9 2v17M15 5v17',
    center:'M12 2v4m0 12v4M2 12h4m12 0h4M19 12a7 7 0 1 1-14 0 7 7 0 0 1 14 0M12 11v2'
  };
  const icon = name => '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+icons[name]+'"/></svg>';
  const clock = t => new Date(t).toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});

  function progress(order) {
    const d=order.details || {};
    const times=[order.accepted_at, order.store_departure_at, order.store_arrival_at, order.site_departure_at, order.completed_at];
    const labels=['Order received','Going to store',d.shop?'At store · Shopping':'Arrived at store','Heading to job site','Completed'];
    if(d.returnType) labels.splice(1,3,'Going to job site','Collecting return',d.correctItem?'Store exchange & redelivery':'Heading to store');
    const n=order.driver_status==='delivered'?5:times.filter(Boolean).length;
    const label=labels[n-1] || 'Awaiting driver';
    const html='<details class="rm-history"><summary>Run timeline <span>'+n+' of 5</span></summary><ol>'+
      labels.map((name,i)=>'<li class="'+(i<n?'rm-done':'')+'" '+(i===n-1?'aria-current="step"':'')+'><b>'+(i<n?'✓':i+1)+'</b>'+name+'<time>'+(times[i]?clock(times[i]):'')+'</time></li>').join('')+'</ol></details>';
    return {n,label,html};
  }

  function diagram(order) {
    const {n,label}=progress(order);
    const d=order.details || {};
    const stops=d.returnType?[['order','Received'],['site','Job site'],['store',d.correctItem?'Exchange':'Store']]:
      [['order','Received'],['store','Store'],['site','Job site']];
    const nodes=[[43,94],[180,43],[317,94]];
    const legs=['M43 94H94','M94 94Q101 94 106 89L147 48Q152 43 159 43H180',
      'M180 43H201Q208 43 213 48L254 89Q259 94 266 94','M266 94H317'];
    const track=legs.map((path,i)=>'<path d="'+path+'" stroke="'+(i<n-1?'#26ebed':'#5a728e')+'"/>').join('');
    const stations=nodes.map(([x,y],i)=>{
      const stage=i*2+1, here=n===stage, done=n>stage || n===5;
      const ring=stage<=n?'#26ebed':'#c5d4e7';
      return '<g transform="translate('+x+' '+y+')">'+
        (here?'<circle r="24" fill="#26ebed" opacity=".19"/>':'')+
        '<circle r="17" stroke="'+ring+'" stroke-width="3" fill="'+(here?'#26ebed':'#0b1e39')+'"/>'+
        '<path transform="translate(-12 -12)" d="'+icons[done?'check':stops[i][0]]+'" fill="none" stroke="'+(here?'#081931':ring)+'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>'+
        '<text y="36" fill="'+(here?'#26ebed':'#f1f6ff')+'">'+stops[i][1]+'</text></g>';
    }).join('');
    const travel=[94,266].map((x,i)=>{
      const stage=i?4:2;
      return n===stage?'<g transform="translate('+x+' 94)"><circle r="19" fill="#26ebed" opacity=".2"/><circle r="13" fill="#26ebed" stroke="#0b1e39" stroke-width="2"/><path d="M-6-6 8 0-6 6-3 0Z" fill="#081931"/></g>':
        '<circle cx="'+x+'" cy="94" r="4.5" fill="#091c36" stroke="'+(n>stage?'#26ebed':'#aabbd0')+'" stroke-width="2.5"/>';
    }).join('');
    return '<svg class="rm-schematic" role="img" aria-label="Route diagram. '+stops.map(s=>s[1]).join(' to ')+'. '+label+'" viewBox="0 0 360 150">'+
      '<g fill="none" stroke="#213959" stroke-width="1.2"><path d="M-5 27H65L94 56H155M23 0V150M48 0V84L114 150M0 48H131M0 71H79L135 15V0M0 110H77L118 69M80 0V42M0 15H89L129 55M121 150V100L159 62M151 150V99L221 29V0M176 150V101H310L367 44M242 0V60L332 150M275 0V48L360 133M301 0V57L360 116M360 23H256L226 53H200M360 41H262M340 0V150M319 0V66H257L194 129H100M102 115H292M212 150V82M236 150V122L361-3"/></g>'+
      '<path d="M-10 4Q29 1 60 40T123 40T186 4T263 10T372 54" stroke="#264a69" stroke-width="8" opacity=".6" fill="none"/>'+
      '<g stroke-linejoin="round" stroke-linecap="round" fill="none"><path stroke="#07162c" stroke-width="13" d="'+legs.join(' ')+'"/><g stroke-width="7">'+track+'</g></g>'+stations+travel+'</svg>';
  }

  async function locate(raw,signal) {
    const address=String(raw || '').split('·').pop().trim();
    if(!/\d/.test(address)||/any hardware store/i.test(address)) return null;
    try {
      const r=await fetch('https://photon.komoot.io/api/?limit=1&q='+encodeURIComponent(address),{signal,credentials:'omit',referrerPolicy:'no-referrer'});
      if(!r.ok)return null;
      const feature=(await r.json()).features?.[0];
      const [lng,lat]=feature?.geometry?.coordinates || [];
      const house=address.match(/^\s*(\d+)\b/)?.[1];
      if(house && String(feature?.properties?.housenumber)!==house)return null;
      return Number.isFinite(lat)&&Number.isFinite(lng)&&Math.abs(lat)<=90&&Math.abs(lng)<=180?[lat,lng]:null;
    }catch{return null}
  }

  function mount(root,order,isDriver=false) {
    const d=order.details||{};
    const controller=new AbortController();
    let map,point,fix,disposed=false,manual=false,started=false,fitting=false;
    const pins=[];
    root.classList.add('rm');
    root.innerHTML='<div class="rm-bar"><div role="group" aria-label="Map view"><button type="button" aria-pressed="true">'+icon('line')+'Route</button><button type="button" aria-pressed="false">'+icon('streets')+'Streets</button></div><span class="rm-count"></span></div>'+
      '<div class="rm-line"></div><div class="rm-geo" hidden><div class="rm-canvas" aria-label="Street map"></div><button class="rm-center" type="button" aria-label="Recenter map">'+icon('center')+'</button><span class="rm-notice" hidden></span></div>'+
      '<div class="rm-footer"><span class="rm-signal"></span><span class="rm-status" role="status"></span></div>';
    const get=sel=>root.querySelector(sel);
    const [lineBtn,streetBtn]=root.querySelectorAll('.rm-bar button');
    const line=get('.rm-line'),geo=get('.rm-geo'),notice=get('.rm-notice');
    function status(text,fresh=false) {
      get('.rm-status').textContent=text;
      get('.rm-signal').classList.toggle('rm-fresh',fresh);
    }
    function problem(text) {
      notice.hidden=!text;
      notice.textContent=text;
    }
    function frame() {
      if(!map || geo.hidden || manual)return;
      const pts=fix?[fix,...pins]:pins;
      if(pts.length) {
        fitting=true;
        map.fitBounds(pts,{padding:[32,36],maxZoom:15,animate:false});
        fitting=false;
        if(!map.hasLayer(tiles))tiles.addTo(map);
        if(notice.dataset.tile!=='failed')problem('');
      }
    }
    let tiles;
    function position(coords) {
      fix=coords;
      if(!map)return;
      if(!fix){point?.remove();point=null;frame();return}
      if(!point)point=L.marker(fix,{icon:L.divIcon({className:'rm-fix',iconSize:[20,20]}),title:isDriver?'You':'Driver'}).bindTooltip(isDriver?'You':'Driver',{direction:'top',offset:[0,-10]}).addTo(map);
      else point.setLatLng(fix);
      frame();
    }
    function street() {
      if(started){map?.invalidateSize();frame();return}
      started=true;
      if(!window.L){problem('Street map unavailable. Use Route for run progress.');return}
      problem('Finding the stops…');
      map=L.map(get('.rm-canvas'),{scrollWheelZoom:false,zoomControl:true}).setView([0,0],3);
      map.attributionControl.setPrefix(false);
      tiles=L.tileLayer('https://basemap.nationalmap.gov/arcgis/rest/services/USGSTopo/MapServer/tile/{z}/{y}/{x}',{attribution:'USGS · The National Map',maxNativeZoom:16,maxZoom:19});
      tiles.on('tileerror',()=>{notice.dataset.tile='failed';problem('Street tiles unavailable. Use Route for progress.')});
      tiles.on('tileload',()=>{if(notice.dataset.tile){delete notice.dataset.tile;problem('')}});
      map.on('dragstart zoomstart',()=>{if(!fitting)manual=true});
      position(fix);
      const timer=setTimeout(()=>controller.abort(),7500);
      Promise.allSettled([[d.site,'site','Job site'],[d.pickup,'store','Store']].map(async ([address,type,name])=>{
        const xy=await locate(address,controller.signal);
        if(disposed||!xy)return;
        pins.push(xy);
        L.marker(xy,{title:name,icon:L.divIcon({className:'rm-pin',html:icon(type),iconSize:[30,30]})}).bindTooltip(name,{direction:'top',offset:[0,-15]}).addTo(map);
        frame();
      })).then(()=>{
        clearTimeout(timer);
        if(!disposed&&!pins.length&&!fix)problem('Waiting for GPS. See Route for the stops.');
      });
    }
    function select(streets) {
      lineBtn.setAttribute('aria-pressed',String(!streets));
      streetBtn.setAttribute('aria-pressed',String(streets));
      geo.hidden=!streets;line.hidden=streets;
      if(streets)street();
    }
    lineBtn.onclick=()=>select(false);
    streetBtn.onclick=()=>select(true);
    get('.rm-center').onclick=()=>{manual=false;frame()};
    function update(o){
      const {n}=progress(o);
      get('.rm-count').textContent=n?'Step '+n+' of 5':'Waiting for driver';
      line.innerHTML=diagram(o);
      if(isDriver)return;
      const at=Date.parse(o.driver_location_at);
      const valid=Number.isFinite(o.driver_lat)&&Number.isFinite(o.driver_lng)&&Number.isFinite(at);
      position(valid?[o.driver_lat,o.driver_lng]:null);
      const fresh=valid&&Date.now()-at<120000;
      status(valid?(fresh?'Driver GPS · ':'Last known GPS · ')+clock(at):n?'Waiting for driver GPS':'Order submitted · Awaiting driver',fresh);
    }
    update(order);
    return {update,position,status,remove(){
      disposed=true;controller.abort();map?.remove();root.replaceChildren();
    }};
  }
  return {progress,mount};
})();
