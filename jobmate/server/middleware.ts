import type { NextFunction, Request, Response } from 'express';
import { supabaseAdmin } from './supabase.js';

declare global {
  namespace Express {
    interface Request {
      user?: { id: string; email?: string };
      workspaceId?: string;
      workspaceRole?: 'owner' | 'admin' | 'counsellor' | 'member';
    }
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  try {
    const header = req.header('authorization') || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : '';
    if (!token) return res.status(401).json({ error: 'authentication_required' });
    const { data, error } = await supabaseAdmin.auth.getUser(token);
    if (error || !data.user) return res.status(401).json({ error: 'invalid_or_expired_session' });
    req.user = { id: data.user.id, email: data.user.email };
    next();
  } catch (error) { next(error); }
}

export async function requireWorkspace(req: Request, res: Response, next: NextFunction) {
  try {
    const workspaceId = req.header('x-workspace-id');
    if (!workspaceId || !req.user) return res.status(400).json({ error: 'workspace_required' });
    const { data, error } = await supabaseAdmin.from('workspace_members').select('role')
      .eq('workspace_id', workspaceId).eq('user_id', req.user.id).maybeSingle();
    if (error) throw error;
    if (!data) return res.status(403).json({ error: 'workspace_access_denied' });
    req.workspaceId = workspaceId;
    req.workspaceRole = data.role;
    next();
  } catch (error) { next(error); }
}

export function requireWorkspaceAdmin(req: Request, res: Response, next: NextFunction) {
  if (!req.workspaceRole || !['owner', 'admin'].includes(req.workspaceRole)) {
    return res.status(403).json({ error: 'workspace_admin_required' });
  }
  next();
}
