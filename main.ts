const { mkdirSync, readdirSync, readFileSync, writeFileSync } = require('node:fs');
const { join } = require('node:path');

const INPUT_DIR = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Transition table: NEXT[(remainder << 8) | byte] is the new remainder after
// appending that character's IBAN value (digits 0-9, letters A-Z = 10-35).
// Space is an identity (spaces are stripped); any other byte is 255 (invalid).
const NEXT = new Uint8Array(97 * 256).fill(255);
for (let r = 0; r < 97; r++) {
  const base = r << 8;
  NEXT[base + 32] = r;
  for (let d = 0; d < 10; d++) {
    NEXT[base + 48 + d] = (r * 10 + d) % 97;
  }
  for (let v = 10; v <= 35; v++) {
    const nr = (r * 100 + v) % 97;
    const up = 65 + (v - 10);
    NEXT[base + up] = nr;
    NEXT[base + up + 32] = nr;
  }
}

const inputName = readdirSync(INPUT_DIR).find((f) => f.endsWith('.in'));
if (inputName === undefined) {
  throw new Error(`no .in file in ${INPUT_DIR}`);
}
const id = inputName.slice(0, -3);
const buf = readFileSync(join(INPUT_DIR, inputName));
const len = buf.length;

let out = Buffer.allocUnsafe(len + 1024);
let outPos = 0;
let pos = 0;

while (pos < len) {
  let end = buf.indexOf(10, pos);
  if (end === -1) end = len;
  if (outPos + 12 > out.length) {
    const grown = Buffer.allocUnsafe(out.length * 2);
    out.copy(grown, 0, 0, outPos);
    out = grown;
  }

  let cc0 = 88; // 'X'
  let cc1 = 88; // 'X'
  let valid = false;
  let p = pos;

  while (p < end && buf[p] === 32) p++;
  if (p < end) {
    let c = buf[p++];
    if (c >= 97 && c <= 122) c -= 32;
    if (c >= 65 && c <= 90) {
      while (p < end && buf[p] === 32) p++;
      if (p < end) {
        let c1 = buf[p++];
        if (c1 >= 97 && c1 <= 122) c1 -= 32;
        if (c1 >= 65 && c1 <= 90) {
          cc0 = c;
          cc1 = c1;

          while (p < end && buf[p] === 32) p++;
          if (p < end) {
            const d0 = buf[p++];
            if (d0 >= 48 && d0 <= 57) {
              while (p < end && buf[p] === 32) p++;
              if (p < end) {
                const d1 = buf[p++];
                if (d1 >= 48 && d1 <= 57) {
                  let count = 4;
                  let rem = 0;
                  let ok = true;
                  for (; p < end; p++) {
                    const ch = buf[p];
                    if (ch === 32) continue;
                    const nr = NEXT[(rem << 8) | ch];
                    if (nr === 255) {
                      ok = false;
                      break;
                    }
                    rem = nr;
                    count++;
                    if (count > 34) {
                      ok = false;
                      break;
                    }
                  }
                  if (ok && count >= 15) {
                    rem = NEXT[(rem << 8) | cc0];
                    rem = NEXT[(rem << 8) | cc1];
                    rem = NEXT[(rem << 8) | d0];
                    rem = NEXT[(rem << 8) | d1];
                    if (rem === 1) valid = true;
                  }
                }
              }
            }
          }
        }
      }
    }
  }

  out[outPos++] = cc0;
  out[outPos++] = cc1;
  out[outPos++] = 32;
  if (valid) {
    out[outPos++] = 86; // V
    out[outPos++] = 65; // A
    out[outPos++] = 76; // L
    out[outPos++] = 73; // I
    out[outPos++] = 68; // D
    out[outPos++] = 10;
  } else {
    out[outPos++] = 73; // I
    out[outPos++] = 78; // N
    out[outPos++] = 86; // V
    out[outPos++] = 65; // A
    out[outPos++] = 76; // L
    out[outPos++] = 73; // I
    out[outPos++] = 68; // D
    out[outPos++] = 10;
  }

  pos = end + 1;
}

mkdirSync(OUTPUT_DIR, { recursive: true });
writeFileSync(join(OUTPUT_DIR, `${id}.out`), out.subarray(0, outPos));
