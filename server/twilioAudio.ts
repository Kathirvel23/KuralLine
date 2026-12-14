// Pure TypeScript ITU-T G.711 mu-law <-> Linear PCM16 audio bridge for Twilio Media Streams (8kHz mu-law)
// and Gemini 4 Live API (16kHz PCM16 input, 24kHz PCM16 output).

const MULAW_BIAS = 0x84;
const MULAW_CLIP = 32635;

// Precomputed 256-entry ITU-T G.711 mu-law -> 16-bit signed linear PCM lookup table
const MULAW_TO_PCM16 = new Int16Array(256);
for (let i = 0; i < 256; i++) {
  const mu = ~i & 0xff;
  const sign = mu & 0x80;
  const exponent = (mu >> 4) & 0x07;
  const mantissa = mu & 0x0f;
  let sample = ((mantissa << 3) + MULAW_BIAS) << exponent;
  sample -= MULAW_BIAS;
  MULAW_TO_PCM16[i] = sign !== 0 ? -sample : sample;
}

function pcm16SampleToMulaw(sample: number): number {
  let s = sample;
  let sign = 0;
  if (s < 0) {
    sign = 0x80;
    s = -s;
  }
  if (s > MULAW_CLIP) s = MULAW_CLIP;
  s += MULAW_BIAS;

  let exponent = 7;
  for (let expMask = 0x4000; (s & expMask) === 0 && exponent > 0; exponent--, expMask >>= 1) {
    // find highest set bit
  }

  const mantissa = (s >> (exponent + 3)) & 0x0f;
  return ~(sign | (exponent << 4) | mantissa) & 0xff;
}

/**
 * Converts Twilio Media Streams base64 payload (8kHz G.711 mu-law)
 * into Gemini Live base64 payload (16kHz signed 16-bit little-endian PCM).
 */
export function twilioMulaw8kToGeminiPcm16k(base64Mulaw: string): string {
  const mulawBytes = Buffer.from(base64Mulaw, "base64");
  const n = mulawBytes.length;
  if (n === 0) return "";

  const pcm8k = new Int16Array(n);
  for (let i = 0; i < n; i++) {
    pcm8k[i] = MULAW_TO_PCM16[mulawBytes[i]];
  }

  // 2x linear upsampling (8kHz -> 16kHz)
  const pcm16k = new Int16Array(n * 2);
  for (let i = 0; i < n; i++) {
    const cur = pcm8k[i];
    const next = i + 1 < n ? pcm8k[i + 1] : cur;
    pcm16k[i * 2] = cur;
    pcm16k[i * 2 + 1] = (cur + next) >> 1;
  }

  return Buffer.from(pcm16k.buffer, pcm16k.byteOffset, pcm16k.byteLength).toString("base64");
}

/**
 * Converts Gemini Live base64 output (24kHz signed 16-bit little-endian PCM)
 * into Twilio Media Streams base64 payload (8kHz G.711 mu-law).
 */
export function geminiPcm24kToTwilioMulaw8k(base64Pcm24k: string): string {
  const raw = Buffer.from(base64Pcm24k, "base64");
  const sampleCount24k = Math.floor(raw.byteLength / 2);
  if (sampleCount24k < 3) return "";

  const sampleCount8k = Math.floor(sampleCount24k / 3);
  const out = Buffer.allocUnsafe(sampleCount8k);

  for (let i = 0; i < sampleCount8k; i++) {
    const baseByte = i * 6; // 3 samples * 2 bytes
    const s0 = raw.readInt16LE(baseByte);
    const s1 = raw.readInt16LE(baseByte + 2);
    const s2 = raw.readInt16LE(baseByte + 4);
    const avg = Math.round((s0 + s1 + s2) / 3);
    out[i] = pcm16SampleToMulaw(avg);
  }

  return out.toString("base64");
}
