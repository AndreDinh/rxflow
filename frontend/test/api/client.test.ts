import { afterEach, describe, expect, it, vi } from 'vitest';
// @ts-expect-error — plain CommonJS module, shared with backend/test/server.test.js
import { assertContract, contracts } from '../../../contracts/apiContracts.js';

// These tests exercise mock mode (VITE_MOCK_MODE=true) — the same code
// path the static GitHub Pages build runs with no backend at all. Every
// response is checked against contracts/apiContracts.js, the exact same
// contract file backend/test/server.test.js checks the real Express app
// against. If mock mode and the real backend ever disagree about a
// response shape, one of these two suites catches it.
//
// vi.resetModules() + a fresh dynamic import per test is necessary
// because client.ts reads import.meta.env.VITE_MOCK_MODE once at module
// load time, and mockData.ts's seeded accounts/orders are module-level
// state — each test needs its own clean copy of both.
async function loadClient() {
  vi.resetModules();
  vi.stubEnv('VITE_MOCK_MODE', 'true');
  return import('../../src/api/client');
}

afterEach(() => {
  vi.unstubAllEnvs();
});

const DEMO_USER = { username: 'patient@rxflow.demo', password: 'DemoPass123!' };

describe('mock mode: /login', () => {
  it('logs in the seeded demo account and matches the login contract', async () => {
    const { apiRequest } = await loadClient();
    const res = await apiRequest('/login', { method: 'POST', body: DEMO_USER });
    assertContract(res, contracts.loginResponse, 'mock POST /login');
  });

  it('rejects an incorrect password', async () => {
    const { apiRequest, ApiError } = await loadClient();
    await expect(
      apiRequest('/login', { method: 'POST', body: { ...DEMO_USER, password: 'wrong' } })
    ).rejects.toBeInstanceOf(ApiError);
  });
});

describe('mock mode: /signup', () => {
  it('creates a new account and matches the signup contract', async () => {
    const { apiRequest } = await loadClient();
    const res = await apiRequest('/signup', {
      method: 'POST',
      body: { username: `new-patient-${Date.now()}`, password: 'SuperSecret123!' },
    });
    assertContract(res, contracts.signupResponse, 'mock POST /signup');
  });

  it('rejects a password under 8 characters, same as the real backend', async () => {
    const { apiRequest } = await loadClient();
    await expect(
      apiRequest('/signup', { method: 'POST', body: { username: 'shortpw', password: 'short' } })
    ).rejects.toThrow(/8 characters/);
  });

  it('rejects a duplicate username', async () => {
    const { apiRequest } = await loadClient();
    const username = `dupe-${Date.now()}`;
    await apiRequest('/signup', { method: 'POST', body: { username, password: 'SuperSecret123!' } });
    await expect(
      apiRequest('/signup', { method: 'POST', body: { username, password: 'SuperSecret123!' } })
    ).rejects.toThrow(/already exists/);
  });
});

describe('mock mode: /eligibility/check', () => {
  it('matches the eligibility contract and recognizes a mail-order-eligible BIN', async () => {
    const { apiRequest } = await loadClient();
    const login = await apiRequest<{ token: string }>('/login', { method: 'POST', body: DEMO_USER });
    const res = await apiRequest('/eligibility/check', {
      method: 'POST',
      token: login.token,
      body: { bin: '610014' },
    });
    assertContract(res, contracts.eligibilityCheckResponse, 'mock POST /eligibility/check');
    expect((res as { eligibility: { mailOrderEligible: boolean } }).eligibility.mailOrderEligible).toBe(true);
  });

  it('recognizes a manufacturer coupon the same way the real backend does', async () => {
    const { apiRequest } = await loadClient();
    const login = await apiRequest<{ token: string }>('/login', { method: 'POST', body: DEMO_USER });
    const res = await apiRequest<{ eligibility: { planType: string; mailOrderEligible: boolean } }>(
      '/eligibility/check',
      { method: 'POST', token: login.token, body: { bin: '019876' } }
    );
    expect(res.eligibility.planType).toBe('manufacturer_coupon');
    expect(res.eligibility.mailOrderEligible).toBe(false);
  });
});

