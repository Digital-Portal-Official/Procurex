const mongoose = require('mongoose');
const { Schema, model } = mongoose;
const ObjectId = Schema.Types.ObjectId;

const attachmentSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    url: { type: String, required: true, trim: true },
    type: { type: String, default: '' },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const lineSchema = new Schema(
  {
    lineId: { type: String, trim: true },
    product: { type: ObjectId, ref: 'Product' },
    category: { type: String, default: '' },
    item: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    unit: { type: String, default: 'pcs' },
    qty: { type: Number, required: true, min: 0 },
    unitPrice: { type: Number, required: true, min: 0 },
    taxRate: { type: Number, default: 0, min: 0, max: 100 },
    customFields: { type: Schema.Types.Mixed, default: {} },
  },
  { _id: false }
);

const receiptLineSchema = new Schema(
  {
    lineId: { type: String, trim: true },
    product: { type: ObjectId, ref: 'Product' },
    item: { type: String, required: true, trim: true },
    expectedQty: { type: Number, default: 0, min: 0 },
    qty: { type: Number, required: true, min: 0 }, // Accepted/received qty for backward compat
    receivedQty: { type: Number, required: true, min: 0 },
    damagedQty: { type: Number, default: 0, min: 0 },
    missingQty: { type: Number, default: 0, min: 0 },
    acceptedQty: { type: Number, required: true, min: 0 },
    conditionNotes: { type: String, default: '' },
    customFields: { type: Schema.Types.Mixed, default: {} },
  },
  { _id: false }
);

const approvalStepSchema = new Schema(
  {
    level: { type: Number, required: true },
    label: { type: String, default: '' },
    role: { type: String, enum: ['approver', 'finance', 'finance_manager', 'company_admin'], required: true },
    status: { type: String, enum: ['pending', 'approved', 'rejected', 'escalated'], default: 'pending' },
    approver: { type: ObjectId, ref: 'User' },
    approverName: { type: String, default: '' },
    comment: { type: String, default: '' },
    at: { type: Date },
  },
  { _id: false }
);

const Vendor = model(
  'Vendor',
  new Schema(
    {
      name: { type: String, required: true, trim: true },
      company: { type: ObjectId, ref: 'Company', required: true, index: true },
      contactPerson: { type: String, trim: true, default: '' },
      email: { type: String, trim: true, lowercase: true, default: '' },
      phone: { type: String, trim: true, default: '' },
      address: { type: String, trim: true, default: '' },
      taxId: { type: String, trim: true, default: '' },
      category: { type: String, trim: true, default: '' },
      paymentTerms: { type: String, trim: true, default: 'Net 30' },
      bankDetails: {
        bankName: { type: String, trim: true, default: '' },
        accountTitle: { type: String, trim: true, default: '' },
        accountNumber: { type: String, trim: true, default: '' },
        iban: { type: String, trim: true, default: '' },
      },
      status: { type: String, enum: ['active', 'inactive', 'blacklisted'], default: 'active' },
      notes: { type: String, default: '' },
      documents: { type: [attachmentSchema], default: [] },
      createdBy: { type: ObjectId, ref: 'User' },
    },
    { timestamps: true }
  )
);
Vendor.schema.index({ company: 1, name: 1 }, { unique: true });

const Product = model(
  'Product',
  new Schema(
    {
      name: { type: String, required: true, trim: true },
      sku: { type: String, trim: true, uppercase: true, default: '' },
      company: { type: ObjectId, ref: 'Company', required: true, index: true },
      category: { type: String, required: true, trim: true },
      description: { type: String, default: '' },
      unit: { type: String, default: 'pcs', trim: true },
      price: { type: Number, required: true, min: 0 },
      taxRate: { type: Number, default: 0, min: 0, max: 100 },
      customFields: { type: Schema.Types.Mixed, default: {} },
      active: { type: Boolean, default: true },
      createdBy: { type: ObjectId, ref: 'User' },
    },
    { timestamps: true }
  )
);
Product.schema.index({ company: 1, name: 1 }, { unique: true });

