import React, { useEffect, useState } from 'react';
import {
  Activity, BookCheck, Brain, Compass, Download, FileCheck2, FileUp,
  FlaskConical, GitBranch, HardDrive, History, LayoutDashboard, Menu,
  Moon, RefreshCw, Scale, Search, Sun, UserCircle2, PanelLeftClose, PanelLeftOpen,
} from 'lucide-react';
import { useAppState } from '../hooks/useAppState';
import { AtmosphericBackdrop } from './AtmosphericBackdrop';
import { hasRecentApiFailure, subscribeRecentApiCalls } from '../lib/api';
import type { NavPage } from '../types/datasheet';

interface LayoutShellProps { theme: 'light' | 'dark'; onToggleTheme: () => void; children: React.ReactNode }

const NAV_ITEMS: Array<{ id: NavPage; label: string; group: string; Icon: typeof LayoutDashboard }> = [
  { id: 'dashboard', label: 'Dashboard', group: 'Workspace', Icon: LayoutDashboard },
  { id: 'ingest', label: 'Documents & Uploads', group: 'Workflow', Icon: FileUp },
  { id: 'review', label: 'Data Review', group: 'Workflow', Icon: FileCheck2 },
  { id: 'revisions', label: 'Revisions & Validation', group: 'Workflow', Icon: GitBranch },
  { id: 'evaluate', label: 'Vendor Comparison', group: 'Analysis', Icon: Scale },
  { id: 'export', label: 'Export & Clarifications', group: 'Analysis', Icon: Download },
  { id: 'memory', label: 'Decision Memory', group: 'Governance', Icon: Brain },
  { id: 'prooflab', label: 'Blind Test Scorecard', group: 'Governance', Icon: FlaskConical },
  { id: 'references', label: 'References & Proof', group: 'Governance', Icon: BookCheck },
];
const PAGE_TITLES: Record<NavPage, string> = {
  dashboard: 'Dashboard', ingest: 'Document intake', review: 'Engineer review',
  revisions: 'Revisions & validation', evaluate: 'Vendor comparison', export: 'Exports & clarifications',
  memory: 'Decision memory', prooflab: 'Blind test scorecard', references: 'References & proof',
};

