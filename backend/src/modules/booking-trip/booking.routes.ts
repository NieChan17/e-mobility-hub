import { Router, Request, Response } from 'express';
import { reservationService } from './reservation.service';
import { tripService } from './trip.service';

const router = Router();

// POST /api/reservations/vehicle
router.post('/reservations/vehicle', (req: Request, res: Response) => {
  const { studentId, hubId, vehicleId } = req.body;
  if (!studentId || !hubId || !vehicleId) {
    return res.status(400).json({ error: 'studentId, hubId, vehicleId are required' });
  }

  const result = reservationService.reserveVehicle(studentId, hubId, vehicleId);
  if (!result.success) {
    return res.status(409).json({ error: result.message });
  }
  return res.status(201).json(result.data);
});

// POST /api/reservations/parking
router.post('/reservations/parking', (req: Request, res: Response) => {
  const { studentId, hubId, durationMinutes } = req.body;
  if (!studentId || !hubId) {
    return res.status(400).json({ error: 'studentId, hubId are required' });
  }

  const result = reservationService.reserveParkingSlot(studentId, hubId, durationMinutes);
  if (!result.success) {
    return res.status(409).json({ error: result.message });
  }
  return res.status(201).json(result.data);
});

// POST /api/trips/pickup
router.post('/trips/pickup', (req: Request, res: Response) => {
  const { studentId, reservationId } = req.body;
  if (!studentId || !reservationId) {
    return res.status(400).json({ error: 'studentId, reservationId are required' });
  }

  const result = tripService.pickupVehicle(studentId, reservationId);
  if (!result.success) {
    return res.status(400).json({ error: result.message });
  }
  return res.status(201).json(result.data);
});

// POST /api/trips/:id/return
router.post('/trips/:id/return', (req: Request, res: Response) => {
  const { id } = req.params;
  const { targetHubId, slotId, simulatePaymentFail, issueDesc } = req.body;

  if (!targetHubId) {
    return res.status(400).json({ error: 'targetHubId is required' });
  }

  const result = tripService.returnVehicle(id, targetHubId, slotId, simulatePaymentFail, issueDesc);
  if (!result.success) {
    return res.status(400).json({ error: result.message });
  }
  return res.json(result);
});

export default router;
