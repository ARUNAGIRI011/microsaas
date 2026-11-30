import { Router } from 'express';
import { z } from 'zod';
import crypto from 'node:crypto';
import { mapRazorpaySubscriptionStatus, shouldApplyRazorpayEvent, verifyRazorpayWebhook } from './billing.js';
import multer from 'multer';
import { supabaseAdmin } from './supabase.js';
import { requireAuth, requireWorkspace, requireWorkspaceAdmin } from './middleware.js';

export const api = Router();
export const webhooks = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 15 * 1024 * 1024 } });
const resumeSchema = z.object({
  name: z.string().max(160).default(''), email: z.string().max(254).default(''),
  phone: z.string().max(40).default(''), city: z.string().max(120).default(''),
  headline: z.string().max(220).default(''), summary: z.string().max(5000).default(''),
  skills: z.string().max(5000).default(''), experience: z.string().max(12000).default(''),
  education: z.string().max(5000).default(''), projects: z.string().max(8000).default(''),
  certifications: z.string().max(4000).default('')
});
const applicationSchema = z.object({
  company: z.string().trim().min(1).max(180), role: z.string().trim().min(1).max(180),
  location: z.string().max(180).optional().default(''), source: z.string().max(80).optional().default('Other'),
  url: z.string().url().max(2048).or(z.literal('')).optional().default(''),
  followUp: z.string().date().or(z.literal('')).optional().default(''),
  notes: z.string().max(5000).optional().default('')
});
const stageSchema = z.enum(['Saved','Preparing','Applied','Assessment','Interview','Offer','Rejected','Withdrawn']);
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

api.use(requireAuth);

api.post('/bootstrap', async (req, res, next) => {
  try {
    const user = req.user!;
    const { data: membership, error: membershipError } = await supabaseAdmin.from('workspace_members')
      .select('workspace_id,role').eq('user_id', user.id)
      .order('created_at', { ascending: true }).limit(1).maybeSingle();
    if (membershipError) throw membershipError;

    let workspaceData: { id: string; name: string; slug: string; workspace_type: string };
    let role: string;
    if (membership) {
      const { data: existingWorkspace, error: workspaceReadError } = await supabaseAdmin.from('workspaces')
        .select('id,name,slug,workspace_type').eq('id', membership.workspace_id).single();
      if (workspaceReadError) throw workspaceReadError;
      workspaceData = existingWorkspace;
      role = membership.role;
    } else {
      const suffix = user.id.replaceAll('-', '').slice(0, 8);
      const { data: newWorkspace, error: workspaceError } = await supabaseAdmin.from('workspaces')
        .insert({ name: 'My JobMate Workspace', slug: 'jobmate-' + suffix, workspace_type: 'personal', created_by: user.id })
        .select('id,name,slug,workspace_type').single();
      if (workspaceError) throw workspaceError;
      const { error: memberError } = await supabaseAdmin.from('workspace_members')
        .insert({ workspace_id: newWorkspace.id, user_id: user.id, role: 'owner' });
      if (memberError) throw memberError;
      workspaceData = newWorkspace;
      role = 'owner';
    }

    const { error: profileError } = await supabaseAdmin.from('profiles').upsert({
      user_id: user.id, email: user.email ?? null, updated_at: new Date().toISOString()
    }, { onConflict: 'user_id' });
    if (profileError) throw profileError;
    res.json({ user: { id: user.id, email: user.email }, workspace: { ...workspaceData, role }, role });
  } catch (error) { next(error); }
});

