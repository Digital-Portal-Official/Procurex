const mongoose = require('mongoose');
const { Schema, model } = mongoose;
const { ALL_STORED_ROLES, COMPANY_ROLES, SUBSCRIPTION_STATUSES } = require('../constants');

const ObjectId = Schema.Types.ObjectId;

// Atomic per-tenant counter for PR/RFQ/PO/GRN/INV/PAY numbers
const Counter = model(
  'Counter',
  new Schema({
    _id: { type: String, required: true },
    seq: { type: Number, default: 0 },
  })
);

const SubscriptionPlan = model(
  'SubscriptionPlan',
  new Schema(
    {
      code: { type: String, required: true, unique: true, lowercase: true, trim: true },
      name: { type: String, required: true, trim: true },
      description: { type: String, default: '' },
      monthlyPrice: { type: Number, required: true, min: 0 },
      yearlyPrice: { type: Number, required: true, min: 0 },
      currency: { type: String, default: 'PKR' },
      maxUsers: { type: Number, required: true, min: 1 },
      features: [{ type: String }],
      isActive: { type: Boolean, default: true },
      sortOrder: { type: Number, default: 0 },
    },
    { timestamps: true }
  )
);

const customFieldDefSchema = new Schema(
  {
    key: { type: String, required: true, trim: true },
    label: { type: String, required: true, trim: true },
    type: { type: String, enum: ['text', 'number', 'date', 'checkbox'], default: 'text' },
  },
  { _id: false }
);

const Company = model(
  'Company',
  new Schema(
    {
      name: { type: String, required: true, trim: true },
      slug: { type: String, required: true, trim: true, lowercase: true, unique: true },
      industry: {
        type: String,
        enum: ['general', 'pharmaceutical', 'it', 'manufacturing', 'construction', 'other'],
        default: 'general',
      },
      email: { type: String, trim: true, lowercase: true, default: '' },
      phone: { type: String, trim: true, default: '' },
      address: { type: String, trim: true, default: '' },
      taxId: { type: String, trim: true, default: '' },
      currency: { type: String, trim: true, uppercase: true, default: 'PKR' },
      isActive: { type: Boolean, default: true },
      subscriptionStatus: {
        type: String,
        enum: SUBSCRIPTION_STATUSES,
        default: 'trial',
        index: true,
      },
      plan: { type: ObjectId, ref: 'SubscriptionPlan' },
      planName: { type: String, default: 'Trial' },
      planType: { type: String, enum: ['monthly', 'yearly'], default: 'monthly' },
      maxUsers: { type: Number, default: 10, min: 1 },
      licenseStart: { type: Date, default: Date.now },
      licenseExpiry: { type: Date },
      settings: {
        defaultTaxRate: { type: Number, default: 0, min: 0, max: 100 },
        defaultPaymentTerms: { type: String, default: 'Net 30' },
        poTerms: { type: String, default: 'Goods must match approved specifications and PO pricing.' },
        deliveryAddress: { type: String, default: '' },
        holdPaymentOnMismatch: { type: Boolean, default: true },
        requireQuotationBeforePO: { type: Boolean, default: false },
        allowPriceTolerancePercent: { type: Number, default: 0, min: 0, max: 20 },
        customFields: { type: [customFieldDefSchema], default: [] },
      },
      createdBy: { type: ObjectId, ref: 'User' },
    },
    { timestamps: true }
  )
);

const Subscription = model(
  'Subscription',
  new Schema(
    {
      company: { type: ObjectId, ref: 'Company', required: true, index: true },
      plan: { type: ObjectId, ref: 'SubscriptionPlan' },
      planName: { type: String, required: true },
      billingCycle: { type: String, enum: ['monthly', 'yearly'], default: 'monthly' },
      status: { type: String, enum: SUBSCRIPTION_STATUSES, default: 'trial' },
      startDate: { type: Date, required: true },
      endDate: { type: Date, required: true },
      maxUsers: { type: Number, required: true, min: 1 },
      price: { type: Number, default: 0, min: 0 },
      currency: { type: String, default: 'PKR' },
      notes: { type: String, default: '' },
      updatedBy: { type: ObjectId, ref: 'User' },
    },
    { timestamps: true }
  )
);

