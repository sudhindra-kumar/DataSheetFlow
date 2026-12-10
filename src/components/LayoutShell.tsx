import React, { useEffect, useState } from 'react';
import {
  Activity, BookCheck, Brain, Compass, Download, FileCheck2, FileUp,
  FlaskConical, GitBranch, HardDrive, History, LayoutDashboard, Menu,
  Moon, PanelLeftClose, PanelLeftOpen, Scale, Search, Sun, UserCircle2,
} from 'lucide-react';
import { useAppState } from '../hooks/useAppState';
import { AtmosphericBackdrop } from './AtmosphericBackdrop';
import { hasRecentApiFailure, subscribeRecentApiCalls } from '../lib/api';
import type { NavPage } from '../types/datasheet';

interface LayoutShellProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: Array<{
  id: NavPage;
  code: string;
  label: string;
  group: string;
  Icon: typeof LayoutDashboard;
}> = [
  { id: 'dashboard', code: '01', label: 'Dashboard', group: 'Workspace', Icon: LayoutDashboard },
  { id: 'ingest', code: '02', label: 'Documents & Uploads', group: 'Workflow', Icon: FileUp },
  { id: 'review', code: '03', label: 'Data Review', group: 'Workflow', Icon: FileCheck2 },
  { id: 'revisions', code: '04', label: 'Revisions & Validation', group: 'Workflow', Icon: GitBranch },
  { id: 'evaluate', code: '05', label: 'Vendor Comparison', group: 'Analysis', Icon: Scale },
  { id: 'export', code: '06', label: 'Export & Clarifications', group: 'Analysis', Icon: Download },
  { id: 'memory', code: '07', label: 'Decision Memory', group: 'Governance', Icon: Brain },
  { id: 'prooflab', code: '08', label: 'Blind Test Scorecard', group: 'Governance', Icon: FlaskConical },
  { id: 'references', code: '09', label: 'References & Proof', group: 'Governance', Icon: BookCheck },
];

const PAGE_TITLES: Record<NavPage, string> = {
  dashboard: 'Dashboard',
  ingest: 'Document intake',
  review: 'Engineer review',
  revisions: 'Revisions & validation',
  evaluate: 'Vendor comparison',
  export: 'Exports & clarifications',
  memory: 'Decision memory',
  prooflab: 'Blind test scorecard',
  references: 'References & proof',
};

