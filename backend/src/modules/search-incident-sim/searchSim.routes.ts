import { Router, Request, Response } from 'express';
import { hubService } from './hub.service';
import { incidentService } from './incident.service';
import { simulationService } from './simulation.service';
import { VehicleType, AlertSeverity } from '../../domain/enums';

const router = Router();

// ==================== UC1: TÌM PHƯƠNG TIỆN & HUB ====================

// GET /api/hubs/nearby (tương thích ngược trả về mảng Hub[])
router.get('/hubs/nearby', (req: Request, res: Response) => {
  const { lat, lng, radiusKm, vehicleType } = req.query;
  const hubs = hubService.getNearbyHubs(
    lat ? Number(lat) : undefined,
    lng ? Number(lng) : undefined,
    radiusKm ? Number(radiusKm) : 5,
    vehicleType as VehicleType
  );
  return res.json(hubs);
});

// GET /api/hubs/search - Luồng đầy đủ UC1 kèm ngoại lệ GPS (1a) & gợi ý dự phòng (2a)
router.get('/hubs/search', (req: Request, res: Response) => {
  const { lat, lng, radiusKm, vehicleType, simulateGpsError } = req.query;
  const result = hubService.searchNearbyWithFallback({
    lat: lat !== undefined && lat !== '' ? Number(lat) : undefined,
    lng: lng !== undefined && lng !== '' ? Number(lng) : undefined,
    radiusKm: radiusKm !== undefined && radiusKm !== '' ? Number(radiusKm) : 5,
    vehicleType: vehicleType ? (vehicleType as VehicleType) : undefined,
    simulateGpsError: simulateGpsError === 'true',
  });
  if (!result.success) {
    return res.status(result.statusCode).json({ error: result.error, code: result.code });
  }
  return res.json(result.data);
});

// GET /api/hubs/:id/summary - Bước 20-28 UC1: Lộ trình ngắn nhất & danh sách xe trống
router.get('/hubs/:id/summary', (req: Request, res: Response) => {
  const { lat, lng, vehicleType } = req.query;
  const summary = hubService.getHubSummary(
    req.params.id,
    lat ? Number(lat) : undefined,
    lng ? Number(lng) : undefined,
    vehicleType ? (vehicleType as VehicleType) : undefined
  );
  if (!summary) {
    return res.status(404).json({ error: 'Không tìm thấy Hub yêu cầu.' });
  }
  return res.json(summary);
});

// GET /api/hubs/:id/vehicles
router.get('/hubs/:id/vehicles', (req: Request, res: Response) => {
  return res.json(hubService.getHubVehicles(req.params.id));
});

// ==================== UC2: XEM TRẠNG THÁI XE & MỨC PIN ====================

// GET /api/vehicles/:id/telemetry
router.get('/vehicles/:id/telemetry', (req: Request, res: Response) => {
  const simulateStale = req.query.simulateStale === 'true';
  const result = hubService.getVehicleTelemetry(req.params.id, simulateStale);
  if (!result.success) {
    return res.status(result.statusCode).json({
      error: result.error,
      vehicleStatus: result.vehicleStatus,
      shouldRefreshList: result.shouldRefreshList,
    });
  }
  return res.json(result.data);
});

// ==================== UC7: ĐĂNG KÝ LỊCH SẠC / NHU CẦU SẠC ====================

// GET /api/charging-bookings
router.get('/charging-bookings', (req: Request, res: Response) => {
  const hubId = req.query.hubId ? String(req.query.hubId) : undefined;
  const studentId = req.query.studentId ? String(req.query.studentId) : undefined;
  return res.json(hubService.listChargingBookings(hubId, studentId));
});

// POST /api/charging-bookings
router.post('/charging-bookings', (req: Request, res: Response) => {
  const { studentId, hubId, startTime, durationMin, requiredPowerKw, simulateOverload } =
    req.body || {};
  if (!studentId || !hubId) {
    return res.status(400).json({ error: 'studentId, hubId are required' });
  }

  const result = hubService.createChargingBookingWithValidation({
    studentId,
    hubId,
    startTime: startTime || new Date().toISOString(),
    durationMin: Number(durationMin) || 60,
    requiredPowerKw: Number(requiredPowerKw) || 3.3,
    simulateOverload: Boolean(simulateOverload),
  });

  if (!result.success) {
    return res.status(result.statusCode).json({
      error: result.message,
      suggestedSlots: result.suggestedSlots,
      nearestHubs: result.nearestHubs,
    });
  }
  return res.status(201).json(result.booking);
});

