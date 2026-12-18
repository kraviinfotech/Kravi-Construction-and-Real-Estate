import express from 'express';
import bcrypt from 'bcryptjs';
import { rateLimit } from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import User from '../user/user.model.js';
import Membership from '../membership/membership.model.js';
import RefreshTokenSession from './refresh-token.model.js';
import Invitation from '../invitation/invitation.model.js';
import { env } from '../../config/env.js';
import { authMiddleware, signAccessToken, hashToken, randomToken } from '../../shared/auth.js';
import { validate } from '../../shared/validate.js';
import { AppError, unauthorized, notFound } from '../../shared/errors.js';

const router = express.Router();
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 10, standardHeaders: 'draft-8', legacyHeaders: false });
const resetLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 5 });
const secureCookie = () => ({ httpOnly: true, secure: env.nodeEnv === 'production', sameSite: env.nodeEnv === 'production' ? 'strict' : 'lax', path: '/api/v1/auth' });

async function issueRefresh(user, companyId, req) {
  const token = randomToken();
  await RefreshTokenSession.create({
    userId: user._id,
    companyId,
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + env.refreshDays * 24 * 60 * 60 * 1000),
    ip: req.ip,
    userAgent: req.get('user-agent'),
  });
  return token;
}

router.post('/login', loginLimiter, validate(z.object({ body: z.object({ email: z.email(), password: z.string().min(8) }) })), async (req, res, next) => {
  try {
    const { email, password } = req.validated.body;
    const user = await User.findOne({ email: email.trim().toLowerCase() }).select('+passwordHash +platformRole');
    if (!user || !(await bcrypt.compare(password, user.passwordHash || ''))) throw unauthorized('Invalid email or password');
    if (user.status !== 'Active') throw unauthorized('Account is inactive');
    const memberships = await Membership.find({ userId: user._id, status: 'Active' }).populate('companyId').populate('roleId');
    const companyId = memberships[0]?.companyId?._id?.toString();
    const refreshToken = await issueRefresh(user, companyId, req);
    res.cookie('kravi_refresh', refreshToken, secureCookie());
    res.json({ success: true, data: { accessToken: signAccessToken(user), user: { id: user._id, name: user.name, email: user.email, platformRole: user.platformRole }, activeCompanyId: companyId, companies: memberships.map((m) => ({ id: m.companyId._id, name: m.companyId.name, role: m.roleId.name })) } });
  } catch (error) { next(error); }
});

router.post('/refresh', async (req, res, next) => {
  try {
    const presented = req.cookies.kravi_refresh;
    if (!presented) throw unauthorized();
    const hash = hashToken(presented);
    const session = await RefreshTokenSession.findOne({ tokenHash: hash }).select('+tokenHash');
    if (!session) throw unauthorized();
    if (session.revokedAt || session.reuseDetectedAt) {
      await RefreshTokenSession.updateMany({ userId: session.userId, revokedAt: null }, { $set: { revokedAt: new Date(), reuseDetectedAt: new Date() } });
      res.clearCookie('kravi_refresh', secureCookie());
      throw unauthorized('Refresh token reuse detected');
    }
    if (session.expiresAt <= new Date()) throw unauthorized('Refresh token expired');
    const user = await User.findById(session.userId).select('+platformRole');
    if (!user || user.status !== 'Active') throw unauthorized();
    const replacement = await issueRefresh(user, session.companyId, req);
    session.revokedAt = new Date();
    session.replacedByHash = hashToken(replacement);
    await session.save();
    res.cookie('kravi_refresh', replacement, secureCookie());
    res.json({ success: true, data: { accessToken: signAccessToken(user), activeCompanyId: session.companyId } });
  } catch (error) { next(error); }
});

router.post('/logout', authMiddleware, async (req, res) => {
  const presented = req.cookies.kravi_refresh;
  if (presented) await RefreshTokenSession.updateMany({ tokenHash: hashToken(presented), userId: req.user.id }, { $set: { revokedAt: new Date() } });
  res.clearCookie('kravi_refresh', secureCookie());
  res.json({ success: true, data: { message: 'Logged out' } });
});

router.post('/switch-company', authMiddleware, validate(z.object({ body: z.object({ companyId: z.string().min(1) }) })), async (req, res, next) => {
  try {
    const membership = await Membership.findOne({ companyId: req.validated.body.companyId, userId: req.user.id, status: 'Active' }).populate('roleId').populate('companyId');
    if (!membership) throw unauthorized('No active membership for this company');
    const presented = req.cookies.kravi_refresh;
    if (presented) await RefreshTokenSession.updateOne({ tokenHash: hashToken(presented), userId: req.user.id, revokedAt: null }, { $set: { companyId: membership.companyId._id } });
    res.json({ success: true, data: { activeCompanyId: membership.companyId._id, companyName: membership.companyId.name, permissions: membership.roleId.permissions } });
  } catch (error) { next(error); }
});

router.post('/forgot-password', resetLimiter, validate(z.object({ body: z.object({ email: z.email() }) })), async (req, res, next) => {
  try {
    const user = await User.findOne({ email: req.validated.body.email.trim().toLowerCase() }).select('+passwordResetHash');
    if (user) {
      const token = randomToken();
      user.passwordResetHash = hashToken(token);
      user.passwordResetExpires = new Date(Date.now() + 30 * 60 * 1000);
      await user.save();
    }
    res.json({ success: true, data: { message: 'If the email exists, a reset link has been sent.' } });
  } catch (error) { next(error); }
});

router.post('/reset-password', resetLimiter, validate(z.object({ body: z.object({ token: z.string().min(32), password: z.string().min(8).regex(/[A-Z]/).regex(/[0-9]/) }) })), async (req, res, next) => {
  try {
    const user = await User.findOne({ passwordResetHash: hashToken(req.validated.body.token), passwordResetExpires: { $gt: new Date() } }).select('+passwordHash +passwordResetHash');
    if (!user) throw unauthorized('Reset link is invalid or expired');
    user.passwordHash = await bcrypt.hash(req.validated.body.password, 12);
    user.passwordResetHash = undefined;
    user.passwordResetExpires = undefined;
    await user.save();
    await RefreshTokenSession.updateMany({ userId: user._id, revokedAt: null }, { $set: { revokedAt: new Date() } });
    res.json({ success: true, data: { message: 'Password reset successfully' } });
  } catch (error) { next(error); }
});

router.post('/accept-invitation', validate(z.object({ body: z.object({ token: z.string().min(32), name: z.string().min(2), password: z.string().min(8).regex(/[A-Z]/).regex(/[0-9]/) }) })), async (req, res, next) => {
  try {
    const invitation = await Invitation.findOne({ tokenHash: hashToken(req.validated.body.token), status: 'Pending', expiresAt: { $gt: new Date() } }).select('+tokenHash');
    if (!invitation) throw unauthorized('Invitation is invalid or expired');
    let user = await User.findOne({ email: invitation.email });
    if (!user) user = await User.create({ name: req.validated.body.name, email: invitation.email, passwordHash: await bcrypt.hash(req.validated.body.password, 12), status: 'Active' });
    await Membership.findOneAndUpdate({ companyId: invitation.companyId, userId: user._id }, { companyId: invitation.companyId, userId: user._id, roleId: invitation.roleId, status: 'Active' }, { upsert: true, new: true });
    invitation.status = 'Accepted';
    await invitation.save();
    res.json({ success: true, data: { message: 'Invitation accepted' } });
  } catch (error) { next(error); }
});

export default router;
