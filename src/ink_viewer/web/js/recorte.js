/* Labeling by crop (server: /api/mapa/...?recorte=x,y,w,h). A map too large to label whole opens as a reduced,
   browse-only view; "Label a crop" turns the next click on it into a full-resolution window of SIZE px a side (8192: about 67 Mpx, the mask limit, labels smoothly) that
   labels like any map. Its mask pair is saved apart (labels/.../recorte-x<x>-y<y>-<w>x<h>) with the window in its
   provenance, and its browser canvas has its own key, so crops never overwrite each other or the whole map.
   "Whole map" goes back to the reduced view. viewer.js, corte.js, etiquetar.js and etiq_herramientas.js read the
   window through window.recorteVista. */
(function(){
 const staticViewer=window.VISOR_STATIC, maxCropSize=6144,$id=id=>document.getElementById(id);
 const cropHint='Set the crop size in pixels, then click the map.';
 let cropControls, cropWidth, cropHeight;
 const state={crop:null,reduced:null,picking:false,down:null};
 const lam=()=>typeof group!=='undefined'&&group&&(group.catalogMeta&&group.catalogMeta.lam||group.id)||null;
 const say=t=>{if(typeof msg==='function')msg(t)};
 const redraw=()=>{if(typeof show==='function')show(true)};
 function paintButton(){const b=$id('recorteBtn');if(!b)return;
  b.hidden=!state.crop&&!state.reduced;b.classList.toggle('active',state.picking);b.setAttribute('aria-pressed',String(state.picking));
  if(cropControls)cropControls.hidden=!state.picking||!state.reduced;
  b.textContent=state.crop?'Whole map':state.picking?'Click the map…':'Label a crop'}
 /* full-map pixel window around a click on the reduced view, snapped to a half-window grid: clicks near the same place
    reopen the same crop (and its saved mask) instead of a window a few pixels off */
 function windowAt(p,full,reduced,width=staticViewer?maxCropSize:8192,height=width){
  const w=Math.min(width,full.w),h=Math.min(height,full.h);
  const at=(v,length,total,size)=>{
   const step=Math.max(1,Math.floor(size/2));
   return Math.max(0,Math.min(total-length,Math.round((v-length/2)/step)*step));
  };
  return {x:at(p[0]*full.w/reduced.w,w,full.w,width),y:at(p[1]*full.h/reduced.h,h,full.h,height),ancho:w,alto:h,ancho_mapa:full.w,alto_mapa:full.h}}
 function choose(){
  state.picking=!state.picking;paintButton();
  if(staticViewer)document.getElementById('notice').textContent=state.picking
   ?cropHint:'Published preview · select Label to edit a crop.';
 }
 async function pick(p){
  const r=state.reduced;
  if(r&&staticViewer){
   if(p[0]<0||p[0]>=r.w||p[1]<0||p[1]>=r.h)return;
   if(!cropWidth.reportValidity()||!cropHeight.reportValidity())return;
  }
  state.picking=false;paintButton();if(!r)return;
  const owner=group, width=cropWidth?.valueAsNumber, height=cropHeight?.valueAsNumber;
  try{
   let full;
   if(staticViewer)full=await staticViewer.cropDimensions(r.original);
   else{
    const response=await fetch('/api/dims/'+r.url.split('?')[0].replace(/^\/api\/mapa\//,''));
    full=response.ok?await response.json():null;
   }
   if(state.reduced!==r||group!==owner||state.picking||state.crop)return;
   if(!full||!(full.w>0&&full.h>0))throw new Error('the map size could not be read');
   if(staticViewer&&Math.abs(r.w/r.h-full.w/full.h)/(full.w/full.h)>.03)
    throw new Error('the preview does not match the original grid');
   state.crop={...windowAt(p,full,r,width,height),lam:lam(),...(staticViewer?{original:r.original}:{})};
   say('Loading a full-resolution crop…');redraw();
   if(staticViewer)modoEtiq(true);
  }catch(error){
   if(state.reduced!==r||group!==owner)return;
   const message='Crop unavailable: '+error.message;
   say(message);
   if(staticViewer)document.getElementById('notice').textContent=message;
  }
 }
 function init(){
  const button=document.createElement('button');button.id='recorteBtn';button.hidden=true;
  button.title='Label a full-resolution window of a map too large to label whole';
  const anchor=$id('download');if(anchor)anchor.parentNode.insertBefore(button,anchor);else document.querySelector('.toolbar').appendChild(button);
  if(staticViewer){
   cropControls=document.createElement('span');
   const addDimension=name=>{
    const label=document.createElement('label'), input=document.createElement('input');
    input.type='number';input.min='1';input.max=String(maxCropSize);input.step='1';
    input.value=String(maxCropSize);input.required=true;input.style.width='5.5rem';
    label.append(name+' ',input);cropControls.append(label,' ');
    return input;
   };
   cropWidth=addDimension('Width');cropHeight=addDimension('Height');
   cropControls.append('px');button.after(cropControls);
  }
  button.addEventListener('click',()=>{if(state.crop){state.crop=null;redraw();return}choose()});
  const vp=$id('viewport');
  /* document capture runs before viewer.js's own capture listener on #viewport, which stops the event while labeling waits
     for full resolution; while picking, the press is ours alone (no "view-only" note, no pan) and the click still follows */
  if(vp){document.addEventListener('pointerdown',e=>{if(!vp.contains(e.target))return;state.down=[e.clientX,e.clientY];if(state.picking)e.stopPropagation()},true);
   vp.addEventListener('click',e=>{if(!state.picking||!state.down||Math.abs(e.clientX-state.down[0])+Math.abs(e.clientY-state.down[1])>4)return;
    if(typeof rp==='function')pick(rp(e))})}
  paintButton();return true}
 window.recorteVista={state,windowAt,pick,choose,init,
  /* viewer.js: start of show(); another segment drops the crop */
  showing(){if(state.crop&&state.crop.lam!==lam())state.crop=null},
  /* viewer.js: the reduced view is on screen ({url,w,h}) or a full-resolution image is (null) */
  reduced(r){state.reduced=r||null;if(!r)state.picking=false;else state.picking=state.picking&&!state.crop;paintButton();
   if(staticViewer&&r&&state.picking)document.getElementById('notice').textContent=cropHint},
  /* viewer.js: a crop that fails to load falls back to the reduced view */
  failed(){if(!state.crop)return false;state.crop=null;say('The crop could not be loaded; back to the reduced view');return true},
  /* only maps of the cropped segment (other models in compare panes too), never those of other segments */
  query:frame=>state.crop&&String(frame||'').includes('/segments/'+state.crop.lam+'/')?'&recorte='+[state.crop.x,state.crop.y,state.crop.ancho,state.crop.alto].join(','):'',
  /* canvas key part, placed before |c<depth> so the depth-stripping owner check (vetoGuardado) still matches */
  key:()=>{
   const crop=state.crop;if(!crop)return '';
   const key='|r'+crop.x+','+crop.y;
   // Keep existing 2048-pixel drafts under their original keys.
   const legacySize=crop.ancho===Math.min(2048,crop.ancho_mapa)&&crop.alto===Math.min(2048,crop.alto_mapa);
   return staticViewer&&!legacySize?key+','+crop.ancho+'x'+crop.alto:key;
  },
  info:()=>state.crop?{x:state.crop.x,y:state.crop.y,ancho:state.crop.ancho,alto:state.crop.alto,ancho_mapa:state.crop.ancho_mapa,alto_mapa:state.crop.alto_mapa}:null,
  title:()=>state.crop?' · crop at '+state.crop.x+', '+state.crop.y+' of '+state.crop.ancho_mapa+' × '+state.crop.alto_mapa:'',
  ready:init()};
})();
