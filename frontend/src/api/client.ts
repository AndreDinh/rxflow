import {
  DEMO_TOKEN,
  SHIPPING_EXPECTATIONS,
  mockPrescriptions,
  mockOrders,
  mockNotifications,
  seedMockAccount,
  checkBinEligibility,
  type MockOrder,
  type MockAccount,
  type MockInsurancePlan,
} from '../mockData';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';
const MOCK_MODE = import.meta.env.VITE_MOCK_MODE === 'true';

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'DELETE';
  body?: unknown;
  token?: string | null;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

// Simulated network delay so the mock build feels like a real app talking
// to a real server, rather than snapping instantly (which reads as fake).
function delay<T>(value: T, ms = 350): Promise<T> {
  return new Promise((resolve) => setTimeout(() => resolve(value), ms));
}

let sessionOrders: MockOrder[] = [...mockOrders];
let sessionPrescriptions = [...mockPrescriptions];

// Mirrors backend/server.js's `accounts` array + token->account map, so
// sign-up, login, profile, and insurance all behave the same whether the
// app is talking to the real server or running the static mock build.
const sessionAccounts: MockAccount[] = [seedMockAccount];
const sessionTokens = new Map<string, string>([[DEMO_TOKEN, seedMockAccount.id]]);

function accountForToken(token: string | null | undefined): MockAccount {
  const accountId = token ? sessionTokens.get(token) : undefined;
  const account = accountId ? sessionAccounts.find((a) => a.id === accountId) : undefined;
  if (!account) throw new ApiError('Please sign in again.', 401);
  return account;
}

function publicUser(account: MockAccount) {
  return { id: account.id, email: account.username, fullName: account.fullName };
}

/**
 * Handles every request when running the static, no-backend build
 * (VITE_MOCK_MODE=true) used for the GitHub Pages demo. New orders placed
 * during a session are appended to an in-memory array so "Order Refill"
 * still works — it just resets on page reload, same as the real backend
 * resets on restart.
 */
