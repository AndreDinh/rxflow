import { describe, it, expect, beforeAll } from 'vitest';

const request = require('supertest');
const app = require('../server');
const { assertContract, contracts } = require('../../contracts/apiContracts');

// These tests drive the real Express app in-process via supertest — no
// port is bound, and nothing here is mocked. They exist to catch the
// exact class of bug that's easy to introduce and hard to notice: the
// backend works fine when you curl it directly, but a field the
// frontend expects has been renamed, dropped, or made conditional.
// Every response is checked against contracts/apiContracts.js, the same
// contract file frontend/test/api/client.test.ts checks the mock
// implementation against.

const DEMO_USER = { username: 'patient@rxflow.demo', password: 'DemoPass123!' };

describe('POST /api/login', () => {
  it('logs in the seeded demo account and matches the login contract', async () => {
    const res = await request(app).post('/api/login').send(DEMO_USER);
    expect(res.status).toBe(200);
    assertContract(res.body, contracts.loginResponse, 'POST /api/login');
    expect(res.body.user.email).toBe(DEMO_USER.username);
  });

  it('rejects an incorrect password', async () => {
    const res = await request(app).post('/api/login').send({ username: DEMO_USER.username, password: 'wrong' });
    expect(res.status).toBe(401);
  });
});

describe('POST /api/signup', () => {
  it('creates a new account and matches the signup contract', async () => {
    const res = await request(app)
      .post('/api/signup')
      .send({ username: `new-patient-${Date.now()}`, password: 'SuperSecret123!' });
    expect(res.status).toBe(201);
    assertContract(res.body, contracts.signupResponse, 'POST /api/signup');
  });

  it('rejects a password under 8 characters', async () => {
    const res = await request(app).post('/api/signup').send({ username: `short-pw-${Date.now()}`, password: 'short' });
    expect(res.status).toBe(400);
  });

  it('rejects a duplicate username', async () => {
    const username = `dupe-${Date.now()}`;
    await request(app).post('/api/signup').send({ username, password: 'SuperSecret123!' });
    const res = await request(app).post('/api/signup').send({ username, password: 'SuperSecret123!' });
    expect(res.status).toBe(409);
  });
});

describe('authenticated endpoints', () => {
  let token;

  beforeAll(async () => {
    const res = await request(app).post('/api/login').send(DEMO_USER);
    token = res.body.token;
  });

  it('rejects requests with no token', async () => {
    const res = await request(app).get('/api/prescriptions');
    expect(res.status).toBe(401);
  });

  it('GET /api/prescriptions matches its contract', async () => {
    const res = await request(app).get('/api/prescriptions').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    assertContract(res.body, contracts.prescriptionsResponse, 'GET /api/prescriptions');
    expect(res.body.prescriptions.length).toBeGreaterThan(0);
  });

  it('GET /api/orders matches its contract, including enriched status/cancellation glossaries', async () => {
    const res = await request(app).get('/api/orders').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    assertContract(res.body, contracts.ordersResponse, 'GET /api/orders');
    const cancelled = res.body.orders.find((o) => o.status === 'cancelled');
    expect(cancelled.cancellationDetail).toBeTruthy();
  });

  it('POST /api/orders (pickup) returns shippingExpectations: null', async () => {
    const prescriptions = await request(app).get('/api/prescriptions').set('Authorization', `Bearer ${token}`);
    const rx = prescriptions.body.prescriptions.find(
      (p) => p.refillsRemaining > 0 && !p.isDeactivated && new Date(p.expiresAt) > new Date()
    );
    const res = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ prescriptionId: rx.id, fulfillmentMethod: 'pickup' });
    expect(res.status).toBe(201);
    assertContract(res.body, contracts.createOrderResponse, 'POST /api/orders (pickup)');
    expect(res.body.shippingExpectations).toBeNull();
  });

  it('POST /api/orders (mail_order) returns populated shippingExpectations', async () => {
    const prescriptions = await request(app).get('/api/prescriptions').set('Authorization', `Bearer ${token}`);
    const rx = prescriptions.body.prescriptions.find(
      (p) => p.refillsRemaining > 0 && !p.isDeactivated && new Date(p.expiresAt) > new Date()
    );
    const res = await request(app)
      .post('/api/orders')
      .set('Authorization', `Bearer ${token}`)
      .send({ prescriptionId: rx.id, fulfillmentMethod: 'mail_order' });
    expect(res.status).toBe(201);
    assertContract(res.body, contracts.createOrderResponse, 'POST /api/orders (mail_order)');
    expect(res.body.shippingExpectations).not.toBeNull();
  });

  it('GET /api/insurance matches its contract', async () => {
    const res = await request(app).get('/api/insurance').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    assertContract(res.body, contracts.insuranceListResponse, 'GET /api/insurance');
  });

  it('GET /api/profile matches its contract', async () => {
    const res = await request(app).get('/api/profile').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    assertContract(res.body, contracts.profileResponse, 'GET /api/profile');
  });

  it('GET /api/drugs matches its contract and searches by name', async () => {
    const res = await request(app).get('/api/drugs').query({ q: 'metformin' }).set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    assertContract(res.body, contracts.drugsResponse, 'GET /api/drugs');
    expect(res.body.drugs.length).toBeGreaterThan(0);
  });
});

