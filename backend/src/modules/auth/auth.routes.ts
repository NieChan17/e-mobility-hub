import { Router, Request, Response } from 'express';
import { authService } from './auth.service';

const router = Router();

function extractBearerToken(req: Request): string {
  const header = req.headers.authorization || '';
  if (header.startsWith('Bearer ')) {
    return header.slice(7).trim();
  }
  return '';
}

// POST /api/auth/register
router.post('/register', (req: Request, res: Response) => {
  const result = authService.register(req.body || {});
  if (!result.success) {
    return res.status(result.statusCode).json({ error: result.message });
  }
  return res.status(result.statusCode).json(result.data);
});

// POST /api/auth/login
router.post('/login', (req: Request, res: Response) => {
  const { identifier, password } = req.body || {};
  const result = authService.login(identifier, password);
  if (!result.success) {
    return res.status(result.statusCode).json({ error: result.message });
  }
  return res.status(result.statusCode).json(result.data);
});

// GET /api/auth/me
router.get('/me', (req: Request, res: Response) => {
  const token = extractBearerToken(req);
  const result = authService.getSession(token);
  if (!result.success) {
    return res.status(result.statusCode).json({ error: result.message });
  }
  return res.json(result.data);
});

// POST /api/auth/logout
router.post('/logout', (req: Request, res: Response) => {
  const token = extractBearerToken(req);
  authService.logout(token);
  return res.json({ success: true });
});

export default router;
