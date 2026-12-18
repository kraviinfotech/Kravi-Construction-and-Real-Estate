import jwt from 'jsonwebtoken';
import crypto from 'crypto';
import User from '../modules/user/user.model.js';
import { env } from '../config/env.js';
import { unauthorized } from './errors.js';

export function signAccessToken(user) {
  return jwt.sign({ sub: user._id.toString(), platformRole: user.platformRole }, env.accessSecret, { expiresIn: env.accessTtl, issuer: 'kravi-build', audience: 'kravi-api' });
}
export const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');
export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('hex');

export async function authMiddleware(req, res, next) {
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw unauthorized();
    const payload = jwt.verify(header.slice(7), env.accessSecret, { issuer: 'kravi-build', audience: 'kravi-api' });
    const user = await User.findById(payload.sub).select('+platformRole');
    if (!user || user.status !== 'Active') throw unauthorized('Account is inactive or unavailable');
    req.user = { id: user._id.toString(), email: user.email, name: user.name, platformRole: user.platformRole };
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') return next(unauthorized('Access token expired'));
    if (error.name === 'JsonWebTokenError') return next(unauthorized('Invalid access token'));
    next(error);
  }
}
