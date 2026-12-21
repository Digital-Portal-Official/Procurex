export const fmt = (n) => `PKR ${Number(n || 0).toLocaleString('en-PK')}`;

export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-GB') : '-');
