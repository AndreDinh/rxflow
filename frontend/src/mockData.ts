// Static stand-in for the real backend, used only when building the
// no-server demo (VITE_MOCK_MODE=true) that ships alongside the GitHub
// Pages docs. Mirrors backend/server.js's seeded data and glossary
// exactly, so the static demo looks identical to running the real thing.
// Everything here lives only in the browser tab's memory — a page reload
// resets it, same as restarting the real backend would.

export const PATIENT_STATUS_GLOSSARY: Record<string, { bubbleLabel: string; description: string }> = {
    requested: { bubbleLabel: 'Order received', description: "We've got your order and are getting it started." },
    data_entry: {
        bubbleLabel: 'In process',
        description:
            "We're entering your order into our system and billing your insurance. This step usually " +
            "goes quickly — if your insurance needs anything extra from your doctor, we'll flag it here " +
            'before it goes any further.',
    },
    data_verification: {
        bubbleLabel: 'Pharmacist review',
        description:
            'Your insurance has been billed. A pharmacist is now checking that this prescription is ' +
            'safe and correct for you before we fill it.',
    },
    preparing: { bubbleLabel: 'Preparing your order', description: "We're filling and packaging your medication now." },
    ready: { bubbleLabel: 'Ready for pickup', description: 'Your order is ready to pick up at the pharmacy counter.' },
    shipped: { bubbleLabel: 'Shipped', description: "It's on its way. Use the tracking number below to follow it." },
    delivered: { bubbleLabel: 'Delivered', description: 'Your order has been delivered.' },
    collected: { bubbleLabel: 'Picked up', description: "You've picked this order up. All done." },
    prior_auth_required: {
        bubbleLabel: 'Insurance review needed',
        description:
            "While billing your insurance, we found out your plan needs your doctor to confirm this " +
            "medication is medically necessary before they'll cover it. This happens before a pharmacist " +
            "reviews your order, and it's routine — not a problem with your prescription. We reach out to " +
            "your doctor's office directly, so you usually don't need to do anything. If it's been a few " +
            "business days, it can help to call your doctor's office and your insurance to check on it.",
    },
    on_hold: {
        bubbleLabel: 'On hold',
        description:
            'While billing your insurance, your pharmacy paused this order to double-check something ' +
            "before a pharmacist reviews it. We'll follow up shortly with more detail.",
    },
    cancelled: { bubbleLabel: 'Cancelled', description: 'This order was cancelled. See the reason below.' },
};

export const CANCELLATION_REASON_GLOSSARY: Record<string, { label: string; description: string }> = {
    refill_too_early: {
        label: "It's too early for a refill",
        description:
            "Based on your last fill date, it's not time for a refill yet. You'll be able to " +
            "request it again once you're within the refill window.",
    },
    doctor_contact_needed: {
        label: 'We need to hear from your doctor',
        description:
            "We couldn't get the confirmation we needed from your doctor's office to fill this " +
            "safely. Please reach out to your doctor's office directly, or contact your pharmacy.",
    },
    insurance_issue: {
        label: 'An insurance issue came up',
        description:
            "Your insurance didn't approve coverage for this order. Contact your insurance provider " +
            'or your pharmacy to sort out what happened.',
    },
    out_of_stock: {
        label: 'Temporarily out of stock',
        description:
            "We don't have this medication in stock right now. We can transfer your prescription " +
            "to another location or notify you when it's back.",
    },
    patient_requested: {
        label: 'Cancelled at your request',
        description: 'This order was cancelled because you (or someone on your behalf) asked us to.',
    },
    other: { label: 'Cancelled', description: 'Contact your pharmacy for details on why this order was cancelled.' },
};

export const SHIPPING_EXPECTATIONS = {
    processingDaysMin: 1,
    processingDaysMax: 4,
    shippingDaysMin: 6,
    shippingDaysMax: 10,
    totalDaysMin: 7,
    totalDaysMax: 10,
    summary:
        "Mail-order prescriptions typically take 7-10 days total: 1-4 business days " +
        "for us to review and fill your order, then 6-10 days for standard shipping. " +
        "It's convenient, but getting medication safely to you does take a little time.",
};

