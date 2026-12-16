"""Build an offline browser companion from the same UI and snapshot as Windows."""
import base64, json, pathlib, re
project=pathlib.Path(__file__).resolve().parent
root=project/'web'
def read(path):
    return (root/path).read_text(encoding='utf-8')
def uri(path):
    mime={'.webp':'image/webp','.svg':'image/svg+xml','.png':'image/png',
          '.jpg':'image/jpeg','.ttf':'font/ttf'}[path.suffix]
    return 'data:'+mime+';base64,'+base64.b64encode(path.read_bytes()).decode()
assets={p.relative_to(root).as_posix():uri(p) for p in root.rglob('*')
        if p.suffix in ('.webp','.png','.svg') and p.is_file()}
style=re.sub(r"url\('([^']+)'\)",lambda m:"url('"+uri(root/m[1])+"')",read('style.css'))
html=read('index.html').replace('href="mask.svg"','href="'+assets['mask.svg']+'"')
html=html.replace('<link rel="stylesheet" href="style.css">','<style>'+style+'</style>')
html=html.replace('<div id="app">','<script>window.FILES='+json.dumps(assets)+';window.MINICSS='+json.dumps(read('mini.css'))+';</script><div id="app">')
html=re.sub(r'<script src="([^"]+)"></script>',lambda m:'<script>'+read(m[1]).replace('</script','<\\/script')+'</script>',html)
(project.parent/'Balagan.html').write_text(html,encoding='utf-8')
# The executable uses the very same single-file UI; no HTTP listener.
import gzip
bundle = project / 'bundle'
bundle.mkdir(exist_ok=True)
(bundle/'app.html.gz').write_bytes(gzip.compress(html.encode('utf-8'),compresslevel=6,mtime=0))
mini = read('mini.html').replace('<link rel="stylesheet" href="mini.css">','<style>'+read('mini.css')+'</style>')
(bundle/'panel.html').write_text(mini, encoding='utf-8')
