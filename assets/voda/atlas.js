/* Local canvas tiles from OSM road extracts. Only streets intersecting the visible tiles are drawn. */
function enableStreetLayer(map) {
  let pending = false;
  async function load() {
    if (pending || map.getZoom()<11 || !('DecompressionStream' in window)) return;
    pending=true;
    let cells;
    try {
      const response = await fetch('assets/voda/roads.json');
      if (!response.ok) throw new Error('roads');
      cells = await response.json();
    } catch {
      pending = false;
      return;
    }
    const cache=new Map();
    async function decodeCell(id) {
      const raw=atob(cells[id]),bytes=new Uint8Array(raw.length);
      for(let i=0;i<bytes.length;i++)bytes[i]=raw.charCodeAt(i);
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      const data=JSON.parse(await new Response(stream).text());
      return data.map(([level,name,code])=>{
        let pos=0,lon=0,lat=0;
        const points=[];
        function nextDelta(){
          let val=0,shift=0,chunk;
          do{chunk=code.charCodeAt(pos++)-63;val|=(chunk & 31)<<shift;shift+=5;}while(chunk>=32);
          return (val & 1) ? ~(val>>>1) : (val>>>1);
        }
        while(pos<code.length){lon+=nextDelta();lat+=nextDelta();points.push(L.latLng(lat/1e5,lon/1e5));}
        return {level,name,points,bounds:L.latLngBounds(points)};
      });
    }
    function cell(id) {
      if(!cache.has(id)){
        if(cache.size>=160)cache.delete(cache.keys().next().value);
        cache.set(id,decodeCell(id));
      }
      return cache.get(id);
    }
    const Roads=L.GridLayer.extend({
      createTile(coords,done) {
        const tile=document.createElement('canvas'),z=coords.z,dpr=Math.min(devicePixelRatio,2);
        tile.width=tile.height=256*dpr;
        this.paint(tile,coords,dpr).then(()=>done(null,tile),err=>done(err,tile));
        return tile;
      },
      async paint(tile,coords,dpr) {
        const z=coords.z;
        const ctx=tile.getContext('2d');ctx.scale(dpr,dpr);
        const origin=L.point(coords.x*256,coords.y*256);
        const bounds=L.latLngBounds(map.unproject(origin.subtract([4,4]),z),map.unproject(origin.add([260,260]),z));
        const rows=[[],[],[]];
        const chunks=[];
        for(let x=Math.floor((bounds.getWest()-.061)*10);x<=Math.floor((bounds.getEast()+.061)*10);x++)
          for(let y=Math.floor((bounds.getSouth()-.041)*10);y<=Math.floor((bounds.getNorth()+.041)*10);y++)
            if(cells[x+','+y])chunks.push(cell(x+','+y));
        for(const chunk of await Promise.all(chunks))
            for(const row of chunk)
              if((row.level<2 || z>=13) && bounds.intersects(row.bounds))rows[row.level].push(row);
        const labels=[];
        for(const level of [2,1,0]){
          ctx.beginPath();
          for(const row of rows[level]){
            let first=true, anchor;
            for(const geo of row.points){
              const pt=map.project(geo,z).subtract(origin);
              if(first){ctx.moveTo(pt.x,pt.y);first=false;}else ctx.lineTo(pt.x,pt.y);
              if(pt.x>30 && pt.x<226 && pt.y>15 && pt.y<240)anchor=pt;
            }
            if(z>=14 && row.name && anchor)labels.push([row.name,anchor]);
          }
          ctx.lineWidth=level===2?2.2:level===1?3.6:4.3;ctx.strokeStyle=level===0?'#d4c8a8':level===1?'#c7d1c8':'#c1cec8';ctx.stroke();
          ctx.lineWidth=level===2?1.25:level===1?2.4:2.8;ctx.strokeStyle=level===0?'#fff4d9':'#fff';ctx.stroke();
        }
        const occupied=[],names=new Set();
        ctx.font='11px Onest,Arial,sans-serif';ctx.textAlign='center';ctx.lineWidth=3;
        for(const [name,p] of labels){
          if(names.has(name))continue;
          const w=ctx.measureText(name).width/2+4;
          if(p.x-w<3 || p.x+w>253 || occupied.some(([x,y,half])=>Math.abs(y-p.y)<22 && Math.abs(x-p.x)<w+half))continue;
          occupied.push([p.x,p.y,w]);names.add(name);
          ctx.strokeStyle='#eff3ec';ctx.strokeText(name,p.x,p.y);ctx.fillStyle='#4c5e58';ctx.fillText(name,p.x,p.y);
          if(occupied.length>=5)break;
        }
      }
    });
    map.createPane('streetPane');map.getPane('streetPane').style.zIndex='405';map.getPane('streetPane').style.pointerEvents='none';
    new Roads({pane:'streetPane',minZoom:11,maxZoom:18,updateWhenIdle:true,keepBuffer:1}).addTo(map);
    map.off('zoomend',load);
  }
  map.on('zoomend',load);
}


