// Session and route guard, with the Shell only (no setup wizard).
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, waitFor, fireEvent, cleanup, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { useTestDb, db } from '@/data/db';
import { SessionProvider } from '@/app/session';
import { Shell } from '@/app/Shell';
import { routeAllowed, homeFor } from '@/app/nav';

let n = 0;
beforeEach(async () => {
  cleanup();
  localStorage.clear();
  useTestDb('auth' + n++);
  await db.staff.bulkAdd([
    { id: 'o', name: 'Owner Person', role: 'owner', pin: '1234', skills: [], dailyCapacityMins: 0, color: '#f97316', active: true, laborSharePct: 65 },
    { id: 'm', name: 'Jun Mech', role: 'mechanic', pin: '2222', skills: [], dailyCapacityMins: 480, color: '#22c55e', active: true, laborSharePct: 65 },
    { id: 'x', name: 'Gone Away', role: 'cashier', pin: '3333', skills: [], dailyCapacityMins: 0, color: '#3b82f6', active: false, laborSharePct: 65 },
  ]);
});

const Where = () => <div data-testid="where">{useLocation().pathname}</div>;
const Secret = ({ name }: { name: string }) => <div>SECRET {name}</div>;
const app = (path: string) =>
  render(
    <SessionProvider>
      <MemoryRouter initialEntries={[path]}>
        <Shell>
          <Where />
          <Routes>
            <Route path="/settings" element={<Secret name="settings" />} />
            <Route path="/cashflow" element={<Secret name="cashflow" />} />
            <Route path="/my-jobs" element={<Secret name="myjobs" />} />
            <Route path="/" element={<Secret name="home" />} />
          </Routes>
        </Shell>
      </MemoryRouter>
    </SessionProvider>,
  );
const text = () => document.body.textContent ?? '';
const tick = (ms = 50) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });

describe('session', () => {
  it('nobody signed in: PIN sheet, nothing behind it, and it cannot be closed', async () => {
    app('/settings');
    await screen.findByText('Who is using this device?');
    for (const c of screen.getAllByLabelText('Close')) fireEvent.click(c);
    fireEvent.keyDown(window, { key: 'Escape' });
    await tick(200);
    expect(screen.queryByText('Who is using this device?')).not.toBeNull();
    expect(text()).not.toMatch(/SECRET/);
    expect(text()).not.toMatch(/Cash Flow/);
  });

  it('a mechanic is sent from cash flow to their own home', async () => {
    localStorage.setItem('bm.staff', 'm');
    app('/cashflow');
    await waitFor(() => expect(screen.getByTestId('where').textContent).toBe('/my-jobs'));
    expect(text()).not.toMatch(/SECRET cashflow/);
  });

  it('the owner reaches owner screens', async () => {
    localStorage.setItem('bm.staff', 'o');
    app('/settings');
    await screen.findByText('SECRET settings');
  });

  it('a remembered staff member never sees the PIN sheet flash on load', async () => {
    localStorage.setItem('bm.staff', 'o');
    app('/settings');
    for (let i = 0; i < 12; i++) {
      await tick(25);
      expect(screen.queryByText('Who is using this device?')).toBeNull();
    }
    expect(text()).toMatch(/SECRET settings/);
  });

  it('a deactivated staff member in storage is signed out', async () => {
    localStorage.setItem('bm.staff', 'x');
    app('/');
    await screen.findByText('Who is using this device?');
    await waitFor(() => expect(localStorage.getItem('bm.staff')).toBeNull());
    expect(text()).not.toMatch(/SECRET/);
  });

  it('a staff member deactivated while signed in is signed out', async () => {
    localStorage.setItem('bm.staff', 'o');
    app('/');
    await screen.findByText('SECRET home');
    await act(async () => { await db.staff.update('o', { active: false }); });
    await screen.findByText('Who is using this device?');
  });
});

describe('route rules', () => {
  it('follow the menu roles', () => {
    expect(routeAllowed('none', '/')).toBe(false);
    expect(routeAllowed('mechanic', '/cashflow')).toBe(false);
    expect(routeAllowed('mechanic', '/my-jobs')).toBe(true);
    expect(routeAllowed('mechanic', '/jobs/abc')).toBe(true);
    expect(routeAllowed('mechanic', '/scan')).toBe(true);
    expect(routeAllowed('mechanic', '/repairs/estimate/new')).toBe(false);
    expect(routeAllowed('advisor', '/repairs/estimate/e1')).toBe(true);
    expect(routeAllowed('cashier', '/settings')).toBe(false);
    expect(routeAllowed('owner', '/settings')).toBe(true);
    expect(routeAllowed('owner', '/nonsense')).toBe(false);
    expect(homeFor('mechanic')).toBe('/my-jobs');
    expect(homeFor('owner')).toBe('/');
  });
});
