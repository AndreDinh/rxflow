import {
  DEMO_USER,
  DEMO_TOKEN,
  SHIPPING_EXPECTATIONS,
  mockPrescriptions,
  mockOrders,
  mockInsurancePlans,
  mockNotifications,
  type MockOrder,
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
    const body = options.body as { email: string; password: string };
    if (body.email === DEMO_USER.email && body.password === DEMO_USER.password) {
      return delay({
        token: DEMO_TOKEN,
        user: { id: DEMO_USER.id, email: DEMO_USER.email, fullName: DEMO_USER.fullName },
      }) as Promise<T>;
    }
    throw new ApiError('Invalid email or password.', 401);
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
    return delay({ order: newOrder, shippingExpectations: SHIPPING_EXPECTATIONS }) as Promise<T>;
  }

  if (path === '/insurance' && method === 'GET') {
    return delay({ insurancePlans: mockInsurancePlans }) as Promise<T>;
  }

  if (path === '/notifications' && method === 'GET') {
    return delay({ notifications: mockNotifications }) as Promise<T>;
  }

  if (path === '/profile' && method === 'GET') {
    return delay({
      profile: {
        fullName: DEMO_USER.fullName,
        email: DEMO_USER.email,
        phone: DEMO_USER.phone,
        costcoMemberId: DEMO_USER.costcoMemberId,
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