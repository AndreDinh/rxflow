import { useEffect, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { useAuth } from '../hooks/useAuth';
import { apiRequest, ApiError } from '../api/client';
import { EligibilityBanner, type EligibilityResult } from './EligibilityBanner';

const MOCK_MODE = import.meta.env.VITE_MOCK_MODE === 'true';

interface ExtractedFields {
  bin: string;
  pcn: string;
  grp: string;
  memberId: string;
}

// Best-effort parsing of OCR'd insurance-card text, used by the
// client-side (browser) OCR fallback below. The real backend does the
// same extraction server-side in backend/tesseract.js — kept in sync
// manually since they run in different environments. Cards vary a lot in
// layout, so this looks for common labels first ("BIN 610014", "PCN
// RXBIN", "GRP ...", "ID ..."/"MEMBER ID ...") and falls back to the
// first standalone 6-digit number for the BIN if no label is found. The
// extracted values are shown in editable fields below because OCR off a
// photographed card is never going to be 100% reliable.
function extractFields(rawText: string): ExtractedFields {
  const text = rawText.replace(/\s+/g, ' ');

  const bin = text.match(/BIN[:\s#]*([0-9]{6})/i)?.[1] || text.match(/\b(\d{6})\b/)?.[1] || '';
  const pcn = text.match(/PCN[:\s#]*([A-Z0-9]{3,15})/i)?.[1] || '';
  const grp = text.match(/(?:GRP|GROUP)[:\s#]*([A-Z0-9-]{3,15})/i)?.[1] || '';
  const memberId =
    text.match(/(?:MEMBER\s*ID|MEMBER\s*#|ID\s*#)[:\s]*([A-Z0-9-]{5,20})/i)?.[1] ||
    text.match(/\bID[:\s]*([A-Z0-9-]{5,20})/i)?.[1] ||
    '';

  return { bin, pcn, grp, memberId };
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

interface InsuranceCardScanModalProps {
  onClose: () => void;
  /** Called once a card has been verified and saved, so the parent can refresh its data. */
  onSaved: () => void;
}

export function InsuranceCardScanModal({ onClose, onSaved }: InsuranceCardScanModalProps) {
  const { token } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [analyzeProgress, setAnalyzeProgress] = useState(0);
  const [ocrError, setOcrError] = useState<string | null>(null);
  const [fields, setFields] = useState<ExtractedFields>({ bin: '', pcn: '', grp: '', memberId: '' });
  const [hasScanned, setHasScanned] = useState(false);

  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [eligibility, setEligibility] = useState<EligibilityResult | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
    };
  }, [previewUrl]);

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose();
    }
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [onClose]);

  // Runs OCR via the backend's tesseract.js endpoint. Throws on any
  // failure (network, bad image, server down) so the caller can decide
  // whether to fall back to browser-side OCR.
  async function scanViaBackend(file: File): Promise<ExtractedFields> {
    const imageBase64 = await fileToBase64(file);
    const data = await apiRequest<{ extracted: ExtractedFields }>('/insurance/scan-card', {
      method: 'POST',
      token,
      body: { imageBase64 },
    });
    return data.extracted;
  }

  // Runs OCR entirely in the browser using tesseract.js (free for
  // commercial use, Apache-2.0). Loaded on demand so the OCR engine and
  // its worker/wasm assets aren't pulled into the main bundle for people
  // who never scan a card. This is the only option in mock mode (no
  // backend to upload to), and also serves as a fallback if the backend
  // OCR call fails for any reason.
  async function scanInBrowser(file: File): Promise<ExtractedFields> {
    const { createWorker } = await import('tesseract.js');
    const worker = await createWorker('eng', 1, {
      logger: (m) => {
        if (m.status === 'recognizing text' && typeof m.progress === 'number') {
          setAnalyzeProgress(Math.round(m.progress * 100));
        }
      },
    });
    try {
      const { data } = await worker.recognize(file);
      return extractFields(data.text || '');
    } finally {
      await worker.terminate();
    }
  }

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setOcrError(null);
    setEligibility(null);
    setHasScanned(false);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(URL.createObjectURL(file));

    setAnalyzing(true);
    setAnalyzeProgress(0);
    try {
      let extracted: ExtractedFields;
      if (MOCK_MODE) {
        extracted = await scanInBrowser(file);
      } else {
        try {
          extracted = await scanViaBackend(file);
        } catch {
          // Backend OCR failed (offline, server hiccup, etc.) — fall
          // back to reading the card in the browser instead of dead-ending.
          extracted = await scanInBrowser(file);
        }
      }
      setFields(extracted);
      setHasScanned(true);
      if (!extracted.bin) {
        setOcrError("We couldn't automatically find a BIN on that photo. Enter it manually below.");
      }
    } catch {
      setOcrError('Something went wrong reading that image. You can still enter your BIN manually below.');
      setHasScanned(true);
    } finally {
      setAnalyzing(false);
    }
  }

  async function handleVerify() {
    setVerifyError(null);
    setVerifying(true);
    try {
      const data = await apiRequest<{ insurancePlan: unknown; eligibility: EligibilityResult }>(
        '/insurance/verify-card',
        {
          method: 'POST',
          token,
          body: {
            bin: fields.bin,
            pcn: fields.pcn || null,
            grp: fields.grp || null,
            memberId: fields.memberId || null,
          },
        }
      );
      setEligibility(data.eligibility);
    } catch (err) {
      setVerifyError(err instanceof ApiError ? err.message : 'Could not verify this card right now.');
    } finally {
      setVerifying(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-ink/50"
      role="dialog"
      aria-modal="true"
      aria-label="Scan insurance card"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-paper rounded-sm border border-sage-400 p-6 shadow-xl">
        <div className="flex items-start justify-between mb-1">
          <h2 className="font-display text-2xl font-semibold">Scan your insurance card</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="text-ink/40 hover:text-ink transition-colors text-xl leading-none px-1"
          >
            ×
          </button>
        </div>
        <p className="text-sm text-ink/60 mb-6">
          Take a photo or upload an image of your insurance card. We'll read the BIN off it and
          check whether it's real pharmacy insurance or a manufacturer coupon, and whether you're
          eligible for Costco Mail Order — this works the same way in demo mode.
        </p>

        <div className="border border-dashed border-sage-400 rounded-sm p-6 text-center bg-white/60">
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Insurance card preview"
              className="max-h-48 mx-auto rounded-sm mb-4 object-contain"
            />
          ) : (
            <p className="text-sm text-ink/50 mb-4">No card photo selected yet.</p>
          )}

          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleFileChange}
            className="hidden"
            id="card-photo-modal"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={analyzing}
            className="bg-pine text-paper rounded-sm px-4 py-2 text-sm font-medium hover:bg-pine-700 transition-colors disabled:opacity-60"
          >
            {previewUrl ? 'Retake / choose another photo' : 'Take photo or upload'}
          </button>

          {analyzing && <p className="text-xs font-mono text-ink/50 mt-3">Reading card… {analyzeProgress}%</p>}
          {ocrError && <p className="text-xs text-clay mt-3">{ocrError}</p>}
        </div>

        {(hasScanned || previewUrl) && (
          <div className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-mono uppercase tracking-wide mb-1" htmlFor="modal-bin">
                BIN
              </label>
              <input
                id="modal-bin"
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={fields.bin}
                onChange={(e) => setFields((f) => ({ ...f, bin: e.target.value.replace(/\D/g, '') }))}
                placeholder="610014"
                className="w-full border border-sage-400 rounded-sm px-3 py-2 bg-white font-mono focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-mono uppercase tracking-wide mb-1" htmlFor="modal-pcn">
                  PCN
                </label>
                <input
                  id="modal-pcn"
                  type="text"
                  value={fields.pcn}
                  onChange={(e) => setFields((f) => ({ ...f, pcn: e.target.value.toUpperCase() }))}
                  className="w-full border border-sage-400 rounded-sm px-3 py-2 bg-white font-mono focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber"
                />
              </div>
              <div>
                <label className="block text-xs font-mono uppercase tracking-wide mb-1" htmlFor="modal-grp">
                  Group
                </label>
                <input
                  id="modal-grp"
                  type="text"
                  value={fields.grp}
                  onChange={(e) => setFields((f) => ({ ...f, grp: e.target.value.toUpperCase() }))}
                  className="w-full border border-sage-400 rounded-sm px-3 py-2 bg-white font-mono focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-mono uppercase tracking-wide mb-1" htmlFor="modal-member-id">
                Member ID
              </label>
              <input
                id="modal-member-id"
                type="text"
                value={fields.memberId}
                onChange={(e) => setFields((f) => ({ ...f, memberId: e.target.value.toUpperCase() }))}
                className="w-full border border-sage-400 rounded-sm px-3 py-2 bg-white font-mono focus-visible:outline focus-visible:outline-2 focus-visible:outline-amber"
              />
            </div>
            <p className="text-xs text-ink/50">
              Extracted automatically from the photo — double check before verifying.
            </p>

            {verifyError && (
              <p role="alert" className="text-sm text-clay">
                {verifyError}
              </p>
            )}

            <button
              type="button"
              onClick={handleVerify}
              disabled={verifying || fields.bin.length !== 6}
              className="w-full bg-pine text-paper rounded-sm py-2.5 font-medium hover:bg-pine-700 transition-colors disabled:opacity-60"
            >
              {verifying ? 'Verifying…' : 'Verify eligibility & save'}
            </button>
          </div>
        )}

        {eligibility && (
          <div className="mt-6 space-y-4">
            <EligibilityBanner result={eligibility} />
            <button
              onClick={onSaved}
              className="w-full bg-pine text-paper rounded-sm py-2.5 font-medium hover:bg-pine-700 transition-colors"
            >
              Done
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
