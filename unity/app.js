(() => {
  'use strict';
  const $=id=>document.getElementById(id), write=(id,value)=>{ $(id).textContent=value };
  const canvas=$('view');
  const options=new URLSearchParams(location.search);
  const prefs = {
    read(key){try {return localStorage.getItem('pages-test:'+key)} catch {return null}},
    set(key,value){try {localStorage.setItem('pages-test:'+key,value)} catch {}}
  };
  const palette={
    amber:['琥珀黄','ffbe52'],mint:['薄荷绿','51f4c4'],azure:['晴空蓝','51bcff'],
    rose:['珊瑚粉','ff7b9e'],violet:['丁香紫','bd91ff']
  };
  const device=BeaconQuality.detect(navigator,innerWidth);
  const levels=['流畅','均衡','高清'];
  const param=options.get('quality')??prefs.read('3d-quality');
  let mode=['0','1','2'].includes(param)?Number(param):-1;
  let tier=mode<0?device.tier:mode, setView=null, day=prefs.read('theme')==='day';
  let yaw=26, cloud='', preview='', shift=.18, quiet=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let currentEngine='', windowStart=0, frames=0, slow=0, recentChange=0;
  let native=false;
  const buttons=Array.from($('levels').children);
  function sync(){
    const active=preview || cloud || 'amber';
    const [name,hex]=palette[active];
    document.body.classList.toggle('day',day);
    write('themeLabel',day?'夜间':'日间');
    write('hue',(preview?'本机试色':cloud?'云端灯色':'本机灯色')+' · '+name);
    $('restore').hidden=!preview;
    write('restore',cloud?'恢复云端':'恢复默认');
    buttons.forEach(b=>b.setAttribute('aria-pressed',String(+b.dataset.q===mode)));
    for(const b of $('swatches').children) b.setAttribute('aria-pressed',String(b.dataset.color===active));
    write('actual',mode<0?device.label+' · '+levels[tier]:'手动 · '+levels[tier]);
    document.documentElement.dataset.tier=tier;
    if (setView) setView({tier,day,hex,yaw,shift,quiet,rgb:hex.match(/../g).map(x=>parseInt(x,16)/255)});
  }
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    shift=matchMedia('(max-width:720px),(max-aspect-ratio:9/10)').matches?0:.18;
    const [x,y]=BeaconQuality.size(tier,w,h,window.devicePixelRatio,mode===2);
    if (canvas.width!==x||canvas.height!==y) {canvas.width=x;canvas.height=y}
    write('resolution',x+'×'+y);
    sync();
  }
  function quality(q,manual){
    if (manual){
      mode=q;
      prefs.set('3d-quality',String(q));
    }
    tier=q<0?device.tier:q;
    slow=frames=0;windowStart=recentChange=performance.now();
    resize();
  }
  function report(now){
    if (!setView || document.hidden) return;
    if (quiet && !native) {write('fps','静态');return}
    if(!windowStart) windowStart=now;
    frames++;
    if (now-windowStart<1600) return;
    const rate=Math.round(1000*frames/(now-windowStart));
    write('fps',rate+' FPS');
    frames=0;windowStart=now;
    if (mode!==-1 || !tier || now-recentChange<3600) return;
    slow=rate<(tier===2?36:24)?slow+1:0;
    if(slow>=3)quality(tier-1,false);
  }
  for(const [key,[name,hex]] of Object.entries(palette)){
    const b=document.createElement('button');
    b.type='button';b.title=name;b.dataset.color=key;
    b.style.setProperty('--color','#'+hex);
    b.setAttribute('aria-label','本机预览'+name);
    b.onclick=()=>{preview=key===cloud?'':key;sync()};
    $('swatches').append(b);
  }
  buttons.forEach(b=>b.onclick=()=>quality(+b.dataset.q,true));
  $('theme').onclick=()=>{day=!day;prefs.set('theme',day?'day':'night');sync()};
  $('restore').onclick=()=>{preview='';sync()};
  $('home').onclick=()=>{yaw=26;sync()};
  let drag=null;
  canvas.onpointerdown=e=>{
    if (!e.isPrimary||e.button!==0) return;
    drag={id:e.pointerId,x:e.clientX,angle:yaw};
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{
    if (drag?.id!==e.pointerId) return;
    yaw=(drag.angle+(e.clientX-drag.x)*260/canvas.clientWidth)%360;
    sync();
  };
  canvas.onlostpointercapture=canvas.onpointercancel=()=>{drag=null};
  canvas.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','Home'].includes(e.key))return;
    e.preventDefault();yaw=e.key==='Home'?26:yaw+(e.key==='ArrowLeft'?-10:10);sync();
  };
  addEventListener('resize',resize);
  document.addEventListener('visibilitychange',()=>{frames=slow=0;windowStart=recentChange=performance.now();if(!document.hidden)resize()});
  if (window.ResizeObserver) new ResizeObserver(resize).observe($('sea'));
  canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();write('loading','图形连接中断，正在等待恢复…');$('loading').hidden=false});
  canvas.addEventListener('webglcontextrestored',()=>location.reload());
  resize();

  // Only published configuration and the latest broadcast, no guestbook request.
  async function read(path) {
    const ctrl=new AbortController(),timer=setTimeout(()=>ctrl.abort(),10000);
    try {
      const response=await fetch('https://ycuumiugyjvcrvbhltri.supabase.co/rest/v1/'+path,{
        headers:{apikey:'sb_publishable_RsTWkFl05zMiDFl4U1ctjQ_MaTO6Kpw',Accept:'application/json'},
        credentials:'omit',redirect:'error',cache:'no-store',signal:ctrl.signal
      });
      if (!response.ok) throw Error('Cloud unavailable');
      return await response.json();
    } finally { clearTimeout(timer) }
  }
  read('rpc/lighthouse_status').then(c=>{
    if (!Object.prototype.hasOwnProperty.call(palette,c.color)||!/^\d+\.\d+\.\d+$/.test(c.version)) throw Error('Invalid config');
    cloud=c.color;
    if (preview===cloud) preview='';
    write('connect','云端已连接');write('version','v'+c.version);sync();
  }).catch(()=>{write('connect','离线预览');$('led').style.background='#ffba60'});
  read('announcements?select=body,created_at&order=created_at.desc&limit=1')
    .then(rows=>write('notice',rows[0]?.body||'暂无广播'))
    .catch(()=>write('notice','灯塔广播暂时离线'));
  async function loadWasm(manifest){
    if(!new URL(manifest.codeUrl,location.href).pathname.endsWith('.wasm.gz'))return null;
    write('loading','下载 Unity 引擎…');
    const response=await fetch(manifest.codeUrl,{credentials:'omit',mode:'same-origin',redirect:'error'});
    if(!response.ok)throw Error('Unity WASM HTTP '+response.status);
    let bytes=new Uint8Array(await response.arrayBuffer());
    // A host may already have decoded a gzip representation for the browser.
    if(bytes[0]===31 && bytes[1]===139){
      write('loading','解压 Unity 引擎…');
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      bytes=new Uint8Array(await new Response(stream).arrayBuffer());
    }
    if(bytes.length!==manifest.wasmBytes || bytes[0]!==0 || bytes[1]!==97 || bytes[2]!==115 || bytes[3]!==109)
      throw Error('Invalid Unity WebAssembly file');
    const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
    const hex=Array.from(digest,b=>b.toString(16).padStart(2,'0')).join('');
    if(hex!==manifest.wasmSHA256)throw Error('Unity WebAssembly release mismatch');
    return URL.createObjectURL(new Blob([bytes],{type:'application/wasm'}));
  }
  async function startUnity(manifest){
    const loader=document.createElement('script');
    loader.src=manifest.loader;
    await new Promise((ok,fail)=>{loader.onload=ok;loader.onerror=fail;document.head.append(loader)});
    const ready=new Promise(ok=>window.addEventListener('beacon-ready',ok,{once:true}));
    window.beaconFrame=()=>report(performance.now());
    const localWasm=await loadWasm(manifest);
    let instance;
    try {
      instance=await createUnityInstance(canvas,{
        dataUrl:manifest.dataUrl,frameworkUrl:manifest.frameworkUrl,codeUrl:localWasm||manifest.codeUrl,
        streamingAssetsUrl:'StreamingAssets',companyName:'NoNameFaces',productName:'Lighthouse',
        productVersion:'1.0',matchWebGLToCanvasSize:false,devicePixelRatio:1
      },v=>write('loading','启动 Unity · '+Math.round(v*100)+'%'));
    } finally {
      if(localWasm)URL.revokeObjectURL(localWasm);
    }
    await Promise.race([ready,new Promise((_,reject)=>setTimeout(()=>reject(Error('Scene not ready')),15000))]);
    return v=>instance.SendMessage('Beacon','SetView',[v.tier,+v.day,v.hex,v.yaw,v.shift].join(','));
  }
  async function start(){
    native=!!window.BEACON_PLAYER && options.get('engine')!=='preview' && !(device.budget && mode<0);
    currentEngine=native?'Unity Web':'轻量 WebGL';
    write('engine',currentEngine);
    setView=await (native?startUnity(window.BEACON_PLAYER):coastPreview(canvas,report));
    windowStart=recentChange=performance.now();
    resize();$('loading').hidden=true;
    document.documentElement.dataset.renderer=native?'unity':'webgl';
  }
  start().catch(error=>{
    console.error(error);
    if (native) {
      const next=new URL(location.href);next.searchParams.set('engine','preview');location.replace(next.href);return;
    }
    write('loading','3D 加载失败，请开启 WebGL 2 或返回像素版。');
    write('engine','无法渲染');document.documentElement.dataset.renderer='error';
  });
})();
