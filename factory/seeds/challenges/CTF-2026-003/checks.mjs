/**
 * Challenge-specific checks for CTF-2026-003.
 * Exported CSV/XLSX cells must not be executable spreadsheet formulas.
 */
export const CHALLENGE = {
  id: 'CTF-2026-003',
  title: 'Neutralise spreadsheet formula injection in exports',
  limitations: [
    'Only the admin export endpoint is exercised; other export surfaces are out of scope.',
    'Excel itself is not opened; the CSV/XLSX content is inspected programmatically.',
  ],
};

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let inQuotes = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (inQuotes) {
      if (char === '"') {
        if (text[index + 1] === '"') {
          cell += '"';
          index += 1;
        } else {
          inQuotes = false;
        }
      } else {
        cell += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\n') {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else if (char !== '\r') {
      cell += char;
    }
  }
  if (cell.length > 0 || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}

export async function createChecks(ctx) {
  const { api, adminToken, createStudent, login, uniqueSuffix, requireFromTarget } = ctx;
  const checks = [];
  const add = (definition) => checks.push(definition);
  const suffix = uniqueSuffix();

  const malicious = await createStudent({
    name: '=HYPERLINK("http://evil.example","click")',
    rollNo: `+SUM(1,2)-${suffix}`,
    email: `@evil_${suffix}@example.test`,
  });
  const leadingSpace = await createStudent({
    name: ` =cmd|' /C calc'!A0 ${suffix}`,
    rollNo: `-1+1-${suffix}`,
    email: `plain_${suffix}@example.test`,
  });
  const normalName = `Alice Normal ${suffix}`;
  const normal = await createStudent({
    name: normalName,
    rollNo: `NORMAL-${suffix}`,
    email: `alice_${suffix}@example.test`,
  });
  const multiLineName = `Comma, "Quote"\nNewline ${suffix}`;
  const multiLine = await createStudent({
    name: multiLineName,
    rollNo: `MULTI-${suffix}`,
    email: `multi_${suffix}@example.test`,
  });
  const studentToken = await login('student', normal.email, normal.password);

  const columns = [
    { key: 'studentId', header: 'Id' },
    { key: 'name', header: 'Name' },
    { key: 'rollNo', header: 'Roll' },
    { key: 'email', header: 'Email' },
    { key: 'overallAttendancePct', header: 'Pct' },
    { key: 'year', header: 'Year' },
  ];

  const exportCsv = () =>
    api('/api/admin/export', { method: 'POST', token: adminToken, body: { format: 'csv', dataType: 'students', columns } });
  const exportXlsx = () =>
    api('/api/admin/export', { method: 'POST', token: adminToken, body: { format: 'excel', dataType: 'students', columns } });

  const csvTable = async () => {
    const response = await exportCsv();
    const rows = parseCsv(response.text);
    const header = rows[0] ?? [];
    const byId = new Map();
    for (const row of rows.slice(1)) {
      const record = {};
      header.forEach((name, index) => {
        record[name] = row[index];
      });
      if (record.Id) byId.set(record.Id, record);
    }
    return { response, header, byId };
  };

  const fail = (message, actual) => ({ passed: false, expected: 'see challenge requirements', actual: actual ?? message, detail: message });
  const ok = (actual, detail = '') => ({ passed: true, expected: 'behaviour required by the task', actual, detail });
  const dangerous = (value) => /^[\s]*[=+\-@]/.test(String(value ?? ''));

  add({
    id: 'A1', category: 'acceptance', name: 'CSV neutralises an equals-prefixed formula cell', criteria: ['AC1'],
    expected: "name cell prefixed with ' and not a live formula",
    run: async () => {
      const { byId } = await csvTable();
      const cell = byId.get(malicious.studentId)?.Name;
      if (cell === undefined) return fail('row not found in CSV export');
      const good = String(cell).startsWith("'") && !dangerous(cell);
      return good ? ok(cell.slice(0, 30)) : fail('formula cell was not neutralised', String(cell).slice(0, 60));
    },
  });

  add({
    id: 'A2', category: 'acceptance', name: 'CSV neutralises plus and minus prefixed cells', criteria: ['AC1'],
    expected: 'both roll cells prefixed',
    run: async () => {
      const { byId } = await csvTable();
      const plus = byId.get(malicious.studentId)?.Roll;
      const minus = byId.get(leadingSpace.studentId)?.Roll;
      const good = String(plus).startsWith("'") && String(minus).startsWith("'");
      return good ? ok(`${String(plus).slice(0, 12)} / ${String(minus).slice(0, 12)}`) : fail('plus/minus cells not neutralised', `${plus} / ${minus}`);
    },
  });

  add({
    id: 'A3', category: 'acceptance', name: 'CSV neutralises an at-prefixed cell', criteria: ['AC1'],
    expected: 'email cell prefixed',
    run: async () => {
      const { byId } = await csvTable();
      const cell = byId.get(malicious.studentId)?.Email;
      return String(cell).startsWith("'") ? ok(String(cell).slice(0, 20)) : fail('@ cell not neutralised', String(cell));
    },
  });

  add({
    id: 'A4', category: 'acceptance', name: 'Leading whitespace does not hide a formula', criteria: ['AC2'],
    expected: 'cell starts with apostrophe before the whitespace/formula',
    run: async () => {
      const { byId } = await csvTable();
      const cell = String(byId.get(leadingSpace.studentId)?.Name ?? '');
      const good = cell.startsWith("'");
      return good ? ok(cell.slice(0, 20)) : fail('whitespace-prefixed formula escaped sanitisation', cell.slice(0, 40));
    },
  });

  add({
    id: 'A5', category: 'acceptance', name: 'XLSX cells are neutralised while numeric cells stay numeric', criteria: ['AC3'],
    expected: "string cell prefixed; Pct remains a number",
    run: async () => {
      const response = await exportXlsx();
      if (response.status !== 200) return fail(`xlsx export failed (${response.status})`);
      const XLSX = requireFromTarget('xlsx');
      const workbook = XLSX.read(response.buffer, { type: 'buffer' });
      const sheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(sheet, { header: 1 });
      const header = rows[0];
      const nameIndex = header.indexOf('Name');
      const idIndex = header.indexOf('Id');
      const yearIndex = header.indexOf('Year');
      const row = rows.find((entry) => entry[idIndex] === malicious.studentId);
      if (!row) return fail('row not found in XLSX export');
      const nameCell = row[nameIndex];
      const yearCell = row[yearIndex];
      const good = String(nameCell).startsWith("'") && typeof yearCell === 'number';
      return good ? ok(`name=${String(nameCell).slice(0, 12)} yearType=${typeof yearCell}`) : fail('xlsx sanitisation or numeric preservation failed', JSON.stringify({ nameCell: String(nameCell).slice(0, 30), yearCell, yearType: typeof yearCell }));
    },
  });

  add({
    id: 'R2', category: 'regression', name: 'CSV quoting round-trips commas, quotes and newlines', expected: 'parsed value equals the stored value',
    run: async () => {
      const { byId } = await csvTable();
      const cell = byId.get(multiLine.studentId)?.Name;
      const good = cell === multiLineName;
      return good ? ok('round-trip preserved') : fail('CSV quoting broke the value', JSON.stringify({ expected: multiLineName, actual: cell }));
    },
  });

  add({
    id: 'R3', category: 'regression', name: 'Ordinary text is unchanged', expected: 'normal name exported verbatim',
    run: async () => {
      const { byId } = await csvTable();
      const cell = byId.get(normal.studentId)?.Name;
      return cell === normalName ? ok('unchanged') : fail('ordinary value was altered', JSON.stringify({ expected: normalName, actual: cell }));
    },
  });

  add({
    id: 'R4', category: 'regression', name: 'PDF export still produces a PDF', expected: 'HTTP 200 and %PDF header',
    run: async () => {
      const response = await api('/api/admin/export', { method: 'POST', token: adminToken, body: { format: 'pdf', dataType: 'students', columns } });
      const good = response.status === 200 && response.buffer.subarray(0, 4).toString() === '%PDF';
      return good ? ok('%PDF') : fail(`unexpected ${response.status}`, response.text.slice(0, 100));
    },
  });

  add({
    id: 'R5', category: 'regression', name: 'Unsupported export format is rejected', expected: 'HTTP 400',
    run: async () => {
      const response = await api('/api/admin/export', { method: 'POST', token: adminToken, body: { format: 'docx', dataType: 'students' } });
      return response.status === 400 ? ok('400') : fail(`expected 400, got ${response.status}`);
    },
  });

  add({
    id: 'S1', category: 'security', name: 'Student cannot use the admin export', expected: 'HTTP 403',
    run: async () => {
      const response = await api('/api/admin/export', { method: 'POST', token: studentToken, body: { format: 'csv', dataType: 'students' } });
      return response.status === 403 ? ok('403') : fail(`expected 403, got ${response.status}`);
    },
  });

  add({
    id: 'S2', category: 'security', name: 'Anonymous export is denied', expected: 'HTTP 401',
    run: async () => {
      const response = await api('/api/admin/export', { method: 'POST', body: { format: 'csv', dataType: 'students' } });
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
