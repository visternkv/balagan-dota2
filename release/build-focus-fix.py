from pathlib import Path
from hashlib import sha256
from zipfile import ZipFile, ZIP_DEFLATED
import subprocess, sys
root=Path(__file__).resolve().parents[1]
old=Path(sys.argv[1]); new=Path(sys.argv[2])
assert sha256(old.read_bytes()).hexdigest()=='6ed87eaedc33fe42862ac0bd107ede601664f0b83f8402492c0b9050cd7e35ec', 'Unexpected base archive'
base=subprocess.check_output(['git','show','21f987bd8956cafded421e0ad2a32578de37b0aa:web/live.js'],cwd=root).decode().replace('</script','<\\/script').encode()
updated=(root/'web/live.js').read_text().replace('</script','<\\/script').encode()
with ZipFile(old) as src:
    orig=src.read('resources/app/index.html');assert orig.count(base)==1
    data=orig.replace(base,updated);assert data.replace(updated,base)==orig
    entries={'resources/app/main.cjs':(root/'portable/main.cjs').read_bytes(),'resources/app/index.html':data,'resources/app/package.json':(root/'portable/package.json').read_bytes()}
    with ZipFile(new,'w',ZIP_DEFLATED,compresslevel=4) as dest:
        for n in src.namelist():
            if n.endswith('/'):continue
            dest.writestr(n,entries[n] if n in entries else src.read(n))
        dest.writestr('Обновление 1.0.1.txt',(root/'release'/'1.0.1-ru.txt').read_bytes())
with ZipFile(old) as src,ZipFile(new) as dest:
    assert dest.testzip() is None
    assert set(dest.namelist())=={n for n in src.namelist() if not n.endswith('/')}|{'Обновление 1.0.1.txt'}
    for n in src.namelist():
        if n.endswith('/'):continue
        assert dest.read(n)==(entries[n] if n in entries else src.read(n)),n
    assert dest.read('Balagan.exe')[:2]==b'MZ'
print(new, new.stat().st_size, sha256(new.read_bytes()).hexdigest())
