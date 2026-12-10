import { AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';
import { AppStateProvider, useAppState } from './hooks/useAppState';
import { useTheme } from './hooks/useTheme';
import { LayoutShell } from './components/LayoutShell';
import { DashboardPage } from './pages/DashboardPage';
import { IngestPage } from './pages/IngestPage';
import { ReviewPage } from './pages/ReviewPage';
import { RevisionsPage } from './pages/RevisionsPage';
import { EvaluateVendorsPage } from './pages/EvaluateVendorsPage';
import { ExportPage } from './pages/ExportPage';
import { DecisionMemoryPage } from './pages/DecisionMemoryPage';
import { ProofLabPage } from './pages/ProofLabPage';
import { ReferencesPage } from './pages/ReferencesPage';
import { DecisionTrailDrawer } from './components/DecisionTrailDrawer';
import { ReferenceCitationDrawer } from './components/ReferenceCitationDrawer';
import { SelfCheckModal } from './components/SelfCheckModal';
import { SystemStatusModal } from './components/SystemStatusModal';
import { GuidedTour } from './components/GuidedTour';
import { WhyValuePopover } from './components/WhyValuePopover';
import { LandingPage } from './components/LandingPage';
import { useState } from 'react';

function DataSheetFlowWorkspace() {
  const {
    activePage,
    actionError,
    clearActionError,
    toasts,
    dismissToast,
    pauseToast,
  } = useAppState();
  const { theme, toggleTheme } = useTheme();

  return (
    <>
      <LayoutShell theme={theme} onToggleTheme={toggleTheme}>
        {activePage === 'dashboard' && <DashboardPage />}
        {activePage === 'ingest' && <IngestPage />}
        {activePage === 'review' && <ReviewPage />}
        {activePage === 'revisions' && <RevisionsPage />}
        {activePage === 'evaluate' && <EvaluateVendorsPage />}
        {activePage === 'export' && <ExportPage />}
        {activePage === 'memory' && <DecisionMemoryPage />}
        {activePage === 'prooflab' && <ProofLabPage />}
        {activePage === 'references' && <ReferencesPage />}
      </LayoutShell>

      {/* Non-blocking Bottom-Right Toast Stack */}
      {(toasts.length > 0 || actionError) && (
        <div
          aria-live="polite"
          className="no-print fixed bottom-6 right-5 z-50 flex flex-col gap-2 w-[calc(100vw-2.5rem)] max-w-sm pointer-events-none"
        >
          {actionError && (
            <div
              role="alert"
              className="pointer-events-auto flex items-start gap-2.5 rounded-xl border border-[var(--status-deviating-border)] bg-[var(--surface-strong)] px-3.5 py-2.5 text-xs font-medium text-[var(--status-deviating)] shadow-xl"
            >
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span className="flex-1">{actionError}</span>
              <button
                type="button"
                onClick={clearActionError}
                aria-label="Dismiss error"
                className="rounded-lg p-1 hover:bg-[var(--status-deviating-bg)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {toasts.map((toast) => {
            const isErr = toast.type === 'error';
            const isOk = toast.type === 'success';
            return (
              <div
                key={toast.id}
                role={isErr ? 'alert' : 'status'}
                onMouseEnter={() => pauseToast(toast.id, true)}
                onMouseLeave={() => pauseToast(toast.id, false)}
                style={{
                  color: isErr
                    ? 'var(--status-deviating)'
                    : isOk
                      ? 'var(--status-compliant)'
                      : 'var(--text)',
                  borderColor: isErr
                    ? 'var(--status-deviating-border)'
                    : isOk
                      ? 'var(--status-compliant-border)'
                      : 'var(--border-strong)',
                }}
                className="pointer-events-auto flex items-start gap-2.5 rounded-xl border bg-[var(--surface-strong)] px-3.5 py-2.5 text-xs font-medium shadow-xl"
              >
                {isErr ? (
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
                ) : isOk ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                ) : (
                  <Info className="h-4 w-4 shrink-0 mt-0.5 text-[var(--accent)]" />
                )}
                <span className="flex-1 text-[var(--text)]">{toast.message}</span>
                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Dismiss notification"
                  className="rounded-lg p-1 text-[var(--text-muted)] hover:bg-[var(--surface-subtle)]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <WhyValuePopover />
      <DecisionTrailDrawer />
      <ReferenceCitationDrawer />
      <SelfCheckModal />
      <SystemStatusModal />
      <GuidedTour />
    </>
  );
}

export default function App() {
  const [entered, setEntered] = useState(false);
  return (
    <AppStateProvider>
      <div className={entered ? 'dsf-app-entered' : 'dsf-app-landing'}>
        {entered ? <DataSheetFlowWorkspace /> : <LandingPage onEnter={() => setEntered(true)} />}
      </div>
    </AppStateProvider>
  );
}
