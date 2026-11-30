import crypto from 'node:crypto';

export type RazorpaySubscriptionStatus =
  | 'created' | 'authenticated' | 'active' | 'pending' | 'halted'
  | 'cancelled' | 'completed' | 'expired' | 'paused';

const EVENT_STATUS: Record<string, RazorpaySubscriptionStatus> = {
  'subscription.authenticated': 'authenticated',
  'subscription.activated': 'active',
  'subscription.charged': 'active',
  'subscription.pending': 'pending',
  'subscription.halted': 'halted',
  'subscription.cancelled': 'cancelled',
  'subscription.completed': 'completed',
  'subscription.paused': 'paused',
  'subscription.resumed': 'active'
};

export function verifyRazorpayWebhook(rawBody: Buffer, signature: string, secret: string): boolean {
  if (!secret || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest();
  const received = Buffer.from(signature, 'hex');
  return received.length === expected.length && crypto.timingSafeEqual(received, expected);
}

export function mapRazorpaySubscriptionStatus(eventName: string, providerStatus?: string): RazorpaySubscriptionStatus | null {
  const mapped = EVENT_STATUS[eventName];
  if (mapped) return mapped;
  const allowed: RazorpaySubscriptionStatus[] = ['created','authenticated','active','pending','halted','cancelled','completed','expired','paused'];
  return allowed.includes(providerStatus as RazorpaySubscriptionStatus) ? providerStatus as RazorpaySubscriptionStatus : null;
}

const STATUS_PRIORITY: Record<RazorpaySubscriptionStatus, number> = {
  created: 0, authenticated: 1, pending: 2, active: 3,
  paused: 4, halted: 5, cancelled: 6, completed: 6, expired: 6
};

export function shouldApplyRazorpayEvent(
  currentEventAt: string | null,
  currentStatus: string | null,
  incomingCreatedAt: number | null | undefined,
  incomingStatus: RazorpaySubscriptionStatus
): boolean {
  if (!incomingCreatedAt || !Number.isFinite(incomingCreatedAt)) return true;
  if (!currentEventAt) return true;
  const incomingMs = incomingCreatedAt * 1000;
  const currentMs = Date.parse(currentEventAt);
  if (incomingMs !== currentMs) return incomingMs > currentMs;
  const currentPriority = STATUS_PRIORITY[currentStatus as RazorpaySubscriptionStatus] ?? -1;
  return STATUS_PRIORITY[incomingStatus] >= currentPriority;
}

export function hasProEntitlement(status: string): boolean {
  return status === 'active';
}
