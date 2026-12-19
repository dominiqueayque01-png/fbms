export function buildCsvContent(headers: string[], rows: Array<Array<string | number>>): string {
  const escape = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
  return [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
}
