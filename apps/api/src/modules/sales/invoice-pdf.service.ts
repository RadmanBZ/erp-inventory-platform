import { Injectable } from '@nestjs/common';
import { formatMoney } from '@rayza/shared';
import PDFDocument from 'pdfkit';
import type { SalesService } from './sales.service';

type Invoice = Awaited<ReturnType<SalesService['getInvoice']>>;
interface Party {
  name?: string | null;
  vatNumber?: string | null;
  crNumber?: string | null;
  address?: string | null;
  phone?: string | null;
  email?: string | null;
  code?: string | null;
}

const CRIMSON = '#7a1629';
const INK = '#18181b';
const MUTED = '#71717a';
const LINE = '#e4e4e7';
const n = (v: { toString(): string }) => Number(v.toString());
const qty = (v: { toString(): string }) => n(v).toLocaleString('en-US', { maximumFractionDigits: 3 });
const money = (v: { toString(): string } | string) => n(v).toLocaleString('en-US', { minimumFractionDigits: 3, maximumFractionDigits: 3 });
const date = (d: Date) => d.toISOString().slice(0, 10);

/**
 * Renders an Oman VAT tax invoice: "Tax Invoice" title, seller and buyer VATIN, sequential
 * number, issue date, per-line VAT rate and amount, VAT totals by rate and the total in OMR.
 * Data comes from the snapshot frozen at issue, so reprints never change.
 */
