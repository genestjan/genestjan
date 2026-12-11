import { Suspense, useEffect, useState, type ReactNode } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom';
import { SessionProvider, useSession } from './session';
import { Shell, Splash } from './Shell';
import { Toaster } from '@/ui/kit';
import { WelcomeIntro } from '@/brand/Logo';
import { db } from '@/data/db';
import { useLiveQuery } from '@/data/hooks';
import { startSync } from '@/data/sync';
import { lazyRetry } from '@/lib/lazyRetry';
import { ErrorBoundary } from './ErrorBoundary';
import { needsSetupFrom, readSetupPending } from '@/screens/setup/helpers';

// Each module owns its folder in src/screens/<module>/.
const Dashboard = lazyRetry(() => import('@/screens/dashboard'));
const POS = lazyRetry(() => import('@/screens/pos'));
const Repairs = lazyRetry(() => import('@/screens/repairs'));
const EstimateBuilder = lazyRetry(() => import('@/screens/repairs/EstimateBuilder'));
const JobDetail = lazyRetry(() => import('@/screens/repairs/JobDetail'));
const Calendar = lazyRetry(() => import('@/screens/calendar'));
const MyJobs = lazyRetry(() => import('@/screens/myjobs'));
const Inventory = lazyRetry(() => import('@/screens/inventory'));
const Scan = lazyRetry(() => import('@/screens/scan'));
const Transfers = lazyRetry(() => import('@/screens/transfers'));
const Purchasing = lazyRetry(() => import('@/screens/purchasing'));
const Suppliers = lazyRetry(() => import('@/screens/suppliers'));
const Customers = lazyRetry(() => import('@/screens/customers'));
const Reports = lazyRetry(() => import('@/screens/reports'));
const Settings = lazyRetry(() => import('@/screens/settings'));
const CashFlow = lazyRetry(() => import('@/screens/cashflow'));
const SalesHistory = lazyRetry(() => import('@/screens/sales'));
const Review = lazyRetry(() => import('@/screens/review'));
const SetupWizard = lazyRetry(() => import('@/screens/setup').then((m) => ({ default: m.SetupWizard })));

export default function App() {
  const [ready, setReady] = useState(false);
  // Welcome animation plays once each time the app is opened (not on every screen change).
  const [intro, setIntro] = useState(() => {
    try {
      return sessionStorage.getItem('bm.intro') !== '1';
    } catch {
      return true;
    }
  });
  const endIntro = () => {
    try {
      sessionStorage.setItem('bm.intro', '1');
    } catch {
      /* private mode */
    }
    setIntro(false);
  };
  useEffect(() => {
    // A blank device shows the Setup wizard (owner setup, join the shop, or the demo in local-only builds).
    setReady(true);
    // Does nothing until the Supabase URL and key are set for the build.
    startSync();
  }, []);
  const welcome = intro ? <WelcomeIntro onDone={endIntro} /> : null;
  if (!ready) return <>{welcome}{!welcome && <Splash />}</>;
  return (
    <>
    {welcome}
    <SessionProvider>
      {/* Hash routing works on GitHub Pages, inside the Android app and the Windows app. */}
      <HashRouter>
        <Gate>
          <RouteBoundary>
          <Suspense fallback={<div className="h-40" />}>
            <Routes>
              <Route path="/" element={<Dashboard />} />
              <Route path="/pos" element={<POS />} />
              <Route path="/repairs" element={<Repairs />} />
              <Route path="/repairs/estimate/:id" element={<EstimateRoute />} />
              <Route path="/jobs/:id" element={<JobDetail />} />
              <Route path="/calendar" element={<Calendar />} />
              <Route path="/my-jobs" element={<MyJobs />} />
              <Route path="/inventory" element={<Inventory />} />
              <Route path="/scan" element={<Scan />} />
              <Route path="/transfers" element={<Transfers />} />
              <Route path="/purchasing" element={<Purchasing />} />
              <Route path="/suppliers" element={<Suppliers />} />
              <Route path="/customers" element={<Customers />} />
              <Route path="/reports" element={<Reports />} />
              <Route path="/settings" element={<Settings />} />
              <Route path="/cashflow" element={<CashFlow />} />
              <Route path="/sales" element={<SalesHistory />} />
              <Route path="/review" element={<Review />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
          </RouteBoundary>
        </Gate>
        <Toaster />
      </HashRouter>
    </SessionProvider>
    </>
  );
}

/** One crashed screen shows the Reload card and the menu still works; moving to another screen clears it. */
function RouteBoundary({ children }: { children: ReactNode }) {
  const { pathname } = useLocation();
  return <ErrorBoundary key={pathname} scope="route">{children}</ErrorBoundary>;
}

/** Remounts the estimate builder when the id changes, so one estimate never shows another one's draft. */
function EstimateRoute() {
  const { id } = useParams();
  return <EstimateBuilder key={id} />;
}

/** Shows the Setup wizard instead of the app while this device has no active staff. */
function Gate({ children }: { children: ReactNode }) {
  const { setup, setSetup } = useSession();
  const active = useLiveQuery(() => db.staff.filter((s) => s.active).count(), []);
  const empty = active !== undefined && needsSetupFrom(active, readSetupPending() !== null);
  // Once the wizard is needed it stays up until it says it is finished (it saves staff before it ends).
  useEffect(() => {
    if (empty) setSetup(true);
  }, [empty, setSetup]);
  if (active === undefined) return <Splash />;
  if (setup || empty) {
    return (
      <Suspense fallback={<Splash />}>
        <SetupWizard onDone={() => setSetup(false)} />
      </Suspense>
    );
  }
  return <Shell>{children}</Shell>;
}
