// src/pages/qr/useQrImage.ts — renders QR text to an SVG data URL (CSP allows data: images).
import { useEffect, useState } from 'react';

export function useQrImage(text: string | null): string | null {
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    if (!text) { setSrc(null); return; }
    // Loaded lazily so the QR generator only ships to reps who open this page.
    void import('qrcode').then(async ({ default: QRCode }) => {
      const svg = await QRCode.toString(text, {
        type: 'svg', margin: 1, errorCorrectionLevel: 'M',
        color: { dark: '#000000', light: '#ffffff' },
      });
      if (!cancelled) setSrc(`data:image/svg+xml;utf8,${encodeURIComponent(svg)}`);
    }).catch(() => { if (!cancelled) setSrc(null); });
    return () => { cancelled = true; };
  }, [text]);

  return src;
}
