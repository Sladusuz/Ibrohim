"""MatSynth (https://huggingface.co/datasets/gvecchio/MatSynth) dan faqat CC0 PBR materiallarni oladi.
    python tools/materials.py <o'lcham> <xaritalar: basecolor,normal,roughness[,metallic]> <nom1,nom2,...>
    python: import materials; maps = materials.fetch('acg_marble_006', 1024)   # {'basecolor': yo'l, ...}
Nomlar ro'yxati: tools/matsynth_cc0.json  {nom: [parquet, row_group, index, toifa, manba]}
Kerak: pip install pyarrow huggingface_hub pillow. Cache: $MAT_CACHE (standart: tools/.cache/mat)"""
import os, io, json, sys, concurrent.futures as C
HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.environ.get('MAT_CACHE', os.path.join(HERE, '.cache', 'mat'))
INDEX = json.load(open(os.path.join(HERE, 'matsynth_cc0.json')))
def fetch(name, size=1024, maps=('basecolor', 'normal', 'roughness')):
    import pyarrow.parquet as pq
    from huggingface_hub import HfFileSystem
    from PIL import Image
    Image.MAX_IMAGE_PIXELS = None
    if name not in INDEX: raise KeyError(f'{name}: CC0 ro\'yxatida yo\'q')
    f, rg, i = INDEX[name][:3]; os.makedirs(CACHE, exist_ok=True)
    out = {m: os.path.join(CACHE, f'{name}_{m}_{size}.png') for m in maps}
    need = [m for m in maps if not os.path.exists(out[m])]
    if need:
        pf = pq.ParquetFile(HfFileSystem().open('datasets/gvecchio/MatSynth/' + f, block_size=2**24, cache_type='readahead'))
        for m in need:
            b = pf.read_row_group(rg, columns=[m]).column(0)[i].as_py()
            im = Image.open(io.BytesIO(b['bytes']))
            if im.mode.startswith('I'): im = im.point(lambda v: v / 256).convert('L')
            tmp = f'{out[m]}.{os.getpid()}.tmp.png'
            im.convert('RGB').resize((size, size), Image.LANCZOS).save(tmp); os.replace(tmp, out[m])
    return out
if __name__ == '__main__':
    size, maps, names = int(sys.argv[1]), sys.argv[2].split(','), sys.argv[3].split(',')
    def one(n):
        try: return n, fetch(n, size, maps)
        except Exception as e: return n, repr(e)[:200]
    with C.ThreadPoolExecutor(5) as ex:
        for n, r in ex.map(one, names): print(n, r, flush=True)