const PaymentRecord = model(
  'PaymentRecord',
  new Schema(
    {
      company: { type: ObjectId, ref: 'Company', required: true, index: true },
      subscription: { type: ObjectId, ref: 'Subscription' },
      plan: { type: ObjectId, ref: 'SubscriptionPlan' },
      amount: { type: Number, required: true, min: 0 },
      currency: { type: String, default: 'PKR' },
      billingCycle: { type: String, enum: ['monthly', 'yearly'], default: 'monthly' },
      paymentMethod: {
        type: String,
        enum: ['bank_transfer', 'cheque', 'cash', 'online', 'other'],
        default: 'bank_transfer',
      },
      referenceNumber: { type: String, trim: true, default: '' },
      paidAt: { type: Date, default: Date.now },
      status: { type: String, enum: ['pending', 'verified', 'rejected'], default: 'verified' },
      verifiedBy: { type: ObjectId, ref: 'User' },
      verifiedAt: { type: Date },
      periodStart: { type: Date },
      periodEnd: { type: Date },
      notes: { type: String, default: '' },
    },
    { timestamps: true }
  )
);

const PlatformSettings = model(
  'PlatformSettings',
  new Schema(
    {
      _id: { type: String, default: 'global' },
      platformName: { type: String, default: 'Ledger ProcureX' },
      supportEmail: { type: String, default: 'support@ledgerprocurex.com' },
      supportPhone: { type: String, default: '' },
      defaultTrialDays: { type: Number, default: 14, min: 1, max: 365 },
      defaultCurrency: { type: String, default: 'PKR' },
      allowMaintenanceMode: { type: Boolean, default: false },
      billingInstructions: {
        type: String,
        default: 'Please submit manual renewal payment and share the reference number with support.',
      },
    },
    { timestamps: true }
  )
);

const Department = model(
  'Department',
  new Schema(
    {
      company: { type: ObjectId, ref: 'Company', required: true, index: true },
      name: { type: String, required: true, trim: true },
      code: { type: String, trim: true, uppercase: true, default: '' },
      description: { type: String, default: '' },
      head: { type: ObjectId, ref: 'User' },
      budget: { type: Number, default: 0, min: 0 },
      active: { type: Boolean, default: true },
    },
    { timestamps: true }
  )
);
Department.schema.index({ company: 1, name: 1 }, { unique: true });

const approvalLevelDefSchema = new Schema(
  {
    level: { type: Number, required: true, min: 1 },
    label: { type: String, trim: true, default: '' },
    role: { type: String, enum: ['approver', 'finance_manager', 'company_admin'], required: true },
  },
  { _id: false }
);

const ApprovalPolicy = model(
  'ApprovalPolicy',
  new Schema(
    {
      company: { type: ObjectId, ref: 'Company', required: true, index: true },
      name: { type: String, required: true, trim: true },
      minAmount: { type: Number, required: true, min: 0 },
      maxAmount: { type: Number, default: null },
      levels: {
        type: [approvalLevelDefSchema],
        validate: { validator: (v) => Array.isArray(v) && v.length > 0, message: 'At least one approval level is required' },
      },
      active: { type: Boolean, default: true },
      isDefault: { type: Boolean, default: false },
    },
    { timestamps: true }
  )
);
ApprovalPolicy.schema.index({ company: 1, active: 1, minAmount: 1 });

const userSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true, select: false },
    company: { type: ObjectId, ref: 'Company', default: null, index: true },
    role: { type: String, enum: ALL_STORED_ROLES, required: true },
    additionalRoles: { type: [{ type: String, enum: COMPANY_ROLES }], default: [] },
    isPlatformAdmin: { type: Boolean, default: false },
    department: { type: ObjectId, ref: 'Department', default: null },
    jobTitle: { type: String, trim: true, default: '' },
    phone: { type: String, trim: true, default: '' },
    active: { type: Boolean, default: true },
    isOrganizationOwner: { type: Boolean, default: false },
    deletedAt: { type: Date, default: null },
    tokenVersion: { type: Number, default: 0 },
    setupTokenHash: { type: String, select: false },
    setupExpiresAt: { type: Date, select: false },
    invitedBy: { type: ObjectId, ref: 'User', default: null },
    lastLoginAt: { type: Date, default: null },
  },
  { timestamps: true }
);
userSchema.index(
  { company: 1, email: 1 },
  { unique: true, partialFilterExpression: { company: { $type: 'objectId' } } }
);
userSchema.index(
  { email: 1 },
  { unique: true, partialFilterExpression: { isPlatformAdmin: true } }
);
const User = model('User', userSchema);

module.exports = {
  Counter,
  SubscriptionPlan,
  Company,
  Subscription,
  PaymentRecord,
  PlatformSettings,
  Department,
  ApprovalPolicy,
  User,
};