describe('POST /api/eligibility/check', () => {
  let token;

  beforeAll(async () => {
    const res = await request(app).post('/api/login').send(DEMO_USER);
    token = res.body.token;
  });

  it('matches the eligibility contract for a recognized BIN', async () => {
    const res = await request(app)
      .post('/api/eligibility/check')
      .set('Authorization', `Bearer ${token}`)
      .send({ bin: '610014' });
    expect(res.status).toBe(200);
    assertContract(res.body, contracts.eligibilityCheckResponse, 'POST /api/eligibility/check');
    expect(res.body.eligibility.mailOrderEligible).toBe(true);
  });
});

describe('POST /api/insurance/verify-card', () => {
  let token;

  beforeAll(async () => {
    const res = await request(app).post('/api/signup').send({
      username: `verify-card-${Date.now()}`,
      password: 'SuperSecret123!',
    });
    token = res.body.token;
  });

  it('saves a pharmacy insurance plan as primary', async () => {
    const res = await request(app)
      .post('/api/insurance/verify-card')
      .set('Authorization', `Bearer ${token}`)
      .send({ bin: '610014', pcn: 'RXBIN', grp: 'GRP4021', memberId: 'MEMBER-1' });
    expect(res.status).toBe(201);
    assertContract(res.body, contracts.verifyCardResponse, 'POST /api/insurance/verify-card');
    expect(res.body.insurancePlan.planType).toBe('pharmacy_insurance');
    expect(res.body.insurancePlan.isPrimary).toBe(true);
  });

  it('never marks a manufacturer coupon as primary, even for a brand-new account', async () => {
    const signup = await request(app).post('/api/signup').send({
      username: `coupon-only-${Date.now()}`,
      password: 'SuperSecret123!',
    });
    const res = await request(app)
      .post('/api/insurance/verify-card')
      .set('Authorization', `Bearer ${signup.body.token}`)
      .send({ bin: '019876' });
    expect(res.status).toBe(201);
    assertContract(res.body, contracts.verifyCardResponse, 'POST /api/insurance/verify-card (coupon)');
    expect(res.body.insurancePlan.planType).toBe('manufacturer_coupon');
    expect(res.body.insurancePlan.isPrimary).toBe(false);
  });

  it('decides planType from the BIN directory, not from anything the client sends', async () => {
    const res = await request(app)
      .post('/api/insurance/verify-card')
      .set('Authorization', `Bearer ${token}`)
      // Client claims a coupon BIN is somehow still worth treating as
      // primary insurance — the server must ignore that and decide for
      // itself from the BIN.
      .send({ bin: '019876', pcn: 'FAKE', grp: 'FAKE', memberId: 'FAKE-1' });
    expect(res.body.insurancePlan.planType).toBe('manufacturer_coupon');
    expect(res.body.insurancePlan.isPrimary).toBe(false);
  });
});

describe('POST /api/insurance/scan-card', () => {
  let token;

  beforeAll(async () => {
    const res = await request(app).post('/api/login').send(DEMO_USER);
    token = res.body.token;
  });

  it('rejects a request with no image', async () => {
    const res = await request(app).post('/api/insurance/scan-card').set('Authorization', `Bearer ${token}`).send({});
    expect(res.status).toBe(400);
  });

  it('returns a clean 500 instead of crashing the server on garbage image data', async () => {
    const res = await request(app)
      .post('/api/insurance/scan-card')
      .set('Authorization', `Bearer ${token}`)
      .send({ imageBase64: 'not-a-real-image' });
    expect(res.status).toBe(500);

    // The server must still be alive and answering other requests —
    // this is the regression test for the tesseract.js errorHandler fix
    // documented in backend/tesseract.js.
    const health = await request(app).get('/health');
    expect(health.status).toBe(200);
  });
});

describe('GET /health', () => {
  it('reports ok', async () => {
    const res = await request(app).get('/health');
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
  });
});
