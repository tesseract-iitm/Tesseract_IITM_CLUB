function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, '');
}

function ensureApiSuffix(baseUrl: string): string {
  const trimmed = trimTrailingSlash(baseUrl);
  return trimmed.endsWith('/api') ? trimmed : `${trimmed}/api`;
}

export function getFrontendBaseUrl(): string {
  const explicitFrontendUrl = process.env.FRONTEND_URL?.trim();
  if (explicitFrontendUrl) {
    return trimTrailingSlash(explicitFrontendUrl);
  }
  return 'http://localhost:5173';
}

export function buildCertificateVerifyUrl(certId: string): string {
  return `${getFrontendBaseUrl()}/verify/${encodeURIComponent(certId)}`;
}

export function getPublicApiBaseUrl(): string {
  const explicitBaseUrl =
    process.env.API_BASE_URL ||
    process.env.PUBLIC_API_BASE_URL ||
    process.env.BACKEND_URL;
  if (explicitBaseUrl) {
    return ensureApiSuffix(explicitBaseUrl);
  }

  const renderBaseUrl = process.env.RENDER_EXTERNAL_URL;
  if (renderBaseUrl) {
    return ensureApiSuffix(renderBaseUrl);
  }

  if (process.env.NODE_ENV !== 'production') {
    return `http://localhost:${process.env.PORT || 5001}/api`;
  }

  throw new Error('Missing public API base URL. Set API_BASE_URL or RENDER_EXTERNAL_URL for production certificate links.');
}

export function buildPublicCertificateDownloadUrl(certId: string): string {
  return `${getPublicApiBaseUrl()}/certificates/verify/${certId}/download`;
}
