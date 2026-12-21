const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;

function lineKey(line) {
  if (line.lineId) return `lid:${String(line.lineId)}`;
  if (line.product) return `pid:${String(line.product)}`;
  return `name:${String(line.item || '').trim().toLowerCase()}`;
}

function sumReceived(grns) {
  const totals = new Map();
  const damaged = new Map();
  const missing = new Map();

  for (const grn of grns) {
    for (const line of grn.items || []) {
      const key = lineKey(line);
      const accepted = line.acceptedQty !== undefined ? Number(line.acceptedQty) : Number(line.qty || 0);
      totals.set(key, round2((totals.get(key) || 0) + accepted));
      damaged.set(key, round2((damaged.get(key) || 0) + Number(line.damagedQty || 0)));
      missing.set(key, round2((missing.get(key) || 0) + Number(line.missingQty || 0)));
    }
  }
  return { totals, damaged, missing };
}

function threeWayMatch(po, grns, invoice, options = {}) {
  const issues = [];
  const priceTolerancePct = Number(options.priceTolerancePercent || 0);
  const { totals: received, damaged, missing } = sumReceived(grns);

  const poByKey = new Map();
  const poByName = new Map();
  for (const line of po.items || []) {
    poByKey.set(lineKey(line), line);
    poByName.set(String(line.item || '').trim().toLowerCase(), line);
  }

  // Check GRN vs PO discrepancies
  for (const line of po.items || []) {
    const key = lineKey(line);
    const got = received.get(key) || 0;
    const dmg = damaged.get(key) || 0;
    const mis = missing.get(key) || 0;
    if (got > line.qty) {
      issues.push(`${line.item}: accepted quantity (${got}) exceeds ordered quantity (${line.qty})`);
    }
    if (dmg > 0) {
      issues.push(`${line.item}: ${dmg} unit(s) reported damaged during receiving`);
    }
    if (mis > 0) {
      issues.push(`${line.item}: ${mis} unit(s) reported missing during receiving`);
    }
  }

  // Aggregate invoice lines to catch duplicate-line overbilling
  const billedTotals = new Map();
  for (const billed of invoice.items || []) {
    let poLine = poByKey.get(lineKey(billed));
    if (!poLine) {
      poLine = poByName.get(String(billed.item || '').trim().toLowerCase());
    }
    if (!poLine) {
      issues.push(`${billed.item}: not present on PO ${po.poNumber || ''}`.trim());
      continue;
    }

    const key = lineKey(poLine);
    const qty = Number(billed.qty || 0);
    const unitPrice = Number(billed.unitPrice || 0);
    billedTotals.set(key, round2((billedTotals.get(key) || 0) + qty));

    const poPrice = round2(poLine.unitPrice);
    const invPrice = round2(unitPrice);
    const maxDiff = priceTolerancePct > 0 ? (poPrice * priceTolerancePct) / 100 : 0.009;
    if (Math.abs(invPrice - poPrice) > maxDiff) {
      issues.push(`${poLine.item}: invoice unit price (${invPrice}) differs from PO unit price (${poPrice})`);
    }
  }

  for (const [key, totalBilled] of billedTotals.entries()) {
    const poLine = poByKey.get(key);
    const got = received.get(key) || 0;
    if (totalBilled > got) {
      issues.push(`${poLine.item}: billed quantity (${totalBilled}) exceeds accepted received quantity (${got})`);
    }
    if (totalBilled > poLine.qty) {
      issues.push(`${poLine.item}: billed quantity (${totalBilled}) exceeds ordered quantity (${poLine.qty})`);
    }
  }

  return { matched: issues.length === 0, issues };
}

function receiptStatus(po, grns) {
  const { totals: received } = sumReceived(grns);
  const allDone = po.items.every((l) => (received.get(lineKey(l)) || 0) >= Number(l.qty));
  if (allDone) return 'received';
  const anyReceived = po.items.some((l) => (received.get(lineKey(l)) || 0) > 0);
  return anyReceived ? 'partially_received' : 'open';
}

module.exports = { threeWayMatch, receiptStatus, sumReceived, lineKey, round2 };