api.get('/workspaces', async (req, res, next) => {
  try {
    const { data: memberships, error: membershipError } = await supabaseAdmin.from('workspace_members')
      .select('workspace_id,role').eq('user_id', req.user!.id).order('created_at');
    if (membershipError) throw membershipError;
    const workspaceIds = (memberships ?? []).map(row => row.workspace_id);
    const { data: workspaceRows, error: workspaceError } = workspaceIds.length
      ? await supabaseAdmin.from('workspaces').select('id,name,slug,workspace_type').in('id', workspaceIds)
      : { data: [], error: null };
    if (workspaceError) throw workspaceError;
    const workspaceMap = new Map((workspaceRows ?? []).map(row => [row.id, row]));
    res.json({ workspaces: (memberships ?? []).map(row => ({ ...workspaceMap.get(row.workspace_id), role: row.role })) });
  } catch (error) { next(error); }
});

api.post('/workspaces', async (req, res, next) => {
  try {
    const body = z.object({ name: z.string().trim().min(2).max(100), workspaceType: z.enum(['personal','career_center']).default('career_center') }).parse(req.body);
    const { data: workspace, error } = await supabaseAdmin.from('workspaces')
      .insert({ name: body.name, slug: 'jm-' + crypto.randomUUID().slice(0, 8), workspace_type: body.workspaceType, created_by: req.user!.id })
      .select('id,name,slug,workspace_type').single();
    if (error) throw error;
    const { error: memberError } = await supabaseAdmin.from('workspace_members')
      .insert({ workspace_id: workspace.id, user_id: req.user!.id, role: 'owner' });
    if (memberError) throw memberError;
    res.status(201).json({ workspace: { ...workspace, role: 'owner' } });
  } catch (error) { next(error); }
});


api.get('/workspaces/members', requireWorkspace, async (req, res, next) => {
  try {
    const { data: members, error } = await supabaseAdmin.from('workspace_members')
      .select('user_id,role,created_at').eq('workspace_id', req.workspaceId!).order('created_at');
    if (error) throw error;
    const ids = (members ?? []).map(member => member.user_id);
    const { data: profiles, error: profileError } = ids.length
      ? await supabaseAdmin.from('profiles').select('user_id,email,full_name').in('user_id', ids)
      : { data: [], error: null };
    if (profileError) throw profileError;
    const profileMap = new Map((profiles ?? []).map(profile => [profile.user_id, profile]));
    res.json({ members: (members ?? []).map(member => ({
      userId: member.user_id, role: member.role,
      email: profileMap.get(member.user_id)?.email ?? '',
      fullName: profileMap.get(member.user_id)?.full_name ?? ''
    })) });
  } catch (error) { next(error); }
});

api.post('/workspaces/invite', requireWorkspace, requireWorkspaceAdmin, async (req, res, next) => {
  try {
    const body = z.object({
      email: z.string().trim().email().max(254),
      role: z.enum(['admin','counsellor','member']).default('member')
    }).parse(req.body);
    const redirectTo = process.env.SUPABASE_INVITE_REDIRECT_URL;
    const invite = await supabaseAdmin.auth.admin.inviteUserByEmail(
      body.email,
      redirectTo ? { redirectTo } : undefined
    );
    if (invite.error) {
      return res.status(409).json({ error: 'invite_failed', message: invite.error.message });
    }
    const invitedUser = invite.data.user;
    if (!invitedUser) return res.status(502).json({ error: 'invite_user_missing' });
    const { error: profileError } = await supabaseAdmin.from('profiles').upsert({
      user_id: invitedUser.id, email: body.email, updated_at: new Date().toISOString()
    }, { onConflict: 'user_id' });
    if (profileError) throw profileError;
    const { error: memberError } = await supabaseAdmin.from('workspace_members').insert({
      workspace_id: req.workspaceId!, user_id: invitedUser.id, role: body.role
    });
    if (memberError) throw memberError;
    res.status(201).json({ invited: true, email: body.email, role: body.role });
  } catch (error) { next(error); }
});

