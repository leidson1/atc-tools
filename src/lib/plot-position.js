import { destination, measure } from './plot-geometry.js';

const TYPED_HEADING_LENGTH_NM = 20;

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

export function updatePosition(mark, { pos, decl, time, heading, courseTo, estimated = false }) {
  let end = null;
  if (heading != null) {
    if (!Number.isFinite(heading) || heading < 0 || heading > 360) {
      throw new RangeError('Proa inválida.');
    }
    end = destination(pos, heading, TYPED_HEADING_LENGTH_NM, decl);
  } else if (pos.lat === mark.pos.lat && pos.lon === mark.pos.lon) {
    end = mark.end ?? null;
  } else {
    const direction = measureHeading(mark, decl);
    if (direction) end = destination(pos, direction.mag, direction.nm, decl);
  }

  const updated = { ...mark };
  if (heading != null) {
    delete updated.courseTo;
    delete updated.keptCourse;
    if (courseTo) updated.courseTo = courseTo;
  } else if (mark.courseTo && (pos.lat !== mark.pos.lat || pos.lon !== mark.pos.lon)) {
    // A blank HDG retains the angle, not a new direct-to from the updated position.
    delete updated.courseTo;
    updated.keptCourse = true;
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
