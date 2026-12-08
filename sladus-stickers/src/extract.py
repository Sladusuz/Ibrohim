from PIL import Image
import numpy as np, sys
im=np.array(Image.open(sys.argv[1]).convert('RGB')).astype(float)
bg=np.array([13,195,255.])
d=np.sqrt(((im-bg)**2).sum(-1))
a=np.clip((d-25)/(140-25),0,1)
# decontaminate
c=(im-(1-a[...,None])*bg)/np.maximum(a[...,None],1e-3)
c=np.clip(c,0,255)
out=np.dstack([c,a*255]).astype(np.uint8)
img=Image.fromarray(out,'RGBA')
bbox=img.getchannel('A').point(lambda v:255 if v>8 else 0).getbbox()
img=img.crop(bbox)
img.save(sys.argv[2]); print(bbox,img.size)