api.delete('/workspaces/members/:userId', requireWorkspace, requireWorkspaceAdmin, async (req, res, next) => {
  try {
    if (req.params.userId === req.user!.id) {
      return res.status(400).json({ error: 'cannot_remove_self', message: 'Workspace owners and admins cannot remove their own membership here.' });
    }
    const { data: member, error: readError } = await supabaseAdmin.from('workspace_members')
      .select('role').eq('workspace_id', req.workspaceId!).eq('user_id', req.params.userId).maybeSingle();
    if (readError) throw readError;
    if (!member) return res.status(404).json({ error: 'workspace_member_not_found' });
    if (member.role === 'owner') return res.status(400).json({ error: 'cannot_remove_owner' });
    const { error } = await supabaseAdmin.from('workspace_members').delete()
      .eq('workspace_id', req.workspaceId!).eq('user_id', req.params.userId);
    if (error) throw error;
    res.json({ removed: true });
  } catch (error) { next(error); }
});

api.get('/resume', requireWorkspace, async (req, res, next) => {
  try {
    const { data, error } = await supabaseAdmin.from('resumes').select('id,title,content,storage_path,updated_at')
      .eq('workspace_id', req.workspaceId!).eq('user_id', req.user!.id)
      .order('updated_at', { ascending: false }).limit(1).maybeSingle();
    if (error) throw error;
    res.json({ resume: data?.content ?? null, resumeId: data?.id ?? null, fileUploaded: Boolean(data?.storage_path), fileName: data?.storage_path?.split('/').pop() ?? null, updatedAt: data?.updated_at ?? null });
  } catch (error) { next(error); }
});

api.put('/resume', requireWorkspace, async (req, res, next) => {
  try {
    const content = resumeSchema.parse(req.body);
    const { data: existing, error: readError } = await supabaseAdmin.from('resumes').select('id')
      .eq('workspace_id', req.workspaceId!).eq('user_id', req.user!.id).limit(1).maybeSingle();
    if (readError) throw readError;
    const payload = { workspace_id: req.workspaceId!, user_id: req.user!.id, title: content.name || 'My Resume', content, updated_at: new Date().toISOString() };
    const result = existing
      ? await supabaseAdmin.from('resumes').update(payload).eq('id', existing.id).select('id,content,updated_at').single()
      : await supabaseAdmin.from('resumes').insert(payload).select('id,content,updated_at').single();
    if (result.error) throw result.error;
    res.json({ resume: result.data.content, resumeId: result.data.id, updatedAt: result.data.updated_at });
  } catch (error) { next(error); }
});