export const DEMO_USER = {
    id: 'patient-1',
    email: 'patient@rxflow.demo',
    password: 'DemoPass123!',
    fullName: 'Jordan Blake',
    phone: '+15555550142',
    costcoMemberId: 'COSTCO-88214019',
};
export const DEMO_TOKEN = 'demo-session-token';

export interface MockPrescription {
    id: string;
    medicationName: string;
    rxNumber: string;
    quantity: string;
    status: string;
    issuedAt: string;
    expiresAt: string;
    refillsAuthorized: number;
    refillsRemaining: number;
    daysSupply: number | null;
    isControlledSubstance: boolean;
    controlledSchedule: string | null;
    isDeactivated: boolean;
    deactivatedReason: string | null;
}

export interface MockOrder {
    id: string;
    prescriptionId: string;
    status: string;
    fulfillmentMethod: 'pickup' | 'mail_order';
    carrier: string | null;
    trackingNumber: string | null;
    etaShipDate: string | null;
    requestedAt: string;
    medicationName: string;
    pharmacyName: string;
    statusBubble: { bubbleLabel: string; description: string } | null;
    cancellationDetail: { label: string; description: string } | null;
}

const RETAIL_PHARMACY = 'Costco Pharmacy #482';
const MAIL_PHARMACY = 'Costco Pharmacy Mail Order Center';

let rxSeq = 1;
let orderSeq = 1;
function nextRxNumber() {
    return `RX-${(100000 + rxSeq++).toString(36).toUpperCase()}`;
}

function buildDemo(opts: {
    medicationName: string;
    quantity: string;
    fulfillmentMethod: 'pickup' | 'mail_order';
    pharmacyName: string;
    status: string;
    isControlled?: boolean;
    schedule?: string | null;
    daysSupply?: number;
    extra?: Partial<MockOrder>;
}): { rx: MockPrescription; order: MockOrder } {
    const prescriptionId = `rx-${rxSeq}`;
    const rxNumber = nextRxNumber();
    const rx: MockPrescription = {
        id: prescriptionId,
        medicationName: opts.medicationName,
        rxNumber,
        quantity: opts.quantity,
        status: 'issued',
        issuedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 28 * 86400000).toISOString(),
        refillsAuthorized: 3,
        refillsRemaining: 3,
        daysSupply: opts.daysSupply ?? 30,
        isControlledSubstance: !!opts.isControlled,
        controlledSchedule: opts.schedule ?? null,
        isDeactivated: false,
        deactivatedReason: null,
    };

    const orderId = `ord-${orderSeq++}`;
    const order: MockOrder = {
        id: orderId,
        prescriptionId,
        status: opts.status,
        fulfillmentMethod: opts.fulfillmentMethod,
        carrier: null,
        trackingNumber: null,
        etaShipDate: opts.fulfillmentMethod === 'mail_order' ? new Date(Date.now() + 9 * 86400000).toISOString() : null,
        requestedAt: new Date().toISOString(),
        medicationName: opts.medicationName,
        pharmacyName: opts.pharmacyName,
        statusBubble: PATIENT_STATUS_GLOSSARY[opts.status] || null,
        cancellationDetail: null,
        ...opts.extra,
    };

    return { rx, order };
}

