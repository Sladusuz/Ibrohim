# Xom sahnalarni telefon ramkasi, sarlavha va progress bilan birlashtirib, yakuniy videoni yig'adi.
import json, os, re, subprocess, textwrap, sys, glob
HERE = os.path.dirname(os.path.abspath(__file__))
RAW, COMP, AS = f'{HERE}/out/raw', f'{HERE}/out/comp', f'{HERE}/out/assets'
os.makedirs(COMP, exist_ok=True)
FB = '/usr/share/fonts/opentype/inter/Inter-Bold.otf'; FX = '/usr/share/fonts/opentype/inter/Inter-ExtraBold.otf'
FULL = ('s00_intro', 's14_outro')

def run(cmd):
    r = subprocess.run(cmd, capture_output=True, text=True)
    if r.returncode: print(r.stderr[-1500:]); raise SystemExit(1)

def esc_path(p): return p.replace(':', '\\:')
def fade_expr(a, b):
    return f"if(lt(t,{a:.3f}),0,if(lt(t,{a + .35:.3f}),(t-{a:.3f})/.35,if(lt(t,{b - .3:.3f}),1,if(lt(t,{b:.3f}),({b:.3f}-t)/.3,0))))"

scenes = sorted(os.path.basename(p)[:-5] for p in glob.glob(f'{RAW}/s*.json'))
only = sys.argv[1:]
timeline = []; t_acc = 0.0
for sid in scenes:
    meta = json.load(open(f'{RAW}/{sid}.json')); dur = meta['dur']; out = f'{COMP}/{sid}.mp4'
    if not only or sid in only:
        if sid in FULL:
            vf = f"scale=1080:1920,fade=t=in:st=0:d=0.5,fade=t=out:st={dur - .5:.2f}:d=0.5,format=yuv420p"
            run(['ffmpeg', '-y', '-loglevel', 'error', '-i', f'{RAW}/{sid}.mp4', '-vf', vf, '-r', '30', '-c:v', 'libx264', '-preset', 'fast', '-crf', '17', out])
        else:
            parts = []; inputs = ['-loop', '1', '-framerate', '30', '-t', f'{dur:.3f}', '-i', f'{AS}/bg.png', '-i', f'{RAW}/{sid}.mp4',
                                 '-loop', '1', '-framerate', '30', '-t', f'{dur:.3f}', '-i', f'{AS}/mask.png',
                                 '-loop', '1', '-framerate', '30', '-t', f'{dur:.3f}', '-i', f'{AS}/shadow.png',
                                 '-loop', '1', '-framerate', '30', '-t', f'{dur:.3f}', '-i', f'{AS}/ring.png',
                                 '-loop', '1', '-framerate', '30', '-t', f'{dur:.3f}', '-i', f'{AS}/bar.png']
            fg = ["[1:v]scale=720:1558:flags=lanczos,format=yuva420p[v]", "[2:v]format=gray[m]", "[v][m]alphamerge[vm]",
                  "[0:v][3:v]overlay=0:0[b1]", "[b1][vm]overlay=180:235[b2]", "[b2][4:v]overlay=0:0[b3]",
                  f"[b3][5:v]overlay=x='-1080+1080*t/{dur:.3f}':y=1904[b4]"]
            last = 'b4'; caps = meta['caps']
            for i, c in enumerate(caps):
                a = c['t']; b = (caps[i + 1]['t'] if i + 1 < len(caps) else dur - .3)
                lines = textwrap.wrap(c['text'], 30)[:2]; tf = f'{COMP}/{sid}_c{i}.txt'; open(tf, 'w').write('\n'.join(lines))
                yb = 118 - len(lines) * 33
                fg.append(f"[{last}]drawtext=fontfile={FB}:textfile={esc_path(tf)}:expansion=none:fontsize=56:fontcolor=white:line_spacing=10:shadowcolor=black@0.6:shadowx=0:shadowy=4:x=(w-text_w)/2:y='{yb}+26*(1-min(1,max(0,(t-{a:.3f})/.4)))':alpha='{fade_expr(a, b)}'[c{i}]")
                last = f'c{i}'
            sf = f'{COMP}/{sid}_step.txt'; open(sf, 'w').write(meta['step'])
            fg.append(f"[{last}]drawtext=fontfile={FX}:textfile={esc_path(sf)}:expansion=none:fontsize=40:fontcolor=white:box=1:boxcolor=0x7c5cff@0.92:boxborderw=26:x=(w-text_w)/2:y=1852:alpha='min(1,t/.5)'[s]")
            fg.append(f"[s]fade=t=in:st=0:d=0.5,fade=t=out:st={dur - .5:.2f}:d=0.5,format=yuv420p[out]")
            run(['ffmpeg', '-y', '-loglevel', 'error', *inputs, '-filter_complex', ';'.join(fg), '-map', '[out]', '-r', '30', '-t', f'{dur:.3f}', '-c:v', 'libx264', '-preset', 'fast', '-crf', '17', out])
        print('✔', sid, f'{dur:.1f}s')
    timeline.append({'id': sid, 'start': t_acc, 'dur': dur, 'step': meta['step'], 'narr': meta['narr']}); t_acc += dur

# Yakuniy video (qayta kodlamasiz birlashtirish)
lst = f'{COMP}/list.txt'; open(lst, 'w').write('\n'.join(f"file '{COMP}/{t['id']}.mp4'" for t in timeline))
run(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', '-movflags', '+faststart', f'{HERE}/out/navbat-promo.mp4'])
json.dump(timeline, open(f'{HERE}/out/timeline.json', 'w'), ensure_ascii=False, indent=1)
print('YAKUNIY:', f'{t_acc:.1f}s', os.path.getsize(f'{HERE}/out/navbat-promo.mp4') // 1024 // 1024, 'MB')
