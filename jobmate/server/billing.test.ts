import { createHmac } from 'node:crypto';
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { hasProEntitlement, mapRazorpaySubscriptionStatus, shouldApplyRazorpayEvent, verifyRazorpayWebhook } from './billing.js';

test('accepts a valid HMAC signature over the exact raw body', () => {
  const body = Buffer.from('{"event":"subscription.activated"}');
  const secret = 'test-webhook-secret';
  const signature = createHmac('sha256', secret).update(body).digest('hex');
  assert.equal(verifyRazorpayWebhook(body, signature, secret), true);
  assert.equal(verifyRazorpayWebhook(Buffer.from(body.toString() + ' '), signature, secret), false);
  assert.equal(verifyRazorpayWebhook(body, signature, 'wrong-secret'), false);
});

test('maps subscription lifecycle events and does not grant access on authorisation alone', () => {
  assert.equal(mapRazorpaySubscriptionStatus('subscription.authenticated'), 'authenticated');
  assert.equal(mapRazorpaySubscriptionStatus('subscription.activated'), 'active');
  assert.equal(mapRazorpaySubscriptionStatus('subscription.halted'), 'halted');
  assert.equal(mapRazorpaySubscriptionStatus('unknown.event', 'active'), 'active');
  assert.equal(mapRazorpaySubscriptionStatus('unknown.event', 'unexpected'), null);
  assert.equal(hasProEntitlement('authenticated'), false);
  assert.equal(hasProEntitlement('active'), true);
  assert.equal(hasProEntitlement('halted'), false);
});

test('does not allow an older webhook event to overwrite newer subscription state', () => {
  const current = '2026-11-30T10:00:00.000Z';
  assert.equal(shouldApplyRazorpayEvent(current, 'authenticated', 1796032801, 'active'), true);
  assert.equal(shouldApplyRazorpayEvent(current, 'active', 1796032799, 'authenticated'), false);
  assert.equal(shouldApplyRazorpayEvent(current, 'active', 1796032800, 'authenticated'), false);
  assert.equal(shouldApplyRazorpayEvent(current, 'authenticated', 1796032800, 'active'), true);
  assert.equal(shouldApplyRazorpayEvent(null, null, 1796032799, 'active'), true);
});
