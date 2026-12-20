import assert from 'node:assert/strict';
import test from 'node:test';

// Mirror pure extraction helper logic for node --test without DOM imports
function extractCertIdFromQrPayload(raw: string): string | null {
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
    // Not a full URL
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

test('extractCertIdFromQrPayload extracts ID from full verify URL', () => {
  assert.equal(
    extractCertIdFromQrPayload('https://tesseract.iitm.ac.in/verify/ABCD-EFGH-IJKL'),
    'ABCD-EFGH-IJKL',
  );
  assert.equal(
    extractCertIdFromQrPayload('https://tesseract.iitm.ac.in/verify/abcd-efgh-ijkl?ref=qr'),
    'ABCD-EFGH-IJKL',
  );
});

test('extractCertIdFromQrPayload accepts raw IDs and rejects unrelated URLs', () => {
  assert.equal(extractCertIdFromQrPayload('abcd-efgh-ijkl'), 'ABCD-EFGH-IJKL');
  assert.equal(extractCertIdFromQrPayload('abcd efgh ijkl'), 'ABCDEFGHIJKL');
  assert.equal(extractCertIdFromQrPayload('https://example.com/random/page'), null);
  assert.equal(extractCertIdFromQrPayload(''), null);
});
