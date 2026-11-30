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

export function shouldApplyRazorpayEvent(currentEventAt: string | null, incomingCreatedAt: number | null | undefined): boolean {
  if (!incomingCreatedAt || !Number.isFinite(incomingCreatedAt)) return true;
  if (!currentEventAt) return true;
  return incomingCreatedAt * 1000 >= Date.parse(currentEventAt);
}

export function hasProEntitlement(status: string): boolean {
  return status === 'active';
}