export function LayoutShell({ theme, onToggleTheme, children }: LayoutShellProps) {
  const {
    session,
    activeProjectId,
    projects,
    switchProject,
    activePage,
    setActivePage,
    searchQuery,
    setSearchQuery,
    setDecisionDrawerOpen,
    setSystemStatusOpen,
    setTourOpen,
    setTourStep,
    cachedMode,
    cachedSnapshotDate,
    runLive,
    approvalReadiness,
  } = useAppState();
  const [recentApiError, setRecentApiError] = useState<boolean>(() => hasRecentApiFailure(60_000));
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const sync = () => setRecentApiError(hasRecentApiFailure(60_000));
    sync();
    const unsub = subscribeRecentApiCalls(sync);
    const timer = window.setInterval(sync, 5000);
    return () => {
      unsub();
      window.clearInterval(timer);
    };
  }, []);

  const snapshotDateFormatted = cachedSnapshotDate
    ? new Date(cachedSnapshotDate).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      })
    : 'saved';
  const groups = ['Workspace', 'Workflow', 'Analysis', 'Governance'];

  const renderNav = (mobile = false) =>
    groups.map((group) => (
      <div key={group} className="mb-5">
        {!collapsed || mobile ? (
          <div className="mb-2 px-3 font-mono text-[10px] font-semibold uppercase tracking-[0.18em] text-[var(--text-muted)]">
            {group}
          </div>
        ) : (
          <div className="mx-3 mb-3 border-t border-[var(--border)]" />
        )}
        <div className="space-y-1">
          {NAV_ITEMS.filter((item) => item.group === group).map(({ id, code, label, Icon }) => {
            const active = activePage === id;
            const flagged = id === 'review' && approvalReadiness.unresolvedFlagsCount > 0;
            return (
              <button
                key={id}
                type="button"
                onClick={() => {
                  setActivePage(id);
                  setMobileOpen(false);
                }}
                aria-current={active ? 'page' : undefined}
                title={collapsed && !mobile ? label : undefined}
                className={`dsf-nav-link group flex w-full items-center gap-3 px-3 py-2.5 text-left text-[12px] font-medium ${
                  active ? 'is-active' : 'text-[var(--text-muted)]'
                }`}
              >
                <Icon
                  size={16}
                  className={`shrink-0 ${
                    active ? 'text-[var(--accent)]' : 'text-[var(--text-muted)] group-hover:text-[var(--text)]'
                  }`}
                />
                {(!collapsed || mobile) && (
                  <>
                    <span className="font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                      {code}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{label}</span>
                    {flagged && (
                      <span
                        className="rounded-[2px] border px-1.5 py-0.5 font-mono text-[9px] font-semibold tabular-nums"
                        style={{
                          color: 'var(--status-unclear)',
                          backgroundColor: 'var(--status-unclear-bg)',
                          borderColor: 'var(--status-unclear-border)',
                        }}
                      >
                        {approvalReadiness.unresolvedFlagsCount}
                      </span>
                    )}
                  </>
                )}
              </button>
            );
          })}
        </div>
      </div>
    ));

  return (
    <div className="dsf-shell-root relative min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <AtmosphericBackdrop variant="app" />
      <div className="relative z-10 flex min-h-screen">
        {/* Desktop Sidebar */}
        <aside
          className={`dsf-sidebar no-print fixed inset-y-0 left-0 z-40 hidden flex-col transition-[width] duration-300 lg:flex ${
            collapsed ? 'w-[78px]' : 'w-[268px]'
          }`}
        >
          <div
            className={`flex h-[72px] items-center border-b border-[var(--border)] ${
              collapsed ? 'justify-center px-3' : 'justify-between px-4'
            }`}
          >
            <button
              type="button"
              onClick={() => setActivePage('dashboard')}
              className="flex min-w-0 items-center gap-3 text-left"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[2px] border border-[var(--accent)] bg-[var(--accent)] font-mono text-xs font-bold text-white">
                DSF
              </span>
              {!collapsed && (
                <span className="min-w-0">
                  <span className="block font-display text-base font-bold uppercase tracking-[0.04em] text-[var(--text)]">
                    DataSheetFlow
                  </span>
                  <span className="block font-mono text-[9px] uppercase tracking-[0.16em] text-[var(--text-muted)]">
                    Engineering Suite
                  </span>
                </span>
              )}
            </button>
            {!collapsed && (
              <button
                type="button"
                onClick={() => setCollapsed(true)}
                aria-label="Collapse sidebar"
                className="dsf-icon-button p-1.5"
              >
                <PanelLeftClose size={15} />
              </button>
            )}
          </div>

          {collapsed && (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              aria-label="Expand sidebar"
              className="dsf-icon-button mx-auto mt-3 p-2"
            >
              <PanelLeftOpen size={16} />
            </button>
          )}

          <nav aria-label="Primary workspace navigation" className="flex-1 overflow-y-auto px-3 py-5">
            {renderNav()}
          </nav>

          <div className={`border-t border-[var(--border)] p-3 ${collapsed ? 'text-center' : ''}`}>
            <div
              className={`flex items-center gap-3 rounded-[2px] border border-[var(--border)] bg-[var(--surface-subtle)] p-2.5 ${
                collapsed ? 'justify-center p-2' : ''
              }`}
            >
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface)] text-[var(--accent)]">
                <UserCircle2 size={17} />
              </span>
              {!collapsed && (
                <div className="min-w-0">
                  <div className="truncate text-[11px] font-semibold text-[var(--text)]">
                    {session.name}
                  </div>
                  <div className="truncate font-mono text-[10px] text-[var(--text-muted)]">
                    {session.title}
                  </div>
                </div>
              )}
            </div>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileOpen && (
          <div
            className="fixed inset-0 z-50 bg-black/70 lg:hidden"
            onClick={() => setMobileOpen(false)}
          >
            <aside
              className="h-full w-[290px] overflow-y-auto border-r border-[var(--border)] bg-[var(--surface)] p-4"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="mb-6 flex items-center gap-3 border-b border-[var(--border)] pb-4">
                <span className="flex h-9 w-9 items-center justify-center rounded-[2px] bg-[var(--accent)] font-mono text-xs font-bold text-white">
                  DSF
                </span>
                <span className="font-display text-lg font-bold uppercase text-[var(--text)]">
                  DataSheetFlow
                </span>
              </div>
              {renderNav(true)}
            </aside>
          </div>
        )}

        {/* Main Column */}
        <div
          className={`flex min-w-0 flex-1 flex-col transition-[margin] duration-300 ${
            collapsed ? 'lg:ml-[78px]' : 'lg:ml-[268px]'
          }`}
        >
          <header className="dsf-topbar no-print sticky top-0 z-30">
            <div className="flex min-h-[72px] items-center justify-between gap-3 px-4 sm:px-6 xl:px-9">
              <div className="flex min-w-0 items-center gap-3">
                <button
                  type="button"
                  onClick={() => setMobileOpen(true)}
                  aria-label="Open navigation"
                  className="dsf-icon-button p-2 lg:hidden"
                >
                  <Menu size={18} />
                </button>
                <div className="min-w-0">
                  <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[var(--text-muted)]">
                    DataSheetFlow // Workbench
                  </div>
                  <h1 className="truncate font-display text-xl font-bold uppercase tracking-[-0.015em] text-[var(--text)]">
                    {PAGE_TITLES[activePage]}
                  </h1>
                </div>

                <div className="ml-2 hidden h-7 w-px bg-[var(--border)] xl:block" />
                <select
                  aria-label="Active equipment project"
                  value={activeProjectId}
                  onChange={(e) => void switchProject(e.target.value)}
                  className="dsf-project-select hidden max-w-[270px] truncate border border-[var(--border-strong)] bg-[var(--surface-subtle)] px-3 py-1.5 font-mono text-[11px] font-medium text-[var(--text)] outline-none transition focus:border-[var(--accent)] xl:block"
                >
                  {projects.length > 0 ? (
                    projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.tag} · {p.clientName}
                      </option>
                    ))
                  ) : (
                    <option value="proj-p101a">P-101A · Clearwater Chemical Works</option>
                  )}
                </select>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                <div className="relative hidden w-48 2xl:block">
                  <Search
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
                    size={13}
                  />
                  <input
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Filter fields..."
                    aria-label="Filter fields"
                    className="w-full rounded-[2px] border border-[var(--border-strong)] bg-[var(--surface-subtle)] py-1.5 pl-8 pr-3 font-mono text-xs text-[var(--text)] outline-none focus:border-[var(--accent)]"
                  />
                </div>

                {cachedMode && (
                  <div
                    role="status"
                    className="hidden items-center gap-2 rounded-[2px] border px-2.5 py-1.5 font-mono text-[10px] font-semibold md:flex"
                    style={{
                      color: 'var(--status-unclear)',
                      backgroundColor: 'var(--status-unclear-bg)',
                      borderColor: 'var(--status-unclear-border)',
                    }}
                  >
                    <HardDrive size={13} />
                    <span>Cached · {snapshotDateFormatted}</span>
                    <button
                      type="button"
                      onClick={() => void runLive()}
                      className="underline underline-offset-2"
                    >
                      Run live
                    </button>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setDecisionDrawerOpen(true)}
                  title="Decision trail"
                  className="dsf-icon-button p-2"
                >
                  <History size={16} />
                </button>
                <button
                  type="button"
                  onClick={() => setSystemStatusOpen(true)}
                  aria-label="System status"
                  title={recentApiError ? 'Recent API error detected' : 'System status'}
                  className="dsf-icon-button relative p-2"
                >
                  <Activity size={16} />
                  {recentApiError && (
                    <span
                      className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-[2px] border border-[var(--surface)]"
                      style={{ backgroundColor: 'var(--status-deviating)' }}
                    />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setTourStep(0);
                    setTourOpen(true);
                  }}
                  title="Guided tour"
                  className="dsf-icon-button hidden p-2 sm:block"
                >
                  <Compass size={16} />
                </button>
                <button
                  type="button"
                  onClick={onToggleTheme}
                  aria-label="Toggle theme"
                  title="Toggle theme"
                  className="dsf-icon-button p-2"
                >
                  {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
                </button>
              </div>
            </div>

            {cachedMode && (
              <div
                className="border-t px-4 py-1.5 text-center font-mono text-[10px] font-medium md:hidden"
                style={{
                  color: 'var(--status-unclear)',
                  backgroundColor: 'var(--status-unclear-bg)',
                  borderColor: 'var(--status-unclear-border)',
                }}
              >
                Cached reading · {snapshotDateFormatted}{' '}
                <button
                  type="button"
                  onClick={() => void runLive()}
                  className="ml-2 font-bold underline"
                >
                  Run live
                </button>
              </div>
            )}
          </header>

          <main className="dsf-main relative z-10 mx-auto w-full max-w-[1600px] flex-1 px-4 py-5 pb-10 sm:px-6 lg:px-8">
            {children}
          </main>
        </div>
      </div>
    </div>
  );
}