export function LayoutShell({ theme, onToggleTheme, children }: LayoutShellProps) {
  const {
    session, activeProjectId, projects, switchProject, activePage, setActivePage,
    searchQuery, setSearchQuery, setDecisionDrawerOpen, setSystemStatusOpen,
    setTourOpen, setTourStep, cachedMode, cachedSnapshotDate, runLive, approvalReadiness,
  } = useAppState();
  const [recentApiError, setRecentApiError] = useState<boolean>(() => hasRecentApiFailure(60_000));
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const sync = () => setRecentApiError(hasRecentApiFailure(60_000));
    sync();
    const unsub = subscribeRecentApiCalls(sync);
    const timer = window.setInterval(sync, 5000);
    return () => { unsub(); window.clearInterval(timer); };
  }, []);

  const snapshotDateFormatted = cachedSnapshotDate
    ? new Date(cachedSnapshotDate).toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
    : 'saved';
  const groups = ['Workspace', 'Workflow', 'Analysis', 'Governance'];

  const renderNav = (mobile = false) => groups.map(group => (
    <div key={group} className="mb-5">
      {!collapsed || mobile ? <div className="mb-2 px-3 text-[9px] font-bold uppercase tracking-[.2em] text-slate-400">{group}</div> : <div className="mx-3 mb-3 border-t border-slate-200"/>}
      <div className="space-y-1">
        {NAV_ITEMS.filter(item => item.group === group).map(({ id, label, Icon }) => {
          const active = activePage === id;
          const flagged = id === 'review' && approvalReadiness.unresolvedFlagsCount > 0;
          return <button key={id} type="button" onClick={() => { setActivePage(id); setMobileOpen(false); }}
            aria-current={active ? 'page' : undefined} title={collapsed && !mobile ? label : undefined}
            className={`dsf-nav-link group flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[12px] font-medium transition-all ${active ? 'is-active' : 'text-slate-600 hover:bg-blue-50 hover:text-blue-800'}`}>
            <Icon size={17} className={`dsf-nav-icon shrink-0 ${active ? 'text-white' : 'text-slate-400 group-hover:text-blue-700'}`}/>
            {(!collapsed || mobile) && <><span className="min-w-0 flex-1 truncate">{label}</span>{flagged && <span className={`rounded-md px-1.5 py-0.5 text-[9px] font-bold ${active ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'}`}>{approvalReadiness.unresolvedFlagsCount}</span>}</>}
          </button>;
        })}
      </div>
    </div>
  ));

  return (
    <div className="dsf-shell-root relative min-h-screen bg-[var(--bg)] text-[var(--text)]">
      <AtmosphericBackdrop variant="app"/>
      <div className="relative z-10 flex min-h-screen">
        <aside className={`dsf-sidebar no-print fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-slate-200 bg-white transition-[width] duration-300 lg:flex ${collapsed ? 'w-[82px]' : 'w-[264px]'}`}>
          <div className={`flex h-[76px] items-center border-b border-slate-100 ${collapsed ? 'justify-center px-3' : 'justify-between px-5'}`}>
            <button type="button" onClick={() => setActivePage('dashboard')} className="flex min-w-0 items-center gap-3 text-left">
              <span className="dsf-brand-mark flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white shadow-md shadow-blue-900/15"><FileCheck2 size={20}/></span>
              {!collapsed && <span className="min-w-0"><span className="block text-[15px] font-bold tracking-tight text-slate-900">DataSheetFlow</span><span className="block text-[9px] font-semibold uppercase tracking-[.18em] text-slate-400">Engineering suite</span></span>}
            </button>
            {!collapsed && <button type="button" onClick={() => setCollapsed(true)} aria-label="Collapse sidebar" className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700"><PanelLeftClose size={16}/></button>}
          </div>
          {collapsed && <button type="button" onClick={() => setCollapsed(false)} aria-label="Expand sidebar" className="mx-auto mt-3 rounded-lg p-2 text-slate-400 hover:bg-slate-100"><PanelLeftOpen size={17}/></button>}
          <nav aria-label="Primary workspace navigation" className="flex-1 overflow-y-auto px-3 py-6">{renderNav()}</nav>
          <div className={`border-t border-slate-100 p-4 ${collapsed ? 'text-center' : ''}`}>
            <div className={`flex items-center gap-3 rounded-xl bg-slate-50 p-3 ${collapsed ? 'justify-center p-2' : ''}`}><span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-100 text-blue-700"><UserCircle2 size={17}/></span>{!collapsed && <div className="min-w-0"><div className="truncate text-[11px] font-semibold text-slate-800">{session.name}</div><div className="truncate text-[10px] text-slate-400">{session.title}</div></div>}</div>
          </div>
        </aside>

        {mobileOpen && <div className="fixed inset-0 z-50 bg-slate-950/30 lg:hidden" onClick={() => setMobileOpen(false)}><aside className="h-full w-[290px] overflow-y-auto bg-white p-4 shadow-2xl" onClick={e => e.stopPropagation()}><div className="mb-6 flex items-center gap-3 px-2"><span className="dsf-brand-mark flex h-9 w-9 items-center justify-center rounded-xl bg-blue-700 text-white"><FileCheck2 size={18}/></span><span className="font-bold text-slate-900">DataSheetFlow</span></div>{renderNav(true)}</aside></div>}

        <div className={`flex min-w-0 flex-1 flex-col transition-[margin] duration-300 ${collapsed ? 'lg:ml-[82px]' : 'lg:ml-[264px]'}`}>
          <header className="dsf-topbar no-print sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-xl">
            <div className="flex min-h-[76px] items-center justify-between gap-3 px-4 sm:px-6 xl:px-9">
              <div className="flex min-w-0 items-center gap-3">
                <button type="button" onClick={() => setMobileOpen(true)} aria-label="Open navigation" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 lg:hidden"><Menu size={19}/></button>
                <div className="min-w-0"><div className="text-[10px] font-semibold uppercase tracking-[.16em] text-slate-400">DataSheetFlow / Workspace</div><h1 className="truncate text-lg font-bold tracking-tight text-slate-900">{PAGE_TITLES[activePage]}</h1></div>
                <div className="ml-2 hidden h-8 w-px bg-slate-200 xl:block"/>
                <select aria-label="Active equipment project" value={activeProjectId} onChange={e => void switchProject(e.target.value)} className="dsf-project-select hidden max-w-[260px] truncate rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] font-semibold text-slate-700 outline-none transition focus:border-blue-400 xl:block">
                  {projects.length > 0 ? projects.map(p => <option key={p.id} value={p.id}>{p.tag} · {p.clientName}</option>) : <option value="proj-p101a">P-101A · Clearwater Chemical Works</option>}
                </select>
              </div>
              <div className="flex shrink-0 items-center gap-2">
                <div className="relative hidden w-48 2xl:block"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={14}/><input type="search" value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Filter fields..." aria-label="Filter fields" className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-xs text-slate-700 outline-none focus:border-blue-400"/></div>
                {cachedMode && <div role="status" className="hidden items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-2 text-[10px] font-semibold text-amber-800 md:flex"><HardDrive size={13}/><span>Cached · {snapshotDateFormatted}</span><button onClick={() => void runLive()} className="underline underline-offset-2">Run live</button></div>}
                <button type="button" onClick={() => setDecisionDrawerOpen(true)} title="Decision trail" className="dsf-icon-button rounded-lg border border-slate-200 p-2 text-slate-500 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"><History size={16}/></button>
                <button type="button" onClick={() => setSystemStatusOpen(true)} aria-label="System status" title={recentApiError ? 'Recent API error detected' : 'System status'} className="relative rounded-lg border border-slate-200 p-2 text-slate-500 transition hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700"><Activity size={16}/>{recentApiError && <span className="absolute -right-1 -top-1 h-2.5 w-2.5 rounded-full border-2 border-white bg-red-500"/>}</button>
                <button type="button" onClick={() => { setTourStep(0); setTourOpen(true); }} title="Guided tour" className="hidden rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700 sm:block"><Compass size={16}/></button>
                <button type="button" onClick={onToggleTheme} aria-label="Toggle theme" title="Toggle theme" className="dsf-icon-button rounded-lg border border-slate-200 p-2 text-slate-500 hover:bg-blue-50 hover:text-blue-700">{theme === 'dark' ? <Sun size={16}/> : <Moon size={16}/>}</button>
              </div>
            </div>
            {cachedMode && <div className="border-t border-amber-100 bg-amber-50 px-4 py-1.5 text-center text-[10px] font-medium text-amber-800 md:hidden">Cached reading · {snapshotDateFormatted} <button onClick={() => void runLive()} className="ml-2 font-bold underline">Run live</button></div>}
          </header>
          <main className="dsf-main relative z-10 mx-auto w-full max-w-[1720px] flex-1 px-4 py-7 pb-16 sm:px-6 xl:px-9 2xl:px-10">{children}</main>
        </div>
      </div>
    </div>
  );
}
