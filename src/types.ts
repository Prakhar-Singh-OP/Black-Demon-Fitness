export type UserRole = "admin" | "manager" | "trainer" | "frontdesk" | "accountant" | "member";

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  memberId?: string | null;
  allowedTabs?: string[] | null;
  branchId?: string | null;
  active?: boolean | number;
  googleLinked?: boolean | number;
  google_linked?: boolean | number;
  createdAt?: string;
}

export interface GymProfile {
  id: string;
  name: string;
}

export interface AuthIntegrations {
  google?: {
    enabled: boolean;
    configured?: boolean;
  };
  whatsapp?: {
    cloudApiEnabled: boolean;
    configured: boolean;
    ready?: boolean;
    hasEnvToken?: boolean;
    hasWebhookVerifyToken?: boolean;
    phoneNumberId?: string;
    wabaId?: string;
    templateName?: string;
    templateLanguage?: string;
    countryCode?: string;
    graphVersion?: string;
  };
  phonePe?: {
    enabled: boolean;
    configured?: boolean;
    mode?: string;
  };
  webauthn?: {
    enabled: boolean;
    rpId?: string;
  };
}

export interface AuthStatus {
  setupRequired: boolean;
  setupTokenRequired?: boolean;
  setupBlockedUnconfigured?: boolean;
  authenticated: boolean;
  user?: UserProfile | null;
  gym?: GymProfile | null;
  version?: number;
  csrfToken?: string;
  sessionToken?: string;
  integrations?: AuthIntegrations;
}

export interface GymSettings {
  name: string;
  owner: string;
  phone: string;
  email: string;
  address: string;
  description?: string;
  logo?: string;
  upi: string;
  upiName?: string;
  customUpiQr?: string;
  invoicePrefix: string;
  nextInvoiceNumber: number;
  taxId?: string;
  chargeGst?: boolean;
  gstRate?: number;
  dateFormat: "readable" | "numeric";
  messageLanguage: "en" | "hindi" | "hinglish";
  currency: string;
  timeZone?: string;
  branches?: string[];
  activeBranch?: string;
  allowSelfCheckin?: boolean;
  // Counter QR & retention config
  instagram?: string;
  youtube?: string;
  facebook?: string;
  googleReviewUrl?: string;
  whatsappNumber?: string;
  gymTimings?: string;
  renewalOffer?: string;
  referralBonus?: string;
  expiryReminderDays?: number;
  atRiskDays?: number;
  staffQrOnly?: boolean;
  staffQrToken?: string;
  showExpiredBanner?: boolean;
  reminderTemplate?: string;
  // Live floor crowd, freeze & guest pass settings
  floorCapacity?: number;
  crowdWindowMinutes?: number;
  maxFreezeDays?: number;
  guestPassExpiryDays?: number;
  // DPDP Act 2023 & Rules 2025 (2027 readiness) settings
  privacyContactName?: string;
  privacyContactEmail?: string;
  privacyContactPhone?: string;
  dataRetentionMonths?: number;
  privacyNoticeVersion?: string;
  preErasureNoticeHours?: number;
  dpdpAuditRetentionDays?: number;
  consentManagerContactUrl?: string;
  dpdpVendorDpas?: DpdpVendorDpa[];
  dpdpEncryptedBackupVerifiedAt?: string;
  dpdpLegalReview?: DpdpLegalReview;
}

export interface DpdpVendorDpa {
  vendor: string;
  status: "pending" | "signed" | "not_used";
  signedDate?: string;
  notes?: string;
}

export interface DpdpLegalReview {
  reviewerName?: string;
  reviewedAt?: string;
  noticeVersion?: string;
  languagesReviewed?: string[];
}

export interface MembershipHistoryEntry {
  id: string;
  plan: string;
  fee: number;
  paid: number;
  pending: number;
  startDate: string;
  endDate: string;
  note?: string;
  createdAt: string;
}

