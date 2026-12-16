"""Bundle the Windows x64 application with an official, hash-checked Electron runtime."""
from pathlib import Path
import hashlib
import os
from subprocess import run
import sys
from tempfile import TemporaryDirectory
from zipfile import ZIP_DEFLATED, ZipFile

here = Path(__file__).resolve().parent
project = here.parent
out = project.parent
runtime = Path(sys.argv[1])
expected = "911cf1d9f6f0af55971f53a3e316b5c22706eaba6c54095f976446932c3cfd82"
with runtime.open('rb') as stream:
    digest = hashlib.file_digest(stream, 'sha256').hexdigest()
if digest != expected:
    raise ValueError('Expected official electron-v45.7.0-win32-x64.zip')
run([sys.executable,'browser_build.py'], cwd=project, check=True)
guide = (project/'Быстрый старт.txt').read_text(encoding='utf-8-sig')
guide = guide[:guide.index('1. ')] + """1. Полная версия для Windows 10/11 x64 со встроенным движком.
   Закройте старую версию. Нажмите на архив правой кнопкой и выберите
   «Извлечь всё». Распакуйте в новую папку. Запустите Balagan.exe из неё.
   Сохраните все файлы и подпапки рядом с Balagan.exe. Устанавливать
   WebView2 не нужно. Журнал запуска лежит в %APPDATA%\\BalaganHelper\\portable.log

""" + guide[guide.index('2. В Dota'):]
archive = out/'Balagan-1.0-Full.zip'
with TemporaryDirectory() as tmp:
    helper = Path(tmp)/'BalaganDisplay.exe'
    run(['go','build','-buildvcs=false','-ldflags=-s -w','-o',str(helper),'./portable/capture'],
        env=dict(os.environ,GOOS='windows',GOARCH='amd64',CGO_ENABLED='0'),cwd=project,check=True)
    files = {'source.cjs':here/'source.cjs','package.json':here/'package.json','main.cjs':here/'main.cjs','preload.cjs':here/'preload.cjs',
             'index.html':out/'Balagan.html','balagan.ico':project/'balagan.ico',
             'panel.html':project/'bundle'/'panel.html','BalaganDisplay.exe':helper}
    with ZipFile(runtime) as src, ZipFile(archive,'w',ZIP_DEFLATED,compresslevel=4) as dest:
        dest.writestr('Balagan.exe',src.read('electron.exe'))
        dest.writestr('Быстрый старт.txt',guide.replace('\n','\r\n').encode('utf-8-sig'))
        dest.write(project/'THIRD-PARTY.txt','THIRD-PARTY.txt')
        for name in src.namelist():
            if name.endswith('/') or name in ('electron.exe','resources/default_app.asar'):
                continue
            dest.writestr(name,src.read(name))
        for name,f in files.items():
            dest.write(f,'resources/app/'+name)
    with ZipFile(archive) as z:
        assert z.testzip() is None
        assert z.read('Balagan.exe')[:2]==b'MZ'
        assert 'resources/default_app.asar' not in z.namelist()
        for name, f in files.items():
            assert z.read('resources/app/'+name) == f.read_bytes()
print(archive,archive.stat().st_size)
