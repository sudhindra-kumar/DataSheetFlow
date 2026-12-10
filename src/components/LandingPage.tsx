import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, MotionConfig, motion, useScroll, useTransform } from 'motion/react';
import {
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  Check,
  Copy,
  FileText,
  Gauge,
  Menu,
  Moon,
  ShieldCheck,
  Sun,
  X,
} from 'lucide-react';
import { useAppState } from '../hooks/useAppState';
import { useTheme } from '../hooks/useTheme';
import {
  AnimatedCounter,
  HairlineDivider,
  MACHINED_EASE,
  MagneticAction,
  MaskedReveal,
  SectionHeader,
  SpecRow,
  StaggerGrid,
  StaggerItem,
  TechBadge,
  TechEyebrow,
} from './industrial/IndustrialPrimitives';
import {
  INDUSTRY_APPLICATIONS,
  MATERIAL_MATRIX,
  METALLURGY_SUBSYSTEMS,
  PUMP_DUTY_CATEGORIES,
  PUMP_SERIES_CATALOG,
  type PumpDutyCategory,
} from './industrial/PumpCatalogData';
import { HeroPumpSchematicSvg, MetallurgyCutawaySvg } from './industrial/PumpSchematicSvg';
import { PumpSlideshow } from './industrial/PumpSlideshow';
import type { NavPage } from '../types/datasheet';

interface LandingPageProps {
  onEnter: () => void;
}

const CONTAINER = 'mx-auto w-full max-w-[1360px] px-4 sm:px-6 lg:px-8';

const NAV_SECTIONS = [
  { id: 'slideshow', code: '01', label: 'Hardware' },
  { id: 'series', code: '02', label: 'Pump Series' },
  { id: 'metallurgy', code: '03', label: 'Metallurgy' },
  { id: 'applications', code: '04', label: 'Applications' },
  { id: 'compliance', code: '05', label: 'Compliance' },
  { id: 'rfq', code: '06', label: 'RFQ Sizing' },
] as const;

type LegalDocId = 'terms' | 'privacy' | 'standards';

const LEGAL_DOCS: Record<LegalDocId, { title: string; code: string; body: string[] }> = {
  terms: {
    code: 'DOC-LEGAL-01',
    title: 'Terms of Engineering Use',
    body: [
      'DataSheetFlow provides deterministic unit normalization, hydraulic screening equations, and vendor bid comparison workflows to assist qualified rotating-equipment engineers.',
      'All automated calculations (hydraulic power, shaft power, 10-year TCO, and materials equivalency seed checks) require review and named sign-off by a responsible process or mechanical engineer prior to purchase order release.',
      'Materials equivalency references included in the demo seed list are screening aids only and do not supersede project-specific piping classes, NACE MR0175 / ISO 15156 sour-service limits, or client engineering specifications.',
    ],
  },
  privacy: {
    code: 'DOC-DATA-02',
    title: 'Data Provenance & Local Storage',
    body: [
      'Uploaded Process Data Sheets (PDF, CSV, XLSX), vendor offers, audit trail events, and decision memory records are persisted locally in SQLite inside the project workspace.',
      'Theme preference (light or dark) is stored strictly in browser localStorage under datasheetflow_theme. No third-party tracking cookies or advertising telemetry scripts are loaded.',
      'Optional AI phrasing assistance is disabled by default unless a GEMINI_API_KEY is explicitly configured by the host operator.',
    ],
  },
  standards: {
    code: 'DOC-STD-03',
    title: 'API 610 / ISO 5199 Compliance Notice',
    body: [
      'Standard tags referenced in DataSheetFlow (API 610 12th Ed., ISO 5199, API 682 4th Ed., HI 12.1, ASTM A351 / A890) denote engineering evaluation criteria and datasheet field mappings.',
      'Final Mechanical Data Sheet (MDS) approval is strictly gated until all missing fields, cross-document conflicts, abstained readings, and stale post-revision claims are resolved by the assigned engineer.',
    ],
  },
};

