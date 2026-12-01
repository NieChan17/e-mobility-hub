import { Router, Request, Response } from 'express';
import { reservationService } from './reservation.service';
import { tripService } from './trip.service';
import { ServiceResult } from './booking.helpers';

const router = Router();

/** Trả lỗi theo định dạng chung: { error, suggestedHubs? } để frontend hiển thị gợi ý Hub lân cận. */
function sendError(res: Response, result: ServiceResult<unknown>) {
  return res.status(result.status).json({ error: result.message, suggestedHubs: result.suggestedHubs });
}

// POST /api/reservations/vehicle - UC3: Đặt xe
router.post('/reservations/vehicle', (req: Request, res: Response) => {
  const { studentId, hubId, vehicleId } = req.body;
  if (!studentId || !hubId || !vehicleId) {
    return res.status(400).json({ error: 'studentId, hubId, vehicleId are required' });
  }

  const result = reservationService.reserveVehicle(studentId, hubId, vehicleId);
  if (!result.success) return sendError(res, result);
  return res.status(result.status).json(result.data);
});

// POST /api/reservations/parking - UC4: Đặt chỗ đỗ cá nhân
router.post('/reservations/parking', (req: Request, res: Response) => {
  const { studentId, hubId, vehicleType, durationMinutes } = req.body;
  if (!studentId || !hubId) {
    return res.status(400).json({ error: 'studentId, hubId are required' });
  }

  const holdMinutes = durationMinutes !== undefined ? Number(durationMinutes) : undefined;
  const result = reservationService.reserveParkingSlot(studentId, hubId, vehicleType, holdMinutes);
  if (!result.success) return sendError(res, result);
  return res.status(result.status).json(result.data);
});

// POST /api/reservations/:id/cancel - Hủy đơn đặt xe / giữ chỗ (luồng thay thế 5a)
router.post('/reservations/:id/cancel', (req: Request, res: Response) => {
  const { studentId } = req.body;
  if (!studentId) {
    return res.status(400).json({ error: 'studentId is required' });
  }

  const result = reservationService.cancelReservation(studentId, req.params.id);
  if (!result.success) return sendError(res, result);
  return res.status(result.status).json(result.data);
});

// POST /api/trips/pickup - UC5: Nhận & mở khóa xe
router.post('/trips/pickup', (req: Request, res: Response) => {
  const { studentId, reservationId } = req.body;
  if (!studentId || !reservationId) {
    return res.status(400).json({ error: 'studentId, reservationId are required' });
  }

  const result = tripService.pickupVehicle(studentId, reservationId);
  if (!result.success) return sendError(res, result);
  return res.status(result.status).json(result.data);
});

// POST /api/trips/:id/return - UC6: Trả xe & xử lý công nợ
router.post('/trips/:id/return', (req: Request, res: Response) => {
  const { targetHubId, slotId, simulatePaymentFail, issueDesc } = req.body;
  if (!targetHubId) {
    return res.status(400).json({ error: 'targetHubId is required' });
  }

  const result = tripService.returnVehicle(req.params.id, targetHubId, slotId, !!simulatePaymentFail, issueDesc);
  if (!result.success) return sendError(res, result);
  return res.status(result.status).json({ success: true, ...result.data });
});

export default router;
