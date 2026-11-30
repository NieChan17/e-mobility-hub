import { Router, Request, Response } from 'express';
import { monitoringService } from './monitoring.service';

const router = Router();

// POST /api/alerts/simulate
router.post('/simulate', (req: Request, res: Response) => {
  const { hubId, isNoise } = req.body;
  if (!hubId) {
    return res.status(400).json({ error: 'hubId is required' });
  }
  const alert = monitoringService.simulateOverload(hubId, Boolean(isNoise));
  return res.status(201).json(alert);
});

// POST /api/alerts/:id/mitigate
router.post('/:id/mitigate', (req: Request, res: Response) => {
  const { id } = req.params;
  const { resolution } = req.body; // 'RESOLVED' | 'AUTO_MITIGATED'
  const updated = monitoringService.mitigateAlert(id, resolution || 'RESOLVED');
  if (!updated) {
    return res.status(404).json({ error: 'Alert not found' });
  }
  return res.json(updated);
});

export default router;
