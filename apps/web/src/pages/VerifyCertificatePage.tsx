import { useCallback, useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import {
  ShieldCheck,
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  XCircle,
  Download,
  Copy,
  QrCode,
  Loader2,
  RefreshCw,
  Award,
  Calendar,
  Eye,
  ExternalLink,
  UserCheck,
  ScanLine,
} from 'lucide-react';
import { toast } from 'sonner';
import { Layout } from '@/components/layout/Layout';
import { SEO } from '@/components/SEO';
import { useAuth } from '@/context/AuthContext';
import { useSettings } from '@/context/SettingsContext';
import { api, type CertificateVerificationResult, type VerifiedCertificate } from '@/lib/api';
import { Brackets, MetaChip } from '@/components/tesseract';
import { InlineMarkdown } from '@/components/ui/inline-markdown';
import {
  CertificateQrDialog,
  buildCertificateVerifyLink,
} from '@/components/certificates/CertificateQrDialog';
import { CertificateQrScannerDialog } from '@/components/certificates/CertificateQrScannerDialog';

function normalizeCertCode(raw: string): string {
  return raw.trim().replace(/\s+/g, '').toUpperCase();
}

function formatIssuedDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function buildLinkedInCertUrl(cert: VerifiedCertificate): string {
  const issuedDate = new Date(cert.issuedAt);
  const verifyUrl = cert.verifyUrl || buildCertificateVerifyLink(cert.certId);
  const params = new URLSearchParams({
    startTask: 'CERTIFICATION_NAME',
    name: cert.eventName
      ? `${cert.eventName} — ${cert.type.charAt(0) + cert.type.slice(1).toLowerCase()} Certificate`
      : `Tesseract ${cert.type.charAt(0) + cert.type.slice(1).toLowerCase()} Certificate`,
    organizationName: 'Tesseract IITM BS',
    certId: cert.certId,
    certUrl: verifyUrl,
  });

  if (!Number.isNaN(issuedDate.getTime())) {
    params.set('issueYear', String(issuedDate.getFullYear()));
    params.set('issueMonth', String(issuedDate.getMonth() + 1));
  }

  return `https://www.linkedin.com/profile/add?${params.toString()}`;
}

export default function VerifyCertificatePage() {
  const { certId } = useParams<{ certId?: string }>();
  const { token } = useAuth();
  const { settings } = useSettings();
  const enabled = settings?.certificatesEnabled !== false;
  const navigate = useNavigate();

  const [code, setCode] = useState(certId ?? '');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<CertificateVerificationResult | null>(null);
  const [qrDialogOpen, setQrDialogOpen] = useState(false);
  const [scannerOpen, setScannerOpen] = useState(false);

  const normalizedRouteId = certId ? normalizeCertCode(certId) : '';

  useEffect(() => {
    setCode(certId ? normalizeCertCode(certId) : '');
  }, [certId]);

  const runVerification = useCallback(
    async (idToVerify: string, isCancelled?: () => boolean) => {
      const normalized = normalizeCertCode(idToVerify);
      if (!normalized) {
        setResult(null);
        return;
      }

      setLoading(true);
      setResult(null);
      const data = await api.verifyCertificate(normalized, token);
      if (isCancelled?.()) return;
      setResult(data);
      setLoading(false);
    },
    [token],
  );

  useEffect(() => {
    if (!normalizedRouteId) {
      setResult(null);
      setLoading(false);
      return;
    }

    let cancelled = false;
    void runVerification(normalizedRouteId, () => cancelled);
    return () => {
      cancelled = true;
    };
  }, [normalizedRouteId, runVerification]);

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = normalizeCertCode(code);
    if (!trimmed) return;
    if (trimmed === normalizedRouteId) {
      void runVerification(trimmed);
      return;
    }
    navigate(`/verify/${encodeURIComponent(trimmed)}`);
  };

  const handleQrDetected = useCallback(
    (detectedCertId: string) => {
      const normalized = normalizeCertCode(detectedCertId);
      setCode(normalized);
      if (normalized === normalizedRouteId) {
        void runVerification(normalized);
        return;
      }
      navigate(`/verify/${encodeURIComponent(normalized)}`);
    },
    [navigate, normalizedRouteId, runVerification],
  );

  async function handleCopyVerifyLink(id: string) {
    try {
      await navigator.clipboard.writeText(buildCertificateVerifyLink(id));
      toast.success('Verification link copied!');
    } catch {
      toast.error('Could not copy verification link');
    }
  }

  return (
    <Layout>
      <SEO
        title={normalizedRouteId ? `Verify ${normalizedRouteId}` : 'Verify Certificate'}
        description="Verify the authenticity of certificates issued by Tesseract IITM BS using their unique certificate ID or QR code."
        noIndex={Boolean(normalizedRouteId)}
      />

      <section className="lb-hero">
        <div className="lb-hero-left">
          <div className="lb-kicker">// certificate.verify</div>
          <h1 className="lb-headline">
            <span className="lb-h-line">PROOF OF</span>
            <span className="lb-h-line lb-h-accent">AUTHENTICITY.</span>
          </h1>
          <p className="lb-sub">
            Scan a certificate&apos;s QR code or enter its 12-character ID below to confirm it was
            genuinely issued by Tesseract and has not been revoked.
          </p>
          <div className="flex flex-wrap gap-3 mt-2">
            <MetaChip label="STATUS" value={enabled ? 'live' : 'disabled'} accent={enabled ? 'green' : 'red'} />
            <MetaChip label="FORMAT" value="ABCD-EFGH-IJKL" accent="yellow" />
            <MetaChip label="ISSUED_BY" value="tesseract" accent="purple" />
          </div>
        </div>

        <div className="lb-hero-right" style={{ flexDirection: 'column', minHeight: 'auto', alignItems: 'stretch', gap: 16 }}>
          <Brackets tag="verify.lookup" accent={enabled ? 'yellow' : 'red'}>
            <div className="flex flex-col gap-3 py-2">
              <div className="flex items-center justify-between gap-2 mb-1">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4" style={{ color: enabled ? 'var(--c-yellow)' : 'var(--c-red)' }} />
                  <span className="lb-mono text-xs" style={{ letterSpacing: '0.1em' }}>
                    {enabled ? 'CERTIFICATE LOOKUP' : 'VERIFICATION DISABLED'}
                  </span>
                </div>
                {enabled && (
                  <button
                    type="button"
                    onClick={() => setScannerOpen(true)}
                    className="lb-btn-ghost lb-btn-sm inline-flex items-center gap-1.5"
                  >
                    <ScanLine className="h-3.5 w-3.5" />
                    SCAN QR
                  </button>
                )}
              </div>

              {enabled ? (
                <form onSubmit={onSubmit} className="flex flex-col gap-3">
                  <div className="t-field">
                    <label htmlFor="verify-cert-id-input" className="t-label">CERTIFICATE ID</label>
                    <input
                      id="verify-cert-id-input"
                      className="t-input font-mono uppercase tracking-wider"
                      value={code}
                      onChange={(e) => setCode(e.target.value)}
                      placeholder="ABCD-EFGH-IJKL"
                      autoFocus={!normalizedRouteId}
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={loading}
                    className="lb-btn-primary lb-btn-lg w-full justify-center"
                  >
                    {loading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" /> VERIFYING…
                      </>
                    ) : (
                      <>
                        VERIFY <ArrowRight className="h-4 w-4" />
                      </>
                    )}
                  </button>
                </form>
              ) : (
                <div className="flex items-start gap-3 lb-mono text-xs" style={{ color: 'var(--c-red)' }}>
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <p style={{ textTransform: 'none', letterSpacing: 0, lineHeight: 1.5 }}>
                    Certificate issuance has been disabled by an admin. Existing verification records
                    may be unavailable until it is re-enabled.
                  </p>
                </div>
              )}
            </div>
          </Brackets>

          {normalizedRouteId && loading && (
            <Brackets tag="result · verifying" accent="yellow">
              <div className="flex items-center gap-3 py-4">
                <Loader2 className="h-5 w-5 animate-spin shrink-0" style={{ color: 'var(--c-yellow)' }} />
                <div>
                  <div className="lb-mono text-xs" style={{ letterSpacing: '0.1em' }}>
                    CHECKING REGISTRY
                  </div>
                  <code className="lb-mono text-xs" style={{ color: 'var(--fg-mute)' }}>
                    {normalizedRouteId}
                  </code>
                </div>
              </div>
            </Brackets>
          )}

          {normalizedRouteId && !loading && result && result.valid && (
            <Brackets tag="result · authentic" accent="green">
              <div className="flex flex-col gap-4 py-2">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-white/10">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-5 w-5 shrink-0" style={{ color: 'var(--c-green)' }} />
                    <span className="lb-mono text-xs font-semibold" style={{ color: 'var(--c-green)', letterSpacing: '0.12em' }}>
                      VERIFIED &amp; AUTHENTIC
                    </span>
                  </div>
                  <span
                    className="lb-mono text-[10px] px-2 py-0.5"
                    style={{
                      border: '1px solid var(--c-green)',
                      color: 'var(--c-green)',
                      letterSpacing: '0.12em',
                    }}
                  >
                    {result.type}
                  </span>
                </div>

                <div className="space-y-1">
                  <div className="lb-mono text-[10px]" style={{ color: 'var(--fg-mute)', letterSpacing: '0.12em' }}>
                    AWARDED TO
                  </div>
                  <div className="font-display uppercase text-2xl leading-tight" style={{ letterSpacing: '0.03em' }}>
                    {result.recipientName}
                  </div>
                  {result.eventName && (
                    <div className="flex items-center gap-1.5 text-sm pt-1" style={{ color: 'var(--fg-dim)' }}>
                      <Award className="h-4 w-4 shrink-0" style={{ color: 'var(--c-yellow)' }} />
                      <span>{result.eventName}</span>
                    </div>
                  )}
                </div>

                {(result.position || result.domain) && (
                  <div className="flex flex-wrap gap-2">
                    {result.position && (
                      <MetaChip label="POSITION" value={result.position} accent="yellow" />
                    )}
                    {result.domain && (
                      <MetaChip label="DOMAIN" value={result.domain} accent="purple" />
                    )}
                  </div>
                )}

                {result.description && (
                  <div className="text-xs leading-relaxed rounded border border-white/10 p-3" style={{ color: 'var(--fg-dim)' }}>
                    <InlineMarkdown>{result.description}</InlineMarkdown>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1 text-xs">
                  <div>
                    <div className="lb-mono text-[10px] mb-0.5" style={{ color: 'var(--fg-mute)', letterSpacing: '0.12em' }}>
                      CERTIFICATE ID
                    </div>
                    <code className="lb-mono text-sm font-semibold" style={{ color: 'var(--c-yellow)', letterSpacing: '0.08em' }}>
                      {result.certId}
                    </code>
                  </div>
                  <div>
                    <div className="lb-mono text-[10px] mb-0.5" style={{ color: 'var(--fg-mute)', letterSpacing: '0.12em' }}>
                      ISSUED ON
                    </div>
                    <div className="flex items-center gap-1.5" style={{ color: 'var(--fg-dim)' }}>
                      <Calendar className="h-3.5 w-3.5 shrink-0" />
                      <span>{formatIssuedDate(result.issuedAt)}</span>
                    </div>
                  </div>
                  {result.signatoryName && (
                    <div>
                      <div className="lb-mono text-[10px] mb-0.5" style={{ color: 'var(--fg-mute)', letterSpacing: '0.12em' }}>
                        SIGNATORY
                      </div>
                      <div className="flex items-center gap-1.5" style={{ color: 'var(--fg-dim)' }}>
                        <UserCheck className="h-3.5 w-3.5 shrink-0" />
                        <span>
                          {result.signatoryName}
                          {result.signatoryTitle ? ` · ${result.signatoryTitle}` : ''}
                        </span>
                      </div>
                    </div>
                  )}
                  {result.facultyName && (
                    <div>
                      <div className="lb-mono text-[10px] mb-0.5" style={{ color: 'var(--fg-mute)', letterSpacing: '0.12em' }}>
                        FACULTY COORDINATOR
                      </div>
                      <div style={{ color: 'var(--fg-dim)' }}>
                        {result.facultyName}
                        {result.facultyTitle ? ` · ${result.facultyTitle}` : ''}
                      </div>
                    </div>
                  )}
                </div>

                {typeof result.viewCount === 'number' && (
                  <div className="flex items-center gap-1.5 lb-mono text-[10px]" style={{ color: 'var(--fg-mute)', letterSpacing: '0.1em' }}>
                    <Eye className="h-3 w-3" />
                    VERIFIED {result.viewCount} TIME{result.viewCount === 1 ? '' : 'S'}
                  </div>
                )}

                <div className="flex flex-wrap gap-2 pt-2 border-t border-white/10">
                  {result.downloadUrl && (
                    <a
                      href={result.downloadUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="lb-btn-primary lb-btn-sm inline-flex items-center gap-1.5"
                    >
                      <Download className="h-3.5 w-3.5" /> PDF
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => void handleCopyVerifyLink(result.certId)}
                    className="lb-btn-ghost lb-btn-sm inline-flex items-center gap-1.5"
                  >
                    <Copy className="h-3.5 w-3.5" /> COPY LINK
                  </button>
                  <button
                    type="button"
                    onClick={() => setQrDialogOpen(true)}
                    className="lb-btn-ghost lb-btn-sm inline-flex items-center gap-1.5"
                  >
                    <QrCode className="h-3.5 w-3.5" /> QR CODE
                  </button>
                  <a
                    href={buildLinkedInCertUrl(result)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="lb-btn-ghost lb-btn-sm inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="h-3.5 w-3.5" /> LINKEDIN
                  </a>
                </div>
              </div>
            </Brackets>
          )}

          {normalizedRouteId && !loading && result && !result.valid && result.reason === 'revoked' && (
            <Brackets tag="result · revoked" accent="red">
              <div className="flex flex-col gap-3 py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <XCircle className="h-5 w-5 shrink-0" style={{ color: 'var(--c-red)' }} />
                    <span className="lb-mono text-xs font-semibold" style={{ color: 'var(--c-red)', letterSpacing: '0.12em' }}>
                      CERTIFICATE REVOKED
                    </span>
                  </div>
                  {result.adminView && (
                    <MetaChip label="VIEW" value="admin" accent="purple" />
                  )}
                </div>

                <code className="lb-mono text-sm" style={{ color: 'var(--c-red)', letterSpacing: '0.1em' }}>
                  {result.certId || normalizedRouteId}
                </code>

                <p className="text-xs leading-relaxed" style={{ color: 'var(--fg-dim)' }}>
                  This certificate was revoked by Tesseract and is no longer valid.
                </p>

                {result.revokedReason && (
                  <div className="rounded border border-red-500/30 bg-red-500/10 p-3 text-xs" style={{ color: 'var(--c-red)' }}>
                    <span className="lb-mono text-[10px] block mb-1" style={{ letterSpacing: '0.1em' }}>
                      REASON
                    </span>
                    {result.revokedReason}
                  </div>
                )}

                {result.revokedAt && (
                  <div className="lb-mono text-[10px]" style={{ color: 'var(--fg-mute)', letterSpacing: '0.1em' }}>
                    REVOKED ON {formatIssuedDate(result.revokedAt).toUpperCase()}
                  </div>
                )}

                {result.adminView && (result.recipientName || result.eventName) && (
                  <div className="rounded border border-purple-500/30 bg-purple-500/10 p-3 text-xs space-y-1">
                    <div className="lb-mono text-[10px]" style={{ color: 'var(--c-purple)', letterSpacing: '0.1em' }}>
                      ADMIN-ONLY DETAILS (HIDDEN FROM PUBLIC)
                    </div>
                    {result.recipientName && (
                      <div style={{ color: 'var(--fg-dim)' }}>Recipient: <strong>{result.recipientName}</strong></div>
                    )}
                    {result.eventName && (
                      <div style={{ color: 'var(--fg-dim)' }}>Event: {result.eventName}</div>
                    )}
                    {result.type && (
                      <div style={{ color: 'var(--fg-dim)' }}>Type: {result.type}</div>
                    )}
                  </div>
                )}
              </div>
            </Brackets>
          )}

          {normalizedRouteId && !loading && result && !result.valid && result.reason === 'not_found' && (
            <Brackets tag="result · not found" accent="red">
              <div className="flex flex-col gap-2 py-2">
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-5 w-5 shrink-0" style={{ color: 'var(--c-red)' }} />
                  <span className="lb-mono text-xs font-semibold" style={{ color: 'var(--c-red)', letterSpacing: '0.12em' }}>
                    CERTIFICATE NOT FOUND
                  </span>
                </div>
                <code className="lb-mono text-sm" style={{ color: 'var(--c-yellow)', letterSpacing: '0.1em' }}>
                  {normalizedRouteId}
                </code>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--fg-dim)' }}>
                  We could not find a certificate with this ID in the Tesseract registry. Double-check
                  the code printed on the certificate — it may be mistyped or not issued by Tesseract.
                </p>
              </div>
            </Brackets>
          )}

          {normalizedRouteId && !loading && result && !result.valid && result.reason === 'invalid_id' && (
            <Brackets tag="result · invalid" accent="orange">
              <div className="flex flex-col gap-2 py-2">
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-5 w-5 shrink-0" style={{ color: 'var(--c-orange)' }} />
                  <span className="lb-mono text-xs font-semibold" style={{ color: 'var(--c-orange)', letterSpacing: '0.12em' }}>
                    INVALID CERTIFICATE ID FORMAT
                  </span>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--fg-dim)' }}>
                  Certificate IDs use letters, numbers, and hyphens (e.g. <code>ABCD-EFGH-IJKL</code>).
                </p>
              </div>
            </Brackets>
          )}

          {normalizedRouteId && !loading && result && !result.valid && (result.reason === 'rate_limited' || result.reason === 'server_error') && (
            <Brackets tag="result · error" accent="orange">
              <div className="flex flex-col gap-3 py-2">
                <div className="flex items-center gap-2">
                  <AlertCircle className="h-5 w-5 shrink-0" style={{ color: 'var(--c-orange)' }} />
                  <span className="lb-mono text-xs font-semibold" style={{ color: 'var(--c-orange)', letterSpacing: '0.12em' }}>
                    {result.reason === 'rate_limited' ? 'TOO MANY REQUESTS' : 'VERIFICATION UNAVAILABLE'}
                  </span>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--fg-dim)' }}>
                  {result.reason === 'rate_limited'
                    ? 'You have checked too many certificates in a short time. Please wait a moment and try again.'
                    : 'Could not reach the verification service right now. Please try again shortly.'}
                </p>
                <button
                  type="button"
                  onClick={() => void runVerification(normalizedRouteId)}
                  className="lb-btn-ghost lb-btn-sm self-start inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="h-3.5 w-3.5" /> RETRY
                </button>
              </div>
            </Brackets>
          )}

          <Link to="/" className="lb-mono text-xs self-start mt-2" style={{ color: 'var(--fg-mute)', letterSpacing: '0.1em' }}>
            ← back to landing
          </Link>
        </div>
      </section>

      {result && result.valid && (
        <CertificateQrDialog
          open={qrDialogOpen}
          onOpenChange={setQrDialogOpen}
          certId={result.certId}
          recipientName={result.recipientName}
          eventName={result.eventName}
        />
      )}

      <CertificateQrScannerDialog
        open={scannerOpen}
        onOpenChange={setScannerOpen}
        onDetected={handleQrDetected}
      />
    </Layout>
  );
}
