const mongoose = require('mongoose');
const { Schema, model } = mongoose;
const ObjectId = Schema.Types.ObjectId;

// Line item: catalog product ka snapshot (naam, category, price) requisition mein save hota hai
const lineSchema = new Schema(
  {
    product: { type: ObjectId, ref: 'Product' },
    category: String,
    item: { type: String, required: true, trim: true },
    unit: String,
    qty: { type: Number, required: true, min: 0 },
    unitPrice: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

// Quantity-only line used by goods receipts
const receiptLineSchema = new Schema(
  {
    item: { type: String, required: true, trim: true },
    qty: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const approvalSchema = new Schema(
  {
    level: Number,
    role: { type: String, enum: ['approver', 'finance'] },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    approver: { type: ObjectId, ref: 'User' },
    comment: String,
    at: Date,
  },
  { _id: false }
);

const User = model(
  'User',
  new Schema(
    {
      name: { type: String, required: true },
      email: { type: String, required: true, unique: true, lowercase: true, trim: true },
      passwordHash: { type: String, required: true },
      role: { type: String, enum: ['requester', 'approver', 'finance'], required: true },
      active: { type: Boolean, default: true },
    },
    { timestamps: true }
  )
);

const Vendor = model(
  'Vendor',
  new Schema(
    {
      name: { type: String, required: true, trim: true },
      email: String,
      phone: String,
      address: String,
    },
    { timestamps: true }
  )
);

const Product = model(
  'Product',
  new Schema(
    {
      name: { type: String, required: true, trim: true },
      category: { type: String, required: true, trim: true },
      unit: { type: String, default: 'pcs' },
      price: { type: Number, required: true, min: 0 },
      active: { type: Boolean, default: true },
    },
    { timestamps: true }
  )
);

const Requisition = model(
  'Requisition',
  new Schema(
    {
      title: { type: String, required: true, trim: true },
      department: String,
      requester: { type: ObjectId, ref: 'User', required: true },
      items: {
        type: [lineSchema],
        validate: { validator: (v) => v.length > 0, message: 'At least one item is required' },
      },
      total: { type: Number, default: 0 },
      status: {
        type: String,
        enum: ['pending', 'approved', 'rejected', 'ordered'],
        default: 'pending',
      },
      currentLevel: { type: Number, default: 1 },
      approvals: [approvalSchema],
    },
    { timestamps: true }
  )
);

const PurchaseOrder = model(
  'PurchaseOrder',
  new Schema(
    {
      poNumber: { type: String, required: true, unique: true },
      requisition: { type: ObjectId, ref: 'Requisition', required: true },
      vendor: { type: ObjectId, ref: 'Vendor', required: true },
      items: [lineSchema],
      total: { type: Number, default: 0 },
      status: {
        type: String,
        enum: ['open', 'partially_received', 'received'],
        default: 'open',
      },
      createdBy: { type: ObjectId, ref: 'User' },
    },
    { timestamps: true }
  )
);

const GoodsReceipt = model(
  'GoodsReceipt',
  new Schema(
    {
      po: { type: ObjectId, ref: 'PurchaseOrder', required: true },
      items: [receiptLineSchema],
      note: String,
      receivedBy: { type: ObjectId, ref: 'User' },
    },
    { timestamps: true }
  )
);

const Invoice = model(
  'Invoice',
  new Schema(
    {
      po: { type: ObjectId, ref: 'PurchaseOrder', required: true },
      invoiceNumber: { type: String, required: true, trim: true },
      items: [lineSchema],
      total: { type: Number, default: 0 },
      status: { type: String, enum: ['matched', 'mismatch'], required: true },
      issues: [String],
      createdBy: { type: ObjectId, ref: 'User' },
    },
    { timestamps: true }
  )
);

module.exports = { User, Vendor, Product, Requisition, PurchaseOrder, GoodsReceipt, Invoice };