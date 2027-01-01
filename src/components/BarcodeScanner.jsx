import React, { useEffect, useRef, useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { Camera, X, Keyboard } from 'lucide-react';
import { LOCAL_BARCODE_CATALOG } from '../services/utils.js';

export default function BarcodeScanner({ onDetected, onClose }) {
  const [manualCode, setManualCode] = useState('');
  const [cameraError, setCameraError] = useState('');
  const scannerRef = useRef(null);
  const containerId = 'ssc-qr-reader';

  useEffect(() => {
    let active = true;
    const html5QrCode = new Html5Qrcode(containerId);
    scannerRef.current = html5QrCode;

    html5QrCode
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 140 } },
        (decodedText) => {
          if (active && decodedText) {
            onDetected(decodedText);
          }
        },
        () => {}
      )
      .catch(() => {
        if (active) {
          setCameraError(
            'Camera unavailable or permission denied. Use manual barcode entry or pick a sample SKU below.'
          );
        }
      });

    return () => {
      active = false;
      if (scannerRef.current && scannerRef.current.isScanning) {
        scannerRef.current.stop().catch(() => {});
      }
    };
  }, [onDetected]);

  const handleManualSubmit = (e) => {
    e.preventDefault();
    if (!manualCode.trim()) return;
    onDetected(manualCode.trim());
  };

  return (
    <div className="modal-backdrop">
      <div className="modal">
        <div className="modal-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
            <Camera size={18} color="var(--primary)" /> Scan Product Barcode
          </div>
          <button className="btn btn-ghost btn-icon" onClick={onClose}>
            <X size={18} />
          </button>
        </div>

        <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div
            id={containerId}
            style={{
              width: '100%',
              minHeight: 180,
              borderRadius: 10,
              overflow: 'hidden',
              background: '#0f172a'
            }}
          />

          {cameraError && <div className="alert alert-warning">{cameraError}</div>}

          <form onSubmit={handleManualSubmit} style={{ display: 'flex', gap: 8 }}>
            <input
              className="input"
              placeholder="Enter barcode manually (e.g. 8901262150118)"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
            />
            <button type="submit" className="btn btn-primary">
              <Keyboard size={15} /> Lookup
            </button>
          </form>

          <div>
            <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-muted)', marginBottom: 6 }}>
              Quick sample barcodes:
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {Object.entries(LOCAL_BARCODE_CATALOG).slice(0, 4).map(([code, item]) => (
                <button
                  key={code}
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => onDetected(code)}
                >
                  {item.name.split(' ')[0]} · {code.slice(-4)}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
