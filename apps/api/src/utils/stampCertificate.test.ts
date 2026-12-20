import assert from 'node:assert/strict';
import test from 'node:test';
import { PDFDocument } from 'pdf-lib';
import sharp from 'sharp';
import { stampCertificateWithQr } from './stampCertificate.js';

test('stampCertificateWithQr stamps QR onto an existing PDF', async () => {
  const doc = await PDFDocument.create();
  doc.addPage([841.89, 595.28]);
  const inputPdf = Buffer.from(await doc.save());

  const result = await stampCertificateWithQr({
    fileBuffer: inputPdf,
    mimeType: 'application/pdf',
    certId: 'STMP-1234-ABCD',
    qrXPercent: 86,
    qrYPercent: 84,
    qrSizePercent: 16,
    showLabel: true,
    pageIndex: 0,
  });

  assert.equal(result.pdfBuffer.subarray(0, 4).toString('utf8'), '%PDF');
  assert.ok(result.pdfBuffer.length > inputPdf.length, 'expected stamped PDF to be larger than blank input');
  assert.equal(result.pageCount, 1);
  assert.equal(result.stampedPageIndex, 0);
  assert.ok(result.verifyUrl.endsWith('/verify/STMP-1234-ABCD'));
});

test('stampCertificateWithQr stamps QR onto a PNG image and returns a PDF', async () => {
  const pngBuffer = await sharp({
    create: {
      width: 1200,
      height: 850,
      channels: 4,
      background: { r: 245, g: 245, b: 245, alpha: 1 },
    },
  })
    .png()
    .toBuffer();

  const result = await stampCertificateWithQr({
    fileBuffer: pngBuffer,
    mimeType: 'image/png',
    certId: 'IMGQ-5678-WXYZ',
    qrXPercent: 50,
    qrYPercent: 82,
    qrSizePercent: 15,
    showLabel: true,
  });

  assert.equal(result.pdfBuffer.subarray(0, 4).toString('utf8'), '%PDF');
  assert.equal(result.pageCount, 1);
  assert.ok(result.verifyUrl.endsWith('/verify/IMGQ-5678-WXYZ'));
});