const Requisition = model(
  'Requisition',
  new Schema(
    {
      requisitionNumber: { type: String, trim: true },
      title: { type: String, required: true, trim: true },
      company: { type: ObjectId, ref: 'Company', required: true, index: true },
      departmentRef: { type: ObjectId, ref: 'Department', default: null },
      department: { type: String, trim: true, default: '' },
      requester: { type: ObjectId, ref: 'User', required: true, index: true },
      requiredDate: { type: Date, default: null },
      priority: { type: String, enum: ['low', 'medium', 'high', 'urgent'], default: 'medium' },
      justification: { type: String, trim: true, default: '' },
      items: {
        type: [lineSchema],
        validate: { validator: (v) => v.length > 0, message: 'At least one item is required' },
      },
      subtotal: { type: Number, default: 0 },
      taxTotal: { type: Number, default: 0 },
      total: { type: Number, default: 0 },
      currency: { type: String, default: 'PKR' },
      status: {
        type: String,
        enum: ['draft', 'pending', 'approved', 'rejected', 'ordered', 'cancelled'],
        default: 'pending',
        index: true,
      },
      currentLevel: { type: Number, default: 1 },
      approvals: [approvalStepSchema],
      approvalHistory: [
        new Schema(
          {
            round: { type: Number, default: 1 },
            level: Number,
            role: String,
            action: String,
            actor: { type: ObjectId, ref: 'User' },
            actorName: String,
            comment: String,
            at: { type: Date, default: Date.now },
          },
          { _id: false }
        ),
      ],
      resubmissionCount: { type: Number, default: 0 },
      attachments: { type: [attachmentSchema], default: [] },
      submittedAt: { type: Date, default: Date.now },
    },
    { timestamps: true }
  )
);
Requisition.schema.index(
  { company: 1, requisitionNumber: 1 },
  { unique: true, partialFilterExpression: { requisitionNumber: { $type: 'string' } } }
);
Requisition.schema.index({ company: 1, status: 1, createdAt: -1 });

const Quotation = model(
  'Quotation',
  new Schema(
    {
      rfqNumber: { type: String, required: true, trim: true },
      company: { type: ObjectId, ref: 'Company', required: true, index: true },
      requisition: { type: ObjectId, ref: 'Requisition', required: true, index: true },
      vendor: { type: ObjectId, ref: 'Vendor', required: true },
      items: [lineSchema],
      subtotal: { type: Number, default: 0 },
      taxTotal: { type: Number, default: 0 },
      total: { type: Number, default: 0 },
      currency: { type: String, default: 'PKR' },
      deliveryDays: { type: Number, min: 0, default: 7 },
      validUntil: { type: Date, default: null },
      paymentTerms: { type: String, trim: true, default: 'Net 30' },
      notes: { type: String, default: '' },
      attachments: { type: [attachmentSchema], default: [] },
      status: { type: String, enum: ['submitted', 'selected', 'rejected'], default: 'submitted' },
      selectionJustification: { type: String, default: '' },
      selectedBy: { type: ObjectId, ref: 'User' },
      selectedAt: { type: Date },
      createdBy: { type: ObjectId, ref: 'User' },
    },
    { timestamps: true }
  )
);
Quotation.schema.index({ company: 1, rfqNumber: 1 }, { unique: true });

const PurchaseOrder = model(
  'PurchaseOrder',
  new Schema(
    {
      poNumber: { type: String, required: true },
      company: { type: ObjectId, ref: 'Company', required: true, index: true },
      requisition: { type: ObjectId, ref: 'Requisition', required: true },
      quotation: { type: ObjectId, ref: 'Quotation', default: null },
      vendor: { type: ObjectId, ref: 'Vendor', required: true },
      items: [lineSchema],
      subtotal: { type: Number, default: 0 },
      taxTotal: { type: Number, default: 0 },
      total: { type: Number, default: 0 },
      currency: { type: String, default: 'PKR' },
      deliveryAddress: { type: String, trim: true, default: '' },
      paymentTerms: { type: String, trim: true, default: 'Net 30' },
      expectedDeliveryDate: { type: Date, default: null },
      terms: { type: String, default: '' },
      notes: { type: String, default: '' },
      status: {
        type: String,
        enum: ['open', 'sent', 'partially_received', 'received', 'closed', 'cancelled'],
        default: 'open',
        index: true,
      },
      sentAt: { type: Date, default: null },
      authorizedBy: { type: ObjectId, ref: 'User' },
      createdBy: { type: ObjectId, ref: 'User' },
    },
    { timestamps: true }
  )
);
PurchaseOrder.schema.index({ company: 1, poNumber: 1 }, { unique: true });
PurchaseOrder.schema.index({ company: 1, requisition: 1 }, { unique: true });

const GoodsReceipt = model(
  'GoodsReceipt',
  new Schema(
    {
      grnNumber: { type: String, trim: true },
      po: { type: ObjectId, ref: 'PurchaseOrder', required: true, index: true },
      vendor: { type: ObjectId, ref: 'Vendor', default: null },
      company: { type: ObjectId, ref: 'Company', required: true, index: true },
      receivedDate: { type: Date, default: Date.now },
      items: [receiptLineSchema],
      hasDiscrepancy: { type: Boolean, default: false },
      status: { type: String, enum: ['completed', 'discrepancy'], default: 'completed' },
      note: { type: String, default: '' },
      inspectionNotes: { type: String, default: '' },
      attachments: { type: [attachmentSchema], default: [] },
      receivedBy: { type: ObjectId, ref: 'User' },
    },
    { timestamps: true }
  )
);
GoodsReceipt.schema.index(
  { company: 1, grnNumber: 1 },
  { unique: true, partialFilterExpression: { grnNumber: { $type: 'string' } } }
);

