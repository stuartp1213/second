// Films the replay: a cropped copy of the picture plus the sound, saved as a video people can send each other.
// Best first: H.264 is what other apps are surest to play.
const KINDS = ['video/mp4;codecs=avc1.4D0028,mp4a.40.2', 'video/mp4;codecs=avc1.42E028,mp4a.40.2', 'video/mp4;codecs=avc1.42E028,opus', 'video/mp4;codecs=avc3.42E028,opus', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
export const kind = () => (window.MediaRecorder && HTMLCanvasElement.prototype.captureStream ? KINDS.find((m) => MediaRecorder.isTypeSupported(m)) : null) || null;

export class Clip {
  // src: the game's canvas. sound: a MediaStream, or null. label: small print in the corner.
  constructor(src, sound, label) {
    const tall = src.height > src.width; this.src = src; this.label = label; this.type = kind(); this.c = document.createElement('canvas'); [this.c.width, this.c.height] = tall ? [720, 1280] : [1280, 720]; this.g = this.c.getContext('2d', { alpha: false }); this.g.fillRect(0, 0, 9, 9);
    const s = this.c.captureStream(60); for (const t of sound?.getAudioTracks() || []) s.addTrack(t);
    this.parts = []; this.rec = new MediaRecorder(s, { mimeType: this.type, videoBitsPerSecond: 9e6, audioBitsPerSecond: 128e3 }); this.rec.ondataavailable = (e) => { if (e.data.size) this.parts.push(e.data); };
    this.done = new Promise((ok, no) => { this.rec.onstop = () => ok(new Blob(this.parts, { type: this.type.split(';')[0] })); this.rec.onerror = (e) => no(e.error || new Error('recorder')); }); this.done.catch(() => {}); this.s = s; this.rec.start(500);
  }
  // Must run straight after the game has drawn, while its picture is still there to copy.
  frame() {
    const { c, g, src } = this, a = c.width / c.height, w = Math.min(src.width, src.height * a), h = w / a, k = Math.min(c.width, c.height) / 720; g.drawImage(src, (src.width - w) / 2, (src.height - h) / 2, w, h, 0, 0, c.width, c.height);
    g.textBaseline = 'alphabetic'; g.lineJoin = 'round'; g.strokeStyle = '#1a1433'; const say = (t, x, y, size, col, al) => { g.font = `${size * k}px "Lilita One", sans-serif`; g.textAlign = al; g.lineWidth = size * k * 0.24; g.strokeText(t, x, y); g.fillStyle = col; g.fillText(t, x, y); };
    say('Grid', 28 * k, c.height - 74 * k, 46, '#fff', 'left'); say('Blocked', 58 * k, c.height - 32 * k, 46, '#ffd21f', 'left'); if (this.label) say(this.label, c.width - 28 * k, c.height - 34 * k, 28, '#fff', 'right');
  }
  stop() { if (this.rec.state !== 'inactive') this.rec.stop(); for (const t of this.s.getVideoTracks()) t.stop(); return this.done; }
}

// Getting it off the page. The Android app hands us `Phone`; a browser may have its own share sheet; failing both, download it.
export async function keep(blob) {
  const P = window.Phone; if (!P?.clips?.()) return false; const b = new Uint8Array(await blob.arrayBuffer()), STEP = 196608; if (!P.begin(blob.type)) return false; // a multiple of three, so the pieces join up
  for (let i = 0; i < b.length; i += STEP) { let s = ''; const p = b.subarray(i, i + STEP); for (let j = 0; j < p.length; j += 8192) s += String.fromCharCode.apply(null, p.subarray(j, j + 8192)); P.add(btoa(s)); }
  return !!P.save();
}
export const nameOf = (blob) => 'gridblocked.' + (blob.type.includes('mp4') ? 'mp4' : 'webm');
export function canShare(blob) { try { return !!window.Phone?.clips?.() || !!navigator.canShare?.({ files: [new File([blob], nameOf(blob), { type: blob.type })] }); } catch { return false; } }
export async function share(blob) { if (window.Phone?.clips?.()) { window.Phone.share(); return; } await navigator.share({ files: [new File([blob], nameOf(blob), { type: blob.type })] }).catch(() => {}); }
// The web copy may not start a download itself: it asks the site to, and the site may have no way to (null).
const site = globalThis.claude?.use ? Promise.resolve(globalThis.claude.use('downloads')).catch(() => null) : null, soon = () => new Promise((r) => setTimeout(r, 4000, null));
export const canSave = async () => !site || !!(await Promise.race([site, soon()]));
export async function download(blob, name = nameOf(blob)) { // hands back what to tell the player, if anything
  if (site) { const d = await site; if (!d) return 'Nothing can be saved from here.'; try { await d.save({ filename: name, data: blob }); return 'Saved.'; } catch (e) { return e?.code === 'declined' ? '' : e?.code === 'rate_limited' ? 'Give it a moment, then try again.' : 'It could not be saved here. Try from a web browser.'; } }
  const a = document.createElement('a'), u = URL.createObjectURL(blob); a.href = u; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(u), 20000); return '';
}