api.post('/resume/upload', requireWorkspace, upload.single('resume'), async (req, res, next) => {
  try {
    const file = req.file;
    if (!file) return res.status(400).json({ error: 'resume_file_required', message: 'Choose a PDF, DOC or DOCX file.' });
    const allowedTypes = ['application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
    const isPdf = file.buffer.subarray(0, 5).toString('ascii') === '%PDF-';
    const isLegacyDoc = file.buffer.subarray(0, 8).equals(Buffer.from([0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1]));
    const isDocx = file.buffer.subarray(0, 4).equals(Buffer.from([0x50,0x4b,0x03,0x04]));
    const validSignature = (file.mimetype === 'application/pdf' && isPdf)
      || (file.mimetype === 'application/msword' && isLegacyDoc)
      || (file.mimetype === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' && isDocx);
    if (!allowedTypes.includes(file.mimetype) || !validSignature) return res.status(415).json({ error: 'unsupported_file_type', message: 'File content must match a PDF, DOC or DOCX file.' });

    const { data: activeSubscription, error: subscriptionError } = await supabaseAdmin.from('subscriptions')
      .select('plan_code,status').eq('workspace_id', req.workspaceId!).eq('status','active')
      .order('updated_at', { ascending: false }).limit(1).maybeSingle();
    if (subscriptionError) throw subscriptionError;
    if (activeSubscription?.plan_code !== 'pro_monthly') {
      return res.status(402).json({ error: 'pro_plan_required', message: 'Private resume file storage is a JobMate Pro feature.' });
    }

    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_').slice(-100) || 'resume-file';
    const storagePath = req.workspaceId + '/' + req.user!.id + '/' + crypto.randomUUID() + '-' + safeName;
    const { error: storageError } = await supabaseAdmin.storage.from('jobmate-resumes')
      .upload(storagePath, file.buffer, { contentType: file.mimetype, upsert: false });
    if (storageError) throw storageError;

    const { data: existing, error: readError } = await supabaseAdmin.from('resumes').select('id,storage_path')
      .eq('workspace_id', req.workspaceId!).eq('user_id', req.user!.id).maybeSingle();
    if (readError) {
      await supabaseAdmin.storage.from('jobmate-resumes').remove([storagePath]);
      throw readError;
    }
    const result = existing
      ? await supabaseAdmin.from('resumes').update({ storage_path: storagePath, updated_at: new Date().toISOString() }).eq('id', existing.id)
      : await supabaseAdmin.from('resumes').insert({ workspace_id: req.workspaceId!, user_id: req.user!.id, title: 'My Resume', content: {}, storage_path: storagePath });
    if (result.error) {
      await supabaseAdmin.storage.from('jobmate-resumes').remove([storagePath]);
      throw result.error;
    }
    if (existing?.storage_path) await supabaseAdmin.storage.from('jobmate-resumes').remove([existing.storage_path]);
    res.status(201).json({ uploaded: true, fileName: safeName });
  } catch (error) { next(error); }
});

api.get('/resume/file-url', requireWorkspace, async (req, res, next) => {
  try {
    const { data, error } = await supabaseAdmin.from('resumes').select('storage_path')
      .eq('workspace_id', req.workspaceId!).eq('user_id', req.user!.id).maybeSingle();
    if (error) throw error;
    if (!data?.storage_path) return res.status(404).json({ error: 'resume_file_not_found' });
    const { data: signed, error: signedError } = await supabaseAdmin.storage.from('jobmate-resumes').createSignedUrl(data.storage_path, 60);
    if (signedError) throw signedError;
    res.json({ url: signed.signedUrl, expiresIn: 60 });
  } catch (error) { next(error); }
});

api.delete('/resume/file', requireWorkspace, async (req, res, next) => {
  try {
    const { data, error } = await supabaseAdmin.from('resumes').select('id,storage_path')
      .eq('workspace_id', req.workspaceId!).eq('user_id', req.user!.id).maybeSingle();
    if (error) throw error;
    if (!data?.storage_path) return res.status(404).json({ error: 'resume_file_not_found' });
    const { error: storageError } = await supabaseAdmin.storage.from('jobmate-resumes').remove([data.storage_path]);
    if (storageError) throw storageError;
    const { error: updateError } = await supabaseAdmin.from('resumes').update({ storage_path: null, updated_at: new Date().toISOString() }).eq('id', data.id);
    if (updateError) throw updateError;
    res.json({ deleted: true });
  } catch (error) { next(error); }
});

api.get('/applications', requireWorkspace, async (req, res, next) => {
  try {
    const { data, error } = await supabaseAdmin.from('job_applications')
      .select('id,company,role,location,source,url,stage,applied_at,follow_up,notes,created_at')
      .eq('workspace_id', req.workspaceId!).eq('user_id', req.user!.id).order('created_at', { ascending: false });
    if (error) throw error;
    res.json({ applications: (data ?? []).map(row => ({
      id: row.id, company: row.company, role: row.role, location: row.location ?? '',
      source: row.source ?? 'Other', url: row.url ?? '', stage: row.stage,
      appliedAt: row.applied_at, followUp: row.follow_up ?? '', notes: row.notes ?? ''
    })) });
  } catch (error) { next(error); }
});

api.post('/applications', requireWorkspace, async (req, res, next) => {
  try {
    const body = applicationSchema.parse(req.body);
    const { data: currentSubscription, error: subscriptionError } = await supabaseAdmin.from('subscriptions')
      .select('plan_code,status').eq('workspace_id', req.workspaceId!).eq('status','active')
      .order('updated_at', { ascending: false }).limit(1).maybeSingle();
    if (subscriptionError) throw subscriptionError;
    if (currentSubscription?.plan_code !== 'pro_monthly') {
      const { count, error: countError } = await supabaseAdmin.from('job_applications')
        .select('id', { count: 'exact', head: true }).eq('workspace_id', req.workspaceId!).eq('user_id', req.user!.id);
      if (countError) throw countError;
      if ((count ?? 0) >= 30) return res.status(402).json({ error: 'free_plan_limit_reached', message: 'Free plan includes 30 tracked applications. Upgrade to JobMate Pro to continue.' });
    }
    const { data, error } = await supabaseAdmin.from('job_applications').insert({
      workspace_id: req.workspaceId!, user_id: req.user!.id, company: body.company, role: body.role,
      location: body.location, source: body.source, url: body.url, stage: 'Saved',
      applied_at: today(), follow_up: body.followUp || null, notes: body.notes
    }).select('id,company,role,location,source,url,stage,applied_at,follow_up,notes').single();
    if (error) throw error;
    res.status(201).json({ application: {
      id: data.id, company: data.company, role: data.role, location: data.location ?? '',
      source: data.source ?? 'Other', url: data.url ?? '', stage: data.stage,
      appliedAt: data.applied_at, followUp: data.follow_up ?? '', notes: data.notes ?? ''
    } });
  } catch (error) { next(error); }
});

api.patch('/applications/:id', requireWorkspace, async (req, res, next) => {
  try {
    const body = z.object({ stage: stageSchema.optional(), followUp: z.string().date().or(z.literal('')).optional(), notes: z.string().max(5000).optional() }).strict().parse(req.body);
    const patch: Record<string, unknown> = {};
    if (body.stage) patch.stage = body.stage;
    if (body.followUp !== undefined) patch.follow_up = body.followUp || null;
    if (body.notes !== undefined) patch.notes = body.notes;
    const { data, error } = await supabaseAdmin.from('job_applications').update(patch)
      .eq('id', req.params.id).eq('workspace_id', req.workspaceId!).eq('user_id', req.user!.id).select('id').maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'application_not_found' });
    res.json({ updated: true });
  } catch (error) { next(error); }
});

