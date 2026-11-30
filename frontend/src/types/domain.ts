export type VehicleType = 'ELECTRIC_BICYCLE' | 'ELECTRIC_MOTORCYCLE';

export type VehicleStatus =
  | 'AVAILABLE'
  | 'RESERVED'
  | 'RESERVED_FOR_DISPATCH'
  | 'IN_USE'
  | 'IN_TRANSIT'
  | 'CHARGING'
  | 'MAINTENANCE';

export type HubStatus = 'ACTIVE' | 'OVERLOADED' | 'OFFLINE';

export type SpotStatus = 'AVAILABLE' | 'RESERVED' | 'OCCUPIED' | 'OUT_OF_SERVICE';

export type ReservationStatus =
  | 'PENDING'
  | 'ACTIVE'
  | 'CONFIRMED'
  | 'HANDING_OVER'
  | 'COMPLETED'
  | 'EXPIRED'
  | 'CANCELLED';

export type TripStatus = 'IN_PROGRESS' | 'COMPLETED';

export type PaymentStatus = 'PAID' | 'UNPAID';

export type AlertSeverity = 'LOW' | 'WARNING' | 'CRITICAL';

export type AlertStatus = 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'AUTO_MITIGATED';

export interface Location {
  latitude: number;
  longitude: number;
  address: string;
}

export interface Hub {
  id: string;
  name: string;
  location: Location;
  status: HubStatus;
  totalSlots: number;
  availableBikes: number;
  availableMotorcycles: number;
  totalChargingPorts: number;
  availableChargingPorts: number;
  capacityRate: number;
}

export interface Vehicle {
  id: string;
  plateNumber: string;
  type: VehicleType;
  status: VehicleStatus;
  currentHubId: string;
  batteryLevel: number;
  maxRangeKm: number;
  estimatedRangeKm: number;
  lastMaintainedAt?: string;
}

export interface Student {
  id: string;
  studentCode: string;
  fullName: string;
  email: string;
  phone: string;
  balance: number;
  hasPendingDebt: boolean;
}

export interface Reservation {
  id: string;
  studentId: string;
  hubId: string;
  vehicleId?: string;
  slotId?: string;
  vehicleType?: VehicleType;
  status: ReservationStatus;
  createdAt: string;
  expiresAt: string;
}

export interface Trip {
  id: string;
  studentId: string;
  vehicleId: string;
  startHubId: string;
  endHubId?: string;
  startSlotId?: string;
  endSlotId?: string;
  startTime: string;
  endTime?: string;
  status: TripStatus;
  distanceKm?: number;
  durationMinutes?: number;
  cost?: number;
}

export interface Invoice {
  id: string;
  tripId: string;
  studentId: string;
  amount: number;
  paymentStatus: PaymentStatus;
  createdAt: string;
  paidAt?: string;
}

export interface SystemAlert {
  id: string;
  hubId: string;
  severity: AlertSeverity;
  status: AlertStatus;
  message: string;
  metricValue: number;
  timestamp: string;
  isSimulatedNoise?: boolean;
}

export interface IncidentReport {
  id: string;
  reporterId: string;
  hubId: string;
  vehicleId?: string;
  portId?: string;
  issueType: string;
  severity: AlertSeverity;
  description: string;
  reportedAt: string;
}

export interface DispatchOrder {
  id: string;
  sourceHubId: string;
  targetHubId: string;
  vehicleIds: string[];
  status: 'PENDING' | 'IN_TRANSIT' | 'COMPLETED' | 'CANCELLED';
  createdAt: string;
  completedAt?: string;
}

export interface SimulationResult {
  scenarioType: string;
  areaId: string;
  surgePercentage: number;
  durationMinutes: number;
  projectedDeficitHubs: { hubId: string; name: string; deficitCount: number }[];
  projectedOverloadHubs: { hubId: string; name: string; overflowCount: number }[];
  recommendations: {
    sourceHubId: string;
    targetHubId: string;
    vehicleCount: number;
  }[];
}