// POST /api/charging-bookings/:id/cancel
router.post('/charging-bookings/:id/cancel', (req: Request, res: Response) => {
  const result = hubService.cancelChargingBooking(req.params.id);
  if (!result.success) {
    return res.status(result.statusCode).json({ error: result.message });
  }
  return res.json({ success: true, booking: result.booking, message: result.message });
});

// ==================== UC11: BÁO CÁO & XỬ LÝ SỰ CỐ VẬN HÀNH ====================

// GET /api/incidents
router.get('/incidents', (req: Request, res: Response) => {
  const hubId = req.query.hubId ? String(req.query.hubId) : undefined;
  const status = req.query.status ? String(req.query.status) : undefined;
  return res.json(incidentService.listIncidents({ hubId, status }));
});

// POST /api/incidents
router.post('/incidents', (req: Request, res: Response) => {
  const { reporterId, hubId, vehicleId, portId, issueType, severity, desc } = req.body || {};
  if (!reporterId || !hubId || !issueType) {
    return res.status(400).json({ error: 'reporterId, hubId, issueType are required' });
  }
  const report = incidentService.reportIncident(
    reporterId,
    hubId,
    issueType,
    (severity as AlertSeverity) || AlertSeverity.WARNING,
    desc || '',
    vehicleId,
    portId
  );
  return res.status(201).json(report);
});

// POST /api/incidents/:id/lock-hardware
router.post('/incidents/:id/lock-hardware', (req: Request, res: Response) => {
  const result = incidentService.lockHardwareForIncident(req.params.id);
  if (!result.success) {
    return res.status(result.statusCode).json({ error: result.message });
  }
  return res.json({ success: true, incident: result.data, message: result.message });
});

// POST /api/incidents/:id/assign
router.post('/incidents/:id/assign', (req: Request, res: Response) => {
  const { technicianName, fixPlan } = req.body || {};
  if (!technicianName || !fixPlan) {
    return res
      .status(400)
      .json({ error: 'Vui lòng nhập tên kỹ thuật viên và phương án khắc phục.' });
  }
  const result = incidentService.assignTechnicianPlan(req.params.id, technicianName, fixPlan);
  if (!result.success) {
    return res.status(result.statusCode).json({ error: result.message });
  }
  return res.json({ success: true, incident: result.data, message: result.message });
});

// PATCH /api/incidents/:id/resolve
router.patch('/incidents/:id/resolve', (req: Request, res: Response) => {
  const { resolutionNote } = req.body || {};
  const result = incidentService.resolveIncident(req.params.id, resolutionNote);
  if (!result.success) {
    return res.status(result.statusCode).json({ error: result.message });
  }
  return res.json({ success: true, incident: result.data, message: result.message });
});

// ==================== UC13: MÔ PHỎNG KỊCH BẢN WHAT-IF ====================

// POST /api/simulations/what-if
router.post('/simulations/what-if', (req: Request, res: Response) => {
  const {
    areaId,
    scenarioType,
    surgePercentage,
    durationMinutes,
    faultyPortsCount,
    simulateInsufficientData,
    simulateTimeout,
  } = req.body || {};

  if (!areaId || !scenarioType) {
    return res.status(400).json({ error: 'areaId, scenarioType are required' });
  }

  const result = simulationService.executeWhatIf({
    areaId,
    scenarioType,
    surgePercentage: Number(surgePercentage ?? 50),
    durationMinutes: Number(durationMinutes ?? 60),
    faultyPortsCount: faultyPortsCount !== undefined ? Number(faultyPortsCount) : undefined,
    simulateInsufficientData: Boolean(simulateInsufficientData),
    simulateTimeout: Boolean(simulateTimeout),
  });

  if (!result.success) {
    return res.status(result.statusCode).json({ error: result.error, code: result.code });
  }
  return res.json(result.data);
});

// GET /api/simulations/history
router.get('/simulations/history', (_req: Request, res: Response) => {
  return res.json(simulationService.getHistory());
});

export default router;
