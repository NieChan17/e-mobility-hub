import {
  VehicleType,
  VehicleStatus,
  HubStatus,
  SpotStatus,
  ReservationStatus,
  TripStatus,
  PaymentStatus,
  AlertSeverity,
  AlertStatus,
} from './enums';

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
  totalPowerKw?: number;
  availablePowerKw?: number;
  capacityRate: number; // Tỷ lệ lấp đầy [0 - 100]
}

export interface ParkingSlot {
  id: string;
  hubId: string;
  slotNumber: string;
  status: SpotStatus;
  supportedVehicleType?: VehicleType;
  currentVehicleId?: string;
  hasChargingPort: boolean;
}

export interface Vehicle {
  id: string;
  plateNumber: string;
  type: VehicleType;
  status: VehicleStatus;
  currentHubId: string;
  batteryLevel: number; // 0 - 100%
  maxRangeKm: number;
  estimatedRangeKm: number;
  lastMaintainedAt?: string;
  lastUpdated?: string;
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
  pickupTime?: string;
  qrCode?: string;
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
  resolvedAt?: string;
}

export interface DispatchOrder {
  id: string;
  sourceHubId: string;
  targetHubId: string;
  vehicleIds: string[];
  status: 'PENDING' | 'IN_TRANSIT' | 'COMPLETED' | 'PARTIALLY_COMPLETED' | 'CANCELLED';
  createdAt: string;
  completedAt?: string;
}

export interface ChargingBooking {
  id: string;
  studentId: string;
  hubId: string;
  portId?: string | null;
  startTime: string;
  durationMin: number;
  requiredPowerKw: number;
  status: 'PENDING' | 'CONFIRMED' | 'CHARGING' | 'COMPLETED' | 'CANCELLED';
  createdAt: string;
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

export interface StudentNotification {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: 'CHARGING_RESCHEDULED' | 'INCIDENT_PORT_REASSIGNED' | 'GENERAL';
  relatedId?: string;
  createdAt: string;
  read: boolean;
}