@Injectable()
export class InvoicePdfService {
  render(inv: Invoice): Promise<Buffer> {
    const snap = inv.snapshot as unknown as { seller: Party; buyer: Party; footer?: string | null };
    const doc = new PDFDocument({ size: 'A4', margin: 44, info: { Title: `Tax Invoice ${inv.number}`, Author: snap.seller.name ?? 'Rayza' } });
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    const done = new Promise<Buffer>((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));

    const W = doc.page.width;
    const L = 44;
    const R = W - 44;

    // header band
    doc.rect(0, 0, W, 112).fill(CRIMSON);
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(22).text('TAX INVOICE', L, 36);
    doc.font('Helvetica').fontSize(9).fillColor('#f0a1ae').text(inv.status === 'VOID' ? 'VOID' : 'Original', L, 66);
    doc.font('Helvetica-Bold').fontSize(13).fillColor('#ffffff').text(snap.seller.name ?? '', L, 36, { width: R - L, align: 'right' });
    doc.font('Helvetica').fontSize(8.5).fillColor('#f6d5db');
    const sellerLines = [snap.seller.address, snap.seller.vatNumber && `VATIN ${snap.seller.vatNumber}`, snap.seller.crNumber && `CR ${snap.seller.crNumber}`, [snap.seller.phone, snap.seller.email].filter(Boolean).join(' · ')].filter(Boolean) as string[];
    doc.text(sellerLines.join('\n'), L, 56, { width: R - L, align: 'right', lineGap: 1.5 });

    // meta + buyer
    let y = 136;
    doc.fillColor(MUTED).fontSize(8).font('Helvetica-Bold').text('BILL TO', L, y);
    doc.fillColor(INK).font('Helvetica-Bold').fontSize(11).text(snap.buyer.name ?? '', L, y + 13);
    doc.font('Helvetica').fontSize(9).fillColor('#3f3f46');
    const buyerLines = [snap.buyer.address, snap.buyer.vatNumber && `VATIN ${snap.buyer.vatNumber}`, snap.buyer.code && `Customer ${snap.buyer.code}`].filter(Boolean) as string[];
    doc.text(buyerLines.join('\n'), L, y + 29, { width: 250, lineGap: 1.5 });

    const meta: [string, string][] = [
      ['Invoice number', inv.number],
      ['Issue date', date(inv.issueDate)],
      ['Due date', date(inv.dueDate)],
      ['Sales order', inv.salesOrder?.number ?? '—'],
      ['Currency', 'OMR'],
    ];
    meta.forEach(([k, v], i) => {
      doc.font('Helvetica').fontSize(8.5).fillColor(MUTED).text(k, 330, y + i * 16, { width: 100 });
      doc.font('Helvetica-Bold').fillColor(INK).text(v, 430, y + i * 16, { width: R - 430, align: 'right' });
    });

    // table
    y = 238;
    const cols = [
      { h: '#', x: L, w: 18, a: 'left' as const },
      { h: 'Description', x: L + 20, w: 178, a: 'left' as const },
      { h: 'Qty', x: L + 200, w: 46, a: 'right' as const },
      { h: 'Unit price', x: L + 248, w: 62, a: 'right' as const },
      { h: 'Disc %', x: L + 312, w: 36, a: 'right' as const },
      { h: 'VAT %', x: L + 350, w: 34, a: 'right' as const },
      { h: 'VAT', x: L + 386, w: 50, a: 'right' as const },
      { h: 'Net amount', x: L + 438, w: R - (L + 438), a: 'right' as const },
    ];
    doc.rect(L, y, R - L, 22).fill('#f4f4f5');
    doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#52525b');
    cols.forEach((c) => doc.text(c.h.toUpperCase(), c.x + 4, y + 8, { width: c.w - 6, align: c.a }));
    y += 28;
    doc.font('Helvetica').fontSize(8.8).fillColor(INK);
    inv.lines.forEach((l, i) => {
      if (y > doc.page.height - 200) {
        doc.addPage();
        y = 60;
      }
      const cells = [String(i + 1), `${l.description}\n`, qty(l.quantity), money(l.unitPrice), n(l.discountPct) ? n(l.discountPct).toFixed(2) : '—', n(l.vatRate).toFixed(0), money(l.lineVat), money(l.lineNet)];
      cols.forEach((c, ci) => doc.fillColor(ci === 0 ? MUTED : INK).text(cells[ci]!.trim(), c.x + 4, y, { width: c.w - 6, align: c.a }));
      doc.fontSize(7).fillColor(MUTED).text(l.product.sku, cols[1]!.x + 4, y + 11, { width: cols[1]!.w });
      doc.fontSize(8.8);
      y += 26;
      doc.moveTo(L, y - 6).lineTo(R, y - 6).strokeColor(LINE).lineWidth(0.6).stroke();
    });

    // VAT breakdown + totals
    y += 8;
    doc.font('Helvetica-Bold').fontSize(8).fillColor(MUTED).text('VAT SUMMARY', L, y);
    inv.vatBreakdown.forEach((b, i) => {
      doc.font('Helvetica').fontSize(8.5).fillColor('#3f3f46').text(`${Number(b.rate).toFixed(0)}% on OMR ${money(b.taxable)}`, L, y + 14 + i * 14);
      doc.text(`OMR ${money(b.vat)}`, L + 150, y + 14 + i * 14, { width: 80, align: 'right' });
    });
    const totals: [string, string, boolean][] = [
      ['Subtotal (excl. VAT)', money(inv.subtotal), false],
      ['VAT', money(inv.vatTotal), false],
      ['Total (incl. VAT)', money(inv.total), true],
    ];
    if (n(inv.amountPaid) || n(inv.amountCredited)) {
      totals.push(['Paid / credited', money(n(inv.amountPaid) + n(inv.amountCredited)), false], ['Balance due', money(inv.balance), true]);
    }
    totals.forEach(([k, v, strong], i) => {
      const ty = y + i * 20;
      if (strong) doc.rect(330, ty - 5, R - 330, 19).fill('#fdf2f4');
      doc.font(strong ? 'Helvetica-Bold' : 'Helvetica').fontSize(strong ? 10 : 9).fillColor(strong ? CRIMSON : '#3f3f46').text(k, 338, ty, { width: 120 });
      doc.text(`OMR ${v}`, 450, ty, { width: R - 458, align: 'right' });
    });

    // footer
    const fy = doc.page.height - 86;
    doc.moveTo(L, fy).lineTo(R, fy).strokeColor(LINE).stroke();
    doc.font('Helvetica').fontSize(8).fillColor(MUTED);
    doc.text(snap.footer ?? 'Thank you for your business.', L, fy + 10, { width: R - L - 120 });
    doc.text(`Amounts in Omani rial. Total payable ${formatMoney(inv.balance)}.`, L, fy + 24, { width: R - L - 120 });
    doc.fillColor(CRIMSON).font('Helvetica-Bold').text('Rayza', R - 100, fy + 10, { width: 100, align: 'right' });
    doc.end();
    return done;
  }
}
