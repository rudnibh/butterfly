'use client';
import { useEffect, useState } from 'react';
import { Nav } from '@/components/brand';
import {
  loadLightingMood,
  loadQualityPreset,
  saveLightingMood,
  saveQualityPreset,
  type LightingMood,
  type QualityPreset,
} from '@/components/city/quality';
import { guestId } from '@/lib/api';

export default function SettingsPage() {
  const [quality, setQuality] = useState<QualityPreset>('balanced');
  const [mood, setMood] = useState<LightingMood>('night');
  const [guest, setGuest] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setQuality(loadQualityPreset());
    setMood(loadLightingMood());
    setGuest(guestId());
  }, []);

  function updateQuality(next: QualityPreset) {
    setQuality(next);
    saveQualityPreset(next);
  }

  function updateMood(next: LightingMood) {
    setMood(next);
    saveLightingMood(next);
  }

  async function copyKey() {
    if (!guest) return;
    await navigator.clipboard.writeText(guest).catch(() => {});
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  }

  return (
    <>
      <Nav active="settings" />
      <main className="page-content">
        <p className="eyebrow">APPLICATION PREFERENCES</p>
        <h1>
          Workspace <em>settings.</em>
        </h1>
        <p className="page-intro">
          Preferences are saved locally in this browser. Graphics quality adjusts pixel ratio,
          shadow resolution, and representative agent counts in the 3D scene.
        </p>

        <section className="method-section">
          <span className="tag">GRAPHICS</span>
          <h2>Rendering quality</h2>
          <p>Choose Lower quality on integrated GPUs or battery-powered laptops.</p>
          <div className="settings-options" role="radiogroup" aria-label="Rendering quality">
            {(['high', 'balanced', 'low'] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                role="radio"
                aria-checked={quality === opt}
                className={quality === opt ? 'button primary' : 'button subtle'}
                onClick={() => updateQuality(opt)}
              >
                {opt.charAt(0).toUpperCase() + opt.slice(1)}
              </button>
            ))}
          </div>
        </section>

        <section className="method-section">
          <span className="tag">ATMOSPHERE</span>
          <h2>Default city lighting</h2>
          <p>Set the default environmental light cycle inside the simulation workspace.</p>
          <div className="settings-options" role="radiogroup" aria-label="Default lighting mood">
            {(['night', 'dusk', 'day'] as const).map((opt) => (
              <button
                key={opt}
                type="button"
                role="radio"
                aria-checked={mood === opt}
                className={mood === opt ? 'button primary' : 'button subtle'}
                onClick={() => updateMood(opt)}
              >
                {opt.charAt(0).toUpperCase() + opt.slice(1)}
              </button>
            ))}
          </div>
        </section>

        <section className="method-section">
          <span className="tag">LOCAL GUEST IDENTITY</span>
          <h2>Experiment ownership key</h2>
          <p>
            This opaque UUID links your browser to saved experiments on the local API server. It is
            capability-based access for local development, not user authentication.
          </p>
          <div className="guest-key-row">
            <code>{guest || 'Loading…'}</code>
            <button type="button" className="button subtle" onClick={copyKey}>
              {copied ? 'Copied' : 'Copy key'}
            </button>
          </div>
        </section>
      </main>
    </>
  );
}
