/**
 * Server-side OCR for insurance card photos, using tesseract.js's Node
 * runtime (free, Apache-2.0, no per-scan cost). This is what
 * POST /api/insurance/scan-card in server.js calls.
 *
 * The frontend can read a card two ways: upload the photo here and let
 * the backend do the OCR (real backend, used by default), or run
 * tesseract.js directly in the browser (used automatically in mock mode,
 * where there's no backend to upload to, and as a fallback if this
 * endpoint is unreachable). Both paths use the same label-based field
 * extraction so results look the same either way.
 */

const os = require('os');
const { createWorker } = require('tesseract.js');
// English trained-data model, bundled locally via @tesseract.js-data/eng
// instead of tesseract.js's default behavior of fetching it from a CDN
// on first use. That default is fine in a browser (fetch is cheap and
// it caches in IndexedDB), but a backend shouldn't have a hidden runtime
// dependency on an external CDN just to OCR a photo — this makes the
// server fully self-contained after `npm install`.
const ENG_LANG_DATA = require('@tesseract.js-data/eng');

// Look for common insurance-card labels ("BIN 610014", "PCN RXBIN",
// "GRP ...", "ID ..."/"MEMBER ID ..."), falling back to the first
// standalone 6-digit number for the BIN if no label is found. Cards vary
// a lot in layout and OCR is never perfect, so the frontend always shows
// these as editable fields rather than trusting them blindly.
function extractFields(rawText) {
  const text = (rawText || '').replace(/\s+/g, ' ');

  const bin = text.match(/BIN[:\s#]*([0-9]{6})/i)?.[1] || text.match(/\b(\d{6})\b/)?.[1] || '';
  const pcn = text.match(/PCN[:\s#]*([A-Z0-9]{3,15})/i)?.[1] || '';
  const grp = text.match(/(?:GRP|GROUP)[:\s#]*([A-Z0-9-]{3,15})/i)?.[1] || '';
  const memberId =
    text.match(/(?:MEMBER\s*ID|MEMBER\s*#|ID\s*#)[:\s]*([A-Z0-9-]{5,20})/i)?.[1] ||
    text.match(/\bID[:\s]*([A-Z0-9-]{5,20})/i)?.[1] ||
    '';

  return { bin, pcn, grp, memberId };
}

/**
 * Runs OCR on an insurance card image and extracts the fields we care
 * about. Accepts anything tesseract.js's recognize() accepts — a Buffer
 * is what the /scan-card route passes in.
 */
async function recognizeCardImage(image) {
  const worker = await createWorker('eng', 1, {
    langPath: ENG_LANG_DATA.langPath,
    gzip: ENG_LANG_DATA.gzip,
    // Decompressed lang data gets cached here on first use — the OS temp
    // dir, not the repo, so it never ends up as a stray multi-MB file
    // sitting in backend/.
    cachePath: os.tmpdir(),
    // Without this, tesseract.js's Node worker re-throws recognition
    // errors (e.g. an unreadable/corrupt image) as an *unhandled*
    // exception on top of rejecting the recognize() promise below — that
    // second throw happens outside any promise chain and crashes the
    // whole Node process. Supplying errorHandler suppresses that second
    // throw; the try/catch around recognize() still sees the rejection.
    errorHandler: (err) => {
      console.error('tesseract.js worker error:', err);
    },
  });
  try {
    const {
      data: { text },
    } = await worker.recognize(image);
    return { text: text || '', extracted: extractFields(text || '') };
  } finally {
    await worker.terminate();
  }
}

module.exports = { recognizeCardImage, extractFields };
