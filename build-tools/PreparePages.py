"""Stage just the public Unity Web files. The original local build is preserved."""
import gzip
import hashlib
import json
from pathlib import Path
import re
import struct
import zlib

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / 'unity'
STAGE = ROOT / 'Lighthouse' / 'Builds' / 'Pages' / 'unity'

def sha(data):
    return hashlib.sha256(data).hexdigest()

def prepare():
    (STAGE/'Build').mkdir(parents=True,exist_ok=True)
    manifest={}
    for key,suffix in [('loader','loader.js'),('frameworkUrl','framework.js'),
                       ('dataUrl','data'),('codeUrl','wasm')]:
        name='Build/Beacon.'+suffix
        data=(SOURCE/name).read_bytes()
        if not data:
            raise ValueError('Empty '+name)
        if suffix=='wasm':
            if data[:8]!=b'\0asm\x01\0\0\0':
                raise ValueError('Expected Unity Web uncompressed WASM')
            raw=data
            manifest['wasmBytes']=len(raw)
            manifest['wasmSHA256']=sha(raw)
            # Deterministic gzip header (no local filename or time).
            data=(bytes.fromhex('1f8b08000000000000ff')+zlib.compress(raw,6)[2:-4]
                  +struct.pack('<II',zlib.crc32(raw),len(raw)))
            if gzip.decompress(data)!=raw:
                raise ValueError('Gzip did not round-trip')
            name+='.gz'
        (STAGE/name).write_bytes(data)
        manifest[key]=name+'?v='+sha(data)[:12]
        print(name,len(data),sha(data))
    config=('window.BEACON_PLAYER='+json.dumps(manifest,separators=(',',':'))+';\n').encode()
    (STAGE/'player.js').write_bytes(config)
    for name in ('app.js','quality.js','screen.css','preview.js','island.bin','coast.bin'):
        (STAGE/name).write_bytes((SOURCE/name).read_bytes())
    index=(SOURCE/'index.html').read_text(encoding='utf-8-sig')
    for name in ('player.js','app.js'):
        link=name+'?v='+sha((STAGE/name).read_bytes())[:12]
        index,n=re.subn(r'src="'+re.escape(name)+r'(?:\?[^"]*)?"','src="'+link+'"',index)
        if n!=1:raise ValueError('Expected one '+name+' reference')
    (STAGE/'index.html').write_bytes(index.encode('utf-8'))
    print('Ready in Lighthouse/Builds/Pages/unity')

if __name__=='__main__':
    prepare()
