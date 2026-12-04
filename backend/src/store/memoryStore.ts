import {
  Hub,
  Vehicle,
  ParkingSlot,
  Student,
  Reservation,
  Trip,
  Invoice,
  SystemAlert,
  IncidentReport,
  DispatchOrder,
  ChargingBooking,
  StudentNotification,
} from '../domain/models';
import {
  initialHubs,
  initialStudents,
  initialVehicles,
  initialSlots,
} from './seedData';

export interface AppState {
  hubs: Hub[];
  vehicles: Vehicle[];
  slots: ParkingSlot[];
  students: Student[];
  reservations: Reservation[];
  trips: Trip[];
  invoices: Invoice[];
  alerts: SystemAlert[];
  incidents: IncidentReport[];
  dispatchOrders: DispatchOrder[];
  chargingBookings: ChargingBooking[];
  notifications: StudentNotification[];
}

export class MemoryStore {
  private static instance: MemoryStore;
  private state: AppState;
  private locks: Set<string> = new Set();

  private constructor() {
    this.state = this.getInitialState();
  }

  public static getInstance(): MemoryStore {
    if (!MemoryStore.instance) {
      MemoryStore.instance = new MemoryStore();
    }
    return MemoryStore.instance;
  }

  private getInitialState(): AppState {
    return {
      hubs: JSON.parse(JSON.stringify(initialHubs)),
      vehicles: JSON.parse(JSON.stringify(initialVehicles)),
      slots: JSON.parse(JSON.stringify(initialSlots)),
      students: JSON.parse(JSON.stringify(initialStudents)),
      reservations: [],
      trips: [],
      invoices: [],
      alerts: [],
      incidents: [],
      dispatchOrders: [],
      chargingBookings: [],
      notifications: [],
    };
  }

  public getState(): AppState {
    return this.state;
  }

  public resetState(): void {
    this.state = this.getInitialState();
    this.locks.clear();
  }

  public acquireLock(resourceId: string): boolean {
    if (this.locks.has(resourceId)) {
      return false; // Đang bị khóa -> Tranh chấp
    }
    this.locks.add(resourceId);
    return true;
  }

  public releaseLock(resourceId: string): void {
    this.locks.delete(resourceId);
  }

  public isLocked(resourceId: string): boolean {
    return this.locks.has(resourceId);
  }
}

export const store = MemoryStore.getInstance();