const Invoice = model(
  'Invoice',
  new Schema(
    {
      po: { type: ObjectId, ref: 'PurchaseOrder', required: true, index: true },
      vendor: { type: ObjectId, ref: 'Vendor', default: null },
      company: { type: ObjectId, ref: 'Company', required: true, index: true },
      invoiceNumber: { type: String, required: true, trim: true },
      invoiceDate: { type: Date, default: Date.now },
      dueDate: { type: Date, default: null },
      items: [lineSchema],
      subtotal: { type: Number, default: 0 },
      taxTotal: { type: Number, default: 0 },
      total: { type: Number, default: 0 },
      currency: { type: String, default: 'PKR' },
      status: { type: String, enum: ['matched', 'mismatch'], required: true }, // 3-way match result
      issues: [String],
      paymentStatus: {
        type: String,
        enum: ['unpaid', 'on_hold', 'verified', 'partially_paid', 'paid'],
        default: 'unpaid',
      },
      paidAmount: { type: Number, default: 0, min: 0 },
      discrepancyResolution: {
        resolved: { type: Boolean, default: false },
        note: { type: String, default: '' },
        resolvedBy: { type: ObjectId, ref: 'User' },
        resolvedAt: { type: Date },
      },
      verifiedBy: { type: ObjectId, ref: 'User' },
      verifiedAt: { type: Date },
      attachments: { type: [attachmentSchema], default: [] },
      notes: { type: String, default: '' },
      createdBy: { type: ObjectId, ref: 'User' },
    },
    { timestamps: true }
  )
);
Invoice.schema.index({ company: 1, po: 1, invoiceNumber: 1 }, { unique: true });

const VendorPayment = model(
  'VendorPayment',
  new Schema(
    {
      paymentNumber: { type: String, required: true, trim: true },
      company: { type: ObjectId, ref: 'Company', required: true, index: true },
      invoice: { type: ObjectId, ref: 'Invoice', required: true, index: true },
      po: { type: ObjectId, ref: 'PurchaseOrder', required: true },
      vendor: { type: ObjectId, ref: 'Vendor', default: null },
      amount: { type: Number, required: true, min: 0.01 },
      currency: { type: String, default: 'PKR' },
      paymentDate: { type: Date, default: Date.now },
      method: {
        type: String,
        enum: ['bank_transfer', 'cheque', 'cash', 'online', 'other'],
        default: 'bank_transfer',
      },
      referenceNumber: { type: String, trim: true, default: '' },
      notes: { type: String, default: '' },
      recordedBy: { type: ObjectId, ref: 'User' },
    },
    { timestamps: true }
  )
);
VendorPayment.schema.index({ company: 1, paymentNumber: 1 }, { unique: true });

const AuditLog = model(
  'AuditLog',
  new Schema(
    {
      company: { type: ObjectId, ref: 'Company', default: null, index: true },
      actor: { type: ObjectId, ref: 'User', default: null },
      actorName: { type: String, default: 'System' },
      actorRole: { type: String, default: 'system' },
      action: { type: String, required: true, index: true },
      entity: { type: String, required: true, index: true },
      entityId: { type: String, default: '' },
      entityLabel: { type: String, default: '' },
      summary: { type: String, default: '' },
      changes: { type: Schema.Types.Mixed, default: null },
      ip: { type: String, default: '' },
    },
    { timestamps: true }
  )
);
AuditLog.schema.index({ company: 1, createdAt: -1 });
AuditLog.schema.index({ createdAt: -1 });

const Notification = model(
  'Notification',
  new Schema(
    {
      company: { type: ObjectId, ref: 'Company', default: null, index: true },
      recipient: { type: ObjectId, ref: 'User', required: true, index: true },
      type: { type: String, required: true },
      title: { type: String, required: true },
      message: { type: String, required: true },
      link: { type: String, default: '' },
      entity: { type: String, default: '' },
      entityId: { type: String, default: '' },
      read: { type: Boolean, default: false, index: true },
      readAt: { type: Date, default: null },
    },
    { timestamps: true }
  )
);
Notification.schema.index({ recipient: 1, read: 1, createdAt: -1 });

module.exports = {
  Vendor,
  Product,
  Requisition,
  Quotation,
  PurchaseOrder,
  GoodsReceipt,
  Invoice,
  VendorPayment,
  AuditLog,
  Notification,
};
