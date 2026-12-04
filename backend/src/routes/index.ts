import { Router, Request, Response } from 'express';
import { store } from '../store/memoryStore';
import monitoringRoutes from '../modules/monitoring/monitoring.routes';
import bookingRoutes from '../modules/booking-trip/booking.routes';
import dispatchRoutes from '../modules/dispatch-charging/dispatch.routes';
import searchSimRoutes from '../modules/search-incident-sim/searchSim.routes';
import authRoutes from '../modules/auth/auth.routes';

const router = Router();

// GET /api/state - Toàn bộ snapshot mạng lưới
router.get('/state', (_req: Request, res: Response) => {
  return res.json(store.getState());
});

// POST /api/demo/reset - Khôi phục toàn bộ dữ liệu mẫu ĐHQG-HCM
router.post('/demo/reset', (_req: Request, res: Response) => {
  store.resetState();
  return res.json({ success: true, message: 'Đã khôi phục dữ liệu mẫu ĐHQG-HCM thành công' });
});

// Gắn các router con
router.use('/auth', authRoutes);
router.use('/alerts', monitoringRoutes);
router.use('/', bookingRoutes);
router.use('/', dispatchRoutes);
router.use('/', searchSimRoutes);

export default router;
