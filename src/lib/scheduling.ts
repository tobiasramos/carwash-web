export const MAX_SHARED_CAPACITY = 2;

export interface OccupiedSlot {
  scheduledAt: string;
  endTime: string;
  vehicleType: string;
  isExclusive: boolean;
}

export interface SlotAvailabilityResult {
  available: boolean;
  reason: string | null;
  concurrentCount: number;
  remainingSpots: number;
  maxCapacity: number;
  blockedByExclusive: boolean;
}

export function isExclusiveVehicleType(type?: string | null): boolean {
  return type === "HEAVY";
}

export function getSlotCapacity(type?: string | null): number {
  return isExclusiveVehicleType(type) ? 1 : MAX_SHARED_CAPACITY;
}

export function checkSlotAvailability(
  startMs: number,
  endMs: number,
  vehicleType: string | null | undefined,
  occupiedSlots: OccupiedSlot[],
): SlotAvailabilityResult {
  const exclusiveRequest = isExclusiveVehicleType(vehicleType);
  const maxCapacity = exclusiveRequest ? 1 : MAX_SHARED_CAPACITY;

  const overlapping = occupiedSlots
    .map((slot) => {
      const slotStart = new Date(slot.scheduledAt).getTime();
      const slotEnd = new Date(slot.endTime).getTime();
      if (Number.isNaN(slotStart) || Number.isNaN(slotEnd) || slotEnd <= slotStart) {
        return null;
      }
      if (!(startMs < slotEnd && endMs > slotStart)) {
        return null;
      }
      return {
        start: Math.max(slotStart, startMs),
        end: Math.min(slotEnd, endMs),
        isExclusive: slot.isExclusive || isExclusiveVehicleType(slot.vehicleType),
      };
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);

  if (overlapping.length === 0) {
    return {
      available: true,
      reason: null,
      concurrentCount: 0,
      remainingSpots: maxCapacity,
      maxCapacity,
      blockedByExclusive: false,
    };
  }

  if (exclusiveRequest) {
    return {
      available: false,
      reason: "Veículo pesado exige os 2 boxes livres (horário exclusivo).",
      concurrentCount: overlapping.length,
      remainingSpots: 0,
      maxCapacity,
      blockedByExclusive: true,
    };
  }

  if (overlapping.some((item) => item.isExclusive)) {
    return {
      available: false,
      reason: "Os 2 boxes estão reservados para veículo pesado neste período.",
      concurrentCount: overlapping.length,
      remainingSpots: 0,
      maxCapacity,
      blockedByExclusive: true,
    };
  }

  // Sweep-line to calculate peak concurrent bookings within [startMs, endMs).
  // End events (-1) sort before start events (+1) on identical timestamps so
  // back-to-back bookings do not artificially collide.
  const events: Array<{ time: number; delta: number }> = [];
  for (const item of overlapping) {
    events.push({ time: item.start, delta: 1 });
    events.push({ time: item.end, delta: -1 });
  }
  events.sort((a, b) => a.time - b.time || a.delta - b.delta);

  let current = 0;
  let peakConcurrent = 0;
  for (const event of events) {
    current += event.delta;
    if (current > peakConcurrent) {
      peakConcurrent = current;
    }
  }

  const remainingSpots = Math.max(0, MAX_SHARED_CAPACITY - peakConcurrent);

  if (peakConcurrent >= MAX_SHARED_CAPACITY) {
    return {
      available: false,
      reason: `Horário lotado (${MAX_SHARED_CAPACITY}/${MAX_SHARED_CAPACITY} boxes ocupados).`,
      concurrentCount: peakConcurrent,
      remainingSpots: 0,
      maxCapacity,
      blockedByExclusive: false,
    };
  }

  return {
    available: true,
    reason: null,
    concurrentCount: peakConcurrent,
    remainingSpots,
    maxCapacity,
    blockedByExclusive: false,
  };
}