export interface Member {
  id: string;
  memberCode?: string;
  name: string;
  phone: string;
  email?: string;
  dob?: string;
  gender?: string;
  address?: string;
  emergencyContact?: string;
  plan: string;
  durationMonths: number;
  fee: number;
  paid: number;
  pending: number;
  joinDate: string;
  startDate: string;
  endDate: string;
  frozen?: boolean;
  frozenAt?: string;
  frozenReason?: string;
  photo?: string;
  whatsappOptIn?: boolean;
  whatsappOptOutAt?: string;
  // DPDP consent, minor guardian verification, nomination & retention fields
  consentAccepted?: boolean;
  consentAt?: string;
  consentVersion?: string;
  consentSource?: string;
  isMinor?: boolean;
  guardianName?: string;
  guardianPhone?: string;
  guardianEmail?: string;
  guardianConsentConfirmed?: boolean;
  guardianConsentAt?: string;
  guardianVerificationMethod?: "otp" | "in_person_id" | "pending_in_person";
  guardianVerifiedAt?: string;
  guardianVerifiedBy?: string;
  nomineeName?: string;
  nomineeRelation?: string;
  nomineePhone?: string;
  nomineeEmail?: string;
  nomineeUpdatedAt?: string;
  preErasureNoticeSentAt?: string;
  anonymizedAt?: string;
  trainer?: string;
  ptSessionsLeft?: number;
  ptTotalSessions?: number;
  branch?: string;
  notes?: string;
  referredBy?: string;
  archivedAt?: string;
  anniversary?: string;
  weightChangeKg?: number;
  phoneRemindersOn?: boolean;
  membershipHistory?: MembershipHistoryEntry[];
  createdAt?: string;
}

export interface PrivacyRequest {
  id: string;
  memberId: string;
  memberName: string;
  memberPhone?: string;
  type: "erasure" | "correction" | "grievance";
  details: string;
  status: "pending" | "completed" | "rejected";
  adminNote?: string;
  createdAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
}

