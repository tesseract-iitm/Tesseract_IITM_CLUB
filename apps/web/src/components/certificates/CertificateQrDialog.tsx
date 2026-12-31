import { useRef } from 'react';
import { QRCodeCanvas, QRCodeSVG } from 'qrcode.react';
import { Copy, Download, ExternalLink, QrCode } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { getWebAppOrigin } from '@/lib/utils';

export interface CertificateQrDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  certId: string;
  recipientName?: string;
  eventName?: string;
}

export function buildCertificateVerifyLink(certId: string): string {
  return `${getWebAppOrigin()}/verify/${encodeURIComponent(certId)}`;
}

export function CertificateQrDialog({
  open,
  onOpenChange,
  certId,
  recipientName,
  eventName,
}: CertificateQrDialogProps) {
  const canvasWrapRef = useRef<HTMLDivElement | null>(null);
  const svgWrapRef = useRef<HTMLDivElement | null>(null);

  const verifyUrl = buildCertificateVerifyLink(certId);

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(verifyUrl);
      toast.success('Verification link copied!');
    } catch {
      toast.error('Could not copy link');
    }
  }

  function handleDownloadPng() {
    const canvas = canvasWrapRef.current?.querySelector('canvas');
    if (!canvas) return;
    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = `tesseract-cert-${certId}-qr.png`;
    link.click();
  }

  function handleDownloadSvg() {
    const svg = svgWrapRef.current?.querySelector('svg');
    if (!svg) return;
    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(svg);
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `tesseract-cert-${certId}-qr.svg`;
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <QrCode className="h-5 w-5 text-amber-500" />
            Certificate QR Code
          </DialogTitle>
          <DialogDescription>
            {recipientName ? (
              <span className="block font-medium text-foreground">{recipientName}</span>
            ) : null}
            {eventName ? (
              <span className="block text-xs">{eventName}</span>
            ) : null}
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col items-center gap-4 py-2">
          <div
            ref={canvasWrapRef}
            className="rounded-lg border border-edge-default bg-surface-1 p-4 shadow-sm"
          >
            <QRCodeCanvas
              value={verifyUrl}
              size={220}
              level="M"
              marginSize={4}
              bgColor="#FFFFFF"
              fgColor="#000000"
            />
          </div>

          {/* Offscreen SVG for crisp vector export */}
          <div ref={svgWrapRef} className="hidden" aria-hidden="true">
            <QRCodeSVG
              value={verifyUrl}
              size={512}
              level="M"
              marginSize={4}
              bgColor="#FFFFFF"
              fgColor="#000000"
            />
          </div>

          <div className="w-full space-y-1 text-center">
            <p className="font-mono text-sm font-semibold tracking-normal text-amber-600 dark:text-amber-400">
              {certId}
            </p>
            <p className="break-all font-mono text-[11px] text-muted-foreground">
              {verifyUrl}
            </p>
          </div>

          <div className="grid w-full grid-cols-2 gap-2">
            <Button variant="outline" size="sm" onClick={handleDownloadPng} className="gap-1.5">
              <Download className="h-3.5 w-3.5" />
              PNG
            </Button>
            <Button variant="outline" size="sm" onClick={handleDownloadSvg} className="gap-1.5">
              <Download className="h-3.5 w-3.5" />
              SVG
            </Button>
            <Button variant="outline" size="sm" onClick={() => void handleCopyLink()} className="gap-1.5">
              <Copy className="h-3.5 w-3.5" />
              Copy Link
            </Button>
            <Button variant="outline" size="sm" asChild className="gap-1.5">
              <a href={verifyUrl} target="_blank" rel="noopener noreferrer">
                <ExternalLink className="h-3.5 w-3.5" />
                Open
              </a>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
