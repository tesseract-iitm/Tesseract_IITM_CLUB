import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import jsQR from 'jsqr';
import { Camera, Loader2, Upload, AlertCircle, QrCode } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

export interface CertificateQrScannerDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDetected: (certId: string) => void;
}

/**
 * Extracts a normalized certificate ID from either a full verification URL
 * (e.g. https://tesseract.iitm.ac.in/verify/ABCD-EFGH-IJKL) or a raw ID string.
 */
export function extractCertIdFromQrPayload(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  try {
    const parsed = new URL(trimmed);
    const match = parsed.pathname.match(/\/verify\/([^/?#]+)/i);
    if (match?.[1]) {
      const candidate = decodeURIComponent(match[1]).trim().replace(/\s+/g, '').toUpperCase();
      if (/^[A-Z0-9-]{4,20}$/.test(candidate)) {
        return candidate;
      }
    }
  } catch {
    // Not a full URL — fall through to raw ID check
  }

  const rawMatch = trimmed.match(/\/verify\/([A-Z0-9-]{4,20})/i);
  if (rawMatch?.[1]) {
    return rawMatch[1].toUpperCase();
  }

  const normalized = trimmed.replace(/\s+/g, '').toUpperCase();
  if (/^[A-Z0-9-]{4,20}$/.test(normalized)) {
    return normalized;
  }

  return null;
}

export function CertificateQrScannerDialog({
  open,
  onOpenChange,
  onDetected,
}: CertificateQrScannerDialogProps) {
  const scannerRegionId = useId().replace(/:/g, '');
  const scannerRef = useRef<Html5Qrcode | null>(null);
  const handledRef = useRef(false);
  const [starting, setStarting] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [decodingImage, setDecodingImage] = useState(false);
  const [error, setError] = useState('');

  const stopCamera = useCallback(async () => {
    const instance = scannerRef.current;
    scannerRef.current = null;
    if (instance) {
      try {
        if (instance.isScanning) {
          await instance.stop();
        }
      } catch {
        // Ignore stop errors when camera was already stopped
      }
      try {
        instance.clear();
      } catch {
        // Ignore cleanup errors
      }
    }
    setCameraActive(false);
    setStarting(false);
  }, []);

  const handlePayload = useCallback(
    (payload: string) => {
      if (handledRef.current) return;
      const certId = extractCertIdFromQrPayload(payload);
      if (!certId) {
        setError('Scanned QR code does not appear to be a valid Tesseract certificate code.');
        return;
      }
      handledRef.current = true;
      void stopCamera();
      onDetected(certId);
      onOpenChange(false);
    },
    [onDetected, onOpenChange, stopCamera],
  );

  const startCamera = useCallback(async () => {
    setError('');
    setStarting(true);
    handledRef.current = false;

    try {
      await stopCamera();
      const instance = new Html5Qrcode(scannerRegionId);
      scannerRef.current = instance;

      await instance.start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 220, height: 220 } },
        (decodedText) => handlePayload(decodedText),
        () => {
          // Ignore per-frame decode misses
        },
      );
      setCameraActive(true);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to access camera';
      setError(`${msg}. You can also upload a photo/screenshot of the certificate QR code below.`);
      setCameraActive(false);
    } finally {
      setStarting(false);
    }
  }, [handlePayload, scannerRegionId, stopCamera]);

  useEffect(() => {
    if (!open) {
      void stopCamera();
      setError('');
      handledRef.current = false;
      return;
    }

    const timer = window.setTimeout(() => {
      void startCamera();
    }, 120);

    return () => {
      window.clearTimeout(timer);
      void stopCamera();
    };
  }, [open, startCamera, stopCamera]);

  async function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError('');
    setDecodingImage(true);
    handledRef.current = false;

    try {
      const objectUrl = URL.createObjectURL(file);
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Could not read the selected image'));
          el.src = objectUrl;
        });

        const canvas = document.createElement('canvas');
        const maxSide = 1600;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas context unavailable');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height);
        if (!decoded?.data) {
          setError('No QR code found in that image. Try cropping closer to the QR code or enter the ID manually.');
          return;
        }
        handlePayload(decoded.data);
      } finally {
        URL.revokeObjectURL(objectUrl);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to decode QR image');
    } finally {
      setDecodingImage(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-amber-500" />
            Scan Certificate QR
          </DialogTitle>
          <DialogDescription>
            Point your camera at the certificate QR code, or upload a screenshot/photo containing it.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="relative overflow-hidden rounded-lg border border-zinc-800 bg-black min-h-[240px] flex items-center justify-center">
            <div id={scannerRegionId} className="w-full" />
            {starting && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/75 text-zinc-200">
                <Loader2 className="h-6 w-6 animate-spin text-amber-400" />
                <span className="text-xs font-mono">Starting camera…</span>
              </div>
            )}
            {!starting && !cameraActive && (
              <div className="flex flex-col items-center gap-2 p-6 text-center text-zinc-400">
                <Camera className="h-8 w-8 opacity-60" />
                <p className="text-xs">Camera preview unavailable</p>
                <Button size="sm" variant="outline" onClick={() => void startCamera()}>
                  Retry Camera
                </Button>
              </div>
            )}
          </div>

          {error && (
            <div className="flex items-start gap-2 rounded-md border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-400">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="flex items-center gap-2">
            <label className="flex-1">
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleImageUpload(e)}
                disabled={decodingImage}
              />
              <Button
                type="button"
                variant="outline"
                className="w-full gap-2"
                disabled={decodingImage}
                asChild
              >
                <span>
                  {decodingImage ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Upload className="h-4 w-4" />
                  )}
                  {decodingImage ? 'Scanning image…' : 'Upload QR Image'}
                </span>
              </Button>
            </label>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
