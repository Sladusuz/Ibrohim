"""Upload the rendered pack to Telegram via Bot API. Usage: TG_TOKEN_FILE=... python3 upload.py USER_ID SET_NAME"""
import json, os, sys, subprocess, time
sys.argv, args = ['x'], sys.argv[1:]
from pack import ALL, EMOJI_OF
tok = open(os.environ['TG_TOKEN_FILE']).read().strip()
API = f'https://api.telegram.org/bot{tok}'
uid, name = args[0], args[1]

def call(method, *form):
    cmd = ['curl', '-sS', '-m', '120', f'{API}/{method}']
    for f in form: cmd += list(f)
    r = json.loads(subprocess.run(cmd, capture_output=True, text=True).stdout)
    if not r.get('ok') and r.get('error_code') == 429:
        time.sleep(r['parameters']['retry_after'] + 1); return call(method, *form)
    return r

old = call('getStickerSet', ('--form-string', f'name={name}'))['result']['stickers']
for n in ALL:
    st = json.dumps({'sticker': 'attach://f', 'format': 'video', 'emoji_list': [EMOJI_OF.get(n, '✨')]}, ensure_ascii=False)
    r = call('addStickerToSet', ('--form-string', f'user_id={uid}'), ('--form-string', f'name={name}'),
             ('--form-string', f'sticker={st}'), ('-F', f'f=@pack/{n}.webm'))
    print(n, r.get('ok'), r.get('description', ''))
for s in old:
    r = call('deleteStickerFromSet', ('--form-string', f"sticker={s['file_id']}"))
    print('deleted old', r.get('ok'))
res = call('getStickerSet', ('--form-string', f'name={name}'))['result']
print('total', len(res['stickers']))
