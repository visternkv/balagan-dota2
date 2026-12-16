"""Extract RGB features of the same item and ability thumbnails as the UI."""
from pathlib import Path
from PIL import Image
import json, struct

base = Path(__file__).resolve().parent
web = base.parent / 'web'
data = json.loads((web/'data.js').read_text(encoding='utf8')[9:-2])
with (base/'icons.bin').open('wb') as out:
    def add(name, icon, group):
        ext = '.png' if (web/'icons'/(icon+'.png')).exists() else '.webp'
        image = Image.open(web/'icons'/(icon+ext)).convert('RGB')
        key = name.encode('utf8')
        out.write(struct.pack('<BB',group,len(key))+key)
        for size in (8,24):
            w = size * 11 // 8 if group==0 else size
            out.write(image.resize((w,size),Image.Resampling.BILINEAR).tobytes())
    for name,item in data['items'].items():
        add(name,item['i'],int(bool(item.get('s'))))
    for variant in ('treads-agi', 'treads-int'):
        add('Power Treads',variant,0)
    abilities = json.loads((base/'abilities.json').read_text(encoding='utf8'))
    for icon,(hero, spell, levels) in abilities.items():
        # Keep the spell ID as well as the hero for the augment card.
        add(hero+'\t'+icon,icon,2)

# Only check recipe parts of the main offer when scanning its column.
recipes = {name: item['rec'] for name,item in data['items'].items() if item.get('rec')}
(base/'recipes.json').write_text(json.dumps(recipes, ensure_ascii=False, indent=1)+'\n',encoding='utf8')
