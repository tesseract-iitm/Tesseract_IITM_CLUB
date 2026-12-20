import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import QRCode from 'qrcode';
import sharp from 'sharp';
import { buildCertificateVerifyUrl, getFrontendBaseUrl } from './publicUrl.js';

export interface StampCertificateOptions {
  fileBuffer: Buffer;
  mimeType: string;
  certId: string;
  /** Horizontal center of QR code as percentage of page width (0–100). */
  qrXPercent: number;
  /** Vertical center of QR code as percentage of page height from top (0–100). */
  qrYPercent: number;
  /** QR square size as percentage of min(pageWidth, pageHeight) (5–40). */
  qrSizePercent: number;
  /** Whether to draw "ID: XXXX" / "Scan to verify" beneath the QR code. */
  showLabel: boolean;
  /** Zero-based page index for multi-page PDFs (clamped to valid range). */
  pageIndex?: number;
}

export interface StampCertificateResult {
  pdfBuffer: Buffer;
  verifyUrl: string;
  pageCount: number;
  stampedPageIndex: number;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function isImageMimeType(mimeType: string): boolean {
  const normalized = mimeType.toLowerCase();
  return (
    normalized === 'image/png' ||
    normalized === 'image/jpeg' ||
    normalized === 'image/jpg' ||
    normalized === 'image/webp'
  );
}

/**
 * Generates a high-contrast QR code PNG buffer for a certificate verification URL.
 */
export async function generateCertificateQrBuffer(certId: string, width = 512): Promise<{ buffer: Buffer; verifyUrl: string }> {
  const verifyUrl = buildCertificateVerifyUrl(certId);
  const buffer = await QRCode.toBuffer(verifyUrl, {
    type: 'png',
    width,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: '#000000', light: '#FFFFFF' },
  });
  return { buffer, verifyUrl };
}

/**
 * Stamps a verification QR code (and optional Cert ID caption) onto an uploaded
 * PDF or image certificate (PNG/JPG/WebP) and returns a ready-to-store PDF buffer.
 */
export async function stampCertificateWithQr(options: StampCertificateOptions): Promise<StampCertificateResult> {
  const { fileBuffer, mimeType, certId, showLabel } = options;
  const xPercent = clamp(options.qrXPercent, 0, 100);
  const yPercent = clamp(options.qrYPercent, 0, 100);
  const sizePercent = clamp(options.qrSizePercent, 5, 40);

  let pdfDoc: PDFDocument;
  if (mimeType.toLowerCase() === 'application/pdf') {
    pdfDoc = await PDFDocument.load(fileBuffer, { ignoreEncryption: true });
  } else if (isImageMimeType(mimeType)) {
    const normalizedPng = await sharp(fileBuffer)
      .rotate()
      .png()
      .toBuffer({ resolveWithObject: true });

    const imgWidth = normalizedPng.info.width;
    const imgHeight = normalizedPng.info.height;
    if (!imgWidth || !imgHeight) {
      throw new Error('Could not determine uploaded image dimensions');
    }

    // Map image to a standard A4-scale point width so labels stay crisp regardless of DPI
    const targetLongSide = 841.89;
    const scale = targetLongSide / Math.max(imgWidth, imgHeight);
    const pageWidth = imgWidth * scale;
    const pageHeight = imgHeight * scale;

    pdfDoc = await PDFDocument.create();
    const embeddedBg = await pdfDoc.embedPng(normalizedPng.data);
    const page = pdfDoc.addPage([pageWidth, pageHeight]);
    page.drawImage(embeddedBg, {
      x: 0,
      y: 0,
      width: pageWidth,
      height: pageHeight,
    });
  } else {
    throw new Error('Unsupported certificate file type. Upload a PDF, PNG, JPG, or WebP file.');
  }

  const pageCount = pdfDoc.getPageCount();
  if (pageCount === 0) {
    throw new Error('Uploaded PDF has no pages');
  }

  const stampedPageIndex = clamp(Math.floor(options.pageIndex ?? 0), 0, pageCount - 1);
  const page = pdfDoc.getPage(stampedPageIndex);
  const { width: pageWidth, height: pageHeight } = page.getSize();

  const { buffer: qrPngBuffer, verifyUrl } = await generateCertificateQrBuffer(certId, 512);
  const embeddedQr = await pdfDoc.embedPng(qrPngBuffer);

  const qrSize = (sizePercent / 100) * Math.min(pageWidth, pageHeight);
  const pad = Math.max(4, qrSize * 0.06);

  const boldFont = showLabel ? await pdfDoc.embedFont(StandardFonts.HelveticaBold) : null;
  const regFont = showLabel ? await pdfDoc.embedFont(StandardFonts.Helvetica) : null;
  const idFontSize = showLabel ? clamp(qrSize * 0.115, 6, 11) : 0;
  const subFontSize = showLabel ? clamp(qrSize * 0.095, 5.5, 9) : 0;

  const verifyDomain = getFrontendBaseUrl().replace(/^https?:\/\//, '');
  const idText = certId;
  const subText = `Verify at ${verifyDomain}`;

  const idWidth = boldFont ? boldFont.widthOfTextAtSize(idText, idFontSize) : 0;
  const subWidth = regFont ? regFont.widthOfTextAtSize(subText, subFontSize) : 0;
  const boxWidth = Math.max(qrSize + pad * 2, Math.max(idWidth, subWidth) + pad * 2);
  const labelBlockHeight = showLabel ? idFontSize + subFontSize + pad * 1.4 : 0;
  const boxHeight = qrSize + pad * 2 + labelBlockHeight;

  const desiredCenterX = (xPercent / 100) * pageWidth;
  const desiredCenterYFromTop = (yPercent / 100) * pageHeight;

  const boxX = clamp(desiredCenterX - boxWidth / 2, 0, Math.max(0, pageWidth - boxWidth));
  const boxY = clamp(pageHeight - desiredCenterYFromTop - boxHeight / 2, 0, Math.max(0, pageHeight - boxHeight));

  // Crisp white backing card so QR quiet zone remains scannable on busy/dark designs
  page.drawRectangle({
    x: boxX,
    y: boxY,
    width: boxWidth,
    height: boxHeight,
    color: rgb(1, 1, 1),
    borderColor: rgb(0.85, 0.85, 0.85),
    borderWidth: 0.75,
  });

  const qrX = boxX + (boxWidth - qrSize) / 2;
  const qrY = boxY + boxHeight - pad - qrSize;
  page.drawImage(embeddedQr, {
    x: qrX,
    y: qrY,
    width: qrSize,
    height: qrSize,
  });

  if (showLabel && boldFont && regFont) {
    const idY = boxY + pad + subFontSize + pad * 0.45;
    const subY = boxY + pad;

    page.drawText(idText, {
      x: boxX + (boxWidth - idWidth) / 2,
      y: idY,
      size: idFontSize,
      font: boldFont,
      color: rgb(0.1, 0.1, 0.1),
    });

    page.drawText(subText, {
      x: boxX + (boxWidth - subWidth) / 2,
      y: subY,
      size: subFontSize,
      font: regFont,
      color: rgb(0.35, 0.35, 0.35),
    });
  }

  const pdfBytes = await pdfDoc.save();
  return {
    pdfBuffer: Buffer.from(pdfBytes),
    verifyUrl,
    pageCount,
    stampedPageIndex,
  };
}
