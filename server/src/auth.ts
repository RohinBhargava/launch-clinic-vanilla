import bcrypt from 'bcryptjs';
import { Router, type NextFunction, type Request, type Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from './config.js';
import { query } from './db.js';

export type AuthUser = { id: string; clinicId: string; email: string; name: string; role: string };

declare global {
  namespace Express {
    interface Request {
      user: AuthUser;
    }
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!token) return res.status(401).json({ error: 'Sign in first.' });
  try {
    req.user = jwt.verify(token, config.jwtSecret) as AuthUser;
    next();
  } catch {
    res.status(401).json({ error: 'Your sign-in ran out. Sign in again.' });
  }
}

export const authRouter = Router();

authRouter.post('/login', async (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ error: 'Email and password are required.' });
  const [user] = await query(
    `SELECT u.*, c.name AS clinic_name FROM users u JOIN clinics c ON c.id = u.clinic_id WHERE lower(u.email) = lower($1)`,
    [email],
  );
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    return res.status(401).json({ error: 'Wrong email or password.' });
  }
  const payload: AuthUser = { id: user.id, clinicId: user.clinic_id, email: user.email, name: user.name, role: user.role };
  const token = jwt.sign(payload, config.jwtSecret, { expiresIn: '12h' });
  res.json({ token, user: { ...payload, clinicName: user.clinic_name } });
});

authRouter.get('/me', requireAuth, async (req, res) => {
  const [clinic] = await query(`SELECT name FROM clinics WHERE id = $1`, [req.user.clinicId]);
  res.json({ ...req.user, clinicName: clinic?.name });
});
