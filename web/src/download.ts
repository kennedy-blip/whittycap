export function downloadReport(
  report: unknown,
  filename:
    'whittycap-field-report.json' | 'whittycap-link-report.json' = 'whittycap-field-report.json',
) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' }),
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
