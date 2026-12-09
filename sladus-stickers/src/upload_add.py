"""Add selected rendered stickers to an existing set. Usage: upload_add.py USER_ID SET_NAME name1 name2 ..."""
import json, os, sys, subprocess, time
args = sys.argv[1:]; sys.argv = ['x']
from pack import EMOJI_OF
tok = open(os.environ['TG_TOKEN_FILE']).read().strip()
API = f'https://api.telegram.org/bot{tok}'
uid, name, names = args[0], args[1], args[2:]
def call(method, *form):
    cmd = ['curl', '-sS', '-m', '120', f'{API}/{method}']
    for f in form: cmd += list(f)
    r = json.loads(subprocess.run(cmd, capture_output=True, text=True).stdout)
    if not r.get('ok') and r.get('error_code') == 429:
        time.sleep(r['parameters']['retry_after'] + 1); return call(method, *form)
    return r
for n in names:
    st = json.dumps({'sticker': 'attach://f', 'format': 'video', 'emoji_list': [EMOJI_OF.get(n, '✨')]}, ensure_ascii=False)
    r = call('addStickerToSet', ('--form-string', f'user_id={uid}'), ('--form-string', f'name={name}'),
             ('--form-string', f'sticker={st}'), ('-F', f'f=@pack/{n}.webm'))
    print(n, r.get('ok'), r.get('description', ''))
print('total', len(call('getStickerSet', ('--form-string', f'name={name}'))['result']['stickers']))