async function mockRequest<T>(path: string, options: RequestOptions): Promise<T> {
  const method = options.method || 'GET';

  if (path === '/login' && method === 'POST') {
    const body = options.body as { email?: string; username?: string; password: string };
    const loginId = (body.username || body.email || '').trim().toLowerCase();
    const account = sessionAccounts.find(
      (a) => a.username.toLowerCase() === loginId && a.password === body.password
    );
    if (account) {
      const token = account.id === seedMockAccount.id ? DEMO_TOKEN : `session-${Date.now()}`;
      sessionTokens.set(token, account.id);
      return delay({ token, user: publicUser(account) }) as Promise<T>;
    }
    throw new ApiError('Invalid email or password.', 401);
  }

  if (path === '/signup' && method === 'POST') {
    const body = options.body as { username: string; password: string };
    const username = (body.username || '').trim();
    if (username.length < 3) {
      throw new ApiError('Choose a username with at least 3 characters.', 400);
    }
    if (!body.password || body.password.length < 8) {
      throw new ApiError('Choose a password with at least 8 characters.', 400);
    }
    if (sessionAccounts.some((a) => a.username.toLowerCase() === username.toLowerCase())) {
      throw new ApiError('An account with that username already exists.', 409);
    }
    const account: MockAccount = {
      id: `patient-${sessionAccounts.length + 1}`,
      username,
      password: body.password,
      fullName: username,
      phone: '',
      costcoMemberId: `COSTCO-${Math.floor(10000000 + Math.random() * 89999999)}`,
      insurancePlans: [],
      eligibility: null,
    };
    sessionAccounts.push(account);
    const token = `session-${Date.now()}`;
    sessionTokens.set(token, account.id);
    return delay({ token, user: publicUser(account) }, 500) as Promise<T>;
  }

  if (path === '/eligibility/check' && method === 'POST') {
    const account = accountForToken(options.token);
    const body = options.body as { bin: string };
    const eligibility = checkBinEligibility(body.bin);
    account.eligibility = eligibility;
    return delay({ eligibility }, 600) as Promise<T>;
  }

  if (path === '/insurance/verify-card' && method === 'POST') {
    const account = accountForToken(options.token);
    const body = options.body as {
      bin: string;
      pcn?: string | null;
      grp?: string | null;
      memberId?: string | null;
    };
    const eligibility = checkBinEligibility(body.bin);
    // Trust the BIN directory's planType, same as the real backend —
    // coupons are never primary insurance.
    const planType = eligibility.planType === 'manufacturer_coupon' ? 'manufacturer_coupon' : 'pharmacy_insurance';
    const hasPrimaryInsurance = account.insurancePlans.some((p) => p.planType === 'pharmacy_insurance' && p.isPrimary);
    const plan: MockInsurancePlan = {
      id: `ins-${account.id}-${account.insurancePlans.length + 1}`,
      planType,
      bin: eligibility.bin,
      pcn: body.pcn || null,
      grp: body.grp || null,
      memberId: body.memberId || null,
      isPrimary: planType === 'pharmacy_insurance' && !hasPrimaryInsurance,
    };
    account.insurancePlans = [...account.insurancePlans, plan];
    account.eligibility = eligibility;
    return delay({ insurancePlan: plan, eligibility }, 400) as Promise<T>;
  }

  if (path === '/prescriptions' && method === 'GET') {
    return delay({ prescriptions: sessionPrescriptions }) as Promise<T>;
  }

  if (path === '/orders' && method === 'GET') {
    return delay({ orders: sessionOrders, shippingExpectations: SHIPPING_EXPECTATIONS }) as Promise<T>;
  }

  if (path === '/orders' && method === 'POST') {
    const body = options.body as { prescriptionId: string; fulfillmentMethod: 'pickup' | 'mail_order' };
    const rx = sessionPrescriptions.find((p) => p.id === body.prescriptionId);
    if (!rx) throw new ApiError('Prescription not found.', 404);
    if (rx.isDeactivated || new Date(rx.expiresAt).getTime() < Date.now() || rx.refillsRemaining <= 0) {
      throw new ApiError('This prescription is not eligible for a refill right now.', 400);
    }
    const newOrder: MockOrder = {
      id: `ord-session-${sessionOrders.length + 1}`,
      prescriptionId: body.prescriptionId,
      status: 'requested',
      fulfillmentMethod: body.fulfillmentMethod,
      carrier: null,
      trackingNumber: null,
      etaShipDate:
        body.fulfillmentMethod === 'mail_order' ? new Date(Date.now() + 9 * 86400000).toISOString() : null,
      requestedAt: new Date().toISOString(),
      medicationName: rx.medicationName,
      pharmacyName: body.fulfillmentMethod === 'mail_order' ? 'Costco Pharmacy Mail Order Center' : 'Costco Pharmacy #482',
      statusBubble: { bubbleLabel: 'Order received', description: "We've got your order and are getting it started." },
      cancellationDetail: null,
    };
    sessionOrders = [newOrder, ...sessionOrders];
    sessionPrescriptions = sessionPrescriptions.map((p) =>
      p.id === rx.id ? { ...p, refillsRemaining: p.refillsRemaining - 1 } : p
    );
    // Matches the real backend: only mail-order requests have a shipping
    // window, so pickup orders get shippingExpectations: null rather than
    // the mail-order figures.
    return delay({
      order: newOrder,
      shippingExpectations: body.fulfillmentMethod === 'mail_order' ? SHIPPING_EXPECTATIONS : null,
    }) as Promise<T>;
  }

  if (path === '/insurance' && method === 'GET') {
    const account = accountForToken(options.token);
    return delay({ insurancePlans: account.insurancePlans }) as Promise<T>;
  }

  if (path === '/notifications' && method === 'GET') {
    return delay({ notifications: mockNotifications }) as Promise<T>;
  }

  if (path === '/profile' && method === 'GET') {
    const account = accountForToken(options.token);
    return delay({
      profile: {
        fullName: account.fullName,
        email: account.username,
        phone: account.phone,
        costcoMemberId: account.costcoMemberId,
        eligibility: account.eligibility,
      },
    }) as Promise<T>;
  }

  if (path === '/config/shipping-expectations' && method === 'GET') {
    return delay({ shippingExpectations: SHIPPING_EXPECTATIONS }) as Promise<T>;
  }

  throw new ApiError('Not found.', 404);
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  if (MOCK_MODE) {
    return mockRequest<T>(path, options);
  }

  const res = await fetch(`${API_BASE}${path}`, {
    method: options.method || 'GET',
    headers: {
      'Content-Type': 'application/json',
      ...(options.token ? { Authorization: `Bearer ${options.token}` } : {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new ApiError(data.error || 'Something went wrong. Please try again.', res.status);
  }

  return data as T;
}