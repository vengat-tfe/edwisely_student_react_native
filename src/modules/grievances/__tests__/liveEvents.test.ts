import { summarizeGrievanceEvents, type GrievanceLiveEvent } from '../liveEvents';

const ev = (id: string, type: string, ref?: string, action?: string): GrievanceLiveEvent => ({
  event_id: id,
  type,
  payload: { ref, action },
});

describe('summarizeGrievanceEvents', () => {
  it('dedupes by event_id, within and across batches', () => {
    const seen = new Set<string>();
    const a = summarizeGrievanceEvents(
      [
        ev('1', 'grievance.message', 'GRV-1', 'reply'),
        ev('1', 'grievance.message', 'GRV-1', 'reply'),
      ],
      seen,
    );
    expect(a.toasts).toEqual(['The college replied on GRV-1']);
    const b = summarizeGrievanceEvents([ev('1', 'grievance.message', 'GRV-1', 'reply')], seen);
    expect(b.refs).toEqual([]);
    expect(b.toasts).toEqual([]);
  });

  it('toasts staff actions only and still collects refs for student echoes', () => {
    const r = summarizeGrievanceEvents(
      [
        ev('1', 'grievance.changed', 'GRV-2', 'submitted'),
        ev('2', 'grievance.message', 'GRV-2', 'student_reply'),
        ev('3', 'grievance.changed', 'GRV-3', 'resolved'),
      ],
      new Set(),
    );
    expect(r.refs).toEqual(['GRV-2', 'GRV-3']);
    expect(r.toasts).toEqual(['GRV-3 was marked resolved. Please confirm or reopen it']);
  });

  it('flags settings with its toast and ignores unknown types', () => {
    const r = summarizeGrievanceEvents(
      [ev('1', 'grievance.settings'), ev('2', 'other.thing', 'GRV-9', 'reply')],
      new Set(),
    );
    expect(r.settings).toBe(true);
    expect(r.toasts).toEqual(['The grievance deadlines were updated']);
    expect(r.refs).toEqual([]);
  });

  it('bounds the seen set', () => {
    const seen = new Set<string>();
    const many = Array.from({ length: 300 }, (_, i) => ev(`e${i}`, 'grievance.changed', 'GRV-1'));
    summarizeGrievanceEvents(many, seen);
    expect(seen.size).toBeLessThanOrEqual(200);
  });
});
