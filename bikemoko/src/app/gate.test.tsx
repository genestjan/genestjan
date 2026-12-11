// The real App on a device that is already set up (active staff exist).
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, cleanup, act, fireEvent } from '@testing-library/react';
import { useTestDb, db } from '@/data/db';
import App from '@/app/App';

let n = 0;
beforeEach(async () => {
  cleanup();
  localStorage.clear();
  sessionStorage.setItem('bm.intro', '1');
  window.location.hash = '#/';
  useTestDb('gate' + n++);
  await db.staff.bulkAdd([
    { id: 'o', name: 'Owner Person', role: 'owner', pin: '1234', skills: [], dailyCapacityMins: 0, color: '#f97316', active: true, laborSharePct: 65 },
    { id: 'm', name: 'Jun Mech', role: 'mechanic', pin: '2222', skills: [], dailyCapacityMins: 480, color: '#22c55e', active: true, laborSharePct: 65 },
  ]);
  await db.settings.put({ id: 'shop', shopName: 'Bikemoko', address: '', phone: '', facebookPage: '', receiptFooter: '', warrantyDays: 30, deadStockDays: 60, followUpDays: 90, openHour: 8, closeHour: 18 });
});

const tick = (ms = 50) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
const settle = async (times = 12) => { for (let i = 0; i < times; i++) await tick(); };
const text = () => document.body.textContent ?? '';
const pinSheet = () => /Who is using this device/.test(text());
const wizard = () => /Welcome|Join the shop|Set up/i.test(text()) && !pinSheet();

describe('Gate on a device that is already set up', () => {
  it('nobody remembered: shows the PIN sheet, never the setup wizard', async () => {
    render(<App />);
    await settle();
    expect(pinSheet()).toBe(true);
    expect(wizard()).toBe(false);
  });

  it('the PIN sheet cannot be closed while nobody is signed in, so owner screens stay out of reach', async () => {
    window.location.hash = '#/settings';
    render(<App />);
    await settle();
    for (const close of screen.queryAllByLabelText('Close')) fireEvent.click(close);
    fireEvent.keyDown(window, { key: 'Escape' });
    fireEvent.keyDown(document, { key: 'Escape' });
    await settle(4);
    expect(pinSheet()).toBe(true);
    expect(text()).not.toMatch(/Shop details, staff, services and data/);
  });

  it('a remembered mechanic opening #/settings is sent to My Jobs, with no PIN sheet and no setup flash', async () => {
    localStorage.setItem('bm.staff', 'm');
    window.location.hash = '#/settings';
    render(<App />);
    for (let i = 0; i < 14; i++) {
      await tick();
      expect(pinSheet()).toBe(false);
      expect(text()).not.toMatch(/Shop details, staff, services and data/);
    }
    expect(window.location.hash).toBe('#/my-jobs');
  });

  it('signing in with the right PIN closes the sheet', async () => {
    render(<App />);
    await settle();
    fireEvent.click(screen.getByText('Jun Mech'));
    for (const k of ['2', '2', '2', '2']) fireEvent.click(screen.getByText(k));
    await settle();
    expect(pinSheet()).toBe(false);
  });
});
