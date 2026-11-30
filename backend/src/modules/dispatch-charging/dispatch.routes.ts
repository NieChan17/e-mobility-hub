import { Router, Request, Response } from 'express';
import { fleetService } from './fleet.service';
import { smartChargingService } from './smartCharging.service';

const router = Router();

// POST /api/dispatch
router.post('/dispatch', (req: Request, res: Response) => {
  const { sourceHubId, targetHubId, vehicleIds } = req.body;
  if (!sourceHubId || !targetHubId || !Array.isArray(vehicleIds) || vehicleIds.length === 0) {
    return res.status(400).json({ error: 'sourceHubId, targetHubId, vehicleIds array are required' });
  }

  const result = fleetService.createDispatchOrder(sourceHubId, targetHubId, vehicleIds);
  if (!result.success) {
    return res.status(409).json({ error: result.message });
  }
  return res.status(201).json(result.data);
});

// PATCH /api/dispatch/:id/complete
router.patch('/dispatch/:id/complete', (req: Request, res: Response) => {
  const { id } = req.params;
  const result = fleetService.completeDispatchOrder(id);
  if (!result.success) {
    return res.status(404).json({ error: result.message });
  }
  return res.json(result.data);
});

// POST /api/smart-charging/preview
router.post('/smart-charging/preview', (req: Request, res: Response) => {
  const { hubId } = req.body;
  if (!hubId) {
    return res.status(400).json({ error: 'hubId is required' });
  }
  const preview = smartChargingService.previewSchedule(hubId);
  return res.json(preview);
});

// POST /api/smart-charging/apply
router.post('/smart-charging/apply', (req: Request, res: Response) => {
  const { hubId, vehicleIds } = req.body;
  if (!hubId || !Array.isArray(vehicleIds)) {
    return res.status(400).json({ error: 'hubId, vehicleIds array are required' });
  }
  const result = smartChargingService.applySchedule(hubId, vehicleIds);
  return res.json(result);
});

export default router;
