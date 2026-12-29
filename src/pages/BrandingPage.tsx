import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, Eye, Link2, RotateCcw, Save, Upload, X } from 'lucide-react';
import { useEHMP } from '../context/EHMPContext';
import { useHospitalOps } from '../context/HospitalOpsContext';
import { isValidEmail, isValidHexColor } from '../services/formatters';
import { buildHospitalPortalUrl, copyHospitalPortalUrl } from '../services/portalLink';
import { HospitalBranding } from '../types/ehmp';
import { BrandingPreview } from '../components/branding/BrandingPreview';
import { Button } from '../components/ui/Button';
import { FormField, inputClassName } from '../components/ui/FormField';
import { HospitalMark } from '../components/ui/HospitalMark';
import { PageHeader } from '../components/ui/PageHeader';

const PRESET_PALETTES = [
  { label: 'Multiv8X Obsidian', primary: '#0B0D10', secondary: '#14171D', accent: '#E52421' },
  { label: 'Deep Navy', primary: '#0B1628', secondary: '#1C3152', accent: '#1D4ED8' },
  { label: 'Clinical Teal', primary: '#0F3D3E', secondary: '#1B5E63', accent: '#0D9488' },
  { label: 'Slate Blue', primary: '#1E293B', secondary: '#334155', accent: '#0369A1' },
  { label: 'Burgundy Crest', primary: '#2D142C', secondary: '#510A32', accent: '#9F1239' },
  { label: 'Forest Civic', primary: '#142921', secondary: '#1F4536', accent: '#15803D' },
];

