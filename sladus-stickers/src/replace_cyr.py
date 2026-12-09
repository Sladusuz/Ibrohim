"""Replace phrase stickers with Cyrillic versions; keep phone & logo stickers and move them to the end."""
import json, os, sys, subprocess, time
args = sys.argv[1:]; sys.argv = ['x']
from pack import CYR, EMOJI_OF
tok = open(os.environ['TG_TOKEN_FILE']).read().strip()
API = f'https://api.telegram.org/bot{tok}'
uid, name = args[0], args[1]
KEEP = [62]   # logo only (current position)
def call(method, *form):
    cmd = ['curl', '-sS', '-m', '120', f'{API}/{method}']
    for f in form: cmd += list(f)
    r = json.loads(subprocess.run(cmd, capture_output=True, text=True).stdout)
    if not r.get('ok') and r.get('error_code') == 429:
        time.sleep(r['parameters']['retry_after'] + 1); return call(method, *form)
    return r
st = call('getStickerSet', ('--form-string', f'name={name}'))['result']['stickers']
assert len(st) == 63, len(st)
keep = [st[i]['file_id'] for i in KEEP]
print('keep emojis', [st[i]['emoji'] for i in KEEP])
for i, s in enumerate(st):
    if i in KEEP: continue
    r = call('deleteStickerFromSet', ('--form-string', f"sticker={s['file_id']}"))
    if not r.get('ok'): print('del fail', i, r)
for n in list(CYR) + ['43_telefon', '63_telefon_2']:
    sj = json.dumps({'sticker': 'attach://f', 'format': 'video', 'emoji_list': [EMOJI_OF.get(n, '✨')]}, ensure_ascii=False)
    r = call('addStickerToSet', ('--form-string', f'user_id={uid}'), ('--form-string', f'name={name}'),
             ('--form-string', f'sticker={sj}'), ('-F', f'f=@pack/{n}.webm'))
    print(n, r.get('ok'), r.get('description', ''))
total = len(call('getStickerSet', ('--form-string', f'name={name}'))['result']['stickers'])
for fid in keep:
    print('move', call('setStickerPositionInSet', ('--form-string', f'sticker={fid}'), ('--form-string', f'position={total - 1}')).get('ok'))
fin = call('getStickerSet', ('--form-string', f'name={name}'))['result']['stickers']
print('total', len(fin), 'last3', [s['emoji'] for s in fin[-3:]])
