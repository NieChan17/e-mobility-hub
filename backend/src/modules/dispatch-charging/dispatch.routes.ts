import { Router, Request, Response } from 'express';
import { fleetService } from './fleet.service';
import { smartChargingService } from './smartCharging.service';

const router = Router();

// GET /api/dispatch - Danh sách lệnh điều phối kèm chi tiết từng xe & slot dự kiến
router.get('/dispatch', (_req: Request, res: Response) => {
  return res.json(fleetService.getDispatchOrders());
});

// POST /api/dispatch/validate - Kiểm tra điều kiện xe và sức chứa Hub đích trước khi xác nhận
router.post('/dispatch/validate', (req: Request, res: Response) => {
  const { sourceHubId, targetHubId, vehicleIds } = req.body;
  if (!sourceHubId || !targetHubId || !Array.isArray(vehicleIds) || vehicleIds.length === 0) {
    return res.status(400).json({ error: 'sourceHubId, targetHubId, vehicleIds array are required' });
  }

  const result = fleetService.validateDispatchRequest(sourceHubId, targetHubId, vehicleIds);
  if (!result.success) {
    return res.status(result.statusCode).json({ error: result.message, suggestions: result.suggestions });
  }
  return res.json(result.data);
});

// POST /api/dispatch - Tạo lệnh điều phối & khóa xe
router.post('/dispatch', (req: Request, res: Response) => {
  const { sourceHubId, targetHubId, vehicleIds } = req.body;
  if (!sourceHubId || !targetHubId || !Array.isArray(vehicleIds) || vehicleIds.length === 0) {
    return res.status(400).json({ error: 'sourceHubId, targetHubId, vehicleIds array are required' });
  }

  const result = fleetService.createDispatchOrder(sourceHubId, targetHubId, vehicleIds);
  if (!result.success) {
    return res.status(result.statusCode).json({ error: result.message, suggestions: result.suggestions });
  }
  return res.status(201).json(result.data);
});

// POST /api/dispatch/:id/cancel - Hủy lệnh điều phối trước khi rời Hub nguồn
router.post('/dispatch/:id/cancel', (req: Request, res: Response) => {
  const result = fleetService.cancelDispatchOrder(req.params.id);
  if (!result.success) {
    return res.status(result.statusCode).json({ error: result.message });
  }
  return res.json(result.data);
});

// PATCH /api/dispatch/:id/depart - Xác nhận xe rời Hub nguồn (IN_TRANSIT)
router.patch('/dispatch/:id/depart', (req: Request, res: Response) => {
  const { departedIds, failedAtSourceIds } = req.body || {};
  const result = fleetService.startDispatchTransit(req.params.id, departedIds, failedAtSourceIds);
  if (!result.success) {
    return res.status(result.statusCode).json({ error: result.message });
  }
  return res.json(result.data);
});

// PATCH /api/dispatch/:id/vehicles/:vehicleId/arrive - Xác nhận từng xe đến Hub đích
router.patch('/dispatch/:id/vehicles/:vehicleId/arrive', (req: Request, res: Response) => {
  const result = fleetService.processVehicleArrival(req.params.id, req.params.vehicleId);
  if (!result.success) {
    return res.status(result.statusCode).json({ error: result.message });
  }
  return res.json(result.data);
});

// PATCH /api/dispatch/:id/vehicles/:vehicleId/fail - Báo sự cố xe trong quá trình điều phối
router.patch('/dispatch/:id/vehicles/:vehicleId/fail', (req: Request, res: Response) => {
  const { reason } = req.body || {};
  const result = fleetService.handleTransitFailure(req.params.id, req.params.vehicleId, reason);
  if (!result.success) {
    return res.status(result.statusCode).json({ error: result.message });
  }
  return res.json(result.data);
});

// PATCH /api/dispatch/:id/complete - Hoàn tất nhanh toàn bộ lệnh điều phối
router.patch('/dispatch/:id/complete', (req: Request, res: Response) => {
  const result = fleetService.completeDispatchOrder(req.params.id);
  if (!result.success) {
    return res.status(result.statusCode).json({ error: result.message });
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
  if (!preview) {
    return res.status(404).json({ error: 'Không tìm thấy Hub sạc' });
  }
  return res.json(preview);
});

// POST /api/smart-charging/apply
router.post('/smart-charging/apply', (req: Request, res: Response) => {
  const { hubId, vehicleIds, confirmOverrideUC7, simulateHardwareError } = req.body;
  if (!hubId || !Array.isArray(vehicleIds)) {
    return res.status(400).json({ error: 'hubId, vehicleIds array are required' });
  }

  const result = smartChargingService.applySchedule(hubId, vehicleIds, {
    confirmOverrideUC7,
    simulateHardwareError,
  });

  if (!result.success) {
    return res.status(result.statusCode).json({
      error: result.message,
      conflictRequired: result.conflictRequired,
      affectedBookings: result.affectedBookings,
    });
  }
  return res.json(result);
});

export default router;
