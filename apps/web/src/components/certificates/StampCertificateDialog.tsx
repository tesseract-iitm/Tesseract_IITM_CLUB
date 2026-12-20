import { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileUp,
  Loader2,
  QrCode,
} from 'lucide-react';
import { toast } from 'sonner';
import { QRCodeSVG } from 'qrcode.react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { api } from '@/lib/api';

const CERT_TYPES = ['PARTICIPATION', 'COMPLETION', 'WINNER', 'SPEAKER'] as const;
type CertType = (typeof CERT_TYPES)[number];

interface PresetPosition {
  label: string;
  x: number;
  y: number;
}

const POSITION_PRESETS: PresetPosition[] = [
  { label: 'Bottom Left', x: 14, y: 84 },
  { label: 'Bottom Center', x: 50, y: 84 },
  { label: 'Bottom Right', x: 86, y: 84 },
  { label: 'Top Left', x: 14, y: 16 },
  { label: 'Top Right', x: 86, y: 16 },
];

export interface StampCertificateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  token: string;
  onStamped?: (result: { certId: string; pdfUrl: string; downloadUrl: string; verifyUrl: string }) => void;
}

export function StampCertificateDialog({
  open,
  onOpenChange,
  token,
  onStamped,
}: StampCertificateDialogProps) {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [recipientName, setRecipientName] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [eventName, setEventName] = useState('');
  const [type, setType] = useState<CertType>('PARTICIPATION');
  const [position, setPosition] = useState('');
  const [domain, setDomain] = useState('');
  const [description, setDescription] = useState('');
  const [qrXPercent, setQrXPercent] = useState(86);
  const [qrYPercent, setQrYPercent] = useState(84);
  const [qrSizePercent, setQrSizePercent] = useState(16);
  const [showLabel, setShowLabel] = useState(true);
  const [pageIndex, setPageIndex] = useState(0);
  const [sendEmail, setSendEmail] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{
    certId: string;
    pdfUrl: string;
    downloadUrl: string;
    verifyUrl: string;
  } | null>(null);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function resetForm() {
    setFile(null);
    setPreviewUrl(null);
    setRecipientName('');
    setRecipientEmail('');
    setEventName('');
    setType('PARTICIPATION');
    setPosition('');
    setDomain('');
    setDescription('');
    setQrXPercent(86);
    setQrYPercent(84);
    setQrSizePercent(16);
    setShowLabel(true);
    setPageIndex(0);
    setSendEmail(false);
    setError('');
    setResult(null);
  }

  function handleOpenChange(nextOpen: boolean) {
    if (!nextOpen && !submitting) {
      resetForm();
    }
    onOpenChange(nextOpen);
  }

  const isImage = Boolean(file && file.type.startsWith('image/'));
  const isPdf = Boolean(file && file.type === 'application/pdf');

  function handlePreviewClick(e: React.MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const x = Math.round(((e.clientX - rect.left) / rect.width) * 100);
    const y = Math.round(((e.clientY - rect.top) / rect.height) * 100);
    setQrXPercent(Math.min(95, Math.max(5, x)));
    setQrYPercent(Math.min(95, Math.max(5, y)));
  }

  async function handleSubmit() {
    if (!file) {
      setError('Upload a PDF, PNG, JPG, or WebP certificate file first.');
      return;
    }
    if (!recipientName.trim()) {
      setError('Recipient name is required.');
      return;
    }
    if (!recipientEmail.trim()) {
      setError('Recipient email is required.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('recipientName', recipientName.trim());
      formData.append('recipientEmail', recipientEmail.trim().toLowerCase());
      if (eventName.trim()) formData.append('eventName', eventName.trim());
      formData.append('type', type);
      if (position.trim()) formData.append('position', position.trim());
      if (domain.trim()) formData.append('domain', domain.trim());
      if (description.trim()) formData.append('description', description.trim());
      formData.append('qrXPercent', String(qrXPercent));
      formData.append('qrYPercent', String(qrYPercent));
      formData.append('qrSizePercent', String(qrSizePercent));
      formData.append('showLabel', String(showLabel));
      formData.append('pageIndex', String(pageIndex));
      formData.append('sendEmail', String(sendEmail));

      const stamped = await api.stampCertificate(formData, token);
      setResult(stamped);
      toast.success(`Certificate stamped! ID: ${stamped.certId}`);
      onStamped?.(stamped);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to stamp certificate';
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-3xl flex flex-col gap-4 max-h-[92vh]">
        <DialogHeader className="shrink-0">
          <DialogTitle className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-amber-500" />
            Stamp QR onto Existing Certificate
          </DialogTitle>
          <DialogDescription>
            Upload a Canva/Figma certificate (PDF, PNG, JPG, or WebP), position the verification QR code, and register it on Tesseract.
          </DialogDescription>
        </DialogHeader>

        {result ? (
          <div className="space-y-4 py-2">
            <div className="flex items-start gap-3 rounded-lg border border-green-200 dark:border-green-900/40 bg-green-50 dark:bg-green-950/30 p-4">
              <CheckCircle2 className="h-5 w-5 text-green-600 dark:text-green-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold text-green-800 dark:text-green-300">
                  Certificate stamped & registered
                </p>
                <p className="text-sm text-green-700 dark:text-green-400">
                  ID: <span className="font-mono font-semibold">{result.certId}</span>
                </p>
                <p className="break-all font-mono text-xs text-muted-foreground">
                  {result.verifyUrl}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button asChild className="gap-2 bg-amber-500 hover:bg-amber-600 text-white">
                <a href={result.downloadUrl || result.pdfUrl} target="_blank" rel="noopener noreferrer">
                  <Download className="h-4 w-4" />
                  Download Stamped PDF
                </a>
              </Button>
              <Button variant="outline" asChild className="gap-2">
                <a href={result.verifyUrl} target="_blank" rel="noopener noreferrer">
                  <ExternalLink className="h-4 w-4" />
                  Open Verification Page
                </a>
              </Button>
              <Button variant="ghost" onClick={resetForm}>
                Stamp Another
              </Button>
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto min-h-0 pr-1 space-y-4">
            {error && (
              <div className="flex items-start gap-2 rounded-md border border-red-200 dark:border-red-900/40 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-sm text-red-700 dark:text-red-300">
                <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Left: File & Placement Preview */}
              <div className="space-y-3">
                <label className="flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-gray-300 dark:border-zinc-700 bg-gray-50 dark:bg-surface-1 p-4 text-center cursor-pointer hover:border-amber-400 transition-colors">
                  <FileUp className="h-6 w-6 text-amber-500" />
                  <div className="text-sm">
                    {file ? (
                      <span className="font-medium text-gray-800 dark:text-zinc-200">{file.name}</span>
                    ) : (
                      <span className="text-gray-600 dark:text-zinc-400">
                        Click to upload PDF, PNG, JPG, or WebP (max 10 MB)
                      </span>
                    )}
                  </div>
                  <input
                    type="file"
                    accept="application/pdf,image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const selected = e.target.files?.[0] ?? null;
                      setFile(selected);
                      setError('');
                    }}
                  />
                </label>

                {isImage && previewUrl && (
                  <div className="space-y-1.5">
                    <p className="text-[11px] text-muted-foreground">
                      Click anywhere on the certificate preview to place the QR code.
                    </p>
                    <div
                      className="relative overflow-hidden rounded-md border border-gray-200 dark:border-zinc-800 cursor-crosshair select-none bg-white"
                      onClick={handlePreviewClick}
                    >
                      <img src={previewUrl} alt="Certificate preview" className="w-full h-auto block" />
                      <div
                        className="absolute -translate-x-1/2 -translate-y-1/2 rounded border border-amber-500 bg-white p-1 shadow-md pointer-events-none flex flex-col items-center"
                        style={{
                          left: `${qrXPercent}%`,
                          top: `${qrYPercent}%`,
                          width: `${Math.max(10, qrSizePercent * 0.85)}%`,
                        }}
                      >
                        <QRCodeSVG value="https://tesseract.iitm.ac.in/verify/PREVIEW" size={48} className="w-full h-auto" />
                        {showLabel && (
                          <span className="mt-0.5 text-[7px] font-mono font-bold text-black leading-none whitespace-nowrap">
                            CERT-ID
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {isPdf && (
                  <div className="rounded-md border border-amber-200 dark:border-amber-900/40 bg-amber-50 dark:bg-amber-950/20 p-3 text-xs text-amber-800 dark:text-amber-300 space-y-1">
                    <p className="font-medium">PDF selected — choose placement using the presets or sliders below.</p>
                    <p>Current anchor: X {qrXPercent}%, Y {qrYPercent}%, Size {qrSizePercent}% (Page {pageIndex + 1})</p>
                  </div>
                )}

                <div className="flex flex-wrap gap-1.5">
                  {POSITION_PRESETS.map((preset) => (
                    <Button
                      key={preset.label}
                      type="button"
                      size="sm"
                      variant={qrXPercent === preset.x && qrYPercent === preset.y ? 'default' : 'outline'}
                      className="h-7 text-[11px] px-2"
                      onClick={() => {
                        setQrXPercent(preset.x);
                        setQrYPercent(preset.y);
                      }}
                    >
                      {preset.label}
                    </Button>
                  ))}
                </div>

                <div className="grid grid-cols-2 gap-3 text-xs">
                  <label className="space-y-1">
                    <span className="text-muted-foreground">Horizontal X: {qrXPercent}%</span>
                    <input
                      type="range"
                      min={5}
                      max={95}
                      value={qrXPercent}
                      onChange={(e) => setQrXPercent(Number(e.target.value))}
                      className="w-full accent-amber-500"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-muted-foreground">Vertical Y: {qrYPercent}%</span>
                    <input
                      type="range"
                      min={5}
                      max={95}
                      value={qrYPercent}
                      onChange={(e) => setQrYPercent(Number(e.target.value))}
                      className="w-full accent-amber-500"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-muted-foreground">QR Size: {qrSizePercent}%</span>
                    <input
                      type="range"
                      min={8}
                      max={30}
                      value={qrSizePercent}
                      onChange={(e) => setQrSizePercent(Number(e.target.value))}
                      className="w-full accent-amber-500"
                    />
                  </label>
                  {isPdf && (
                    <label className="space-y-1">
                      <span className="text-muted-foreground">Page # (1-based)</span>
                      <Input
                        type="number"
                        min={1}
                        max={50}
                        value={pageIndex + 1}
                        onChange={(e) => setPageIndex(Math.max(0, (parseInt(e.target.value, 10) || 1) - 1))}
                        className="h-7 text-xs"
                      />
                    </label>
                  )}
                </div>

                <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-zinc-300">
                  <input
                    type="checkbox"
                    checked={showLabel}
                    onChange={(e) => setShowLabel(e.target.checked)}
                    className="h-4 w-4 rounded accent-amber-500"
                  />
                  Show Certificate ID &amp; “Verify at…” label beneath QR
                </label>
              </div>

              {/* Right: Metadata Form */}
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-medium text-gray-700 dark:text-zinc-300">Recipient Name *</label>
                  <Input
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    placeholder="Full name"
                    className="mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-700 dark:text-zinc-300">Recipient Email *</label>
                  <Input
                    type="email"
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    placeholder="email@example.com"
                    className="mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-700 dark:text-zinc-300">Event Name (optional)</label>
                  <Input
                    value={eventName}
                    onChange={(e) => setEventName(e.target.value)}
                    placeholder="e.g. Hackathon 2026"
                    className="mt-1"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-xs font-medium text-gray-700 dark:text-zinc-300">Type</label>
                    <select
                      value={type}
                      onChange={(e) => setType(e.target.value as CertType)}
                      className="mt-1 w-full rounded-md border border-gray-200 dark:border-zinc-800 bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-amber-400"
                    >
                      {CERT_TYPES.map((t) => (
                        <option key={t} value={t}>{t}</option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-medium text-gray-700 dark:text-zinc-300">Position / Rank</label>
                    <Input
                      value={position}
                      onChange={(e) => setPosition(e.target.value)}
                      placeholder="e.g. 1st Place"
                      className="mt-1"
                    />
                  </div>
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-700 dark:text-zinc-300">Domain / Track</label>
                  <Input
                    value={domain}
                    onChange={(e) => setDomain(e.target.value)}
                    placeholder="e.g. Web Development"
                    className="mt-1"
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-gray-700 dark:text-zinc-300">Description (optional)</label>
                  <Textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Short note shown on the verification page"
                    className="mt-1 min-h-[72px]"
                  />
                </div>
                <label className="flex items-center gap-2 text-xs text-gray-700 dark:text-zinc-300">
                  <input
                    type="checkbox"
                    checked={sendEmail}
                    onChange={(e) => setSendEmail(e.target.checked)}
                    className="h-4 w-4 rounded accent-amber-500"
                  />
                  Email stamped certificate to recipient
                </label>
              </div>
            </div>
          </div>
        )}

        <DialogFooter className="shrink-0 border-t border-gray-100 dark:border-zinc-800 pt-2">
          <Button variant="outline" onClick={() => handleOpenChange(false)} disabled={submitting}>
            {result ? 'Close' : 'Cancel'}
          </Button>
          {!result && (
            <Button
              onClick={() => void handleSubmit()}
              disabled={submitting}
              className="bg-amber-500 hover:bg-amber-600 text-white gap-2"
            >
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <QrCode className="h-4 w-4" />}
              {submitting ? 'Stamping…' : 'Stamp & Register'}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
