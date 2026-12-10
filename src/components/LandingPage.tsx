import { ArrowDown, ArrowRight, ArrowUpRight, BadgeCheck, ChartNoAxesCombined, FileSearch, ShieldCheck, Workflow } from 'lucide-react';

interface LandingPageProps { onEnter: () => void }

export function LandingPage({ onEnter }: LandingPageProps) {
  return (
    <div className="dsf-landing min-h-screen overflow-hidden bg-white text-slate-900">
      <header className="relative z-10 mx-auto flex max-w-7xl items-center justify-between px-6 py-6 lg:px-10">
        <button onClick={onEnter} className="flex items-center gap-3 text-left" aria-label="Open DataSheetFlow">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-700 text-white shadow-lg shadow-blue-900/20"><Workflow size={21}/></span>
          <span><span className="block text-lg font-bold tracking-tight">DataSheetFlow</span><span className="block text-[10px] font-semibold uppercase tracking-[.22em] text-slate-400">Engineering intelligence</span></span>
        </button>
        <div className="hidden items-center gap-8 text-sm font-medium text-slate-500 md:flex">
          <a href="#platform" className="transition hover:text-blue-700">Platform</a>
          <a href="#workflow" className="transition hover:text-blue-700">Workflow</a>
          <button onClick={onEnter} className="rounded-full border border-slate-200 px-4 py-2 text-slate-700 transition hover:border-blue-300 hover:text-blue-700">Open workspace <ArrowUpRight className="ml-1 inline" size={14}/></button>
        </div>
        <button onClick={onEnter} className="rounded-full bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-blue-900/20 transition hover:-translate-y-0.5 hover:bg-blue-800">Get started <ArrowRight className="ml-2 inline" size={15}/></button>
      </header>

      <main>
        <section className="relative mx-auto grid max-w-7xl items-center gap-14 px-6 pb-24 pt-14 lg:grid-cols-[.9fr_1.1fr] lg:px-10 lg:pb-32 lg:pt-20">
          <div className="pointer-events-none absolute -left-48 top-0 h-[560px] w-[560px] rounded-full bg-blue-100/70 blur-3xl"/>
          <div className="relative z-10">
            <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-blue-100 bg-blue-50 px-3 py-1.5 text-[11px] font-bold uppercase tracking-[.16em] text-blue-700"><span className="h-1.5 w-1.5 rounded-full bg-blue-600"/> Engineering decision platform</div>
            <h1 className="max-w-2xl text-5xl font-semibold leading-[1.04] tracking-[-.055em] text-slate-950 sm:text-6xl xl:text-[4.55rem]">Smarter Pump Datasheet Analysis. <span className="text-blue-700">Better Engineering Decisions.</span></h1>
            <p className="mt-7 max-w-xl text-base leading-8 text-slate-500 sm:text-lg">Bring pump datasheets, vendor offers and engineering checks into one traceable workspace. Extract with discipline, validate every value and keep the engineer in control.</p>
            <div className="mt-9 flex flex-wrap items-center gap-4">
              <button onClick={onEnter} className="group rounded-xl bg-blue-700 px-7 py-4 text-sm font-semibold text-white shadow-xl shadow-blue-900/20 transition hover:-translate-y-1 hover:bg-blue-800">Enter DataSheetFlow <ArrowRight className="ml-3 inline transition group-hover:translate-x-1" size={17}/></button>
              <span className="text-xs font-medium text-slate-400">Traceable data · Engineer-led approval</span>
            </div>
            <div className="mt-12 flex flex-wrap gap-x-7 gap-y-3 border-t border-slate-200 pt-6 text-xs font-medium text-slate-500">
              <span className="inline-flex items-center gap-2"><ShieldCheck size={15} className="text-blue-700"/> Source traceability</span>
              <span className="inline-flex items-center gap-2"><BadgeCheck size={15} className="text-blue-700"/> Approval workflow</span>
              <span className="inline-flex items-center gap-2"><ChartNoAxesCombined size={15} className="text-blue-700"/> Vendor evaluation</span>
            </div>
          </div>

          <div className="relative z-10">
            <div className="absolute -right-8 -top-10 h-48 w-48 rounded-full bg-sky-100 blur-3xl"/>
            <div className="dsf-preview relative overflow-hidden rounded-[22px] border border-slate-200 bg-white shadow-[0_35px_100px_-35px_rgba(15,45,90,.35)]">
              <div className="flex items-center justify-between border-b border-slate-100 px-5 py-4">
                <div className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-blue-700"/><span className="text-xs font-bold text-slate-800">DataSheetFlow <span className="font-normal text-slate-400">/ Overview</span></span></div>
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[10px] font-semibold text-emerald-700">System operational</span>
              </div>
              <div className="grid grid-cols-[132px_1fr] sm:grid-cols-[158px_1fr]">
                <aside className="space-y-1 border-r border-slate-100 bg-slate-50/80 p-3">
                  <div className="mb-4 px-2 pt-1 text-[9px] font-bold uppercase tracking-[.18em] text-slate-400">Workspace</div>
                  {['Overview','Documents','Extraction','Review','Vendors','Analysis'].map((x,i)=><div key={x} className={`rounded-lg px-2.5 py-2 text-[10px] font-semibold ${i===0?'bg-blue-700 text-white shadow-md shadow-blue-900/15':'text-slate-500'}`}>{x}</div>)}
                </aside>
                <div className="min-w-0 p-4 sm:p-6">
                  <div className="text-[10px] font-semibold text-slate-400">PROJECT / PUMP PACKAGE</div>
                  <div className="mt-1 text-lg font-bold tracking-tight text-slate-900">P-101A · Datasheet review</div>
                  <div className="mt-4 grid grid-cols-3 gap-2">
                    {[['24','Parameters'],['19','Verified'],['05','Attention']].map(([n,l])=><div key={l} className="rounded-xl border border-slate-100 bg-slate-50 p-3"><div className="text-xl font-bold text-slate-900">{n}</div><div className="mt-1 text-[9px] text-slate-400">{l}</div></div>)}
                  </div>
                  <div className="mt-4 rounded-xl border border-slate-100 p-3 sm:p-4">
                    <div className="flex items-center justify-between"><span className="text-[10px] font-bold text-slate-700">Extraction readiness</span><span className="text-[10px] font-bold text-blue-700">79%</span></div>
                    <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full w-[79%] rounded-full bg-blue-600"/></div>
                    <div className="mt-4 space-y-3">
                      {['Rated flow rate','Differential head','Motor rating'].map((x,i)=><div key={x} className="flex items-center justify-between border-b border-slate-50 pb-2 last:border-0"><span className="text-[10px] text-slate-500">{x}</span><span className={`rounded-md px-2 py-1 text-[9px] font-semibold ${i===1?'bg-amber-50 text-amber-700':'bg-emerald-50 text-emerald-700'}`}>{i===1?'Needs review':'Source linked'}</span></div>)}
                    </div>
                  </div>
                  <div className="mt-4 flex items-center gap-3 rounded-xl bg-blue-50 p-3"><FileSearch className="shrink-0 text-blue-700" size={18}/><div><div className="text-[10px] font-bold text-blue-900">Evidence-first engineering</div><div className="mt-0.5 text-[9px] text-blue-700/70">Every extracted value links back to its source.</div></div></div>
                </div>
              </div>
            </div>
            <div className="absolute -bottom-7 right-8 flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-600 shadow-xl"><span className="h-2 w-2 animate-pulse rounded-full bg-blue-600"/> A clearer path from document to decision</div>
          </div>
        </section>

        <section id="platform" className="border-y border-slate-100 bg-slate-50/80 py-16">
          <div className="mx-auto max-w-7xl px-6 lg:px-10">
            <div className="max-w-2xl"><div className="text-xs font-bold uppercase tracking-[.2em] text-blue-700">One connected workflow</div><h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">Engineering clarity at every step.</h2><p className="mt-4 text-sm leading-7 text-slate-500">A focused workspace for source documents, extracted claims, engineering review and vendor decisions — with the existing project data and approval controls kept intact.</p></div>
            <div id="workflow" className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {[['01','Ingest documents','Bring PDS, vendor offers and reference files together.'],['02','Extract & validate','Normalize values and surface missing or conflicting data.'],['03','Review & approve','Keep decisions with a named engineer and a complete trail.'],['04','Compare & decide','Evaluate vendor compliance, cost and evidence.']].map(([n,t,d])=><article key={n} className="rounded-2xl border border-slate-200 bg-white p-6 transition hover:-translate-y-1 hover:border-blue-200 hover:shadow-xl hover:shadow-blue-900/5"><div className="text-xs font-bold tracking-[.15em] text-blue-700">{n}</div><h3 className="mt-5 text-base font-bold text-slate-900">{t}</h3><p className="mt-2 text-sm leading-6 text-slate-500">{d}</p></article>)}
            </div>
          </div>
        </section>
        <section className="mx-auto flex max-w-7xl flex-col items-center px-6 py-20 text-center lg:px-10"><div className="text-xs font-bold uppercase tracking-[.2em] text-blue-700">Ready when you are</div><h2 className="mt-4 max-w-2xl text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">Move from datasheet documents to confident decisions.</h2><button onClick={onEnter} className="mt-8 rounded-xl bg-blue-700 px-7 py-4 text-sm font-semibold text-white shadow-xl shadow-blue-900/20 transition hover:-translate-y-1 hover:bg-blue-800">Get started <ArrowRight className="ml-2 inline" size={16}/></button><button onClick={onEnter} aria-label="Continue to application" className="mt-8 flex h-12 w-12 animate-bounce items-center justify-center rounded-full border border-blue-200 bg-blue-50 text-blue-700 transition hover:bg-blue-100"><ArrowDown size={20}/></button><span className="mt-2 text-[10px] font-semibold uppercase tracking-[.16em] text-slate-400">Enter workspace</span></section>
      </main>
      <footer className="border-t border-slate-100 px-6 py-6 text-center text-xs text-slate-400">© DataSheetFlow · Engineering intelligence workspace</footer>
    </div>
  );
}
