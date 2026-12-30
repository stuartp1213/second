"""Packs scanned surfaces into the two small pictures the grounds use.
python3 -I tools/ground.py DIR   where DIR holds ambientCG's 1K JPG folders Grass005, Concrete034 and Concrete042A (CC0, ambientcg.com).
art/ground.jpg  red: how light each blade is, green and blue: which way it leans.
art/stone.jpg   red: poured concrete, green: rain stains, blue: grit."""
import sys, os
import numpy as np
from PIL import Image, ImageFilter
D, ART = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'art')
load = lambda a, k, n: Image.open(f'{D}/{a}/{a}_1K-JPG_{k}.jpg').convert('RGB').resize((n, n), Image.LANCZOS)
def even(im, r):
    """take out the broad light and dark patches, so that repeats do not show; wraps round at the edges"""
    a = np.asarray(im.convert('L'), float); n = len(a); f = np.fft.fftfreq(n)[:, None] ** 2 + np.fft.fftfreq(n)[None] ** 2
    low = np.fft.ifft2(np.fft.fft2(a) * np.exp(-2 * (np.pi * r) ** 2 * f)).real; a = a - low; return a / a.std()
def byte(a, k): return np.clip(127.5 + a * k, 0, 255).astype(np.uint8)
n = 768; g = even(load('Grass005', 'Color', n), 20); nm = np.asarray(load('Grass005', 'NormalGL', n), float) / 127.5 - 1
Image.fromarray(np.dstack([byte(g, 46), byte(nm[..., 0], 127), byte(nm[..., 1], 127)])).save(f'{ART}/ground.jpg', quality=66, subsampling=0, optimize=True)
n = 384; c = even(load('Concrete034', 'Color', n), 60); s = even(load('Concrete042A', 'Color', n), 90); r = np.random.default_rng(4).normal(size=(n, n))
Image.fromarray(np.dstack([byte(c, 40), byte(s, 42), byte(r, 40)])).save(f'{ART}/stone.jpg', quality=66, subsampling=0, optimize=True)
for f in ('ground', 'stone'): print(f, os.path.getsize(f'{ART}/{f}.jpg') // 1024, 'KB')