api.delete('/applications/:id', requireWorkspace, async (req, res, next) => {
  try {
    const { data, error } = await supabaseAdmin.from('job_applications').delete()
      .eq('id', req.params.id).eq('workspace_id', req.workspaceId!).eq('user_id', req.user!.id).select('id').maybeSingle();
    if (error) throw error;
    if (!data) return res.status(404).json({ error: 'application_not_found' });
    res.json({ deleted: true });
  } catch (error) { next(error); }
});

api.get('/billing/plans', async (_req, res, next) => {
  try {
    const { data, error } = await supabaseAdmin.from('subscription_plans')
      .select('code,name,amount_paise,currency,billing_interval,features').eq('active', true).order('amount_paise');
    if (error) throw error;
    res.json({ plans: data ?? [] });
  } catch (error) { next(error); }
});

api.get('/billing/subscription', requireWorkspace, async (req, res, next) => {
  try {
    const { data, error } = await supabaseAdmin.from('subscriptions')
      .select('status,plan_code,provider,provider_subscription_id,quantity,current_period_start,current_period_end,cancel_at_period_end,updated_at')
      .eq('workspace_id', req.workspaceId!).order('updated_at', { ascending: false }).limit(1).maybeSingle();
    if (error) throw error;
    res.json({ subscription: data ?? { status: 'free', plan_code: 'free' } });
  } catch (error) { next(error); }
});

