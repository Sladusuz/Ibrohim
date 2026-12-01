#!/usr/bin/env python3
"""Sahna ovozlarini (mp3/wav) videoga o'z vaqtida joylab, yakuniy mp4 yig'adi.
Foydalanish: python3 promo/mix_voice.py <ovozlar-papkasi> <video.mp4> <chiqish.mp4> [--music fon.mp3]"""
import json, os, subprocess, sys, glob
HERE = os.path.dirname(os.path.abspath(__file__))
args = [a for a in sys.argv[1:] if not a.startswith('--')]
folder, video, out = args[0], args[1], args[2]
music = sys.argv[sys.argv.index('--music') + 1] if '--music' in sys.argv else None
tl = json.load(open(f'{HERE}/out/timeline.json'))
inputs = ['-i', video]; filt = []; labels = []; n = 1
for t in tl:
    f = next(iter(glob.glob(f"{folder}/{t['id']}.*")), None)
    if not f: print('⚠ topilmadi:', t['id']); continue
    ms = int((t['start'] + 0.45) * 1000)
    inputs += ['-i', f]; filt.append(f"[{n}:a]aresample=44100,adelay={ms}|{ms},apad[a{n}]"); labels.append(f'[a{n}]'); n += 1
if music:
    inputs += ['-stream_loop', '-1', '-i', music]; filt.append(f"[{n}:a]aresample=44100,volume=0.10,afade=t=in:d=2[m]"); labels.append('[m]')
total = sum(t['dur'] for t in tl)
filt.append(f"{''.join(labels)}amix=inputs={len(labels)}:normalize=0:duration=longest,atrim=0:{total:.2f},alimiter=limit=0.95[aout]")
cmd = ['ffmpeg', '-y', '-loglevel', 'error', *inputs, '-filter_complex', ';'.join(filt), '-map', '0:v', '-map', '[aout]', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', out]
r = subprocess.run(cmd, capture_output=True, text=True)
print(r.stderr[-800:] if r.returncode else f'✔ {out}')
