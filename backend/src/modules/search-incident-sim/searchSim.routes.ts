import { Router, Request, Response } from 'express';
import { hubService } from './hub.service';
import { incidentService } from './incident.service';
import { simulationService } from './simulation.service';
import { VehicleType, AlertSeverity } from '../../domain/enums';

const router = Router();

// GET /api/hubs/nearby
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

// POST /api/charging-bookings
router.post('/charging-bookings', (req: Request, res: Response) => {
  const { studentId, hubId, startTime, durationMin, requiredPowerKw } = req.body;
  if (!studentId || !hubId) {
    return res.status(400).json({ error: 'studentId, hubId are required' });
  }
  const booking = hubService.bookCharging(
    studentId,
    hubId,
    startTime || new Date().toISOString(),
    Number(durationMin) || 60,
    Number(requiredPowerKw) || 3.3
  );
  return res.status(201).json(booking);
});

// POST /api/incidents
router.post('/incidents', (req: Request, res: Response) => {
  const { reporterId, hubId, vehicleId, portId, issueType, severity, desc } = req.body;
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

// POST /api/simulations/what-if
router.post('/simulations/what-if', (req: Request, res: Response) => {
  const { areaId, scenarioType, surgePercentage, durationMinutes } = req.body;
  if (!areaId || !scenarioType) {
    return res.status(400).json({ error: 'areaId, scenarioType are required' });
  }
  const result = simulationService.runWhatIfSimulation(
    areaId,
    scenarioType,
    Number(surgePercentage) || 50,
    Number(durationMinutes) || 60
  );
  return res.json(result);
});

export default router;
