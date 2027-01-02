// Photo and ID checks for the registration form.

export const digits = v => String(v || '').replace(/\D/g, '');

// Aadhaar's last digit is a Verhoeff check digit, so most typing mistakes can be caught.
const D = [[0,1,2,3,4,5,6,7,8,9],[1,2,3,4,0,6,7,8,9,5],[2,3,4,0,1,7,8,9,5,6],[3,4,0,1,2,8,9,5,6,7],[4,0,1,2,3,9,5,6,7,8],[5,9,8,7,6,0,4,3,2,1],[6,5,9,8,7,1,0,4,3,2],[7,6,5,9,8,2,1,0,4,3],[8,7,6,5,9,3,2,1,0,4],[9,8,7,6,5,4,3,2,1,0]];
const P = [[0,1,2,3,4,5,6,7,8,9],[1,5,7,6,2,8,3,0,9,4],[5,8,0,3,7,9,6,1,4,2],[8,9,1,6,0,4,3,5,2,7],[9,4,5,3,1,2,6,8,7,0],[4,2,8,6,5,7,3,9,0,1],[2,7,9,3,8,0,6,4,1,5],[7,0,4,6,9,1,3,2,5,8]];
export const aadhaarOk = v => /^[2-9]\d{11}$/.test(v) && [...v].reverse().reduce((c, d, i) => D[c][P[i % 8][d]], 0) === 0;

// Cleans one field. Returns [value to save, problem or '']. Every field may be left blank.
export function check(name, raw) {
  const v = String(raw || '').trim();
  if (!v) return ['', ''];
  const d = digits(v), up = v.toUpperCase().replace(/\s/g, '');
  switch (name) {
    case 'phone': case 'familyPhone': {
      const n = d.length === 12 && d.startsWith('91') ? d.slice(2) : d.length === 11 && d[0] === '0' ? d.slice(1) : d;
      return [n, /^[6-9]\d{9}$/.test(n) ? '' : 'Enter a 10-digit mobile number.'];
    }
    case 'esi': return [d, d.length === 10 ? '' : 'ESI number has 10 digits.'];
    case 'aadhaar': return [d, aadhaarOk(d) ? '' : d.length === 12 ? 'This Aadhaar number has a typing mistake. Check the digits.' : 'Aadhaar has 12 digits.'];
    case 'pan': return [up, /^[A-Z]{5}\d{4}[A-Z]$/.test(up) ? '' : 'PAN looks like ABCDE1234F.'];
    case 'account': return [d, /^[\d\s-]+$/.test(v) && d.length >= 9 && d.length <= 18 ? '' : 'Bank account numbers have 9 to 18 digits.'];
    case 'ifsc': return [up, /^[A-Z]{4}0[A-Z0-9]{6}$/.test(up) ? '' : 'IFSC looks like SBIN0001234.'];
  }
  return [v, ''];
}

export const photoOk = p => /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p || '');

// Square, 320 px, JPEG: about 20 KB, small enough to keep with the person's record.
export function shrink(source, w, h) {
  const c = document.createElement('canvas'), n = Math.min(w, h); c.width = c.height = 320;
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 320, 320);
  g.drawImage(source, (w - n) / 2, (h - n) / 2, n, n, 0, 0, 320, 320);
  return c.toDataURL('image/jpeg', .8);
}
export function fromFile(file) {
  return new Promise((ok, no) => {
    const url = URL.createObjectURL(file), i = new Image();
    i.onload = () => { ok(shrink(i, i.naturalWidth, i.naturalHeight)); URL.revokeObjectURL(url); };
    i.onerror = () => { URL.revokeObjectURL(url); no(new Error('This photo could not be opened. Try another one.')); };
    i.src = url;
  });
}

let stream;
export async function startCamera(video) {
  stopCamera();
  const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
  if (!video.isConnected) return s.getTracks().forEach(t => t.stop());
  stream = s; video.srcObject = s; await video.play();
}
export function stopCamera() { stream?.getTracks().forEach(t => t.stop()); stream = null; }