function startWellAtlas(wellRecords) {
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const host = document.querySelector('#atlas-home');
  const atlas = host.firstElementChild;
  const dialog = document.querySelector('#map-dialog');
  const expand = document.querySelector('#expand-map');
  const input = document.querySelector('#place');
  const matches = document.querySelector('#matches');
  const result = document.querySelector('#well-result');
  const overview = document.querySelector('#overview');
  const defaultMessage = result.textContent;
  const number = new Intl.NumberFormat('ru-RU', {maximumFractionDigits: 2});
  const regions = {47:'Московская область',48:'Москва',25:'Калужская область',76:'Тульская область'};
  const normalize = text => text.trim().toLocaleLowerCase('ru').replaceAll('ё','е');
  const homeCenter = [55.53,37.52];
  const homeZoom = () => atlas.clientWidth < 540 ? 7 : 8;
  const regionNames = Object.fromEntries(Object.entries(regions).map(([key,label])=>[key,normalize(label)]));
  const townDistricts = new Map();
  let zoneBounds;
  let map, dataset, index, markers, labels, selection, townNames, selectedSite, matchActions = [];
  let zooming=false, nextView=null;
  function moveCamera(move) {
    if(zooming) nextView=move;
    else move();
  }
  function areaAt(lat, lon) {
    function inside(ring) {
      let hit = false;
      for (let i=0, j=ring.length-1; i<ring.length; j=i++) {
        const [x,y]=ring[i], [xx,yy]=ring[j];
        if ((y>lat)!==(yy>lat) && lon < (xx-x)*(lat-y)/(yy-y)+x) hit=!hit;
      }
      return hit;
    }
    return dataset.zones.find(([, ,rings],i) => {
      const [west,south,east,north]=zoneBounds[i];
      return lon>=west && lon<=east && lat>=south && lat<=north && rings.reduce((hit,ring)=>hit!==inside(ring),false);
    });
  }
  function distance(lat, lon, item) {
    return L.latLng(lat,lon).distanceTo([item[0],item[1]]);
  }
  function nearest(rows, metric) {
    let best = null, dist = Infinity;
    for (const row of rows) {
      const current = metric(row);
      if (current < dist) { best = row; dist = current; }
    }
    return [best,dist];
  }
  function nearTown(lat, lon) {
    return nearest(dataset.towns, town => distance(town[1],town[2],[lat,lon]));
  }
  function line(parent,tag,text) {
    const el = document.createElement(tag); el.textContent = text; parent.append(el); return el;
  }
  function describe(site, origin, name) {
    const [lat, lon, depths] = site;
    const [town, fromTown] = nearTown(lat, lon);
    const title = name || 'Скважина на карте';
    result.replaceChildren();
    line(result,'strong',title);
    const dist = origin && distance(...origin,site);
    const loc = origin ? ('До ближайшего места бурения '+(dist < 1000 ? Math.round(dist)+' м' : number.format(dist/1000)+' км')+'. ') : (fromTown < 40000 ? 'Ближайший населённый пункт: '+town[0]+'. ' : '');
    const depthText = depths.length ? (depths.length > 1 ? 'Глубины по этой отметке: ' : 'Глубина скважины: ')+depths.map(n=>number.format(n)).join(', ')+' м.' : 'Глубина в архиве не указана.';
    line(result,'p',loc + depthText);
    const details = document.createElement('details'); details.className='well-details';
    line(details,'summary','Координаты и расчёт');
    line(details,'p','Место бурения: '+lat.toFixed(5)+', '+lon.toFixed(5)+'.');
    const zone = areaAt(...(origin || [lat,lon]));
    if (zone && depths.length) {
      const totals = depths.map(depth => Math.max(112000,Math.round(zone[1]*depth)));
      line(details,'p','Ориентир для бурения: '+number.format(totals[0])+(totals.length>1 && totals.at(-1)!==totals[0]?'–'+number.format(totals.at(-1)):'')+' ₽. По тарифу '+number.format(zone[1])+' ₽/м, минимум 112 000 ₽. На вашем участке глубина может отличаться.');
    } else line(details,'p',zone ? 'Для расчёта нужна глубина.' : 'Для этого места в карте МБК нет тарифа.');
    const link = line(details,'a','Посмотреть местность в Яндекс Картах');link.href='https://yandex.ru/maps/?pt='+lon+','+lat+'&z=16&l=map';
    result.append(details);
    const assemblyLink = line(result,'a','Выбрать обустройство скважины');
    assemblyLink.href = '#water';
    assemblyLink.className = 'well-next';
    if (zone && depths.length === 1 && depths[0] > 0) {
      const query = new URLSearchParams({district: zone[0], depth: String(depths[0])});
      assemblyLink.href = 'kalkulyator-ceny-skvazhiny.html?' + query.toString();
      assemblyLink.textContent = 'Рассчитать бурение и обустройство';
    }
    document.dispatchEvent(new CustomEvent('mbk:well-reading', {detail: {depths, place: name || (fromTown < 40000 ? town[0] : ''), href: assemblyLink.getAttribute('href'), action: assemblyLink.textContent}}));
    assemblyLink.addEventListener('click', () => {
      if (dialog.open) closeMap();
    });
    if (!reduceMotion.matches && result.animate) {
      result.getAnimations().forEach(animation=>animation.cancel());
      result.animate([{opacity:.78,transform:'translateY(3px)'},{opacity:1,transform:'none'}],
        {duration:160,easing:'ease-out'});
    }
    selection.clearLayers();
    if(origin && dist>25) {
      L.polyline([origin,[lat,lon]],{pane:'selectionPane',color:'#355b65',weight:2,dashArray:'4 5',interactive:false}).addTo(selection);
      L.circleMarker(origin,{pane:'selectionPane',radius:5,color:'#fff',weight:2,fillColor:'#355b65',fillOpacity:1,interactive:false}).addTo(selection);
    }
    L.circleMarker([lat,lon],{pane:'selectionPane',radius:12,weight:3,color:'#a7342a',fillOpacity:.10,interactive:false}).addTo(selection);
    selectedSite=site; overview.hidden=false;
  }
  function chooseLocation(lat, lon, name) {
    const [site,dist] = nearest(dataset.wells, item => distance(lat,lon,item));
    describe(site,[lat,lon],name);
    moveCamera(()=>{
      const motion=reduceMotion.matches ? {animate:false} : {};
      if (dist<350) map.setView([lat,lon],15,motion);
      else if (dist<1200) map.fitBounds([[lat,lon],site.slice(0,2)],{...motion,padding:[38,38],maxZoom:14});
      else map.fitBounds([[lat,lon],site.slice(0,2)],{...motion,padding:[34,34],maxZoom:13});
    });
  }
  function paint() {
    markers.clearLayers(); labels.clearLayers();
    const bounds = map.getBounds(), zoom = map.getZoom(), used=[];
    const objects=index.getClusters([bounds.getWest(),bounds.getSouth(),bounds.getEast(),bounds.getNorth()],zoom);
    objects.forEach(feature => {
      const [lon,lat]=feature.geometry.coordinates, p=feature.properties, count=p.point_count || 1;
      const clustered=!!p.cluster, size=clustered ? (count>99 ? 40 : 33) : 24;
      const title=clustered ? 'Приблизить группу мест бурения ('+count+')' : 'Показать скважину';
      const icon=L.divIcon({className:'well-icon '+(clustered?'group-pin':'single-pin'),iconSize:[size,size],html:clustered?String(count):'<span></span>'});
      const marker=L.marker([lat,lon],{icon,title,alt:title,keyboard:true}).addTo(markers);
      const pixel=map.latLngToContainerPoint([lat,lon]); used.push([pixel.x-size/2,pixel.y-size/2,pixel.x+size/2,pixel.y+size/2]);
      marker.on('click',()=>{
        if (clustered) {selection.clearLayers();selectedSite=null;document.dispatchEvent(new CustomEvent('mbk:well-reading', {detail: []}));result.textContent=defaultMessage;moveCamera(()=>map.setView([lat,lon],Math.max(zoom+1,index.getClusterExpansionZoom(p.cluster_id)),reduceMotion.matches?{animate:false}:{})); overview.hidden=false;}
        else describe(dataset.wells[p.i]);
      });
    });
    const size=map.getSize();
    const mapBox=map.getContainer().getBoundingClientRect();
    for(const control of [...map.getContainer().querySelectorAll('.leaflet-control'),expand]) {
      const box=control.getBoundingClientRect();
      if(box.bottom>mapBox.top && box.top<mapBox.bottom)used.push([box.left-mapBox.left,box.top-mapBox.top,box.right-mapBox.left,box.bottom-mapBox.top]);
    }
    for(const town of dataset.towns) {
      if ((zoom<=8 && town[3]<8000) || (zoom<=10 && town[3]<700) || !bounds.contains([town[1],town[2]])) continue;
      const pixel=map.latLngToContainerPoint([town[1],town[2]]), width=town[0].length*7.5+8;
      const offsets=[[0,0],[0,-23],[0,23],[26,0],[-26,0],[-20,-22],[20,22],[0,34]];
      const offset=offsets.find(([dx,dy])=>{
        const x=pixel.x+dx,y=pixel.y+dy,box=[x-width/2,y-8,x+width/2,y+8];
        if(box[0]<1 || box[2]>size.x-1 || box[1]<1 || box[3]>size.y-16) return false;
        if(used.some(b=>box[0]<b[2]+4 && box[2]>b[0]-4 && box[1]<b[3]+4 && box[3]>b[1]-4))return false;
        used.push(box);return true;
      });
      if (!offset) continue;
      const span=document.createElement('span');span.textContent=town[0];
      L.marker([town[1],town[2]],{interactive:false,keyboard:false,zIndexOffset:100,icon:L.divIcon({className:'town-label'+(town[3]>1000000?' capital':''),html:span,iconSize:[width,18],iconAnchor:[width/2-offset[0],9-offset[1]]})}).addTo(labels);
      if(labels.getLayers().length >= Math.ceil(size.x*size.y / 10500)) break;
    }
  }
  function reset(){
    moveCamera(()=>map.setView(homeCenter,homeZoom(),{animate:false}));selection.clearLayers();selectedSite=null;
    document.dispatchEvent(new CustomEvent('mbk:well-reading', {detail: []}));
    result.textContent=defaultMessage;overview.hidden=true;input.value='';closeMatches();
  }
  function init() {
    if(map)return;
    atlas.hidden=false;
    dataset=wellRecords;
    zoneBounds=dataset.zones.map(([, ,rings])=>{
      const bounds=[Infinity,Infinity,-Infinity,-Infinity];
      for(const ring of rings) for(const [x,y] of ring){
        bounds[0]=Math.min(bounds[0],x);bounds[1]=Math.min(bounds[1],y);
        bounds[2]=Math.max(bounds[2],x);bounds[3]=Math.max(bounds[3],y);
      }
      return bounds;
    });
    townNames=dataset.towns.map(t=>normalize(t[0]));
    index=new Supercluster({radius:200,maxZoom:17,extent:512}).load(dataset.wells.map(([lat,lon],i)=>({type:'Feature',properties:{i},geometry:{type:'Point',coordinates:[lon,lat]}})));
    map=L.map('well-map',{preferCanvas:true,zoomAnimation:!reduceMotion.matches,zoomAnimationThreshold:2,fadeAnimation:false,markerZoomAnimation:!reduceMotion.matches,
      zoomControl:false,attributionControl:false,scrollWheelZoom:false,dragging: !matchMedia('(pointer:coarse)').matches,
      minZoom:4,maxZoom:18,worldCopyJump:false,maxBounds:[[-5,12],[73,72]],maxBoundsViscosity:1}).setView(homeCenter,homeZoom());
    const backdrop=L.canvas({padding:.3}).addTo(map);
    map.on('zoomstart',()=>{zooming=true;});
    map.on('zoomend',()=>{
      zooming=false;
      if(!nextView)return;
      const move=nextView;nextView=null;
      move();
    });
    for (const [layer, color] of [['urban_areas','#d1ded7'],['lakes','#b3d2d9']]) {
      for (const ring of dataset.context[layer]) L.polygon(ring.map(([lon,lat])=>[lat,lon]),{renderer:backdrop,interactive:false,stroke:false,fillColor:color,fillOpacity:1}).addTo(map);
    }
    const draw=(rings,style)=>L.polyline(rings.map(r=>r.map(([lon,lat])=>[lat,lon])),{renderer:backdrop,interactive:false,...style}).addTo(map);
    dataset.zones.forEach(([, ,rings])=>draw(rings,{color:'#b8cac4',weight:1}));
    draw(dataset.terrain.roads,{color:'#fff',weight:3.6,opacity:.95});
    draw(dataset.terrain.rivers,{color:'#91becb',weight:2,opacity:.95});
    enableStreetLayer(map);
    const highlight=map.createPane('selectionPane');highlight.style.zIndex='610';highlight.style.pointerEvents='none';
    markers=L.layerGroup().addTo(map);labels=L.layerGroup().addTo(map);selection=L.layerGroup().addTo(map);
    L.control.zoom({position:'bottomright',zoomInTitle:'Приблизить карту',zoomOutTitle:'Отдалить карту'}).addTo(map);
    const metric=L.control.scale({imperial:false,position:'bottomleft',maxWidth:85}).addTo(map);
    function localizeScale(){
      const label=metric.getContainer().querySelector('.leaflet-control-scale-line');
      label.textContent=label.textContent.replace(' km',' км').replace(' m',' м');
    }
    map.on('moveend',localizeScale);localizeScale();
    map.on('moveend resize',()=>{paint(); overview.hidden=!selectedSite && map.getZoom()===homeZoom() && map.getCenter().distanceTo(homeCenter)<1000;});
    map.on('click',e=>chooseLocation(e.latlng.lat,e.latlng.lng,'Выбранное место'));
    paint();
    host.classList.add('atlas-ready');
    host.querySelector('.atlas-print').hidden=true;
  }
  function closeMatches(){matches.hidden=true;matches.replaceChildren();matchActions=[];}
  function candidates(){
    init();closeMatches();
    const q=normalize(input.value);if(!q)return;
    const coords=q.match(/^(-?\d{1,2}(?:\.\d+)?)\s*[,; ]\s*(-?\d{1,3}(?:\.\d+)?)$/);
    const add=(name,lat,lon,context)=>{
      const b=line(matches,'button',name);b.type='button';if(context)line(b,'small',context);
      const select=()=>{closeMatches();input.value=name;chooseLocation(lat,lon,name);input.blur();};
      b.addEventListener('click',select);matchActions.push(select);
    };
    if(coords && (+coords[1]<50 || +coords[1]>60 || +coords[2]<29 || +coords[2]>52)){
      line(matches,'p','Проверьте координаты участка. Укажите широту, затем долготу, например 55.15, 37.46.');
      matches.hidden=false;return;
    }
    if(coords){
      add('Указанные координаты',+coords[1],+coords[2],coords[1]+', '+coords[2]);
    } else {
      const hits=[];
      const words=q.replace(/^(?:деревня|посёлок|поселок|город|село|д\.|г\.)\s+/u,'').split(/[\s,]+/u).filter(Boolean);
      townNames.forEach((name,i)=>{
        const area=regionNames[dataset.towns[i][4]];
        if(words.some(word=>name.includes(word)) && words.every(word=>name.includes(word) || area.includes(word)))hits.push([name===words.join(' ')?0:name.startsWith(words[0])?1:2,i]);
      });
      hits.sort((a,b)=>a[0]-b[0] || a[1]-b[1]);
      hits.slice(0,12).forEach(([,i])=>{
        const [name,lat,lon,,area]=dataset.towns[i];
        if(!townDistricts.has(i)) townDistricts.set(i,areaAt(lat,lon));
        const zone=townDistricts.get(i);
        let context=regions[area]+(zone?', '+zone[0]:'');
        if (hits.filter(([,j])=>townNames[j]===townNames[i] && dataset.towns[j][4]===area).length>1) context+=' · '+lat.toFixed(3)+', '+lon.toFixed(3);
        add(name,lat,lon,context);
      });
    }
    if(!matchActions.length){
      line(matches,'p','Такого места в справочнике нет. Введите координаты или выберите участок на карте.');
    }
    matches.hidden=false;
  }
  input.addEventListener('input',candidates);
  input.addEventListener('focus',()=>{if(input.value)candidates();});
  document.querySelector('#place-search').addEventListener('submit',e=>{e.preventDefault();candidates();if(matchActions.length===1 || (matchActions.length && normalize(matches.firstElementChild.firstChild.textContent)===normalize(input.value) && (matchActions.length===1 || normalize(matches.children[1].firstChild.textContent)!==normalize(input.value))))matchActions[0]();else matches.querySelector('button')?.focus();});
  atlas.addEventListener('keydown',e=>{if(e.key==='Escape' && !matches.hidden){e.preventDefault();e.stopPropagation();input.focus();closeMatches();}if(e.key==='ArrowDown' && e.target===input){e.preventDefault();candidates();matches.querySelector('button')?.focus();}});
  document.addEventListener('pointerdown',e=>{if(!e.target.closest('.town-search'))closeMatches();});
  overview.addEventListener('click',reset);
  let dismissing=null;
  function restoreMap(){
    if(dialog.open || atlas.parentElement!==dialog)return;
    host.prepend(atlas);
    host.style.minHeight='';
    expand.textContent='На весь экран';
    if(matchMedia('(pointer:coarse)').matches)map.dragging.disable();
    map.scrollWheelZoom.disable();
    map.invalidateSize({pan:false});
    expand.focus({preventScroll:true});
  }
  function closeMap(){
    dialog.close();
    restoreMap();
  }
  function dismissMap(){
    if(dismissing)return;
    if(reduceMotion.matches || !atlas.animate){closeMap();return;}
    dismissing=atlas.animate([{opacity:1},{opacity:.65}],{duration:115,easing:'ease-in'});
    dismissing.onfinish=()=>{dismissing=null;closeMap();};
  }
  dialog.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    if (!matches.hidden && event.target.closest('.town-search')) return;
    event.preventDefault();
    event.stopPropagation();
    closeMap();
  }, true);
  expand.addEventListener('click',()=>{
    init();closeMatches();
    if(dialog.open){dismissMap();return;}
    host.style.minHeight=host.offsetHeight+'px';
    dialog.append(atlas);dialog.showModal();expand.textContent='Свернуть карту';map.dragging.enable();map.scrollWheelZoom.enable();map.invalidateSize({pan:false});expand.focus({preventScroll:true});
  });
  dialog.addEventListener('close',restoreMap);
  init();
}
