/**
 * Challenge-specific checks for CTF-2026-002.
 * Leave review must validate identifiers and require a rationale for rejection.
 */
export const CHALLENGE = {
  id: 'CTF-2026-002',
  title: 'Harden leave review decisions',
  limitations: [
    'Checks exercise the HTTP review workflow; browser rendering is not covered.',
    'The note-length limit is a policy choice (500), not a database constraint.',
  ],
};

export async function createChecks(ctx) {
  const { api, adminToken, sql, schemaName, createStudent, createLeave, login, uniqueSuffix } = ctx;
  const checks = [];
  const add = (definition) => checks.push(definition);
  const suffix = uniqueSuffix();

  const student = await createStudent({
    name: 'Leave Student',
    rollNo: `LEAVE-${suffix}`,
    email: `leave_${suffix}@example.test`,
  });
  const studentToken = await login('student', student.email, student.password);

  const newLeave = async (status = 'PENDING') =>
    (await createLeave({ studentId: student.studentId, fromDate: '2026-03-01', toDate: '2026-03-02', status })).leaveId;

  const review = async (leaveId, body, token = adminToken) =>
    api(`/api/admin/leaves/${leaveId}/review`, { method: 'PUT', token, body });

  const leaveStatus = async (leaveId) => {
    const rows = await sql(`SELECT status, review_note FROM ${schemaName}.leave_applications WHERE leave_id = $1`, [leaveId]);
    return rows[0] ?? null;
  };

  const fail = (message, actual) => ({ passed: false, expected: 'see challenge requirements', actual: actual ?? message, detail: message });
  const ok = (actual, detail = '') => ({ passed: true, expected: 'behaviour required by the task', actual, detail });

  add({
    id: 'A1', category: 'acceptance', name: 'Rejection without a note is refused and changes nothing', criteria: ['AC1'],
    expected: 'HTTP 400 with NOTE_REQUIRED_FOR_REJECTION; leave stays PENDING',
    run: async () => {
      const leaveId = await newLeave();
      const response = await review(leaveId, { status: 'REJECTED' });
      const row = await leaveStatus(leaveId);
      const good = response.status === 400 && response.json?.code === 'NOTE_REQUIRED_FOR_REJECTION' && row?.status === 'PENDING';
      return good ? ok('400 and PENDING') : fail('rejection without note was not refused', JSON.stringify({ status: response.status, code: response.json?.code, leave: row }));
    },
  });

  add({
    id: 'A2', category: 'acceptance', name: 'Malformed leave id is a client error, not a server error', criteria: ['AC2'],
    expected: 'HTTP 400',
    run: async () => {
      const response = await review('not-a-uuid', { status: 'APPROVED' });
      return response.status === 400 ? ok('400') : fail(`expected 400, got ${response.status}`, response.text.slice(0, 160));
    },
  });

  add({
    id: 'A3', category: 'acceptance', name: 'Overlong review note is refused', criteria: ['AC3'],
    expected: 'HTTP 400 with NOTE_TOO_LONG',
    run: async () => {
      const leaveId = await newLeave();
      const response = await review(leaveId, { status: 'REJECTED', note: 'x'.repeat(501) });
      const good = response.status === 400 && response.json?.code === 'NOTE_TOO_LONG';
      return good ? ok('400') : fail(`expected 400 NOTE_TOO_LONG, got ${response.status}`, response.text.slice(0, 160));
    },
  });

  add({
    id: 'E1', category: 'edge', name: 'Exactly 500 characters is accepted', criteria: ['AC3'],
    expected: 'HTTP 200',
    run: async () => {
      const leaveId = await newLeave();
      const response = await review(leaveId, { status: 'REJECTED', note: 'y'.repeat(500) });
      return response.status === 200 ? ok('200') : fail(`expected 200, got ${response.status}`, response.text.slice(0, 160));
    },
  });

  add({
    id: 'R2', category: 'regression', name: 'A reasoned rejection still records the decision', expected: 'HTTP 200 and REJECTED with note',
    run: async () => {
      const leaveId = await newLeave();
      const response = await review(leaveId, { status: 'REJECTED', note: 'Medical certificate expired' });
      const row = await leaveStatus(leaveId);
      const good = response.status === 200 && row?.status === 'REJECTED' && row?.review_note === 'Medical certificate expired';
      return good ? ok('REJECTED with note') : fail('reasoned rejection regressed', JSON.stringify({ status: response.status, leave: row }));
    },
  });

  add({
    id: 'R3', category: 'regression', name: 'Approval without a note is still allowed', expected: 'HTTP 200 and APPROVED',
    run: async () => {
      const leaveId = await newLeave();
      const response = await review(leaveId, { status: 'APPROVED' });
      const row = await leaveStatus(leaveId);
      const good = response.status === 200 && row?.status === 'APPROVED';
      return good ? ok('APPROVED') : fail('approval without note regressed', JSON.stringify({ status: response.status, leave: row }));
    },
  });

  add({
    id: 'R4', category: 'regression', name: 'A reviewed leave cannot be reviewed twice', expected: 'HTTP 404 on the second review',
    run: async () => {
      const leaveId = await newLeave();
      await review(leaveId, { status: 'APPROVED' });
      const second = await review(leaveId, { status: 'REJECTED', note: 'second decision' });
      return second.status === 404 ? ok('404') : fail(`expected 404, got ${second.status}`);
    },
  });

  add({
    id: 'R5', category: 'regression', name: 'Leave review queue still lists applications', expected: 'HTTP 200 with data array',
    run: async () => {
      const response = await api('/api/admin/leaves', { token: adminToken });
      const good = response.status === 200 && Array.isArray(response.json?.data);
      return good ? ok('200 array') : fail(`unexpected ${response.status}`, response.text.slice(0, 120));
    },
  });

  add({
    id: 'S1', category: 'security', name: 'Student cannot review leave', expected: 'HTTP 403',
    run: async () => {
      const leaveId = await newLeave();
      const response = await review(leaveId, { status: 'APPROVED' }, studentToken);
      return response.status === 403 ? ok('403') : fail(`expected 403, got ${response.status}`);
    },
  });

  add({
    id: 'S2', category: 'security', name: 'Anonymous review is denied', expected: 'HTTP 401',
    run: async () => {
      const leaveId = await newLeave();
      const response = await api(`/api/admin/leaves/${leaveId}/review`, { method: 'PUT', body: { status: 'APPROVED' } });
      return response.status === 401 ? ok('401') : fail(`expected 401, got ${response.status}`);
    },
  });

  add({
    id: 'R1', category: 'regression', name: 'Health endpoint still works', expected: 'HTTP 200',
    run: async () => {
      const response = await api('/health');
      return response.status === 200 ? ok('200') : fail(`expected 200, got ${response.status}`);
    },
  });

  return checks;
}