api.post('/billing/subscribe', requireWorkspace, requireWorkspaceAdmin, async (req, res, next) => {
  try {
    const { planCode } = z.object({ planCode: z.enum(['pro_monthly']) }).parse(req.body);
    const { data: activeSubscription, error: activeSubscriptionError } = await supabaseAdmin.from('subscriptions')
      .select('provider_subscription_id,status').eq('workspace_id', req.workspaceId!).in('status',['active','authenticated','created','pending','halted'])
      .limit(1).maybeSingle();
    if (activeSubscriptionError) throw activeSubscriptionError;
    if (activeSubscription) return res.status(409).json({ error: 'subscription_already_active', message: 'This workspace already has an active Pro subscription.' });
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    const razorpayPlanId = process.env.RAZORPAY_PRO_MONTHLY_PLAN_ID;
    if (!keyId || !keySecret || !razorpayPlanId) {
      return res.status(503).json({ error: 'billing_not_configured', message: 'Razorpay keys and the ₹199 monthly plan ID must be configured on the API server.' });
    }
    const { count: memberCount, error: memberCountError } = await supabaseAdmin.from('workspace_members')
      .select('id', { count: 'exact', head: true }).eq('workspace_id', req.workspaceId!);
    if (memberCountError) throw memberCountError;
    const quantity = Math.max(1, memberCount ?? 1);
    const auth = Buffer.from(keyId + ':' + keySecret).toString('base64');
    const response = await fetch('https://api.razorpay.com/v1/subscriptions', {
      method: 'POST',
      headers: { authorization: 'Basic ' + auth, 'content-type': 'application/json' },
      body: JSON.stringify({ plan_id: razorpayPlanId, total_count: 120, quantity, customer_notify: true,
        notes: { workspace_id: req.workspaceId!, user_id: req.user!.id, plan_code: planCode } })
    });
    const payload = await response.json() as { id?: string; short_url?: string; status?: string; error?: { description?: string } };
    if (!response.ok || !payload.id || !payload.short_url) {
      return res.status(502).json({ error: 'razorpay_subscription_create_failed', message: payload.error?.description ?? 'Razorpay did not return a subscription link.' });
    }
    const { error } = await supabaseAdmin.from('subscriptions').upsert({
      workspace_id: req.workspaceId!, plan_code: planCode, provider: 'razorpay',
      provider_subscription_id: payload.id, status: payload.status ?? 'created', quantity,
      cancel_at_period_end: false, updated_at: new Date().toISOString()
    }, { onConflict: 'provider_subscription_id' });
    if (error) throw error;
    res.status(201).json({ subscriptionId: payload.id, checkoutUrl: payload.short_url, keyId });
  } catch (error) { next(error); }
});

api.post('/billing/cancel', requireWorkspace, requireWorkspaceAdmin, async (req, res, next) => {
  try {
    const { cancelAtCycleEnd } = z.object({ cancelAtCycleEnd: z.boolean().default(true) }).parse(req.body);
    const keyId = process.env.RAZORPAY_KEY_ID;
    const keySecret = process.env.RAZORPAY_KEY_SECRET;
    if (!keyId || !keySecret) return res.status(503).json({ error: 'billing_not_configured' });

    const { data: subscription, error: readError } = await supabaseAdmin.from('subscriptions')
      .select('provider_subscription_id,status').eq('workspace_id', req.workspaceId!)
      .order('updated_at', { ascending: false }).limit(1).maybeSingle();
    if (readError) throw readError;
    if (!subscription?.provider_subscription_id) return res.status(404).json({ error: 'subscription_not_found' });
    if (!['active','authenticated','created','pending','halted'].includes(subscription.status)) {
      return res.status(409).json({ error: 'subscription_not_cancellable', status: subscription.status });
    }

    const auth = Buffer.from(keyId + ':' + keySecret).toString('base64');
    const response = await fetch('https://api.razorpay.com/v1/subscriptions/' + encodeURIComponent(subscription.provider_subscription_id) + '/cancel', {
      method: 'POST',
      headers: { authorization: 'Basic ' + auth, 'content-type': 'application/json' },
      body: JSON.stringify({ cancel_at_cycle_end: cancelAtCycleEnd ? 1 : 0 })
    });
    const payload = await response.json() as { status?: string; error?: { description?: string } };
    if (!response.ok) return res.status(502).json({ error: 'razorpay_cancel_failed', message: payload.error?.description ?? 'Razorpay could not cancel this subscription.' });

    const nextStatus = !cancelAtCycleEnd && payload.status ? payload.status : subscription.status;
    const { error: updateError } = await supabaseAdmin.from('subscriptions').update({
      status: nextStatus,
      cancel_at_period_end: cancelAtCycleEnd,
      updated_at: new Date().toISOString()
    }).eq('provider_subscription_id', subscription.provider_subscription_id);
    if (updateError) throw updateError;
    res.json({ cancelled: true, cancelAtCycleEnd, status: nextStatus });
  } catch (error) { next(error); }
});

