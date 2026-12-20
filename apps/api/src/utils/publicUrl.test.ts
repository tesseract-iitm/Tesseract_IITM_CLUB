import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildCertificateVerifyUrl,
  buildPublicCertificateDownloadUrl,
  getFrontendBaseUrl,
  getPublicApiBaseUrl,
} from './publicUrl.js';

function withEnv(vars: Record<string, string | undefined>, fn: () => void) {
  const prev: Record<string, string | undefined> = {};
  for (const [key, value] of Object.entries(vars)) {
    prev[key] = process.env[key];
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
  try {
    fn();
  } finally {
    for (const [key, value] of Object.entries(prev)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
}

test('getFrontendBaseUrl trims trailing slashes and reads FRONTEND_URL lazily', () => {
  withEnv({ FRONTEND_URL: 'https://tesseract.iitm.ac.in///' }, () => {
    assert.equal(getFrontendBaseUrl(), 'https://tesseract.iitm.ac.in');
  });

  withEnv({ FRONTEND_URL: undefined }, () => {
    assert.equal(getFrontendBaseUrl(), 'http://localhost:5173');
  });
});

test('buildCertificateVerifyUrl encodes certId onto runtime FRONTEND_URL', () => {
  withEnv({ FRONTEND_URL: 'https://club.example.com/' }, () => {
    assert.equal(
      buildCertificateVerifyUrl('ABCD-EFGH-IJKL'),
      'https://club.example.com/verify/ABCD-EFGH-IJKL',
    );
  });
});

test('getPublicApiBaseUrl supports BACKEND_URL fallback and appends /api once', () => {
  withEnv({
    API_BASE_URL: undefined,
    PUBLIC_API_BASE_URL: undefined,
    BACKEND_URL: 'https://api.example.com/',
    RENDER_EXTERNAL_URL: undefined,
    NODE_ENV: 'production',
  }, () => {
    assert.equal(getPublicApiBaseUrl(), 'https://api.example.com/api');
    assert.equal(
      buildPublicCertificateDownloadUrl('WXYZ-1234-ABCD'),
      'https://api.example.com/api/certificates/verify/WXYZ-1234-ABCD/download',
    );
  });
});
