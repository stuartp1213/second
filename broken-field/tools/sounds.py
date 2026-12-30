# Cuts the game's sounds out of real recordings (all CC0, see snd/SOURCES.md).
#   python tools/sounds.py RAWDIR [PREVIEWDIR]     needs numpy and ffmpeg
# RAWDIR holds the untouched FLAC files; tools/sounds.txt says which one each came from.
# Writes snd/*.mp3 (many short takes in a row, with silence between them) and src/sounds.js (where each take is).
import sys, os, glob, subprocess, json, numpy as np
RAW = sys.argv[1]; SHOW = sys.argv[2] if len(sys.argv) > 2 else None; R = 44100; HERE = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); used = {}
def load(key):
    f = [p for p in sorted(glob.glob(RAW + '/*.flac')) if key.lower() in os.path.basename(p).lower()]; assert f, key; used[os.path.basename(f[0])] = 1
    return np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', f[0], '-ac', '1', '-ar', str(R), '-f', 'f32le', '-'], capture_output=True).stdout, np.float32).astype(float)
cache = {}
def raw(k): return cache.setdefault(k, None) if cache.get(k) is not None else cache.__setitem__(k, load(k)) or cache[k]
def band(x, lo=0, hi=0):  # soft-edged filter without shifting anything in time
    F = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / R); g = np.ones(len(f))
    if lo: g *= 1 / np.sqrt(1 + (lo / np.maximum(f, 1)) ** 6)
    if hi: g *= 1 / np.sqrt(1 + (f / hi) ** 6)
    return np.fft.irfft(F * g, len(x))
def mean(x, n): c = np.cumsum(np.r_[0, x]); i = np.arange(len(x)); a = np.maximum(0, i - n // 2); b = np.minimum(len(x), i + n - n // 2); return (c[b] - c[a]) / (b - a)
def env(x, ms=5): return np.sqrt(np.maximum(0, mean(x * x, max(1, int(R * ms / 1000))))) + 1e-9
def fade(x, a, b):
    x = x.copy(); a, b = int(a * R), min(len(x), int(b * R)); x[:a] *= np.sin(np.linspace(0, np.pi / 2, a)) ** 2; x[-b:] *= np.cos(np.linspace(0, np.pi / 2, b)) ** 2; return x
def loud(x): return 20 * np.log10(np.sort(env(x, 60))[-max(1, len(x) // 5):].mean())  # how loud its loud part is
def level(x, to):  # to this loudness, and gently rounded over at the top instead of clipped
    x = x * 10 ** ((to - loud(x)) / 20); t = .82; a = np.abs(x); return np.where(a > t, np.sign(x) * (t + (.89 - t) * np.tanh((a - t) / (.89 - t))), x)
def take(k, a, b, lo=70, hi=0, out=None, to=-12, snap=True):
    x = band(raw(k)[max(0, int((a - .2) * R)):int((b + .3) * R)], lo, hi); i0 = int(min(a, .2) * R); n = int((b - a) * R)
    if snap:  # start 4 ms before the moment it gets loud
        e = env(x[max(0, i0 - int(.04 * R)):i0 + n], 3); i0 = max(0, i0 - int(.04 * R)); j = int(np.argmax(e > e.max() * .16)); i = max(0, i0 + j - int(.004 * R)); n = max(int(.05 * R), i0 + n - i) if j < n else n
    else: i = i0
    return level(fade(x[i:i + n], .003 if snap else .06, out or min(.12, n / R * .35)), to)
def loop(k, a, b, lo=70, hi=0, to=-20, mix=2.5):  # the end melts into the start, so it can go round for ever
    x = band(raw(k)[int(a * R):int((b + mix) * R)], lo, hi); m = int(mix * R); n = len(x) - m; w = np.linspace(0, np.pi / 2, m); y = x[:n].copy(); y[:m] = x[:m] * np.sin(w) + x[n:n + m] * np.cos(w)
    e = env(y, 400); e = mean(np.r_[e[-R:], e, e[:R]], R)[R:-R]; y *= (np.median(e) / e) ** .6; y = level(y, to); p = int(.2 * R); return np.r_[y[-p:], y, y[:p]]
def steps(k, a, b, n, lo=70, dur=.2, gap=.22, to=-14):  # the n loudest single steps in a run
    x = band(raw(k)[int(a * R):int(b * R)], lo); e = env(x, 12); got = []
    for i in np.argsort(-e[::64]) * 64:
        if len(got) == n: break
        if all(abs(i - j) > gap * R for j in got) and dur * R < i < len(x) - dur * R: got.append(i)
    return [take(k, a + i / R - .05, a + i / R + dur - .05, lo, out=dur * .6, to=to) for i in sorted(got)]
exec(open(os.path.join(HERE, 'tools', 'sounds.txt')).read())
os.makedirs(HERE + '/snd', exist_ok=True); book = {}
def write(name, x, rate, sr=R):
    p = f'{HERE}/snd/{name}.mp3'; subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', '-ar', str(sr), '-c:a', 'libmp3lame', '-b:a', rate, '-map_metadata', '-1', p], input=x.astype(np.float32).tobytes(), check=True); print(name, f'{len(x) / R:.1f}s', os.path.getsize(p) // 1024, 'KB', f'peak {20 * np.log10(np.abs(x).max()):.1f}')
for sheet, (rate, rows) in SHEETS.items():
    x = [np.zeros(int(.1 * R))]; at = len(x[0]); first = None; m = {}
    for name, takes in rows.items():
        m[name] = []
        for i, t in enumerate(takes):
            if first is None: first = (at + int(np.argmax(np.abs(t) > .2))) / R
            m[name].append([round(at / R, 4), round(len(t) / R, 3)]); x += [t, np.zeros(int(.09 * R))]; at += len(t) + int(.09 * R)
            if SHOW: subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', f'{SHOW}/{name}-{i}.wav'], input=t.astype(np.float32).tobytes())
    book[sheet] = {'first': round(first, 4), 'takes': m}; write(sheet, np.concatenate(x), rate)
beds = {}
for name, (rate, x) in BEDS.items(): beds[name] = round(len(x) / R - .4, 4); write(name, x, rate, 32000); SHOW and subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(R), '-ac', '1', '-i', '-', f'{SHOW}/bed-{name}.wav'], input=x.astype(np.float32).tobytes())
open(HERE + '/src/sounds.js', 'w').write('// Made by tools/sounds.py: where each take starts in snd/*.mp3, and how long it is, in seconds.\nexport const SHEETS = {\n' + ''.join(f"  {s}: {{ first: {v['first']}, takes: {{\n" + ''.join(f"    {k}: {json.dumps(t)},\n" for k, t in v['takes'].items()) + '  } },\n' for s, v in book.items()) + '};\n// Loops: seconds round, after a lead-in of 0.2 s.\nexport const BEDS = ' + json.dumps(beds).replace('"', '') + ';\n')
print(len(used), 'recordings used'); open(os.path.join(SHOW or '/dev', 'used.txt') if SHOW else os.devnull, 'w').write('\n'.join(used))
