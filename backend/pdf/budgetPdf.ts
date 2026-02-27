import PDFDocument from 'pdfkit';
import { Budget } from '../db/types';

export function generateBudgetPdf(budget: Budget): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', margin: 40 });
  const chunks: Buffer[] = [];
  doc.on('data', (chunk) => chunks.push(chunk));

  return new Promise((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    doc.fontSize(18).text('ORÇAMENTO KLAUS 3.0', { align: 'center' });
    doc.moveDown();
    doc.fontSize(12).text(`ID: ${budget.id}`);
    doc.text(`Cliente: ${budget.cliente}`);
    doc.text(`Serviço: ${budget.servico}`);
    doc.text(`Valor: R$ ${budget.valor.toFixed(2)}`);
    doc.text(`Status: ${budget.status}`);

    doc.end();
  });
}
