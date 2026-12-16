import { destination, measure } from './plot-geometry.js';

export const TYPED_HEADING_LENGTH_NM = 20;

export function headingEnd(pos, heading, decl, target) {
  if (!Number.isFinite(heading) || heading < 0 || heading > 360) {
    throw new RangeError('Proa inválida.');
  }
  if (target != null) {
    measure(pos, target, decl);
    return target;
  }
  return destination(pos, heading, TYPED_HEADING_LENGTH_NM, decl);
}

function measureHeading(mark, decl) {
  if (!mark.end) return null;
  try {
    return measure(mark.pos, mark.end, decl);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return null;
  }
}

export function headingOf(mark, decl) {
  return measureHeading(mark, decl)?.mag ?? null;
}

// Newest first. Each snapshot holds only the facts of that report, never an
// earlier mark or its UI state. Undo can still restore the discarded fourth.
export function reportHistory(mark) {
  return mark?.previous ? [mark.previous, ...(mark.older ?? [])] : [];
}

export function updatePosition(mark, { pos, decl, time, heading, courseTo, target, estimated = false }) {
  const moved = pos.lat !== mark.pos.lat || pos.lon !== mark.pos.lon;
  const updated = { ...mark };
  let end = null;
  if (heading != null) {
    end = headingEnd(pos, heading, decl, target);
    delete updated.courseTo;
    delete updated.keptCourse;
    const destinationCode = courseTo || target?.id;
    if (destinationCode) updated.courseTo = destinationCode;
  } else if (moved) {
    const direction = measureHeading(mark, decl);
    if (direction) {
      const length = mark.courseTo ? TYPED_HEADING_LENGTH_NM : direction.nm;
      end = destination(pos, direction.mag, length, decl);
    }
    if (mark.courseTo) {
      delete updated.courseTo;
      updated.keptCourse = true;
    }
  } else {
    end = mark.end ?? null;
  }
  return {
    ...updated,
    pos,
    end,
    time,
    offset: null,
    estimated,
    previous: { pos: mark.pos, end: mark.end ?? null, time: mark.time,
      ...(mark.estimated && { estimated: true }) },
    older: reportHistory(mark).slice(0, 2),
  };
}
