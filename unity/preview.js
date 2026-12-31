// WebGL 2 preview of BeaconArt.Generate. The background and glow are GLSL
// ports of the Unity Resources shaders. No external 3D library or tracking.
window.coastPreview = async (canvas, reportFrame) => {
  const gl = canvas.getContext('webgl2',{alpha:false, antialias:true, powerPreference:'default'});
  if (!gl) throw Error('WebGL2 unavailable');
  const header = `#version 300 es
precision highp float;
#define saturate(x) clamp(x,0.0,1.0)
uniform vec4 _BcnView, _BcnLight, _BcnPos, _BcnBeam;
uniform float seconds, yaw;
`;
  const screen = `out vec2 coord;
void main(){
    coord = vec2(gl_VertexID == 1 ? 2.0 : 0.0, gl_VertexID == 2 ? 2.0 : 0.0);
    gl_Position=vec4(2.0*coord-1.0,0.0,1.0);
}`;
  function program(v,f){
    const pr=gl.createProgram();
    for(const [type,source] of [[gl.VERTEX_SHADER,v],[gl.FRAGMENT_SHADER,'out vec4 pixel;\n'+f]]){
      const shader=gl.createShader(type);
      gl.shaderSource(shader, header+source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
      gl.attachShader(pr,shader);
      gl.deleteShader(shader);
    }
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(pr));
    const loc=name=>gl.getUniformLocation(pr,name);
    return {pr,view:loc('_BcnView'),light:loc('_BcnLight'),pos:loc('_BcnPos'),beam:loc('_BcnBeam'),t:loc('seconds'),yaw:loc('yaw')};
  }
  const sky=program(screen,`in vec2 coord;
float hash(vec2 p)
{
    vec3 q=fract(p.xyx*vec3(.1031,.11369,.13787));
    q+=dot(q,q.yzx+19.19);
    return fract((q.x+q.y)*q.z);
}
float ridge(float x)
{
    float a=floor(x);
    return mix(hash(vec2(a,4.0)),hash(vec2(a+1.0,4.0)),fract(x));
}
float stars(vec2 p,float grid,float t)
{
    vec2 c=p*grid;
    float n=hash(floor(c));
    vec2 d=abs(fract(c)-.19-.62*fract(n*vec2(87,213)));
    float v=1.0-smoothstep(.012,.072,length(d));
    if(n>.982)
        v+=.52*(1.0-smoothstep(.006,.026,min(d.x,d.y)))*
           (1.0-smoothstep(.02,.21,max(d.x,d.y)));
    return step(.83,n)*v*(.72+.27*sin(t*1.8+n*181.0));
}
float ripples(vec2 p,float speed)
{
    float row=floor(p.y);
    float seed=hash(vec2(row,7.7));
    float a=p.x+seed*18.0+speed*(.13+seed*.17);
    float cell=hash(vec2(floor(a),row));
    float w=.12+.25*cell;
    float lineX=1.0-smoothstep(w-.032,w+.032,abs(fract(a)-.5));
    float lineY=1.0-smoothstep(.12,.23,abs(fract(p.y)-.5));
    return lineX*lineY*cell*cell*(.68+.32*sin(speed+seed*42.0));
}
void main()
{
    vec2 uv=coord;
    float t=seconds;
    float day=_BcnLight.a, quality=_BcnView.w;
    vec2 p=(uv-_BcnPos.xy)*_BcnView.xy;
    float moonX=-min(2.55,_BcnView.x*.29);
    float horizon=.56;
    vec3 col;
    if(uv.y>=horizon)
    {
        float h=saturate((uv.y-horizon)/(1.0-horizon));
        vec3 skyTop=mix(vec3(.033,.057,.165),vec3(.24,.61,.925),day);
        vec3 skyMid=mix(vec3(.206,.258,.566),vec3(.58,.838,1.0),day);
        vec3 sunset=mix(vec3(.982,.54,.488),vec3(1.0,.925,.74),day);
        col=mix(sunset,skyMid,smoothstep(.0,.40,h));
        col=mix(col,skyTop,smoothstep(.27,1.04,h));
        vec2 sky=vec2(p.x,(uv.y-.5)*_BcnView.y);
        vec2 d=sky-vec2(moonX,min(3.72,_BcnView.y*.36));
        float radius=length(d);
        float disc=1.0-smoothstep(.421,.442,radius);
        float crescent=smoothstep(.39,.412,length(d-vec2(.162,.108)));
        vec3 glow=mix(vec3(.22,.39,.65),vec3(.99,.72,.30),day);
        col+=glow*(.32*exp(-1.53*radius)+.14*exp(-6.0*abs(radius-.43)));
        if(day<.5)
        {
            float spark=stars(sky,2.48,t);
            if(quality>1.5) spark+=.54*stars(sky+3.7,4.47,t);
            col+=vec3(.89,.936,1)*spark*smoothstep(.28,.72,h)*(1.0-disc);
        }
        col=mix(col,vec3(1.0,.96,.815),disc*mix(crescent,1.0,day));
        if(quality>.5)
        {
            vec2 c=sky*vec2(.42,5.4);
            float cloud=ripples(c,-t*.075);
            col+=vec3(.98,.68,.52)*cloud*(1.0-smoothstep(.27,.69,h))*.24;
        }
        float farHill=.046+.208*ridge(p.x*.52+14.0)+.043*ridge(p.x*2.41);
        float nearHill=.013+.121*ridge(p.x*.74-7.1)+.027*ridge(p.x*3.54);
        vec3 distant=mix(vec3(.315,.304,.556),vec3(.49,.712,.801),day);
        vec3 close=mix(vec3(.146,.192,.392),vec3(.23,.513,.653),day);
        col=mix(col,distant,1.0-smoothstep(farHill,farHill+.005,h));
        col=mix(col,close,1.0-smoothstep(nearHill,nearHill+.005,h));
    }
    else
    {
        float depth=saturate(uv.y/horizon);
        vec2 w=vec2(p.x,p.y/_BcnView.z);
        vec3 deep=mix(vec3(.028,.084,.185),vec3(.052,.316,.514),day);
        vec3 shallows=mix(vec3(.177,.291,.597),vec3(.132,.666,.759),day);
        vec3 edge=mix(vec3(.477,.459,.743),vec3(.648,.856,.931),day);
        col=mix(deep,shallows,depth);
        col=mix(col,edge,smoothstep(.57,1.0,depth));
        float wave=ripples(w*vec2(1.4,3.4),t);
        float glitter=ripples(w*vec2(2.8,5.28),-t*.87);
        if(quality>1.5) glitter+=.48*ripples(w*vec2(4.2,9.5),t*.71);
        col+=vec3(.33,.64,.87)*(.35*wave+.24*glitter);
        float r=length(w);
        float wobble=.12*sin(w.x*5.6+t)+.15*cos(w.y*4.2+t*1.3);
        float ring=r+wobble+.057*sin(8.0*r-2.0*t);
        col*=.67+.33*smoothstep(2.8,4.6,ring);
        float foam=1.0-smoothstep(.018,.12,abs(ring-3.37));
        if(quality>.5)
            foam+=.52*(1.0-smoothstep(.015,.064,abs(ring-3.69-.14*sin(t))));
        col+=vec3(.61,.89,.96)*foam*(.11+.46*glitter+.25*wave);
        float moonshine=exp(-abs(w.x-moonX+.15*wobble)*(1.7+1.3*depth));
        col+=vec3(1,.85,.56)*moonshine*(.073+.58*wave+.46*glitter);
        float reflection=exp(-abs(w.x+.35*wobble)*1.64)*(1.0-smoothstep(-5.0,-1.0,w.y));
        float sweep=saturate(-_BcnBeam.y);
        col+=_BcnLight.rgb*reflection*(.12+.62*wave+.75*glitter)*
             (.5+.5*sweep)*(1.0-day*.69);
    }
    col=saturate(col);
    pixel=vec4(col,1.0);
}
`);
  const lens=program(screen,`in vec2 coord;
void main()
{
    vec2 p=(coord-_BcnPos.xz)*_BcnView.xy;
    vec2 dir=vec2(_BcnBeam.x,_BcnBeam.y*_BcnView.z);
    float inv=inversesqrt(max(.0001,dot(dir,dir)));
    float lengthwise=dot(p,dir)*inv*inv;
    float across=abs(p.x*dir.y-p.y*dir.x)*inv;
    float width=max(.01,.125+lengthwise*.131);
    float dist=across/width;
    float inside=1.0-smoothstep(.86,1.03,dist);
    float beam=inside*.42+.37*(1.0-smoothstep(.03,1.15,dist));
    float front=1.0-smoothstep(-.20,.58,_BcnBeam.y);
    beam*=smoothstep(.08,.56,lengthwise)*(1.0-smoothstep(.25,11.0,lengthwise));
    beam*=mix(.35,1.0,front)*mix(.81,.25,_BcnLight.a);
    float r=length(p);
    float flare=pow(saturate(-_BcnBeam.y),22.0);
    float aura=exp(-2.75*r)*(.75+flare*.66)+.35*exp(-6.9*r);
    float core=exp(-5.3*length(p*vec2(.83,1.53)));
    float streak=exp(-24.0*abs(p.y)-1.84*abs(p.x))*(.24+flare*.72);
    vec3 rgb=_BcnLight.rgb*(beam+aura+streak)+core*vec3(.94,.985,1.0);
    rgb*=mix(1.0,.57,_BcnLight.a);
    pixel=vec4(rgb,0.0);
}
`);
  const island=program(`layout(location=0) in vec3 position;
layout(location=1) in vec4 tint;
out vec3 world;
flat out vec4 paint;
void main(){
    world=position/2048.0;
    paint=tint;
    float cy=cos(yaw), sy=sin(yaw);
    float x=dot(world.xz,vec2(cy,sy));
    float z=dot(world.xz,vec2(-sy,cy));
    float y=world.y-2.35;
    gl_Position=vec4(2.0*(x/_BcnView.x+_BcnPos.x-.5),
                     2.0*(y*_BcnPos.w+z*_BcnView.z)/_BcnView.y,
                     (z*_BcnPos.w-y*_BcnView.z)/12.0,1.0);
}`,`in vec3 world;
flat in vec4 paint;
void main(){
    vec3 n = -normalize(cross(dFdx(world),dFdy(world)));
    if (world.y<0.0) discard;
    float day=_BcnLight.a;
    float key = saturate(dot(n,vec3(-.50,.70,-.51)));
    float rim = saturate(dot(n,vec3(.70,.28,.65)));
    vec3 ambient=mix(vec3(.53,.60,.79),vec3(.74,.82,.91),day);
    vec3 warm=vec3(.45,.34,.22)*key;
    vec3 edge=mix(vec3(.22,.23,.39),vec3(.12,.16,.18),day)*rim;
    vec3 col=(paint.rgb/255.0)*(ambient+warm)+edge;
    float sweep=saturate(dot(world.xz,_BcnBeam.zw)*2.2);
    float halo=saturate(1.0-abs(world.y-5.25)*1.45);
    col+=_BcnLight.rgb*halo*(.09+.19*sweep)*(1.0-.7*day);
    col=mix(vec3(.075,.135,.235),col,saturate(.57+2.8*world.y));
    if (paint.w==1.0) col=_BcnLight.rgb*.82+.18;
    pixel=vec4(saturate(col),1.0);
}`);
  async function loadMesh(filename){
    const req=await fetch(filename);
    if (!req.ok) throw Error('Mesh HTTP '+req.status);
    const bytes=await req.arrayBuffer();
    if (!bytes.byteLength || bytes.byteLength%30 || bytes.byteLength>4e6) throw Error('Invalid mesh');
    const vao=gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER,bytes,gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0,3,gl.SHORT,false,10,0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1,4,gl.UNSIGNED_BYTE,false,10,6);
    gl.bindVertexArray(null);
    return {vao, count:bytes.byteLength/10};
  }
  const land=await loadMesh('island.bin');
  let details, fetching=false, state, dirty=false;
  let last=0, clock=0, phase=-1.25;
  function setView(v){
    state=v;
    dirty=true;
    if (v.tier>0 && !details && !fetching){
      fetching=true;
      loadMesh('coast.bin').then(mesh=>{ details=mesh; dirty=true; })
        .catch(()=>{ fetching=false; });
    }
  }
  function render(now){
    requestAnimationFrame(render);
    if (!state || document.hidden || gl.isContextLost()) return;
    const {day, tier, shift, yaw, rgb, quiet}=state;
    const dt=now-last;
    if (!dirty && (quiet || dt < (tier===0?32:15.5))) return;
    last=now; dirty=false;
    if (!quiet) {clock+=Math.min(90,dt)*.001;phase=clock*.45-1.25}
    const angle=yaw*Math.PI/180, relative=phase-angle;
    const aspect=canvas.width/canvas.height, sin=.207912, cos=.978148;
    const h=Math.max(9.8,3.93/(aspect*(.5-shift))), w=h*aspect;
    function use(p){
      gl.useProgram(p.pr);
      gl.uniform4f(p.view,w,h,sin,tier);
      gl.uniform4f(p.pos,.5+shift,.5-2.35*cos/h,.5+2.90*cos/h,cos);
      gl.uniform4f(p.beam,Math.sin(relative),-Math.cos(relative),Math.sin(phase),-Math.cos(phase));
      gl.uniform4f(p.light,...rgb,+day);
      gl.uniform1f(p.t,clock);gl.uniform1f(p.yaw,angle);
    }
    gl.viewport(0,0,canvas.width,canvas.height);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    use(sky); gl.drawArrays(gl.TRIANGLES,0,3);
    gl.enable(gl.DEPTH_TEST); gl.enable(gl.CULL_FACE); gl.frontFace(gl.CW);
    use(island);
    for (const mesh of [land, tier?details:null]){
      if (mesh){gl.bindVertexArray(mesh.vao);gl.drawArrays(gl.TRIANGLES,0,mesh.count)}
    }
    gl.bindVertexArray(null);gl.disable(gl.CULL_FACE);gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE);
    use(lens);gl.drawArrays(gl.TRIANGLES,0,3);
    gl.disable(gl.BLEND);
    reportFrame(now);
  }
  requestAnimationFrame(render);
  return setView;
};
