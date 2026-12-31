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
  overlapsExisting: boolean;
}

export interface DayOccupancySegment {
  startMs: number;
  endMs: number;
  startLabel: string;
  endLabel: string;
  usedBoxes: number;
  isExclusive: boolean;
}

export function isExclusiveVehicleType(type?: string | null): boolean {
  return type === "HEAVY";
}

export function getSlotCapacity(type?: string | null): number {
  return isExclusiveVehicleType(type) ? 1 : MAX_SHARED_CAPACITY;
}

function formatClock(ms: number): string {
  return new Date(ms).toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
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
        rawStart: slotStart,
        rawEnd: slotEnd,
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
      overlapsExisting: false,
    };
  }

  const reqLabel = `${formatClock(startMs)}–${formatClock(endMs)}`;

  if (exclusiveRequest) {
    const first = overlapping[0];
    return {
      available: false,
      reason: `Veículo pesado (${reqLabel}) exige os 2 boxes livres, mas há reserva entre ${formatClock(first.rawStart)}–${formatClock(first.rawEnd)}.`,
      concurrentCount: overlapping.length,
      remainingSpots: 0,
      maxCapacity,
      blockedByExclusive: true,
      overlapsExisting: true,
    };
  }

  const exclusiveHit = overlapping.find((item) => item.isExclusive);
  if (exclusiveHit) {
    return {
      available: false,
      reason: `Os 2 boxes estão reservados para veículo pesado (${formatClock(exclusiveHit.rawStart)}–${formatClock(exclusiveHit.rawEnd)}).`,
      concurrentCount: overlapping.length,
      remainingSpots: 0,
      maxCapacity,
      blockedByExclusive: true,
      overlapsExisting: true,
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
  let peakStart = startMs;
  let peakEnd = endMs;
  for (let i = 0; i < events.length; i += 1) {
    current += events[i].delta;
    if (current > peakConcurrent) {
      peakConcurrent = current;
      peakStart = events[i].time;
      peakEnd = events[i + 1]?.time ?? endMs;
    }
  }

  const remainingSpots = Math.max(0, MAX_SHARED_CAPACITY - peakConcurrent);

  if (peakConcurrent >= MAX_SHARED_CAPACITY) {
    return {
      available: false,
      reason: `Horário lotado para ${reqLabel}: ${MAX_SHARED_CAPACITY}/${MAX_SHARED_CAPACITY} boxes ocupados entre ${formatClock(peakStart)}–${formatClock(peakEnd)}.`,
      concurrentCount: peakConcurrent,
      remainingSpots: 0,
      maxCapacity,
      blockedByExclusive: false,
      overlapsExisting: true,
    };
  }

  return {
    available: true,
    reason: null,
    concurrentCount: peakConcurrent,
    remainingSpots,
    maxCapacity,
    blockedByExclusive: false,
    overlapsExisting: true,
  };
}

/**
 * Builds an identical chronological list of occupied box intervals for a given
 * local day (independent of which user or vehicle type is viewing the screen).
 */
export function buildDayBoxTimeline(
  dateKey: string,
  occupiedSlots: OccupiedSlot[],
): DayOccupancySegment[] {
  if (!dateKey) return [];
  const [y, m, d] = dateKey.split("-").map(Number);
  if (Number.isNaN(y) || Number.isNaN(m) || Number.isNaN(d)) return [];

  const dayStart = new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
  const dayEnd = new Date(y, m - 1, d, 23, 59, 59, 999).getTime();

  const events: Array<{
    time: number;
    delta: number;
    exclusiveDelta: number;
  }> = [];

  for (const slot of occupiedSlots) {
    const rawStart = new Date(slot.scheduledAt).getTime();
    const rawEnd = new Date(slot.endTime).getTime();
    if (Number.isNaN(rawStart) || Number.isNaN(rawEnd) || rawEnd <= rawStart) {
      continue;
    }
    if (rawEnd <= dayStart || rawStart >= dayEnd) {
      continue;
    }
    const clampedStart = Math.max(rawStart, dayStart);
    const clampedEnd = Math.min(rawEnd, dayEnd);
    const isExclusive =
      slot.isExclusive || isExclusiveVehicleType(slot.vehicleType);
    const weight = isExclusive ? MAX_SHARED_CAPACITY : 1;

    events.push({
      time: clampedStart,
      delta: weight,
      exclusiveDelta: isExclusive ? 1 : 0,
    });
    events.push({
      time: clampedEnd,
      delta: -weight,
      exclusiveDelta: isExclusive ? -1 : 0,
    });
  }

  if (events.length === 0) return [];
  events.sort((a, b) => a.time - b.time || a.delta - b.delta);

  const segments: DayOccupancySegment[] = [];
  let activeBoxes = 0;
  let activeExclusive = 0;

  for (let i = 0; i < events.length; i += 1) {
    activeBoxes += events[i].delta;
    activeExclusive += events[i].exclusiveDelta;

    const nextTime = events[i + 1]?.time;
    if (nextTime === undefined || nextTime <= events[i].time) {
      continue;
    }
    if (activeBoxes <= 0) {
      continue;
    }

    const usedBoxes = Math.min(MAX_SHARED_CAPACITY, activeBoxes);
    const isExclusive = activeExclusive > 0;
    const prev = segments[segments.length - 1];

    if (
      prev &&
      prev.endMs === events[i].time &&
      prev.usedBoxes === usedBoxes &&
      prev.isExclusive === isExclusive
    ) {
      prev.endMs = nextTime;
      prev.endLabel = formatClock(nextTime);
    } else {
      segments.push({
        startMs: events[i].time,
        endMs: nextTime,
        startLabel: formatClock(events[i].time),
        endLabel: formatClock(nextTime),
        usedBoxes,
        isExclusive,
      });
    }
  }

  return segments;
}