webhooks.post('/razorpay', async (req, res, next) => {
  try {
    const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
    const signature = req.header('x-razorpay-signature') || '';
    const eventId = req.header('x-razorpay-event-id') || '';
    if (!secret || !signature || !eventId || !Buffer.isBuffer(req.body)) return res.status(400).json({ error: 'invalid_webhook_headers' });
    if (!verifyRazorpayWebhook(req.body, signature, secret)) return res.status(401).json({ error: 'invalid_webhook_signature' });

    let event: {
      event?: string;
      created_at?: number;
      payload?: { subscription?: { entity?: { id?: string; status?: string; quantity?: number; current_start?: number; current_end?: number } } };
    };
    try {
      event = JSON.parse(req.body.toString('utf8')) as typeof event;
    } catch {
      return res.status(400).json({ error: 'invalid_webhook_json' });
    }

    const { error: insertError } = await supabaseAdmin.from('webhook_events').upsert({
      provider: 'razorpay', event_id: eventId, event_type: event.event ?? 'unknown', payload: event
    }, { onConflict: 'provider,event_id', ignoreDuplicates: true });
    if (insertError) throw insertError;

    const { data: existingEvent, error: eventReadError } = await supabaseAdmin.from('webhook_events')
      .select('processed_at').eq('provider','razorpay').eq('event_id',eventId).single();
    if (eventReadError) throw eventReadError;
    if (existingEvent.processed_at) return res.status(200).json({ received: true, duplicate: true });

    const subscription = event.payload?.subscription?.entity;
    if (subscription?.id) {
      const status = mapRazorpaySubscriptionStatus(event.event ?? '', subscription.status);
      const { data: current, error: currentError } = await supabaseAdmin.from('subscriptions')
        .select('id,status,last_provider_event_at').eq('provider_subscription_id', subscription.id).maybeSingle();
      if (currentError) throw currentError;
      if (!current) throw new Error('Subscription webhook references an unknown JobMate subscription.');

      if (status && shouldApplyRazorpayEvent(current.last_provider_event_at, current.status, event.created_at, status)) {
        const { error } = await supabaseAdmin.from('subscriptions').update({
          status,
          quantity: subscription.quantity ?? 1,
          current_period_start: subscription.current_start ? new Date(subscription.current_start * 1000).toISOString() : null,
          current_period_end: subscription.current_end ? new Date(subscription.current_end * 1000).toISOString() : null,
          last_provider_event_at: event.created_at ? new Date(event.created_at * 1000).toISOString() : current.last_provider_event_at,
          cancel_at_period_end: status === 'cancelled' ? false : undefined,
          updated_at: new Date().toISOString()
        }).eq('provider_subscription_id', subscription.id);
        if (error) throw error;
      }
    }

    const { error: processedError } = await supabaseAdmin.from('webhook_events').update({
      processed_at: new Date().toISOString()
    }).eq('provider','razorpay').eq('event_id',eventId);
    if (processedError) throw processedError;
    res.json({ received: true });
  } catch (error) { next(error); }
});