describe('mock mode: /insurance/verify-card', () => {
  it('never marks a manufacturer coupon as primary, matching the real backend', async () => {
    const { apiRequest } = await loadClient();
    const signup = await apiRequest<{ token: string }>('/signup', {
      method: 'POST',
      body: { username: `coupon-only-${Date.now()}`, password: 'SuperSecret123!' },
    });
    const res = await apiRequest('/insurance/verify-card', {
      method: 'POST',
      token: signup.token,
      body: { bin: '019876' },
    });
    assertContract(res, contracts.verifyCardResponse, 'mock POST /insurance/verify-card');
    expect((res as { insurancePlan: { planType: string; isPrimary: boolean } }).insurancePlan).toMatchObject({
      planType: 'manufacturer_coupon',
      isPrimary: false,
    });
  });
});

describe('mock mode: /orders', () => {
  it('POST pickup returns shippingExpectations: null, matching the real backend', async () => {
    const { apiRequest } = await loadClient();
    const login = await apiRequest<{ token: string }>('/login', { method: 'POST', body: DEMO_USER });
    const prescriptions = await apiRequest<{ prescriptions: Array<{ id: string; refillsRemaining: number }> }>(
      '/prescriptions',
      { token: login.token }
    );
    const rx = prescriptions.prescriptions.find((p) => p.refillsRemaining > 0);
    const res = await apiRequest('/orders', {
      method: 'POST',
      token: login.token,
      body: { prescriptionId: rx!.id, fulfillmentMethod: 'pickup' },
    });
    assertContract(res, contracts.createOrderResponse, 'mock POST /orders (pickup)');
    expect((res as { shippingExpectations: unknown }).shippingExpectations).toBeNull();
  });

  it('POST mail_order returns populated shippingExpectations', async () => {
    const { apiRequest } = await loadClient();
    const login = await apiRequest<{ token: string }>('/login', { method: 'POST', body: DEMO_USER });
    const prescriptions = await apiRequest<{ prescriptions: Array<{ id: string; refillsRemaining: number }> }>(
      '/prescriptions',
      { token: login.token }
    );
    const rx = prescriptions.prescriptions.find((p) => p.refillsRemaining > 0);
    const res = await apiRequest('/orders', {
      method: 'POST',
      token: login.token,
      body: { prescriptionId: rx!.id, fulfillmentMethod: 'mail_order' },
    });
    assertContract(res, contracts.createOrderResponse, 'mock POST /orders (mail_order)');
    expect((res as { shippingExpectations: unknown }).shippingExpectations).not.toBeNull();
  });

  it('GET /orders matches its contract', async () => {
    const { apiRequest } = await loadClient();
    const login = await apiRequest<{ token: string }>('/login', { method: 'POST', body: DEMO_USER });
    const res = await apiRequest('/orders', { token: login.token });
    assertContract(res, contracts.ordersResponse, 'mock GET /orders');
  });
});

describe('mock mode: /profile and /insurance', () => {
  it('GET /profile matches its contract', async () => {
    const { apiRequest } = await loadClient();
    const login = await apiRequest<{ token: string }>('/login', { method: 'POST', body: DEMO_USER });
    const res = await apiRequest('/profile', { token: login.token });
    assertContract(res, contracts.profileResponse, 'mock GET /profile');
  });

  it('GET /insurance matches its contract', async () => {
    const { apiRequest } = await loadClient();
    const login = await apiRequest<{ token: string }>('/login', { method: 'POST', body: DEMO_USER });
    const res = await apiRequest('/insurance', { token: login.token });
    assertContract(res, contracts.insuranceListResponse, 'mock GET /insurance');
  });
});

describe('mock mode: /prescriptions', () => {
  it('matches its contract', async () => {
    const { apiRequest } = await loadClient();
    const login = await apiRequest<{ token: string }>('/login', { method: 'POST', body: DEMO_USER });
    const res = await apiRequest('/prescriptions', { token: login.token });
    assertContract(res, contracts.prescriptionsResponse, 'mock GET /prescriptions');
  });
});
