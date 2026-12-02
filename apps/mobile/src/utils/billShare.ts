import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { formatMoney } from '@businessfriend/shared';

export interface BillLineDisplay {
  name: string;
  deliveredQty: number;
  returnedQty: number;
  unitPriceCents: number;
  lineTotalCents: number;
}

export interface PrintableBill {
  producerName: string;
  currencySymbol: string;
  billNumber: string;
  deliveredAt: string;
  outletName: string;
  riderName: string;
  lines: BillLineDisplay[];
  previousBalanceCents: number;
  netTotalCents: number;
  paidCashCents: number;
  paidTransferCents: number;
  newBalanceCents: number;
}

export async function shareOutletBillPdf(bill: PrintableBill) {
  const rowsHtml = bill.lines
    .map(
      (l) => `
      <tr>
        <td>${l.name}</td>
        <td style="text-align:right">${l.deliveredQty}</td>
        <td style="text-align:right">${l.returnedQty}</td>
        <td style="text-align:right">${formatMoney(l.unitPriceCents, bill.currencySymbol)}</td>
        <td style="text-align:right">${formatMoney(l.lineTotalCents, bill.currencySymbol)}</td>
      </tr>`,
    )
    .join('');

  const html = `
    <html>
      <body style="font-family: sans-serif; padding: 24px; color: #0f172a;">
        <h2 style="margin:0; color:#ea580c;">${bill.producerName}</h2>
        <p style="margin:4px 0 16px; color:#64748b;">Bill #: ${bill.billNumber} | Date: ${bill.deliveredAt.slice(0, 10)}</p>
        <p><strong>Outlet:</strong> ${bill.outletName}<br/><strong>Rider:</strong> ${bill.riderName}</p>
        <table style="width:100%; border-collapse:collapse; margin-top:12px;">
          <thead>
            <tr style="border-bottom:2px solid #cbd5e1; text-align:left;">
              <th>Item</th>
              <th style="text-align:right">Del</th>
              <th style="text-align:right">Ret</th>
              <th style="text-align:right">Price</th>
              <th style="text-align:right">Total</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <hr style="margin:16px 0;" />
        <p style="text-align:right;">
          Previous Balance: ${formatMoney(bill.previousBalanceCents, bill.currencySymbol)}<br/>
          <strong>Today's Net Bill: ${formatMoney(bill.netTotalCents, bill.currencySymbol)}</strong><br/>
          Paid Cash: ${formatMoney(bill.paidCashCents, bill.currencySymbol)}<br/>
          Paid Transfer: ${formatMoney(bill.paidTransferCents, bill.currencySymbol)}<br/>
          <strong style="font-size:16px;">New Balance Due: ${formatMoney(bill.newBalanceCents, bill.currencySymbol)}</strong>
        </p>
      </body>
    </html>
  `;

  const { uri } = await Print.printToFileAsync({ html });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(uri, {
      mimeType: 'application/pdf',
      dialogTitle: `Share Bill ${bill.billNumber} via WhatsApp`,
    });
  }
}