export interface DataBreachIncident {
  id: string;
  title: string;
  severity: "low" | "medium" | "high" | "critical";
  discoveredAt: string;
  deadline72hAt: string;
  affectedCount: number;
  affectedMemberIds?: string[];
  dataCategories: string;
  description: string;
  mitigationSteps: string;
  status: "investigating" | "notifying" | "reported" | "resolved";
  dpbiReportedAt?: string;
  dpbiReference?: string;
  membersNotifiedAt?: string;
  notifiedCount?: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface ConsentManagerRecord {
  id: string;
  memberId: string;
  providerName: string;
  referenceId: string;
  scope: string;
  status: "active" | "withdrawn";
  recordedAt: string;
  withdrawnAt?: string;
}

export interface AttendanceEntry {
  id: string;
  memberId: string;
  memberName: string;
  date: string;
  time: string;
  checkIn?: string;
  source?: string;
  deviceId?: string;
  notes?: string;
  createdAt?: string;
}

export interface PaymentEntry {
  id: string;
  invoiceNumber?: string;
  memberId: string;
  memberName: string;
  amount: number;
  method: "UPI" | "Cash" | "Card" | "Bank Transfer" | "PhonePe" | string;
  status: "Paid" | "Pending" | "Failed" | "Refunded" | string;
  incomeType?: "Membership" | "PT" | "Shop" | "Other" | string;
  date: string;
  plan?: string;
  note?: string;
  provider?: string;
  merchantOrderId?: string;
  createdAt?: string;
}

export interface PaymentProofEntry {
  id: string;
  memberId: string;
  memberName: string;
  memberPhone?: string;
  amount: number;
  plan?: string;
  utr: string;
  note?: string;
  screenshotDataUrl: string;
  status: "Pending" | "Approved" | "Rejected";
  paymentId?: string;
  invoiceNumber?: string;
  decisionNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdAt: string;
}

export type GenericRecordModule =
  | "plans"
  | "expenses"
  | "enquiries"
  | "referrals"
  | "branches"
  | "staff"
  | "templates"
  | "reminders"
  | "bulkMessages"
  | "messageHistory"
  | "feedback"
  | "announcements"
  | "support"
  | "shopProducts"
  | "trainingTemplates"
  | "classes"
  | "classBookings"
  | "challenges"
  | "reviews"
  | "staffAttendance"
  | "staffShifts"
  | "staffSalaries"
  | "ptLogs"
  | "joinRequests"
  | "reminderLogs"
  | "progressLogs"
  | "guestPasses"
  | "freezeRequests"
  | "planAddOns"
  | "transformations"
  | "coaches"
  | "privacyRequests"
  | "breachIncidents"
  | "consentManagerLinks"
  | "paymentProofs";

export interface ProgressLogEntry {
  id: string;
  memberId: string;
  date: string;
  type: "weight" | "measurement" | "lift";
  metricName: string;
  value: number;
  unit: string;
  reps?: number | null;
  note?: string;
  loggedBy?: string;
  createdAt: string;
}

export interface GuestPassEntry {
  id: string;
  token: string;
  code: string;
  referrerMemberId: string;
  referrerName: string;
  guestName?: string;
  guestPhone?: string;
  status: "Active" | "Redeemed" | "Expired" | "Revoked";
  createdAt: string;
  expiresAt: string;
  redeemedAt?: string | null;
  redeemedBy?: string | null;
}

export interface FreezeRequestEntry {
  id: string;
  memberId: string;
  memberName: string;
  startDate: string;
  endDate: string;
  days: number;
  reason?: string;
  status: "Pending" | "Approved" | "Declined";
  createdAt: string;
  reviewedAt?: string | null;
  reviewedBy?: string | null;
  decisionNote?: string;
}

export interface FloorCrowdHour {
  hour: number;
  label: string;
  avg: number;
  today: number;
}

export interface FloorCrowdStatus {
  status: "Quiet" | "Moderate" | "Busy";
  occupancyPct: number;
  activeCount: number;
  capacity: number;
  windowMinutes: number;
  todayTotal: number;
  hourly: FloorCrowdHour[];
  updatedAt: string;
}

export interface GenericRecord {
  id: string;
  [key: string]: unknown;
}

export interface ActivityEntry {
  id: string;
  type: string;
  summary: string;
  actor?: string;
  role?: string;
  at: string;
}

export interface GymState {
  version?: number;
  settings: GymSettings;
  members: Member[];
  archivedMembers: Member[];
  attendance: AttendanceEntry[];
  payments: PaymentEntry[];
  records: Partial<Record<GenericRecordModule, GenericRecord[]>>;
  activity: ActivityEntry[];
}

export interface StaffInvite {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  memberId?: string | null;
  expiresAt: string;
  acceptedAt?: string | null;
  createdAt: string;
  code?: string;
  inviteUrl?: string;
}

export interface AuditEvent {
  id: string;
  actor_email?: string;
  actor_role?: string;
  action: string;
  target_type?: string;
  target_id?: string;
  details_json?: string;
  created_at: string;
}

export interface WebAuthnCredential {
  id: string;
  device_name: string;
  transports_json?: string;
  created_at: string;
  last_used_at?: string | null;
  revoked_at?: string | null;
}

export interface BiometricAdapterSpec {
  id: string;
  label: string;
  vendor: string;
  status: "active" | "awaiting_hardware_spec";
  protocol: string;
  description: string;
}

export interface BiometricDevice {
  id: string;
  name: string;
  vendor: string;
  adapter_id: string;
  location: string;
  serial_number?: string;
  status: "active" | "revoked" | "offline";
  last_seen_at?: string | null;
  created_at: string;
  revoked_at?: string | null;
}

export interface DeviceAttendanceEvent {
  id: string;
  device_id: string;
  device_name?: string;
  external_event_id: string;
  member_ref: string;
  matched_member_id?: string | null;
  event_type: string;
  occurred_at: string;
  status: string;
  reason?: string | null;
  created_at: string;
}

export interface WhatsAppMessage {
  id: string;
  gym_id?: string;
  member_id?: string | null;
  phone: string;
  contact_name?: string | null;
  direction: "inbound" | "outbound";
  message_type: string;
  template_name?: string | null;
  body: string;
  status: "draft" | "queued" | "accepted" | "sent" | "delivered" | "read" | "failed" | "received" | string;
  provider_message_id?: string | null;
  error_message?: string | null;
  assigned_user_id?: string | null;
  assigned_name?: string | null;
  read_at?: string | null;
  sent_at?: string | null;
  created_at: string;
}

export interface WhatsAppTemplate {
  id: string;
  name: string;
  category: string;
  language: string;
  status: string;
  header_type: string;
  body_text: string;
  variables_json?: string;
  updated_at: string;
}

export interface WhatsAppAutomation {
  id: string;
  automation_key: string;
  name: string;
  description: string;
  enabled: number | boolean;
  timing_label: string;
  timing_offset_hours: number;
  template_name: string;
  custom_body: string;
  sent_count?: number;
  updated_at: string;
}

export interface WhatsAppCampaign {
  id: string;
  name: string;
  template_name?: string | null;
  body: string;
  target_filter: string;
  plan_filter?: string | null;
  scheduled_at?: string | null;
  status: string;
  total_targeted: number;
  eligible_count: number;
  skipped_opt_out: number;
  sent_count: number;
  failed_count: number;
  created_by?: string;
  created_at: string;
}

export interface WhatsAppSettingsView {
  cloudApiEnabled: boolean;
  ready: boolean;
  hasEnvToken: boolean;
  hasWebhookVerifyToken: boolean;
  phoneNumberId: string;
  wabaId: string;
  cardTemplate: string;
  templateLanguage: string;
  defaultCountryCode: string;
  graphVersion: string;
  webhookUrl: string;
}

export interface ContactEnquiry {
  id: string;
  name: string;
  email: string;
  phone?: string;
  gym_name?: string;
  message: string;
  status: string;
  created_at: string;
}

export interface MembershipPlan {
  id: string;
  name: string;
  durationMonths: number;
  fee: number;
  originalFee?: number;
  promoLabel?: string;
  promoEndsAt?: string;
  subtitle?: string;
  description?: string;
  features?: string[];
  featured?: boolean;
}

export interface PlanAddOn {
  id: string;
  name: string;
  price: number;
  billing: "monthly" | "one-time";
  description?: string;
  active?: boolean;
}

export interface TransformationEntry {
  id: string;
  name: string;
  goal: string;
  duration: string;
  quote?: string;
  beforePhoto?: string;
  afterPhoto?: string;
  coachName?: string;
}

export interface CoachProfile {
  id: string;
  name: string;
  role: string;
  specialties: string[];
  experience?: string;
  bio?: string;
  availability?: string;
  photo?: string;
}

export interface ClassScheduleItem {
  id: string;
  name: string;
  day: string;
  time: string;
  trainer: string;
  capacity: number;
  bookedCount: number;
  waitlistCount: number;
}

export type PublicRoute = "/" | "/plans" | "/demo" | "/features" | "/about" | "/contact" | "/join" | "/review" | "/login" | "/privacy" | "/terms";

export type AppSection =
  | "dashboard"
  | "members"
  | "clients"
  | "archive"
  | "plans"
  | "attendance"
  | "qr-checkin"
  | "payments"
  | "payment-settings"
  | "invoices"
  | "shop"
  | "expenses"
  | "enquiries"
  | "referrals"
  | "reports"
  | "training"
  | "classes"
  | "showcase"
  | "engage"
  | "trainers"
  | "hr"
  | "whatsapp"
  | "devices"
  | "staff"
  | "reminders"
  | "templates"
  | "bulk-messages"
  | "message-history"
  | "branches"
  | "import"
  | "feedback"
  | "support"
  | "settings"
  | "audit"
  | "portal";