export function BrandingPage() {
  const {
    state,
    selectedBrandingHospitalId,
    setSelectedBrandingHospitalId,
    updateHospitalBranding,
    navigate,
    notify,
  } = useEHMP();
  const { launchHospital, previewHospitalPortal } = useHospitalOps();

  const activeHospital = useMemo(() => {
    return (
      state.hospitals.find((h) => h.id === selectedBrandingHospitalId) ??
      state.hospitals[0] ??
      null
    );
  }, [state.hospitals, selectedBrandingHospitalId]);

  const [draft, setDraft] = useState<HospitalBranding | null>(null);
  const [previewMode, setPreviewMode] = useState<'login' | 'dashboard'>('login');
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    if (activeHospital) {
      setDraft({ ...activeHospital.branding });
      setErrors({});
    }
  }, [activeHospital]);

  if (!activeHospital || !draft) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Branding"
          description="Register at least one hospital to customize white-label branding."
          actions={
            <Button variant="primary" onClick={() => navigate('hospitals')}>
              Go to Hospitals
            </Button>
          }
        />
      </div>
    );
  }

  const isDirty = JSON.stringify(draft) !== JSON.stringify(activeHospital.branding);

  const setField = <K extends keyof HospitalBranding>(key: K, value: HospitalBranding[K]) => {
    setDraft((prev) => (prev ? { ...prev, [key]: value } : prev));
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notify('error', 'Invalid file format', 'Upload a PNG, JPG, SVG, or WebP logo image.');
      return;
    }
    if (file.size > 1.5 * 1024 * 1024) {
      notify('error', 'Image exceeds 1.5 MB', 'Choose a smaller hospital logo image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setField('logoDataUrl', reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSave = () => {
    const next: Record<string, string> = {};
    if (!draft.displayName.trim()) next.displayName = 'Display name is required.';
    if (!isValidHexColor(draft.primaryColor)) next.primaryColor = 'Use 6-digit hex (e.g. #0B1628).';
    if (!isValidHexColor(draft.secondaryColor)) next.secondaryColor = 'Use 6-digit hex (e.g. #1E3A5F).';
    if (!isValidHexColor(draft.accentColor)) next.accentColor = 'Use 6-digit hex (e.g. #1D4ED8).';
    if (draft.supportEmail && !isValidEmail(draft.supportEmail)) {
      next.supportEmail = 'Enter a valid support email address.';
    }
    setErrors(next);
    if (Object.keys(next).length > 0) {
      notify('warning', 'Check brand inputs', 'Resolve the highlighted color or text errors.');
      return;
    }
    updateHospitalBranding(activeHospital.id, draft);
  };

  const handleReset = () => {
    setDraft({ ...activeHospital.branding });
    setErrors({});
  };

  return (
    <div className="space-y-6">
      <PageHeader
        meta="White-Label Customization · Persisted Independently Per Hospital"
        title="Branding Studio"
        description="Configure hospital logos, color tokens, and login screen messaging with live previews of both the tenant login screen and application dashboard."
        actions={
          <>
            <Button
              variant="secondary"
              icon={<ExternalLink className="w-3.5 h-3.5" />}
              onClick={() => launchHospital(activeHospital.id)}
            >
              Launch Hospital Workspace
            </Button>
            <Button
              variant="secondary"
              icon={<Link2 className="w-3.5 h-3.5" />}
              onClick={() => {
                void copyHospitalPortalUrl(activeHospital).then(({ ok, url }) => {
                  if (ok) {
                    notify('success', 'Portal link copied', `${activeHospital.name} self-contained portal URL copied to clipboard.`);
                  } else {
                    notify('info', 'Portal link ready', url);
                  }
                });
              }}
            >
              Copy Portal Link
            </Button>
            <Button
              variant="secondary"
              icon={<Eye className="w-3.5 h-3.5" />}
              onClick={() => previewHospitalPortal(activeHospital.id)}
            >
              Preview Hospital Portal
            </Button>
            <a
              href={buildHospitalPortalUrl(activeHospital)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 px-3.5 py-2 text-sm font-medium rounded-md border border-slate-300 bg-white text-[#0F172A] hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
              <span>Open Live Hospital Link</span>
            </a>
            <Button
              variant="secondary"
              icon={<RotateCcw className="w-3.5 h-3.5" />}
              disabled={!isDirty}
              onClick={handleReset}
            >
              Revert
            </Button>
            <Button
              variant="primary"
              icon={<Save className="w-3.5 h-3.5" />}
              disabled={!isDirty}
              onClick={handleSave}
            >
              Save Branding
            </Button>
          </>
        }
      />

      {/* Hospital Selector Bar */}
      <div className="bg-white border border-slate-200 rounded-lg px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          <HospitalMark
            name={draft.displayName || activeHospital.name}
            logoDataUrl={draft.logoDataUrl}
            primaryColor={draft.primaryColor}
            size="md"
          />
          <div className="min-w-0">
            <label htmlFor="branding-hospital-select" className="block text-[11px] font-medium text-slate-500">
              Active tenant configuration
            </label>
            <select
              id="branding-hospital-select"
              value={activeHospital.id}
              onChange={(e) => setSelectedBrandingHospitalId(e.target.value)}
              className="text-sm font-semibold text-[#0F172A] bg-transparent pr-6 focus:outline-none cursor-pointer"
            >
              {state.hospitals.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.name} ({h.tenantCode})
                </option>
              ))}
            </select>
          </div>
        </div>
          <div className="flex items-center gap-2 text-xs text-slate-500">
          {isDirty ? (
            <span className="font-medium text-amber-700">Unsaved changes</span>
          ) : (
            <span>Synced to hospital profile</span>
          )}
        </div>
      </div>

      {/* Main Split: Controls + Live Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Controls Column */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-6">
          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-[#0F172A] font-display pb-2 border-b border-slate-200">
              Identity &amp; Logo
            </h2>
            <FormField label="Hospital display name" htmlFor="brand-display-name" required error={errors.displayName}>
              <input
                id="brand-display-name"
                type="text"
                value={draft.displayName}
                onChange={(e) => setField('displayName', e.target.value)}
                className={inputClassName}
              />
            </FormField>

            <FormField label="Institutional tagline" htmlFor="brand-tagline">
              <input
                id="brand-tagline"
                type="text"
                value={draft.tagline}
                onChange={(e) => setField('tagline', e.target.value)}
                placeholder="Acute & Specialist Care Network"
                className={inputClassName}
              />
            </FormField>

            <FormField label="Hospital logo" htmlFor="brand-logo-upload" hint="Applied immediately to this hospital's login screen and workspace shell.">
              <div className="flex items-center gap-3">
                <HospitalMark
                  name={draft.displayName || activeHospital.name}
                  logoDataUrl={draft.logoDataUrl}
                  primaryColor={draft.primaryColor}
                  size="lg"
                />
                <div className="flex items-center gap-2 flex-wrap">
                  <label
                    htmlFor="brand-logo-upload"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    Upload Logo
                  </label>
                  <input
                    id="brand-logo-upload"
                    type="file"
                    accept="image/*"
                    onChange={handleLogoUpload}
                    className="sr-only"
                  />
                  {draft.logoDataUrl ? (
                    <button
                      type="button"
                      onClick={() => setField('logoDataUrl', null)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs text-slate-600 hover:text-red-700"
                    >
                      <X className="w-3.5 h-3.5" />
                      Clear
                    </button>
                  ) : null}
                </div>
              </div>
            </FormField>
          </div>

          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-[#0F172A] font-display pb-2 border-b border-slate-200">
              Color Palette
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {[
                { key: 'primaryColor' as const, label: 'Primary' },
                { key: 'secondaryColor' as const, label: 'Secondary' },
                { key: 'accentColor' as const, label: 'Accent' },
              ].map(({ key, label }) => (
                <FormField key={key} label={label} htmlFor={`color-${key}`} error={errors[key]}>
                  <div className="flex items-center gap-2 border border-slate-300 rounded-md px-2 py-1.5 bg-white">
                    <input
                      type="color"
                      aria-label={`${label} color picker`}
                      value={isValidHexColor(draft[key]) ? draft[key] : '#0B1628'}
                      onChange={(e) => setField(key, e.target.value.toUpperCase())}
                      className="w-6 h-6 rounded border-0 bg-transparent cursor-pointer shrink-0 p-0"
                    />
                    <input
                      id={`color-${key}`}
                      type="text"
                      value={draft[key]}
                      onChange={(e) => setField(key, e.target.value.toUpperCase())}
                      className="w-full text-xs font-mono text-[#0F172A] focus:outline-none uppercase"
                    />
                  </div>
                </FormField>
              ))}
            </div>

            <div>
              <p className="text-xs text-slate-500 mb-2">Quick institutional presets</p>
              <div className="flex flex-wrap gap-2">
                {PRESET_PALETTES.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      setDraft((prev) =>
                        prev
                          ? {
                              ...prev,
                              primaryColor: preset.primary,
                              secondaryColor: preset.secondary,
                              accentColor: preset.accent,
                            }
                          : prev
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs border border-slate-200 rounded-md bg-white hover:bg-slate-50 text-slate-700"
                  >
                    <span className="flex items-center -space-x-1">
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-white"
                        style={{ backgroundColor: preset.primary }}
                      />
                      <span
                        className="w-2.5 h-2.5 rounded-full border border-white"
                        style={{ backgroundColor: preset.accent }}
                      />
                    </span>
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <h2 className="text-sm font-semibold text-[#0F172A] font-display pb-2 border-b border-slate-200">
              Portal Sign-In Copy
            </h2>
            <FormField label="Login headline" htmlFor="brand-headline">
              <input
                id="brand-headline"
                type="text"
                value={draft.loginHeadline}
                onChange={(e) => setField('loginHeadline', e.target.value)}
                className={inputClassName}
              />
            </FormField>
            <FormField label="Login subtext" htmlFor="brand-subtext">
              <textarea
                id="brand-subtext"
                rows={2}
                value={draft.loginSubtext}
                onChange={(e) => setField('loginSubtext', e.target.value)}
                className={inputClassName}
              />
            </FormField>
            <FormField label="IT support email" htmlFor="brand-support-email" error={errors.supportEmail}>
              <input
                id="brand-support-email"
                type="email"
                value={draft.supportEmail}
                onChange={(e) => setField('supportEmail', e.target.value)}
                className={inputClassName}
              />
            </FormField>
          </div>
        </section>

        {/* Live Preview Column */}
        <section className="xl:col-span-7 space-y-4">
          <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A] font-display">
                Live Identity Preview
              </h2>
              <p className="text-xs text-slate-500">
                Updates immediately as you modify logo, colors, or copy.
              </p>
            </div>
            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md self-start sm:self-auto">
              <button
                type="button"
                onClick={() => setPreviewMode('login')}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  previewMode === 'login'
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                Hospital Login Screen
              </button>
              <button
                type="button"
                onClick={() => setPreviewMode('dashboard')}
                className={`px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                  previewMode === 'dashboard'
                    ? 'bg-white text-[#0F172A] shadow-sm'
                    : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                Hospital Dashboard
              </button>
            </div>
          </div>

          <BrandingPreview
            hospitalName={activeHospital.name}
            branding={draft}
            mode={previewMode}
          />
        </section>
      </div>
    </div>
  );
}
