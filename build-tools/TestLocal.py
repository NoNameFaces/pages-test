"""Local Unity smoke test with a temporary, headless Chrome/Edge profile. No driver required."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit
import json
import os
import queue
import re
import subprocess
import sys
import tempfile
import threading
import time

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / ('Lighthouse/Builds/Pages/unity' if '--pages' in sys.argv else 'unity')
WASM = 'wasm.gz' if '.wasm.gz' in (WEB/'player.js').read_text(encoding='utf-8-sig') else 'wasm'
FILES = {'/Build/Beacon.'+suffix for suffix in (WASM,'data','framework.js','loader.js')}
REPORT = queue.Queue()
REQUESTS = set()
FINISHED = threading.Event()
HARNESS = r"""
let frames=0,ready=false,finished=false;
const emit=(state,values=[])=>{
    if(finished)return;
    finished=true;
    fetch('/__result',{method:'POST',body:JSON.stringify([state,frames,...values])});
};
const get=HTMLCanvasElement.prototype.getContext;
HTMLCanvasElement.prototype.getContext=function(kind,opts){
  if (this.id==='view' && kind.includes('webgl')) opts={...opts,preserveDrawingBuffer:true};
  return get.call(this,kind,opts);
};
window.addEventListener('beacon-ready',()=>{ready=true});
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function test(){
    if (new URLSearchParams(location.search).get('engine')==='preview') return emit('fallback');
    for(let i=0; i<1100 && document.documentElement.dataset.renderer!=='unity'; i++){
        if(['webgl','error'].includes(document.documentElement.dataset.renderer))return emit('fallback');
        await pause(100);
    }
    if(!ready || document.documentElement.dataset.renderer!=='unity')return emit('startup');
    const cb=window.beaconFrame;
    if(typeof cb!=='function')return emit('no-frame-callback');
    window.beaconFrame=()=>{frames++;cb()};
    const canvas=document.getElementById('view'),sky=document.createElement('canvas');
    sky.width=32;sky.height=18;
    const cx=sky.getContext('2d',{willReadFrequently:true});
    const sample=async()=>{
        const before=frames;
        for (let i=0;frames-before<6 && i<200;i++)await pause(50);
        if(frames-before<6)throw new Error('stalled');
        cx.drawImage(canvas,.06*canvas.width,.07*canvas.height,.22*canvas.width,.15*canvas.height,0,0,32,18);
        const px=cx.getImageData(0,0,32,18).data;
        let sum=0;
        for(let i=0;i<px.length;i+=4)sum+=px[i]*.21+px[i+1]*.72+px[i+2]*.07;
        return Math.round(4*sum/px.length);
    };
    // Scene.Start may fire while Unity is still fading out its startup overlay.
    await pause(3500);
    const theme=document.getElementById('theme'),night=await sample();
    theme.click();
    const day=await sample();
    theme.click();
    const again=await sample();
    for (const q of [0,2,1]) {
        document.querySelector('#levels [data-q="'+q+'"]').click();
        if(+document.documentElement.dataset.tier!==q)return emit('tier');
        await sample();
        const [x,y]=BeaconQuality.size(q,canvas.clientWidth,canvas.clientHeight,devicePixelRatio,q===2);
        if(canvas.width!==x || canvas.height!==y || !canvas.width || !canvas.height)return emit('size');
    }
    emit('unity',[night,day,again]);
}
// Let headless --dump-dom finish naturally after the test has reported.
const pending=new Image();
pending.src='/__pending.png';
addEventListener('DOMContentLoaded',()=>test().catch(e=>emit(e.message==='stalled'?'stalled':'canvas')));
"""

class Local(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.wasm':'application/wasm',
                      '.data':'application/octet-stream'}
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory=str(WEB),**kwargs)
    def log_message(self,*args):
        pass
    def end_headers(self):
        self.send_header('Content-Security-Policy',"connect-src 'self' blob: data:")
        self.send_header('Cache-Control','no-store')
        super().end_headers()
    def do_GET(self):
        p=urlsplit(self.path).path
        if p=='/__pending.png':
            FINISHED.wait(165)
            self.send_response(204)
            self.end_headers()
        elif p in {'/','/__test.js'}:
            if p=='/':
                page=(WEB/'index.html').read_text(encoding='utf-8-sig')
                page=re.sub(r'(?=<script src="player\.js(?:\?[^"]*)?">)','<script src="/__test.js"></script>',page,count=1)
                data=page.encode('utf-8')
                kind='text/html'
            else:
                data=HARNESS.encode('utf-8')
                kind='text/javascript'
            self.send_response(200)
            self.send_header('Content-Type',kind+'; charset=utf-8')
            self.send_header('Content-Length',str(len(data)))
            self.end_headers()
            self.wfile.write(data)
        elif p in FILES or p in {'/app.js','/preview.js','/quality.js','/screen.css','/player.js','/coast.bin','/island.bin'}:
            REQUESTS.add(p)
            super().do_GET()
        else:
            self.send_error(404)
    def do_POST(self):
        if self.path!='/__result' or self.headers.get('Origin')!=f'http://127.0.0.1:{self.server.server_port}':
            self.send_error(403)
            return
        size=int(self.headers.get('Content-Length','0'))
        if not 0<size<128:
            self.send_error(400)
            return
        report=json.loads(self.rfile.read(size))
        self.send_response(204)
        self.end_headers()
        REPORT.put(report)
        FINISHED.set()

def validate(items):
    if items[0]!='unity':
        status=items[0] if items[0] in {'fallback','startup','stalled','canvas','tier','size','no-frame-callback'} else 'unknown'
        raise RuntimeError('Unity player test failed at '+status)
    if not FILES.issubset(REQUESTS):
        raise RuntimeError('Incomplete Unity player requests')
    _,frames,night,day,again=items
    if not all(isinstance(v,int) for v in items[1:]) or frames<36:
        raise RuntimeError('Insufficient C# frames')
    if day-max(night,again)<35 or abs(night-again)>20:
        raise RuntimeError(f'SetView sky brightness mismatch: {night}/{day}/{again}')
    return f'PASS: Unity Web, four player resources, {frames} C# frames, night/day/night {night}/{day}/{again}, 3 quality selections'

def main():
    if not all((WEB/name[1:]).is_file() for name in FILES):
        raise RuntimeError('Native Unity build missing')
    candidates=[Path(os.environ[base])/name for name in ('Microsoft/Edge/Application/msedge.exe','Google/Chrome/Application/chrome.exe')
                for base in ('ProgramFiles(x86)','ProgramFiles','LOCALAPPDATA') if base in os.environ]
    exe=next((p for p in candidates if p.is_file()),None)
    if not exe:
        raise RuntimeError('Headless Chrome/Edge unavailable')
    (ROOT/'Lighthouse'/'Library').mkdir(parents=True,exist_ok=True)
    with ThreadingHTTPServer(('127.0.0.1',0),Local) as server, tempfile.TemporaryDirectory(
            prefix='BeaconBrowser-',dir=ROOT/'Lighthouse'/'Library',ignore_cleanup_errors=True) as profile:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        args=[str(exe),'--headless=new','--no-first-run','--no-default-browser-check','--disable-sync',
              '--dump-dom','--enable-logging=stderr','--disable-background-networking','--window-size=1440,960','--user-data-dir='+profile,
              f'http://127.0.0.1:{server.server_port}/?quality=1']
        browser=subprocess.Popen(args,stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.PIPE)
        try:
            try:
                try: browser.communicate(timeout=25)
                except subprocess.TimeoutExpired:
                    if not REQUESTS: raise RuntimeError('Headless browser did not request the local test page')
                    browser.communicate(timeout=150)
            except subprocess.TimeoutExpired:
                if REPORT.empty(): raise RuntimeError('Timed out waiting for Unity Web') from None
            if REPORT.empty():
                loaded=len(FILES.intersection(REQUESTS))
                raise RuntimeError(f'Browser ended without a result. Player resources requested: {loaded}/4')
            return validate(REPORT.get_nowait())
        finally:
            FINISHED.set()
            if browser.poll() is None:
                browser.terminate()
                try: browser.wait(timeout=5)
                except subprocess.TimeoutExpired: browser.kill()
            server.shutdown()

if __name__=='__main__':
    try: result=main()
    except (OSError,ValueError,RuntimeError) as e: result='FAIL: '+str(e)
    print(result,flush=True)
    logs=ROOT/'Lighthouse'/'Logs'
    logs.mkdir(parents=True,exist_ok=True)
    with (logs/'BeaconTest.log').open('a',encoding='utf-8') as out:
        out.write(time.strftime('%H:%M:%S ')+result+'\n')
    sys.exit(0 if result.startswith('PASS:') else 1)
