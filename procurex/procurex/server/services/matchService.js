// Sum received quantities across all GRNs for a PO, keyed by item name
function sumReceived(grns) {
  const totals = {};
  for (const grn of grns) {
    for (const line of grn.items) {
      totals[line.item] = (totals[line.item] || 0) + line.qty;
    }
  }
  return totals;
}

// Three-way match: PO vs GRN (goods received) vs Invoice (billed)
function threeWayMatch(po, grns, invoice) {
  const issues = [];
  const received = sumReceived(grns);
  const poLines = Object.fromEntries(po.items.map((l) => [l.item, l]));

  // Received more than ordered
  for (const line of po.items) {
    const got = received[line.item] || 0;
    if (got > line.qty) {
      issues.push(`${line.item}: received ${got}, but only ${line.qty} ordered`);
    }
  }

  // Invoice checks
  for (const billed of invoice.items) {
    const poLine = poLines[billed.item];
    if (!poLine) {
      issues.push(`${billed.item}: not present on the PO`);
      continue;
    }
    const got = received[billed.item] || 0;
    if (billed.qty > got) {
      issues.push(`${billed.item}: billed ${billed.qty}, but only ${got} received`);
    }
    if (billed.unitPrice !== poLine.unitPrice) {
      issues.push(
        `${billed.item}: invoice price ${billed.unitPrice} differs from PO price ${poLine.unitPrice}`
      );
    }
  }

  return { matched: issues.length === 0, issues };
}

// PO receipt status after a GRN is recorded
function receiptStatus(po, grns) {
  const received = sumReceived(grns);
  const allDone = po.items.every((l) => (received[l.item] || 0) >= l.qty);
  if (allDone) return 'received';
  const anyReceived = po.items.some((l) => (received[l.item] || 0) > 0);
  return anyReceived ? 'partially_received' : 'open';
}

module.exports = { threeWayMatch, receiptStatus };