export function LandingPage({ onEnter }: LandingPageProps) {
  const { setActivePage } = useAppState();
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === 'dark';

  const heroRef = useRef<HTMLElement | null>(null);
  const { scrollYProgress } = useScroll();
  const { scrollYProgress: heroScrollProgress } = useScroll({
    target: heroRef,
    offset: ['start start', 'end start'],
  });
  const schematicY = useTransform(heroScrollProgress, [0, 1], [0, 30]);
  const heroBgScale = useTransform(heroScrollProgress, [0, 1], [1.02, 1.09]);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<string>('slideshow');
  const [showBackToTop, setShowBackToTop] = useState(false);
  const [legalModal, setLegalModal] = useState<LegalDocId | null>(null);

  const [heroPanelMode, setHeroPanelMode] = useState<'blueprint' | 'facility'>('blueprint');
  const [selectedCategory, setSelectedCategory] = useState<PumpDutyCategory>('All');
  const [activeSubsystemId, setActiveSubsystemId] = useState<'impeller' | 'sealing' | 'hydraulics'>(
    'impeller'
  );

  // Precision RFQ / Hydraulic Duty Sizing State
  const [rfqTag, setRfqTag] = useState('P-101A');
  const [rfqFlow, setRfqFlow] = useState('113.6');
  const [rfqHead, setRfqHead] = useState('42');
  const [rfqSg, setRfqSg] = useState('1.05');
  const [rfqStandard, setRfqStandard] = useState('API 610 (OH2)');
  const [rfqSubmitted, setRfqSubmitted] = useState(false);
  const [rfqCopied, setRfqCopied] = useState(false);

  const enterWorkspaceAt = (page: NavPage) => {
    setMobileMenuOpen(false);
    setActivePage(page);
    onEnter();
  };

  // Scroll-spy & Back-to-top visibility
  useEffect(() => {
    const onScroll = () => {
      setShowBackToTop(window.scrollY > 480);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const elements = NAV_SECTIONS.map((s) => document.getElementById(s.id)).filter(
      (el): el is HTMLElement => Boolean(el)
    );
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]?.target?.id) {
          setActiveSection(visible[0].target.id);
        }
      },
      { rootMargin: '-25% 0px -55% 0px', threshold: [0.1, 0.35] }
    );

    elements.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  // Lock body scroll & close mobile drawer / modal on Escape
  useEffect(() => {
    if (mobileMenuOpen || legalModal) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
        setLegalModal(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = '';
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [mobileMenuOpen, legalModal]);

  const filteredSeries = useMemo(() => {
    if (selectedCategory === 'All') return PUMP_SERIES_CATALOG;
    return PUMP_SERIES_CATALOG.filter((item) => item.category === selectedCategory);
  }, [selectedCategory]);

  const activeSubsystem = useMemo(
    () =>
      METALLURGY_SUBSYSTEMS.find((s) => s.id === activeSubsystemId) ??
      METALLURGY_SUBSYSTEMS[0],
    [activeSubsystemId]
  );

  const hydraulicEstimate = useMemo(() => {
    const q = Math.max(0, Number(rfqFlow) || 0);
    const h = Math.max(0, Number(rfqHead) || 0);
    const sg = Math.max(0.5, Number(rfqSg) || 1);
    const pHyd = (q * h * sg * 9.81) / 3600;
    const pShaft = pHyd / 0.78;
    const motorMargin = pShaft * 1.15;
    return {
      pHyd: pHyd.toFixed(2),
      pShaft: pShaft.toFixed(2),
      motorMargin: motorMargin.toFixed(2),
    };
  }, [rfqFlow, rfqHead, rfqSg]);

  const handleRfqSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setRfqSubmitted(true);
    setRfqCopied(false);
  };

  const handleCopyRfq = async () => {
    const summary = [
      `DataSheetFlow Technical RFQ Spec`,
      `Tag: ${rfqTag || 'P-101A'}`,
      `Standard: ${rfqStandard}`,
      `Normal Flow: ${rfqFlow} m3/h`,
      `Total Dynamic Head: ${rfqHead} m`,
      `Specific Gravity: ${rfqSg}`,
      `Hydraulic Power: ${hydraulicEstimate.pHyd} kW`,
      `Est. Shaft Power (78% BEP): ${hydraulicEstimate.pShaft} kW`,
      `API 610 Min Motor Rating: ${hydraulicEstimate.motorMargin} kW`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(summary);
      setRfqCopied(true);
      window.setTimeout(() => setRfqCopied(false), 2500);
    } catch {
      setRfqCopied(false);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div
        id="top"
        className="min-h-screen bg-[var(--bg)] text-[var(--text)] transition-colors duration-300 selection:bg-[#E85D04]/25"
      >
        {/* Accessibility Skip Link */}
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-[2px] focus:bg-[#E85D04] focus:px-4 focus:py-2 focus:font-mono focus:text-xs focus:font-semibold focus:text-white"
        >
          Skip to main content
        </a>

        {/* ================================================================
            PROFESSIONAL HEADER (THEME-AWARE FROSTED GLASS + HAMBURGER)
           ================================================================ */}
        <header
          className={`sticky top-0 z-40 border-b transition-colors duration-300 backdrop-blur-xl ${
            isDark
              ? 'border-white/15 bg-[#0E1114]/84 text-[#F3F5F7]'
              : 'border-[#D6DBE0] bg-[#FFFFFF]/86 text-[#0F1419]'
          }`}
        >
          {/* Top Engineering Utility Bar */}
          <div
            className={`hidden border-b sm:block ${
              isDark
                ? 'border-white/10 bg-[#0E1114]/90 text-[#9AA4B0]'
                : 'border-[#D6DBE0] bg-[#EAECEF]/90 text-[#4A5562]'
            }`}
          >
            <div
              className={`${CONTAINER} flex h-8 items-center justify-between font-mono text-[10px] uppercase tracking-[0.14em]`}
            >
              <div className="flex items-center gap-4">
                <span>ISO 9001:2015 // API 610 12TH ED</span>
                <span className="opacity-30">|</span>
                <span>SI NORMALIZED TELEMETRY</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 bg-[#E85D04]" aria-hidden="true" />
                <span>ENGINEER WORKBENCH · OPERATIONAL</span>
              </div>
            </div>
          </div>

          <div className={`${CONTAINER} flex h-[64px] items-center justify-between gap-4`}>
            <button
              type="button"
              onClick={() => enterWorkspaceAt('dashboard')}
              className="group flex shrink-0 cursor-pointer items-center gap-3 text-left"
              aria-label="Open DataSheetFlow Engineering Workbench"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[2px] border border-[#E85D04] bg-[#E85D04] font-mono text-xs font-bold tracking-tight text-white transition-transform duration-200 group-hover:scale-105">
                DSF
              </span>
              <span className="whitespace-nowrap">
                <span className="block font-display text-lg font-bold uppercase leading-none tracking-[0.04em]">
                  DataSheetFlow
                </span>
                <span className="mt-1 block font-mono text-[10px] uppercase leading-none tracking-[0.12em] text-[var(--text-muted)]">
                  ISO 5199 · API 610
                </span>
              </span>
            </button>

            <nav
              aria-label="Primary landing sections"
              className="hidden items-center gap-4 font-mono text-[11px] uppercase tracking-[0.1em] xl:gap-6 lg:flex"
            >
              {NAV_SECTIONS.map(({ id, label }) => {
                const isActive = activeSection === id;
                return (
                  <a
                    key={id}
                    href={`#${id}`}
                    aria-current={isActive ? 'location' : undefined}
                    className={`group relative whitespace-nowrap py-2 transition-colors ${
                      isActive
                        ? 'font-semibold text-[var(--text)]'
                        : 'text-[var(--text-muted)] hover:text-[var(--text)]'
                    }`}
                  >
                    <span>{label}</span>
                    <span
                      aria-hidden="true"
                      className={`absolute inset-x-0 -bottom-0.5 h-[2px] origin-left bg-[#E85D04] transition-transform duration-200 ${
                        isActive ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-100'
                      }`}
                    />
                  </a>
                );
              })}
            </nav>

            <div className="flex shrink-0 items-center gap-2">
              {/* Light / Dark Mode Toggle */}
              <button
                type="button"
                onClick={toggleTheme}
                aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
                title={isDark ? 'Switch to light drafting mode' : 'Switch to dark machinery mode'}
                className="dsf-glass-adaptive flex h-10 w-10 cursor-pointer items-center justify-center rounded-[2px] text-[var(--text)] transition-colors hover:border-[#E85D04] hover:text-[#E85D04]"
              >
                {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
              </button>

              <div className="hidden items-center gap-2 md:flex">
                <button
                  type="button"
                  onClick={() => enterWorkspaceAt('dashboard')}
                  className="dsf-glass-adaptive dsf-glass-sheen inline-flex h-10 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[2px] px-3.5 font-mono text-[11px] font-medium uppercase tracking-[0.06em] text-[var(--text)] transition-colors hover:border-[#E85D04]"
                >
                  <span>Workbench</span>
                  <ArrowUpRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                </button>
                <MagneticAction strength={5}>
                  <a
                    href="#rfq"
                    className="group inline-flex h-10 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[2px] border border-[#E85D04] bg-[#E85D04] px-4 font-mono text-[11px] font-semibold uppercase tracking-[0.06em] text-white transition-colors hover:bg-[#CC5002]"
                  >
                    <span>Request Quote</span>
                    <ArrowRight
                      className="h-3.5 w-3.5 shrink-0 transition-transform duration-200 group-hover:translate-x-1"
                      aria-hidden="true"
                    />
                  </a>
                </MagneticAction>
              </div>

              {/* Animated Hamburger Button (Mobile & Tablet < lg) */}
              <button
                type="button"
                onClick={() => setMobileMenuOpen((v) => !v)}
                aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
                aria-expanded={mobileMenuOpen}
                aria-controls="mobile-navigation-drawer"
                className="dsf-glass-adaptive flex h-11 w-11 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[2px] text-[var(--text)] transition-colors hover:border-[#E85D04] lg:hidden"
              >
                <span
                  className={`block h-[1.5px] w-5 bg-current transition-transform duration-200 ${
                    mobileMenuOpen ? 'translate-y-[4.5px] rotate-45' : ''
                  }`}
                />
                <span
                  className={`block h-[1.5px] w-5 bg-current transition-opacity duration-200 ${
                    mobileMenuOpen ? 'opacity-0' : 'opacity-100'
                  }`}
                />
                <span
                  className={`block h-[1.5px] w-5 bg-current transition-transform duration-200 ${
                    mobileMenuOpen ? '-translate-y-[4.5px] -rotate-45' : ''
                  }`}
                />
              </button>
            </div>
          </div>

          {/* Scroll Progress Hairline */}
          <motion.div
            aria-hidden="true"
            style={{ scaleX: scrollYProgress, transformOrigin: 'left center' }}
            className="h-[2px] w-full bg-[#E85D04]"
          />
        </header>

        {/* Animated Slide-Out Hamburger Drawer */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs lg:hidden"
            >
              <motion.aside
                id="mobile-navigation-drawer"
                role="dialog"
                aria-modal="true"
                aria-label="Mobile navigation menu"
                initial={{ x: '100%' }}
                animate={{ x: 0 }}
                exit={{ x: '100%' }}
                transition={{ duration: 0.22, ease: MACHINED_EASE }}
                onClick={(e) => e.stopPropagation()}
                className="ml-auto flex h-full w-full max-w-[340px] flex-col justify-between border-l border-[var(--border-strong)] bg-[var(--surface)] p-6 text-[var(--text)]"
              >
                <div>
                  <div className="flex items-center justify-between border-b border-[var(--border)] pb-4">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-8 w-8 items-center justify-center rounded-[2px] bg-[#E85D04] font-mono text-xs font-bold text-white">
                        DSF
                      </span>
                      <span className="font-display text-lg font-bold uppercase">Navigation</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setMobileMenuOpen(false)}
                      aria-label="Close navigation menu"
                      className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-[2px] border border-[var(--border)] text-[var(--text)]"
                    >
                      <X className="h-5 w-5" />
                    </button>
                  </div>

                  <nav className="mt-6 flex flex-col divide-y divide-[var(--border)] font-mono text-xs uppercase tracking-[0.12em]">
                    {NAV_SECTIONS.map((sec) => {
                      const active = activeSection === sec.id;
                      return (
                        <a
                          key={sec.id}
                          href={`#${sec.id}`}
                          onClick={() => setMobileMenuOpen(false)}
                          className={`flex min-h-[46px] items-center justify-between py-3 transition-colors ${
                            active ? 'font-semibold text-[#E85D04]' : 'text-[var(--text)]'
                          }`}
                        >
                          <span>
                            <span className="mr-3 text-[#E85D04]">{sec.code}</span>
                            {sec.label}
                          </span>
                          <ArrowRight className="h-3.5 w-3.5 opacity-60" aria-hidden="true" />
                        </a>
                      );
                    })}
                  </nav>
                </div>

                <div className="space-y-3 border-t border-[var(--border)] pt-5">
                  <button
                    type="button"
                    onClick={toggleTheme}
                    className="flex min-h-[44px] w-full cursor-pointer items-center justify-between rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-4 py-2.5 font-mono text-xs uppercase tracking-[0.08em]"
                  >
                    <span>Theme: {isDark ? 'Dark Machinery' : 'Light Drafting'}</span>
                    {isDark ? <Sun className="h-4 w-4 text-[#E85D04]" /> : <Moon className="h-4 w-4 text-[#E85D04]" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => enterWorkspaceAt('dashboard')}
                    className="min-h-[44px] w-full cursor-pointer rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface)] px-4 py-3 font-mono text-xs font-medium uppercase tracking-[0.08em]"
                  >
                    Open Engineering Workbench
                  </button>
                  <a
                    href="#rfq"
                    onClick={() => setMobileMenuOpen(false)}
                    className="block min-h-[44px] w-full rounded-[2px] bg-[#E85D04] px-4 py-3 text-center font-mono text-xs font-semibold uppercase tracking-[0.08em] text-white"
                  >
                    Request Technical Quote
                  </a>
                </div>
              </motion.aside>
            </motion.div>
          )}
        </AnimatePresence>

        <main id="main-content">
          {/* ================================================================
              BAND 00: CINEMATIC HERO (ADAPTS TO LIGHT & DARK MODE)
             ================================================================ */}
          <section
            ref={heroRef}
            className="relative overflow-hidden border-b border-[var(--border)] bg-[var(--bg)] py-10 md:py-14 lg:py-16"
          >
            {/* Full-bleed Industrial Pump Test Bay Background with Theme Scrim */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
              <motion.img
                src="/src/assets/images/hero-pump-bay.jpg"
                alt=""
                style={{ scale: heroBgScale }}
                className={`h-full w-full object-cover ${isDark ? 'opacity-35' : 'opacity-15'}`}
              />
              <div
                className={`absolute inset-0 ${
                  isDark
                    ? 'bg-gradient-to-r from-[#0E1114] via-[#0E1114]/88 to-[#0E1114]/65'
                    : 'bg-gradient-to-r from-[#F4F5F6] via-[#F4F5F6]/90 to-[#F4F5F6]/70'
                }`}
              />
              <div
                className={`absolute inset-0 ${
                  isDark
                    ? 'bg-gradient-to-t from-[#0E1114] via-transparent to-[#0E1114]/70'
                    : 'bg-gradient-to-t from-[#F4F5F6] via-transparent to-[#F4F5F6]/65'
                }`}
              />

              {/* Animated Depth Motion Layers Behind Glass */}
              <div
                className="dsf-motion-plane-a absolute -left-32 -top-24 h-[520px] w-[520px] rounded-full blur-3xl opacity-40"
                style={{
                  background:
                    'radial-gradient(circle, rgba(232, 93, 4, 0.24) 0%, rgba(232, 93, 4, 0.04) 55%, transparent 75%)',
                }}
              />
              <div
                className="dsf-motion-plane-b absolute -bottom-32 right-0 h-[580px] w-[580px] rounded-full blur-3xl opacity-35"
                style={{
                  background:
                    'radial-gradient(circle, rgba(154, 164, 176, 0.22) 0%, rgba(74, 85, 98, 0.05) 60%, transparent 78%)',
                }}
              />
              <div
                className={`absolute inset-0 ${
                  isDark ? 'dsf-drafting-grid-dark opacity-65' : 'dsf-drafting-grid opacity-50'
                }`}
              />
              <div
                className="dsf-motion-scanline absolute inset-x-0 top-0 h-px"
                style={{
                  background:
                    'linear-gradient(90deg, transparent 0%, rgba(232, 93, 4, 0.45) 50%, transparent 100%)',
                }}
              />
            </div>

            <div className={`${CONTAINER} relative z-10`}>
              <div className="grid items-center gap-8 lg:grid-cols-12 lg:gap-10">
                {/* Left 6/12 (~55%) Authority Copy */}
                <div className="lg:col-span-6">
                  <MaskedReveal immediate delay={0}>
                    <TechEyebrow
                      index="00"
                      label="API 610 / ISO 5199 · ROTATING EQUIPMENT"
                      tone={isDark ? 'dark' : 'light'}
                    />
                  </MaskedReveal>

                  <MaskedReveal immediate delay={0.07}>
                    <h1 className="mt-4 font-display text-4xl font-bold uppercase leading-[1.02] tracking-[-0.025em] text-[var(--text)] sm:text-5xl xl:text-[3.85rem]">
                      Precision Pump Engineering.{' '}
                      <span className="text-[#E85D04]">Verified Every Value.</span>
                    </h1>
                  </MaskedReveal>

                  <MaskedReveal immediate delay={0.14}>
                    <p className="mt-4 max-w-[58ch] text-base leading-[1.55] text-[var(--text-muted)]">
                      Traceable centrifugal, multistage, and slurry pump datasheets engineered for
                      plant operators and EPC contractors. Normalize units, audit impeller
                      metallurgy, verify NPSH margins, and score vendor bids with zero silent
                      assumptions.
                    </p>
                  </MaskedReveal>

                  <MaskedReveal immediate delay={0.21}>
                    <div className="mt-6 flex flex-wrap items-center gap-3">
                      <MagneticAction strength={6}>
                        <button
                          type="button"
                          onClick={() => enterWorkspaceAt('dashboard')}
                          className="group inline-flex min-h-[44px] cursor-pointer items-center gap-2.5 whitespace-nowrap rounded-[2px] border border-[#E85D04] bg-[#E85D04] px-5 py-3 font-mono text-xs font-semibold uppercase tracking-[0.08em] text-white transition-colors duration-200 hover:bg-[#CC5002] active:scale-[0.98]"
                        >
                          <span>Enter Engineering Workbench</span>
                          <ArrowRight
                            className="h-4 w-4 shrink-0 transition-transform duration-200 group-hover:translate-x-1"
                            aria-hidden="true"
                          />
                        </button>
                      </MagneticAction>

                      <a
                        href="#slideshow"
                        className="dsf-glass-adaptive dsf-glass-sheen inline-flex min-h-[44px] cursor-pointer items-center gap-2 whitespace-nowrap rounded-[2px] px-5 py-3 font-mono text-xs font-medium uppercase tracking-[0.08em] text-[var(--text)] transition-colors duration-200 hover:border-[#E85D04]"
                      >
                        <span>Explore Pump Fleet</span>
                      </a>
                    </div>
                  </MaskedReveal>

                  {/* Precision Telemetry Strip with Animated Counters */}
                  <div className="mt-8 grid grid-cols-1 gap-4 border-t border-[var(--border)] pt-5 sm:grid-cols-3 sm:gap-0">
                    <div className="sm:pr-4">
                      <div className="font-mono text-xl font-semibold text-[var(--text)] tabular-nums sm:text-2xl">
                        <AnimatedCounter to={2400} />{' '}
                        <span className="text-xs font-normal text-[var(--text-muted)]">m³/h</span>
                      </div>
                      <div className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                        Max Flow Envelope
                      </div>
                    </div>
                    <div className="border-t border-[var(--border)] pt-4 sm:border-l sm:border-t-0 sm:px-4 sm:pt-0">
                      <div className="font-mono text-xl font-semibold text-[var(--text)] tabular-nums sm:text-2xl">
                        <AnimatedCounter to={640} />{' '}
                        <span className="text-xs font-normal text-[var(--text-muted)]">m</span>
                      </div>
                      <div className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                        Max Dynamic Head
                      </div>
                    </div>
                    <div className="border-t border-[var(--border)] pt-4 sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
                      <div className="font-mono text-xl font-semibold text-[#E85D04] tabular-nums sm:text-2xl">
                        API 610
                      </div>
                      <div className="mt-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                        ISO 5199 Compliance
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right 6/12 (~45%) Interactive CAD Viewport Panel */}
                <motion.div
                  initial={{ opacity: 0, y: 16 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.65, delay: 0.12, ease: MACHINED_EASE }}
                  style={{ y: schematicY }}
                  className="lg:col-span-6"
                >
                  <div className="dsf-glass-dark dsf-glass-sheen relative text-[#F3F5F7]">
                    {/* Blueprint Header Bar + Interactive Mode Toggle */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-5 py-3.5">
                      <div className="flex items-center gap-2.5 font-mono text-[11px] uppercase tracking-[0.1em] text-[#F3F5F7]">
                        <span className="h-2 w-2 bg-[#E85D04]" aria-hidden="true" />
                        <span>DWG NO: DSF-P101A-REV-B</span>
                      </div>
                      <div className="flex items-center gap-1 border border-white/15 bg-[#0E1114]/70 p-0.5">
                        <button
                          type="button"
                          onClick={() => setHeroPanelMode('blueprint')}
                          className={`cursor-pointer px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors ${
                            heroPanelMode === 'blueprint'
                              ? 'bg-[#E85D04] text-white'
                              : 'text-[#9AA4B0] hover:text-white'
                          }`}
                        >
                          Blueprint
                        </button>
                        <button
                          type="button"
                          onClick={() => setHeroPanelMode('facility')}
                          className={`cursor-pointer px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.08em] transition-colors ${
                            heroPanelMode === 'facility'
                              ? 'bg-[#E85D04] text-white'
                              : 'text-[#9AA4B0] hover:text-white'
                          }`}
                        >
                          Test Bay Photo
                        </button>
                      </div>
                    </div>

                    {/* Interactive SVG Sectional Blueprint / Live Facility Photo */}
                    <div className="p-4 sm:p-6">
                      <AnimatePresence mode="wait">
                        {heroPanelMode === 'blueprint' ? (
                          <motion.div
                            key="blueprint"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.25, ease: MACHINED_EASE }}
                          >
                            <HeroPumpSchematicSvg />
                          </motion.div>
                        ) : (
                          <motion.div
                            key="facility"
                            initial={{ opacity: 0, scale: 1.02 }}
                            animate={{ opacity: 1, scale: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: 0.3, ease: MACHINED_EASE }}
                            className="relative aspect-[14/9] overflow-hidden border border-white/10 bg-[#0E1114]"
                          >
                            <img
                              src="/src/assets/images/hero-pump-bay.jpg"
                              alt="High-pressure stainless steel industrial pump test bay and manifold skid"
                              className="h-full w-full object-cover"
                            />
                            <div className="dsf-glass-dark absolute bottom-3 left-3 px-3 py-1.5 font-mono text-[10px] uppercase tracking-[0.1em] text-[#F3F5F7]">
                              HYDROSTATIC & NPSH TEST SKID // 1.5× MAWP
                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>

                    {/* Bottom Telemetry Matrix */}
                    <div className="grid grid-cols-2 border-t border-white/10 bg-[#0E1114]/65 sm:grid-cols-4">
                      {[
                        ['MAX HEAD', '180 m'],
                        ['RATED FLOW', '2,400 m³/h'],
                        ['NPSHr @ BEP', '3.2 m'],
                        ['CASING STD', 'ASTM CF3M'],
                      ].map(([k, v], idx) => (
                        <div
                          key={k}
                          className={`p-4 ${
                            idx % 2 === 1 ? 'border-l border-white/10' : ''
                          } ${idx >= 2 ? 'border-t border-white/10 sm:border-t-0' : ''} ${
                            idx > 0 ? 'sm:border-l sm:border-white/10' : ''
                          }`}
                        >
                          <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#9AA4B0]">
                            {k}
                          </div>
                          <div className="mt-1 font-mono text-sm font-semibold text-[#F3F5F7] tabular-nums">
                            {v}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </motion.div>
              </div>
            </div>
          </section>

          {/* ================================================================
              BAND 01: PUMP HARDWARE SLIDESHOW (RIGHT AFTER HOME / HERO)
             ================================================================ */}
          <PumpSlideshow onInspect={enterWorkspaceAt} />

          {/* ================================================================
              BAND 02: PUMP CATALOG WITH PUMP PHOTOGRAPHY (ADAPTIVE THEME)
             ================================================================ */}
          <section
            id="series"
            className="relative overflow-hidden border-b border-[var(--border)] bg-[var(--bg)] py-14 text-[var(--text)] md:py-16 lg:py-20"
          >
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
              <div
                className="dsf-motion-plane-a absolute -right-24 top-12 h-[420px] w-[420px] rounded-full blur-3xl opacity-35"
                style={{
                  background:
                    'radial-gradient(circle, rgba(232, 93, 4, 0.14) 0%, transparent 70%)',
                }}
              />
              <div
                className="dsf-motion-plane-b absolute -left-24 bottom-0 h-[460px] w-[460px] rounded-full blur-3xl opacity-35"
                style={{
                  background:
                    'radial-gradient(circle, rgba(148, 163, 184, 0.22) 0%, transparent 72%)',
                }}
              />
            </div>

            <div className={`${CONTAINER} relative z-10`}>
              <div className="flex flex-col justify-between gap-8 lg:flex-row lg:items-end">
                <SectionHeader
                  index="02 / 06"
                  eyebrow="Equipment Series & Operating Envelopes"
                  title="Engineered Pump Catalog"
                  subtitle="Filter standard industrial pump architectures by continuous duty service. Every card pairs verified hardware imagery with hydraulic boundaries and links straight into the DataSheetFlow bid workbench."
                  tone={isDark ? 'dark' : 'light'}
                />

                <button
                  type="button"
                  onClick={() => enterWorkspaceAt('evaluate')}
                  className="dsf-glass-adaptive dsf-glass-sheen inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-2 self-start rounded-[2px] px-4 py-2.5 font-mono text-xs font-semibold uppercase tracking-[0.08em] text-[var(--text)] transition-colors hover:border-[#E85D04] lg:self-end"
                >
                  <span>Open Vendor Matrix</span>
                  <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              <HairlineDivider tone={isDark ? 'dark' : 'light'} className="my-6" />

              {/* Category Filter Tabs */}
              <div
                role="tablist"
                aria-label="Filter pump series by duty type"
                className="flex flex-wrap gap-2"
              >
                {PUMP_DUTY_CATEGORIES.map((category) => {
                  const active = selectedCategory === category;
                  return (
                    <button
                      key={category}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedCategory(category)}
                      className={`relative min-h-[44px] cursor-pointer rounded-[2px] border px-4 py-2 font-mono text-[11px] font-medium uppercase tracking-[0.08em] transition-colors duration-200 ${
                        active
                          ? 'border-[#E85D04] bg-[#E85D04] text-white'
                          : 'dsf-glass-adaptive text-[var(--text-muted)] hover:border-[#E85D04] hover:text-[var(--text)]'
                      }`}
                    >
                      {category}
                    </button>
                  );
                })}
              </div>

              {/* Frosted Glass Spec Card Grid WITH Product Photography */}
              <motion.div layout className="mt-6 grid gap-5 md:grid-cols-2 xl:grid-cols-3">
                {filteredSeries.map((series) => (
                  <motion.article
                    key={series.id}
                    layout
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.35, ease: MACHINED_EASE }}
                    className="dsf-glass-adaptive dsf-glass-sheen group flex flex-col justify-between overflow-hidden transition-colors duration-200 hover:border-[#E85D04]"
                  >
                    <div>
                      {/* Card Image Frame */}
                      <div className="relative aspect-[16/9] w-full overflow-hidden border-b border-[var(--border)] bg-[#0E1114]">
                        <img
                          src={series.image}
                          alt={series.imageAlt}
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.05]"
                        />
                        <div
                          aria-hidden="true"
                          className="absolute inset-0 bg-gradient-to-t from-[#0E1114]/75 via-transparent to-transparent"
                        />
                        <div className="dsf-glass-dark absolute left-3 top-3 px-2.5 py-1 font-mono text-[10px] font-semibold uppercase tracking-[0.12em] text-[#E85D04] tabular-nums">
                          {series.index} // {series.code}
                        </div>
                        <div className="dsf-glass-dark absolute bottom-3 right-3 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.08em] text-[#F3F5F7]">
                          {series.standard}
                        </div>
                      </div>

                      <div className="p-6 md:p-7">
                        <h3 className="font-display text-2xl font-bold uppercase tracking-[-0.015em] text-[var(--text)]">
                          {series.name}
                        </h3>
                        <p className="mt-2.5 text-sm leading-[1.6] text-[var(--text-muted)]">
                          {series.summary}
                        </p>

                        <div className="mt-5 border-t border-[var(--border)] pt-2">
                          <SpecRow
                            label="Max Flow Rate"
                            value={series.maxFlow}
                            tone={isDark ? 'dark' : 'light'}
                          />
                          <SpecRow
                            label="Total Dynamic Head"
                            value={series.maxHead}
                            tone={isDark ? 'dark' : 'light'}
                          />
                          <SpecRow
                            label="NPSHr @ BEP"
                            value={series.npshr}
                            tone={isDark ? 'dark' : 'light'}
                          />
                          <SpecRow
                            label="Design Temp"
                            value={series.tempRange}
                            tone={isDark ? 'dark' : 'light'}
                          />
                          <SpecRow
                            label="BEP Efficiency"
                            value={series.efficiencyBep}
                            tone={isDark ? 'dark' : 'light'}
                            accent
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-[var(--border)] bg-[var(--surface-subtle)]/60 px-6 py-4 md:px-7">
                      <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                        {series.metallurgy}
                      </span>
                      <button
                        type="button"
                        onClick={() => enterWorkspaceAt(series.targetPage)}
                        className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text)] transition-colors group-hover:text-[#E85D04]"
                      >
                        <span>Inspect Spec</span>
                        <ArrowRight
                          className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1"
                          aria-hidden="true"
                        />
                      </button>
                    </div>
                  </motion.article>
                ))}
              </motion.div>
            </div>
          </section>

          {/* ================================================================
              BAND 03: ENGINEERING & METALLURGY BREAKDOWN (HIGH CONTRAST DARK)
             ================================================================ */}
          <section
            id="metallurgy"
            className="relative overflow-hidden border-b border-white/10 bg-[#171C21] py-14 text-[#F3F5F7] md:py-16 lg:py-20"
          >
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
              <div
                className="dsf-motion-plane-b absolute -left-32 top-1/4 h-[460px] w-[460px] rounded-full blur-3xl opacity-30"
                style={{
                  background:
                    'radial-gradient(circle, rgba(232, 93, 4, 0.24) 0%, transparent 70%)',
                }}
              />
            </div>

            <div className={`${CONTAINER} relative z-10`}>
              <div className="grid gap-8 lg:grid-cols-12 lg:gap-10">
                {/* Sticky Left Column: Specification Selector + Macro Photo */}
                <div className="lg:col-span-5">
                  <div className="lg:sticky lg:top-24">
                    <SectionHeader
                      index="03 / 06"
                      eyebrow="Metallurgy & Sealing Architecture"
                      title="Built For Corrosive & High-Head Duty"
                      subtitle="Select a pump subsystem to inspect wetted metallurgy tolerances, API 682 seal flush arrangements, and deterministic hydraulic checks."
                      tone="dark"
                    />

                    {/* Precision Impeller & Mechanical Seal Macro Photo */}
                    <div className="dsf-glass-dark group mt-6 overflow-hidden">
                      <div className="relative aspect-[16/9] overflow-hidden">
                        <img
                          src="/src/assets/images/metallurgy-impeller.jpg"
                          alt="CNC-machined duplex stainless steel centrifugal pump impeller and silicon-carbide mechanical seal"
                          loading="lazy"
                          className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                        />
                        <div
                          aria-hidden="true"
                          className="absolute inset-0 bg-gradient-to-t from-[#0E1114]/85 via-transparent to-transparent"
                        />
                        <div className="absolute bottom-3 left-4 font-mono text-[10px] uppercase tracking-[0.12em] text-[#F3F5F7]">
                          CNC DUPLEX IMPELLER & SiC CARTRIDGE SEAL // ISO 1940 G2.5
                        </div>
                      </div>
                    </div>

                    <div className="mt-6 space-y-3">
                      {METALLURGY_SUBSYSTEMS.map((sub) => {
                        const active = sub.id === activeSubsystem.id;
                        return (
                          <button
                            key={sub.id}
                            type="button"
                            onClick={() => setActiveSubsystemId(sub.id)}
                            className={`dsf-glass-sheen flex min-h-[56px] w-full cursor-pointer items-start gap-4 border p-4 text-left transition-colors duration-200 ${
                              active
                                ? 'border-[#E85D04] bg-[#0E1114]/90 backdrop-blur-md'
                                : 'border-white/10 bg-[#0E1114]/45 backdrop-blur-md hover:border-white/25'
                            }`}
                          >
                            <span
                              className={`font-mono text-xs font-semibold tabular-nums ${
                                active ? 'text-[#E85D04]' : 'text-[#9AA4B0]'
                              }`}
                            >
                              {sub.index}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#9AA4B0]">
                                {sub.callout}
                              </div>
                              <div className="mt-1 font-display text-xl font-bold uppercase tracking-[-0.01em] text-[#F3F5F7]">
                                {sub.title}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Right Column: Interactive Cutaway + Material Table */}
                <div className="space-y-8 lg:col-span-7">
                  <div className="dsf-glass-dark">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-6 py-4">
                      <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#E85D04]">
                        {activeSubsystem.callout}
                      </span>
                      <TechBadge variant="dark">{activeSubsystem.standard}</TechBadge>
                    </div>

                    <div className="p-4 sm:p-6">
                      <MetallurgyCutawaySvg activeSubsystem={activeSubsystem.id} />
                    </div>

                    <div className="border-t border-white/10 p-6 md:p-8">
                      <h3 className="font-display text-2xl font-bold uppercase text-[#F3F5F7]">
                        {activeSubsystem.title}
                      </h3>
                      <p className="mt-3 max-w-[65ch] text-sm leading-[1.6] text-[#9AA4B0]">
                        {activeSubsystem.description}
                      </p>

                      <div className="mt-6 grid gap-x-8 sm:grid-cols-2">
                        {activeSubsystem.specs.map((spec) => (
                          <SpecRow
                            key={spec.label}
                            label={spec.label}
                            value={spec.value}
                            unit={spec.unit}
                            tone="dark"
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Metallurgy Comparison Matrix */}
                  <div className="dsf-glass-dark">
                    <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
                      <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#F3F5F7]">
                        Pressure-Boundary Alloy Matrix
                      </span>
                      <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#9AA4B0]">
                        ASTM / EN EQUIVALENCY
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead>
                          <tr className="border-b border-white/10 bg-[#0E1114]/70 font-mono text-[10px] uppercase tracking-[0.1em] text-[#9AA4B0]">
                            <th className="px-5 py-3.5">Alloy Grade</th>
                            <th className="px-5 py-3.5">Standard</th>
                            <th className="px-5 py-3.5">Tensile</th>
                            <th className="px-5 py-3.5">Max Temp</th>
                            <th className="px-5 py-3.5">Target Service</th>
                          </tr>
                        </thead>
                        <tbody>
                          {MATERIAL_MATRIX.map((row) => (
                            <tr
                              key={row.grade}
                              className="border-b border-white/10 transition-colors last:border-b-0 hover:bg-white/[0.04]"
                            >
                              <td className="px-5 py-3.5 font-mono font-semibold text-[#F3F5F7]">
                                {row.grade}
                              </td>
                              <td className="px-5 py-3.5 font-mono text-[#9AA4B0]">
                                {row.standard}
                              </td>
                              <td className="px-5 py-3.5 font-mono text-[#F3F5F7] tabular-nums">
                                {row.tensileMpa}
                              </td>
                              <td className="px-5 py-3.5 font-mono text-[#E85D04] tabular-nums">
                                {row.maxTempC}
                              </td>
                              <td className="px-5 py-3.5 text-[#9AA4B0]">{row.serviceProfile}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* ================================================================
              BAND 04: INDUSTRIES & APPLICATIONS (ADAPTIVE LIGHT/DARK)
             ================================================================ */}
          <section
            id="applications"
            className="border-b border-[var(--border)] bg-[var(--surface)] py-14 text-[var(--text)] md:py-16 lg:py-20"
          >
            <div className={CONTAINER}>
              <SectionHeader
                index="04 / 06"
                eyebrow="Process Sectors & Continuous Duty"
                title="Industries & Critical Applications"
                subtitle="Configured for high-consequence fluid handling where unplanned downtime, cavitation, or metallurgical mismatch carries immediate plant cost."
                tone={isDark ? 'dark' : 'light'}
              />

              {/* Architectural Plant Facility Banner */}
              <div className="group relative mt-6 aspect-[24/9] max-h-[340px] w-full overflow-hidden border border-[var(--border)] bg-[#0E1114]">
                <img
                  src="/src/assets/images/plant-application-refinery.jpg"
                  alt="Parallel stainless steel centrifugal pump trains in a chemical and desalination station"
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-r from-[#0E1114]/85 via-[#0E1114]/35 to-transparent"
                />
                <div className="dsf-glass-dark absolute bottom-4 left-4 max-w-md p-4 text-[#F3F5F7] sm:bottom-6 sm:left-6 sm:p-5">
                  <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#E85D04]">
                    CONTINUOUS PLANT TRAINS · 8,000 H/YR
                  </div>
                  <div className="mt-1 font-display text-xl font-bold uppercase sm:text-2xl">
                    Parallel Process & SWRO Pump Skids
                  </div>
                </div>
              </div>

              <StaggerGrid className="mt-6 grid border border-[var(--border)] md:grid-cols-2 lg:grid-cols-5">
                {INDUSTRY_APPLICATIONS.map((app, idx) => (
                  <StaggerItem
                    key={app.index}
                    className={`dsf-glass-sheen group flex flex-col justify-between p-6 transition-colors duration-200 hover:bg-[var(--surface-subtle)] md:p-7 ${
                      idx > 0 ? 'border-t border-[var(--border)] lg:border-t-0 lg:border-l' : ''
                    } ${idx % 2 === 1 ? 'md:border-l' : ''} ${
                      idx === 1 ? 'md:border-t-0' : ''
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-xs font-semibold text-[#E85D04] tabular-nums">
                          {app.index}
                        </span>
                        <span className="h-1.5 w-1.5 bg-[var(--border-strong)] transition-colors group-hover:bg-[#E85D04]" />
                      </div>
                      <h3 className="mt-6 font-display text-2xl font-bold uppercase tracking-[-0.015em] text-[var(--text)]">
                        {app.sector}
                      </h3>
                      <p className="mt-3 text-sm leading-[1.6] text-[var(--text-muted)]">
                        {app.duty}
                      </p>
                    </div>

                    <div className="mt-8 border-t border-[var(--border)] pt-4">
                      <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                        {app.standards}
                      </div>
                      <div className="mt-1 font-mono text-xs font-semibold text-[var(--text)] tabular-nums">
                        {app.envelope}
                      </div>
                    </div>
                  </StaggerItem>
                ))}
              </StaggerGrid>
            </div>
          </section>

          {/* ================================================================
              BAND 05: TRUST & GOVERNANCE (ASYMMETRIC EDITORIAL SPLIT)
             ================================================================ */}
          <section
            id="compliance"
            className="border-b border-[var(--border)] bg-[var(--bg)] py-14 text-[var(--text)] md:py-16 lg:py-20"
          >
            <div className={CONTAINER}>
              {/* Numerical KPI Band with Animated Counters */}
              <div className="grid border border-[var(--border)] bg-[var(--surface)] sm:grid-cols-2 lg:grid-cols-4">
                <div className="p-6 md:p-8">
                  <div className="font-mono text-3xl font-semibold tracking-tight text-[var(--text)] tabular-nums md:text-4xl">
                    <AnimatedCounter to={99.4} decimals={1} suffix="%" />
                  </div>
                  <div className="mt-2 font-display text-lg font-bold uppercase text-[var(--text)]">
                    Target Continuous MTBF
                  </div>
                  <div className="mt-1 font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                    API 610 / ISO 5199 duty
                  </div>
                </div>

                <div className="border-t border-[var(--border)] p-6 sm:border-l sm:border-t-0 md:p-8">
                  <div className="font-mono text-3xl font-semibold tracking-tight text-[var(--text)] tabular-nums md:text-4xl">
                    <AnimatedCounter to={100} suffix="%" />
                  </div>
                  <div className="mt-2 font-display text-lg font-bold uppercase text-[var(--text)]">
                    Source-Linked Claims
                  </div>
                  <div className="mt-1 font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                    Document page & bounding box
                  </div>
                </div>

                <div className="border-t border-[var(--border)] p-6 lg:border-l lg:border-t-0 md:p-8">
                  <div className="font-mono text-3xl font-semibold tracking-tight text-[var(--text)] tabular-nums md:text-4xl">
                    <AnimatedCounter to={10} suffix=" YRS" />
                  </div>
                  <div className="mt-2 font-display text-lg font-bold uppercase text-[var(--text)]">
                    Lifetime Energy TCO
                  </div>
                  <div className="mt-1 font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                    8,000 h/yr shaft kWh audit
                  </div>
                </div>

                <div className="border-t border-[var(--border)] p-6 sm:border-l lg:border-t-0 md:p-8">
                  <div className="font-mono text-3xl font-semibold tracking-tight text-[#E85D04] tabular-nums md:text-4xl">
                    0
                  </div>
                  <div className="mt-2 font-display text-lg font-bold uppercase text-[var(--text)]">
                    Silent Extrapolations
                  </div>
                  <div className="mt-1 font-mono text-[11px] uppercase tracking-[0.08em] text-[var(--text-muted)]">
                    Strict abstention on ambiguity
                  </div>
                </div>
              </div>

              {/* Asymmetric 12-Column Governance Split */}
              <div className="mt-10 grid gap-8 lg:grid-cols-12 lg:gap-10">
                <div className="lg:col-span-5">
                  <div className="lg:sticky lg:top-24">
                    <SectionHeader
                      index="05 / 06"
                      eyebrow="Engineering Governance & Proof"
                      title="Deterministic Verification. Zero Guesswork."
                      subtitle="Every datasheet claim in DataSheetFlow links to its source document coordinates, passes deterministic unit-conversion checks, and requires named engineer sign-off."
                      tone={isDark ? 'dark' : 'light'}
                    />
                  </div>
                </div>

                <StaggerGrid className="divide-y divide-[var(--border)] border border-[var(--border)] bg-[var(--surface)] lg:col-span-7">
                  {[
                    {
                      icon: FileText,
                      code: 'VER-01',
                      title: 'PDF Text-Layer & Spreadsheet Traceability',
                      body: 'Extracts process data sheets and vendor quotes with coordinate provenance. Scanned PDFs lacking a verifiable text layer are refused cleanly rather than OCR-guessed.',
                      page: 'ingest' as NavPage,
                      cta: 'Inspect Document Intake',
                    },
                    {
                      icon: Gauge,
                      code: 'VER-02',
                      title: 'Physics & Metallurgy Cross-Checking',
                      body: 'Detects undersized driver motors, ASTM 304 vs. 316L substitutions, and hidden cover-letter seal flush exclusions before commercial comparison.',
                      page: 'evaluate' as NavPage,
                      cta: 'Open Vendor Evaluation',
                    },
                    {
                      icon: ShieldCheck,
                      code: 'VER-03',
                      title: 'Named Engineer Approval Gate',
                      body: 'Conflicts, missing seal plans, and stale revision items block Mechanical Data Sheet release until resolved and logged in the append-only decision trail.',
                      page: 'prooflab' as NavPage,
                      cta: 'View Blind-Test Scorecard',
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <StaggerItem
                        key={item.code}
                        className="dsf-glass-sheen group flex flex-col justify-between gap-4 p-6 transition-colors hover:bg-[var(--surface-subtle)]/60 sm:flex-row sm:items-center md:p-8"
                      >
                        <div className="max-w-xl">
                          <div className="flex items-center gap-3">
                            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.12em] text-[#E85D04]">
                              {item.code}
                            </span>
                            <Icon className="h-4 w-4 text-[var(--text)]" aria-hidden="true" />
                          </div>
                          <h3 className="mt-2 font-display text-2xl font-bold uppercase text-[var(--text)]">
                            {item.title}
                          </h3>
                          <p className="mt-2 text-sm leading-[1.6] text-[var(--text-muted)]">
                            {item.body}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() => enterWorkspaceAt(item.page)}
                          className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center gap-2 self-start rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-4 py-2.5 font-mono text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text)] transition-colors group-hover:border-[#E85D04] group-hover:text-[#E85D04] sm:self-center"
                        >
                          <span>{item.cta}</span>
                          <ArrowRight
                            className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1"
                            aria-hidden="true"
                          />
                        </button>
                      </StaggerItem>
                    );
                  })}
                </StaggerGrid>
              </div>
            </div>
          </section>

          {/* ================================================================
              BAND 06: PRECISION RFQ / DUTY SIZING CTA (DARK + GLASSMORPHISM)
             ================================================================ */}
          <section
            id="rfq"
            className="relative overflow-hidden bg-[#0E1114] py-14 text-[#F3F5F7] md:py-16 lg:py-20"
          >
            <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
              <div
                className="dsf-motion-plane-a absolute -right-28 bottom-0 h-[440px] w-[440px] rounded-full blur-3xl opacity-35"
                style={{
                  background:
                    'radial-gradient(circle, rgba(232, 93, 4, 0.25) 0%, transparent 72%)',
                }}
              />
              <div className="dsf-drafting-grid-dark absolute inset-0 opacity-60" />
            </div>

            <div className={`${CONTAINER} relative z-10`}>
              <div className="grid gap-8 lg:grid-cols-12 lg:gap-10">
                <div className="lg:col-span-5">
                  <SectionHeader
                    index="06 / 06"
                    eyebrow="Engineering RFQ & Duty Sizing"
                    title="Submit Operating Duty Or Launch Bid Audit"
                    subtitle="Enter preliminary hydraulic duty parameters to compute absorbed shaft power and motor margin, then copy the spec or enter the DataSheetFlow workbench."
                    tone="dark"
                  />

                  <div className="dsf-glass-dark mt-8 p-6">
                    <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#9AA4B0]">
                      Deterministic Hydraulic Check (η = 78% BEP Est.)
                    </div>
                    <div className="mt-4 space-y-1">
                      <SpecRow
                        label="Hydraulic Power (P_hyd)"
                        value={hydraulicEstimate.pHyd}
                        unit="kW"
                        tone="dark"
                      />
                      <SpecRow
                        label="Est. Shaft Power (P_shaft)"
                        value={hydraulicEstimate.pShaft}
                        unit="kW"
                        tone="dark"
                      />
                      <SpecRow
                        label="API 610 Min Motor Rating"
                        value={hydraulicEstimate.motorMargin}
                        unit="kW"
                        tone="dark"
                        accent
                      />
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-7">
                  <form onSubmit={handleRfqSubmit} className="dsf-glass-dark p-6 md:p-8">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-4">
                      <span className="font-mono text-xs font-semibold uppercase tracking-[0.1em] text-[#F3F5F7]">
                        RFQ Duty Specification Sheet
                      </span>
                      <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-[#9AA4B0]">
                        SI UNITS · TABULAR INPUT
                      </span>
                    </div>

                    <div className="mt-6 grid gap-5 sm:grid-cols-2">
                      <label className="block">
                        <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[#9AA4B0]">
                          Equipment Tag
                        </span>
                        <input
                          type="text"
                          value={rfqTag}
                          onChange={(e) => {
                            setRfqTag(e.target.value);
                            setRfqSubmitted(false);
                          }}
                          className="mt-2 min-h-[44px] w-full rounded-[2px] border border-white/15 bg-[#0E1114]/80 px-3.5 py-2.5 font-mono text-sm text-[#F3F5F7] focus:border-[#E85D04] focus:outline-none"
                        />
                      </label>

                      <label className="block">
                        <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[#9AA4B0]">
                          Design Standard
                        </span>
                        <select
                          value={rfqStandard}
                          onChange={(e) => {
                            setRfqStandard(e.target.value);
                            setRfqSubmitted(false);
                          }}
                          className="mt-2 min-h-[44px] w-full rounded-[2px] border border-white/15 bg-[#0E1114]/80 px-3.5 py-2.5 font-mono text-sm text-[#F3F5F7] focus:border-[#E85D04] focus:outline-none"
                        >
                          <option value="API 610 (OH2)">API 610 (OH2)</option>
                          <option value="API 610 (BB4)">API 610 (BB4) Multistage</option>
                          <option value="ISO 5199">ISO 5199 Chemical Process</option>
                          <option value="HI 12.1 Slurry">HI 12.1 Heavy Slurry</option>
                        </select>
                      </label>

                      <label className="block">
                        <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[#9AA4B0]">
                          Normal Flow Rate (m³/h)
                        </span>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          value={rfqFlow}
                          onChange={(e) => {
                            setRfqFlow(e.target.value);
                            setRfqSubmitted(false);
                          }}
                          className="mt-2 min-h-[44px] w-full rounded-[2px] border border-white/15 bg-[#0E1114]/80 px-3.5 py-2.5 font-mono text-sm text-[#F3F5F7] tabular-nums focus:border-[#E85D04] focus:outline-none"
                        />
                      </label>

                      <label className="block">
                        <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[#9AA4B0]">
                          Total Dynamic Head (m)
                        </span>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          value={rfqHead}
                          onChange={(e) => {
                            setRfqHead(e.target.value);
                            setRfqSubmitted(false);
                          }}
                          className="mt-2 min-h-[44px] w-full rounded-[2px] border border-white/15 bg-[#0E1114]/80 px-3.5 py-2.5 font-mono text-sm text-[#F3F5F7] tabular-nums focus:border-[#E85D04] focus:outline-none"
                        />
                      </label>

                      <label className="block sm:col-span-2">
                        <span className="block font-mono text-[10px] uppercase tracking-[0.12em] text-[#9AA4B0]">
                          Fluid Specific Gravity (SG)
                        </span>
                        <input
                          type="number"
                          step="0.01"
                          min="0.5"
                          max="2.5"
                          value={rfqSg}
                          onChange={(e) => {
                            setRfqSg(e.target.value);
                            setRfqSubmitted(false);
                          }}
                          className="mt-2 min-h-[44px] w-full rounded-[2px] border border-white/15 bg-[#0E1114]/80 px-3.5 py-2.5 font-mono text-sm text-[#F3F5F7] tabular-nums focus:border-[#E85D04] focus:outline-none"
                        />
                      </label>
                    </div>

                    {rfqSubmitted && (
                      <div
                        role="status"
                        aria-live="polite"
                        className="mt-6 flex flex-wrap items-center justify-between gap-3 border border-[#E85D04]/50 bg-[#E85D04]/10 p-4 font-mono text-xs text-[#F3F5F7]"
                      >
                        <div className="flex items-center gap-2">
                          <Check className="h-4 w-4 text-[#E85D04]" aria-hidden="true" />
                          <span>
                            Duty spec staged for <strong>{rfqTag || 'P-101A'}</strong> ({rfqStandard}{' '}
                            · {hydraulicEstimate.motorMargin} kW min driver).
                          </span>
                        </div>
                        <div className="flex items-center gap-4">
                          <button
                            type="button"
                            onClick={() => void handleCopyRfq()}
                            className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] uppercase tracking-[0.08em] text-[#F3F5F7] hover:text-[#E85D04]"
                          >
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>{rfqCopied ? 'Copied' : 'Copy Spec'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => enterWorkspaceAt('ingest')}
                            className="cursor-pointer font-semibold uppercase tracking-[0.08em] text-[#E85D04] underline underline-offset-4"
                          >
                            Upload PDS in Workbench →
                          </button>
                        </div>
                      </div>
                    )}

                    <div className="mt-6 flex flex-wrap items-center gap-4 border-t border-white/10 pt-6">
                      <MagneticAction strength={5}>
                        <button
                          type="submit"
                          className="inline-flex min-h-[46px] cursor-pointer items-center gap-2 rounded-[2px] border border-[#E85D04] bg-[#E85D04] px-6 py-3 font-mono text-xs font-semibold uppercase tracking-[0.08em] text-white transition-colors hover:bg-[#CC5002] active:scale-[0.98]"
                        >
                          <span>Stage Technical RFQ</span>
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </MagneticAction>

                      <button
                        type="button"
                        onClick={() => enterWorkspaceAt('dashboard')}
                        className="dsf-glass-sheen inline-flex min-h-[46px] cursor-pointer items-center gap-2 rounded-[2px] border border-white/20 bg-[#0E1114]/70 px-6 py-3 font-mono text-xs font-medium uppercase tracking-[0.08em] text-[#F3F5F7] transition-colors hover:border-[#E85D04]"
                      >
                        <span>Enter Full Workbench</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            </div>
          </section>
        </main>

        {/* ================================================================
            PROFESSIONAL MULTI-COLUMN ENGINEERING FOOTER
           ================================================================ */}
        <footer className="border-t border-white/15 bg-[#0E1114] text-[#9AA4B0]">
          <div className={`${CONTAINER} py-10 md:py-12`}>
            <div className="grid gap-8 md:grid-cols-2 lg:grid-cols-12">
              {/* Brand & Standards Summary */}
              <div className="lg:col-span-4">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 items-center justify-center rounded-[2px] border border-[#E85D04] bg-[#E85D04] font-mono text-xs font-bold text-white">
                    DSF
                  </span>
                  <div>
                    <div className="font-display text-xl font-bold uppercase tracking-[0.04em] text-[#F3F5F7]">
                      DataSheetFlow
                    </div>
                    <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#9AA4B0]">
                      Rotating Equipment & Bid Verification
                    </div>
                  </div>
                </div>
                <p className="mt-4 max-w-[42ch] text-sm leading-[1.6] text-[#9AA4B0]">
                  Deterministic datasheet extraction, metallurgical verification, and 10-year
                  lifetime energy TCO scoring for process engineering teams and EPC buyers.
                </p>
                <div className="mt-6 flex flex-wrap gap-2">
                  {['API 610', 'ISO 5199', 'API 682', 'ISO 9001'].map((std) => (
                    <span
                      key={std}
                      className="rounded-[2px] border border-white/15 bg-[#171C21] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.1em] text-[#F3F5F7]"
                    >
                      {std}
                    </span>
                  ))}
                </div>
              </div>

              {/* Equipment Series Column */}
              <div className="lg:col-span-3">
                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#F3F5F7]">
                  Pump Architectures
                </div>
                <ul className="mt-4 space-y-2.5 font-mono text-xs">
                  {PUMP_SERIES_CATALOG.map((p) => (
                    <li key={p.id}>
                      <a
                        href="#series"
                        onClick={() => setSelectedCategory(p.category)}
                        className="inline-flex items-center gap-2 transition-colors hover:text-[#E85D04]"
                      >
                        <span className="text-[10px] text-[#E85D04]">{p.index}</span>
                        <span>{p.category}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Workbench Modules Column */}
              <div className="lg:col-span-3">
                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#F3F5F7]">
                  Workbench Modules
                </div>
                <ul className="mt-4 space-y-2.5 font-mono text-xs">
                  {[
                    ['Document Intake & PDF Guard', 'ingest'],
                    ['Engineer Review & Approval Gate', 'review'],
                    ['Vendor Compliance & 10-Yr TCO', 'evaluate'],
                    ['Blind-Test Scorecard', 'prooflab'],
                    ['34 Standards & References', 'references'],
                  ].map(([label, page]) => (
                    <li key={page}>
                      <button
                        type="button"
                        onClick={() => enterWorkspaceAt(page as NavPage)}
                        className="cursor-pointer text-left transition-colors hover:text-[#E85D04]"
                      >
                        {label}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Engineering Support & Regional Bays */}
              <div className="lg:col-span-2">
                <div className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#F3F5F7]">
                  Engineering Desk
                </div>
                <div className="mt-4 space-y-3 font-mono text-xs">
                  <div>
                    <div className="text-[10px] uppercase tracking-[0.1em] text-[#9AA4B0]">
                      Lead Process Desk
                    </div>
                    <div className="mt-0.5 text-[#F3F5F7]">Elena Vance</div>
                  </div>
                  <div>
                    <div className="text-[10px] uppercase tracking-[0.1em] text-[#9AA4B0]">
                      Hydraulic Test Bays
                    </div>
                    <div className="mt-0.5 text-[#F3F5F7]">Houston · Rotterdam · Singapore</div>
                  </div>
                  <a
                    href="#top"
                    className="inline-flex items-center gap-1.5 pt-2 text-[11px] uppercase tracking-[0.1em] text-[#E85D04] transition-colors hover:text-white"
                  >
                    <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Back to Top</span>
                  </a>
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-white/10 bg-[#0A0C0F] py-5">
            <div
              className={`${CONTAINER} flex flex-col items-start justify-between gap-3 font-mono text-[10px] uppercase tracking-[0.12em] sm:flex-row sm:items-center`}
            >
              <span>© 2026 DataSheetFlow Engineering Systems // Rev 2.4</span>
              <div className="flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  onClick={() => setLegalModal('terms')}
                  className="cursor-pointer transition-colors hover:text-[#F3F5F7]"
                >
                  Terms of Use
                </button>
                <button
                  type="button"
                  onClick={() => setLegalModal('privacy')}
                  className="cursor-pointer transition-colors hover:text-[#F3F5F7]"
                >
                  Data Provenance
                </button>
                <button
                  type="button"
                  onClick={() => setLegalModal('standards')}
                  className="cursor-pointer transition-colors hover:text-[#F3F5F7]"
                >
                  API / ISO Notice
                </button>
              </div>
            </div>
          </div>
        </footer>

        {/* Floating Back-to-Top Control */}
        <AnimatePresence>
          {showBackToTop && (
            <motion.a
              href="#top"
              aria-label="Scroll back to top"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              transition={{ duration: 0.22, ease: MACHINED_EASE }}
              className="dsf-glass-dark fixed bottom-6 right-5 z-40 flex h-11 w-11 items-center justify-center rounded-[2px] text-[#F3F5F7] transition-colors hover:border-[#E85D04] hover:text-[#E85D04]"
            >
              <ArrowUp className="h-4 w-4" aria-hidden="true" />
            </motion.a>
          )}
        </AnimatePresence>

        {/* Engineering Terms / Provenance / Standards Modal */}
        <AnimatePresence>
          {legalModal && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setLegalModal(null)}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
            >
              <motion.div
                role="dialog"
                aria-modal="true"
                aria-labelledby="legal-modal-title"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 8 }}
                transition={{ duration: 0.22, ease: MACHINED_EASE }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-w-lg rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface)] p-6 text-[var(--text)]"
              >
                <div className="flex items-start justify-between gap-4 border-b border-[var(--border)] pb-4">
                  <div>
                    <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#E85D04]">
                      {LEGAL_DOCS[legalModal].code}
                    </div>
                    <h2
                      id="legal-modal-title"
                      className="mt-1 font-display text-2xl font-bold uppercase"
                    >
                      {LEGAL_DOCS[legalModal].title}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLegalModal(null)}
                    aria-label="Close notice"
                    className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-[2px] border border-[var(--border)] text-[var(--text-muted)] hover:border-[#E85D04] hover:text-[var(--text)]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <div className="mt-4 space-y-3 text-sm leading-[1.6] text-[var(--text-muted)]">
                  {LEGAL_DOCS[legalModal].body.map((paragraph, i) => (
                    <p key={i}>{paragraph}</p>
                  ))}
                </div>

                <div className="mt-6 flex justify-end border-t border-[var(--border)] pt-4">
                  <button
                    type="button"
                    onClick={() => setLegalModal(null)}
                    className="min-h-[40px] cursor-pointer rounded-[2px] border border-[#E85D04] bg-[#E85D04] px-5 py-2 font-mono text-xs font-semibold uppercase tracking-[0.08em] text-white hover:bg-[#CC5002]"
                  >
                    Acknowledge
                  </button>
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
}
