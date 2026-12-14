// ASCII-only one-page PDF. Offsets are byte positions.
export function samplePdf() {
  const text = 'BT /F1 12 Tf 10 50 Td (Yomiiro fixture) Tj ET'
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 100] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Length ' + text.length + ' >>\nstream\n' + text + '\nendstream',
  ]
  let pdf = '%PDF-1.4\n'
  let offsets = '0000000000 65535 f \n'
  objects.forEach((obj, i) => {
    offsets += String(pdf.length).padStart(10, '0') + ' 00000 n \n'
    pdf += i + 1 + ' 0 obj\n' + obj + '\nendobj\n'
  })
  const end = pdf.length
  pdf +=
    'xref\n0 6\n' +
    offsets +
    'trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n' +
    end +
    '\n%%EOF'
  return new TextEncoder().encode(pdf)
}
