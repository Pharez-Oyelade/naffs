import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { ATTENDEE_ROLE_LABELS, type AttendeeRole } from '@naffs/shared';

export interface TicketPassRenderData {
  eventShortCode: string;
  eventTitle: string;
  eventVenue: string;
  validDateRange: string;
  fullName: string;
  attendeeRole: AttendeeRole;
  categoryName: string;
  fellowshipName: string;
  stateName: string;
  ticketNumber: string;
  qrToken: string;
}

export function formatEventDateRange(start: Date, end: Date): string {
  const sameYear = start.getUTCFullYear() === end.getUTCFullYear();
  const sameMonth = sameYear && start.getUTCMonth() === end.getUTCMonth();
  const sameDay = sameMonth && start.getUTCDate() === end.getUTCDate();

  const monthFmt = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });
  const startMonth = monthFmt.format(start).toUpperCase();
  const endMonth = monthFmt.format(end).toUpperCase();

  if (sameDay) {
    return `${startMonth} ${start.getUTCDate()}, ${start.getUTCFullYear()}`;
  }
  if (sameMonth) {
    return `${startMonth} ${start.getUTCDate()}–${end.getUTCDate()}, ${start.getUTCFullYear()}`;
  }
  if (sameYear) {
    return `${startMonth} ${start.getUTCDate()} – ${endMonth} ${end.getUTCDate()}, ${start.getUTCFullYear()}`;
  }
  return `${startMonth} ${start.getUTCDate()}, ${start.getUTCFullYear()} – ${endMonth} ${end.getUTCDate()}, ${end.getUTCFullYear()}`;
}

export async function generateQrDataUrl(qrToken: string): Promise<string> {
  return QRCode.toDataURL(qrToken, {
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 280,
    color: {
      dark: '#220307',
      light: '#FFFFFF',
    },
  });
}

/**
 * Generates a compact, print-ready horizontal NaFFS Event Identification Pass PDF buffer.
 * Modeled after the Leadership Summit dashed ID-pass aesthetic in Crest Oxblood, Gold & Ivory.
 */
export async function renderTicketPassPdfBuffer(data: TicketPassRenderData): Promise<Buffer> {
  const qrBuffer = await QRCode.toBuffer(data.qrToken, {
    errorCorrectionLevel: 'M',
    margin: 1,
    width: 240,
    color: {
      dark: '#220307',
      light: '#FFFFFF',
    },
  });

  // Compact landscape ID pass: 560 x 300 pt (~7.8 x 4.2 in)
  const W = 560;
  const H = 300;

  return new Promise<Buffer>((resolve, reject) => {
    const doc = new PDFDocument({
      size: [W, H],
      margin: 0,
      info: {
        Title: `${data.eventShortCode} Pass — ${data.ticketNumber}`,
        Author: 'National Fellowship of Foursquare Students (NaFFS)',
        Subject: `${data.eventTitle} Identification Pass`,
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    // Warm Parchment Ivory background
    doc.rect(0, 0, W, H).fill('#fbf8f3');

    // Dashed Crest Oxblood perforated border
    doc
      .save()
      .lineWidth(3)
      .dash(8, { space: 6 })
      .strokeColor('#561018')
      .rect(10, 10, W - 20, H - 20)
      .stroke()
      .restore();

    // Vertical divider separating left QR/event column from main attendee info
    doc.moveTo(192, 32).lineTo(192, H - 32).lineWidth(1).strokeColor('#dfd1c6').stroke();

    // Left column: NaFFS emblem header + QR code + Valid Dates
    doc
      .fillColor('#36070c')
      .font('Helvetica-Bold')
      .fontSize(13)
      .text('NaFFS', 28, 34, { width: 146, align: 'center' });
    doc
      .fillColor('#94600c')
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .text('OFFICIAL EVENT PASS', 28, 51, { width: 146, align: 'center', characterSpacing: 1.1 });

    // Framed QR box
    const qrX = 46;
    const qrY = 82;
    const qrSize = 110;
    doc
      .roundedRect(qrX - 6, qrY - 6, qrSize + 12, qrSize + 12, 8)
      .fillAndStroke('#ffffff', '#dfd1c6');
    doc.image(qrBuffer, qrX, qrY, { width: qrSize, height: qrSize });

    doc
      .fillColor('#220307')
      .font('Helvetica-Bold')
      .fontSize(8)
      .text(`VALID ${data.validDateRange}`, 24, 212, { width: 154, align: 'center' });

    doc
      .fillColor('#523c40')
      .font('Helvetica')
      .fontSize(7)
      .text('SCAN QR CODE AT CHECK-IN', 24, 232, { width: 154, align: 'center' });

    // Right column: Short Code, Event Title, Role Badge, Attendee Details
    const rx = 214;
    const rw = 318;

    doc.fillColor('#36070c').font('Helvetica-Bold').fontSize(26).text(data.eventShortCode, rx, 30, {
      width: 195,
    });

    // Role Badge Pill on top-right
    const roleLabel = ATTENDEE_ROLE_LABELS[data.attendeeRole].toUpperCase();
    doc
      .roundedRect(W - 144, 32, 114, 24, 12)
      .fill('#36070c');
    doc
      .fillColor('#f0c259')
      .font('Helvetica-Bold')
      .fontSize(7.5)
      .text(roleLabel, W - 144, 40, { width: 114, align: 'center' });

    doc
      .fillColor('#94600c')
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .text(data.eventTitle.toUpperCase(), rx, 62, { width: rw, lineBreak: false, ellipsis: true });

    // Field helper
    const drawField = (label: string, value: string, x: number, y: number, width: number) => {
      doc
        .fillColor('#7c676a')
        .font('Helvetica-Bold')
        .fontSize(7.5)
        .text(label, x, y, { width, characterSpacing: 0.7 });
      doc
        .fillColor('#1c0b0e')
        .font('Helvetica-Bold')
        .fontSize(13)
        .text(value, x, y + 11, { width, lineBreak: false, ellipsis: true });
      doc
        .moveTo(x, y + 30)
        .lineTo(x + width, y + 30)
        .lineWidth(0.75)
        .strokeColor('#dfd1c6')
        .stroke();
    };

    drawField('FULL NAME', data.fullName, rx, 98, rw);
    drawField('FELLOWSHIP / CAMPUS', data.fellowshipName, rx, 142, 178);
    drawField('STATE / REGION', data.stateName.toUpperCase(), rx + 190, 142, 128);
    drawField('PERSONNEL / TICKET ID', data.ticketNumber, rx, 186, 178);
    drawField('PASS STATUS', 'CONFIRMED', rx + 190, 186, 128);

    // Venue footer line
    doc
      .fillColor('#523c40')
      .font('Helvetica')
      .fontSize(8)
      .text(`Venue: ${data.eventVenue}`, rx, 242, { width: rw, lineBreak: false, ellipsis: true });

    doc.end();
  });
}
