require('dotenv').config();
const bcrypt = require('bcryptjs');
const connectDB = require('./config/db');
const {
  User,
  Vendor,
  Product,
  Requisition,
  PurchaseOrder,
  GoodsReceipt,
  Invoice,
} = require('./models');
const { buildApprovalChain, requiredLevels } = require('./services/approvalService');

const PRODUCTS = [
  { name: 'LED Bulb 9W', category: 'Electrical', unit: 'pcs', price: 350 },
  { name: 'Ceiling Fan 56in', category: 'Electrical', unit: 'pcs', price: 4500 },
  { name: 'Extension Board 6-socket', category: 'Electrical', unit: 'pcs', price: 1200 },
  { name: 'Electric Kettle', category: 'Electrical', unit: 'pcs', price: 3200 },
  { name: 'A4 Paper (ream)', category: 'Stationery', unit: 'ream', price: 1200 },
  { name: 'Ballpoint Pens (box)', category: 'Stationery', unit: 'box', price: 450 },
  { name: 'Laptop 14"', category: 'IT Hardware', unit: 'pcs', price: 130000 },
  { name: 'Monitor 24"', category: 'IT Hardware', unit: 'pcs', price: 32000 },
  { name: 'USB-C Cable', category: 'IT Accessories', unit: 'pcs', price: 600 },
  { name: 'Printer Toner', category: 'IT Accessories', unit: 'pcs', price: 4500 },
  { name: 'Office Chair', category: 'Furniture', unit: 'pcs', price: 18000 },
  { name: 'Floor Cleaner 1L', category: 'Cleaning', unit: 'bottle', price: 650 },
];

(async () => {
  await connectDB();

  await Promise.all([
    User.deleteMany({}),
    Vendor.deleteMany({}),
    Product.deleteMany({}),
    Requisition.deleteMany({}),
    PurchaseOrder.deleteMany({}),
    GoodsReceipt.deleteMany({}),
    Invoice.deleteMany({}),
  ]);

  const passwordHash = await bcrypt.hash('Demo@123', 10);
  const [requester, approver, finance] = await User.insertMany([
    { name: 'Ali Requester', email: 'requester@procurex.test', passwordHash, role: 'requester' },
    { name: 'Sara Approver', email: 'approver@procurex.test', passwordHash, role: 'approver' },
    { name: 'Hamza Finance', email: 'finance@procurex.test', passwordHash, role: 'finance' },
  ]);

  await Vendor.insertMany([
    { name: 'Gulberg Office Supplies', email: 'sales@gulberg.test', phone: '042-111-0001', address: 'Lahore' },
    { name: 'Faisal IT Traders', email: 'info@faisalit.test', phone: '021-111-0002', address: 'Karachi' },
  ]);

  const products = await Product.insertMany(PRODUCTS);
  const byName = Object.fromEntries(products.map((p) => [p.name, p]));

  // Catalog product se requisition line banata hai
  const line = (name, qty) => {
    const p = byName[name];
    return {
      product: p._id,
      category: p.category,
      item: p.name,
      unit: p.unit,
      qty,
      unitPrice: p.price,
    };
  };
  const total = (items) => items.reduce((s, i) => s + i.qty * i.unitPrice, 0);

  // Pending: chhoti requisition (1 level)
  const smallItems = [line('A4 Paper (ream)', 20), line('Ballpoint Pens (box)', 10)];
  await Requisition.create({
    title: 'Office stationery - Q1',
    department: 'Admin',
    requester: requester._id,
    items: smallItems,
    total: total(smallItems),
    approvals: buildApprovalChain(total(smallItems)),
  });

  // Pending: bari requisition (3 levels)
  const bigItems = [line('Laptop 14"', 5), line('Monitor 24"', 5)];
  await Requisition.create({
    title: 'Engineering hardware refresh',
    department: 'IT',
    requester: requester._id,
    items: bigItems,
    total: total(bigItems),
    approvals: buildApprovalChain(total(bigItems)),
  });

  // Approved: PO ke liye tayyar
  const approvedItems = [line('Printer Toner', 6), line('USB-C Cable', 30)];
  const approvedTotal = total(approvedItems);
  const approvedChain = buildApprovalChain(approvedTotal).map((a) => ({
    ...a,
    status: 'approved',
    approver: a.role === 'approver' ? approver._id : finance._id,
    at: new Date(),
  }));
  await Requisition.create({
    title: 'Printer and cable supplies',
    department: 'Operations',
    requester: requester._id,
    items: approvedItems,
    total: approvedTotal,
    status: 'approved',
    currentLevel: requiredLevels(approvedTotal),
    approvals: approvedChain,
  });

  console.log('Seed complete.');
  console.log(`Products: ${products.length} (categories: Electrical, Stationery, IT Hardware, IT Accessories, Furniture, Cleaning)`);
  console.log('Logins (password: Demo@123): requester@, approver@, finance@procurex.test');
  process.exit(0);
})().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});