const demoPairs = [
    buildDemo({ medicationName: 'Amoxicillin 500mg', quantity: '21 capsules', fulfillmentMethod: 'pickup', pharmacyName: RETAIL_PHARMACY, status: 'requested', daysSupply: 7 }),
    buildDemo({ medicationName: 'Losartan 50mg', quantity: '30 tablets', fulfillmentMethod: 'mail_order', pharmacyName: MAIL_PHARMACY, status: 'data_entry' }),
    buildDemo({ medicationName: 'Metformin 1000mg', quantity: '60 tablets', fulfillmentMethod: 'mail_order', pharmacyName: MAIL_PHARMACY, status: 'data_verification' }),
    buildDemo({ medicationName: 'Levothyroxine 75mcg', quantity: '30 tablets', fulfillmentMethod: 'pickup', pharmacyName: RETAIL_PHARMACY, status: 'preparing' }),
    buildDemo({ medicationName: 'Omeprazole 20mg', quantity: '30 capsules', fulfillmentMethod: 'pickup', pharmacyName: RETAIL_PHARMACY, status: 'ready' }),
    buildDemo({
        medicationName: 'Atorvastatin 40mg',
        quantity: '90 tablets',
        fulfillmentMethod: 'mail_order',
        pharmacyName: MAIL_PHARMACY,
        status: 'shipped',
        daysSupply: 90,
        extra: { carrier: 'ups', trackingNumber: '1Z999AA10123456784' },
    }),
    buildDemo({
        medicationName: 'Sertraline 50mg',
        quantity: '90 tablets',
        fulfillmentMethod: 'mail_order',
        pharmacyName: MAIL_PHARMACY,
        status: 'delivered',
        daysSupply: 90,
        extra: { carrier: 'usps', trackingNumber: '9400111899223197428492' },
    }),
    buildDemo({ medicationName: 'Amlodipine 5mg', quantity: '30 tablets', fulfillmentMethod: 'pickup', pharmacyName: RETAIL_PHARMACY, status: 'collected' }),
    buildDemo({
        medicationName: 'Humira Pen 40mg/0.4mL',
        quantity: '2 pens',
        fulfillmentMethod: 'mail_order',
        pharmacyName: MAIL_PHARMACY,
        status: 'prior_auth_required',
        daysSupply: 28,
    }),
    buildDemo({ medicationName: 'Warfarin 5mg', quantity: '30 tablets', fulfillmentMethod: 'pickup', pharmacyName: RETAIL_PHARMACY, status: 'on_hold' }),
    buildDemo({
        medicationName: 'Ozempic 0.5mg',
        quantity: '30 tablets',
        fulfillmentMethod: 'pickup',
        pharmacyName: RETAIL_PHARMACY,
        status: 'cancelled',
        extra: {
            cancellationDetail: CANCELLATION_REASON_GLOSSARY.out_of_stock,
        },
    }),
];

export const mockPrescriptions: MockPrescription[] = [
    ...demoPairs.map((p) => p.rx),
    {
        id: `rx-${rxSeq + 1}`,
        medicationName: 'Lorazepam 1mg',
        rxNumber: nextRxNumber(),
        quantity: '10 tablets',
        status: 'issued',
        issuedAt: new Date().toISOString(),
        expiresAt: new Date(Date.now() + 28 * 86400000).toISOString(),
        refillsAuthorized: 0,
        refillsRemaining: 0,
        daysSupply: null,
        isControlledSubstance: true,
        controlledSchedule: 'IV',
        isDeactivated: false,
        deactivatedReason: null,
    },
];

export const mockOrders: MockOrder[] = demoPairs.map((p) => p.order);

export const mockInsurancePlans = [
    { id: 'ins-1', planType: 'pharmacy_insurance' as const, bin: '610014', pcn: 'RXBIN', grp: 'GRP4021', memberId: 'MEMBER-90441207', isPrimary: true },
    { id: 'ins-2', planType: 'manufacturer_coupon' as const, bin: '019876', pcn: null, grp: null, memberId: 'COUPON-55219', isPrimary: false },
];

export const mockNotifications = [
    {
        id: 'notif-1',
        channel: 'sms',
        notificationType: 'cancellation',
        body: `Your RxFlow order for Ozempic 0.5mg has been cancelled. ${CANCELLATION_REASON_GLOSSARY.out_of_stock.label}: ${CANCELLATION_REASON_GLOSSARY.out_of_stock.description}`,
        createdAt: new Date().toISOString(),
    },
    {
        id: 'notif-2',
        channel: 'sms',
        notificationType: 'prior_auth_required',
        body: `Your order for Humira Pen 40mg/0.4mL needs prior authorization before we can fill it. ${PATIENT_STATUS_GLOSSARY.prior_auth_required.description}`,
        createdAt: new Date().toISOString(),
    },
];