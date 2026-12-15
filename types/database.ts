export interface LineItem {
  description: string;
  quantity: number;
  rate: number;
  amount: number;
  // Per-foot line: length in whole inches; quantity = length_in / 12, rate is per ft
  length_in?: number | null;
  // Per-metre line: length in whole centimetres; quantity = length_cm / 100, rate is per m
  length_cm?: number | null;
  // Lump-sum line: show description + amount only (e.g. "Materials")
  hide_rate?: boolean;
}

export interface Client {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  address: string | null;
  created_at: string;
  gst_exempt: boolean;
  status_card_number: string | null;
  band_name: string | null;
}

export interface Supplier {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
  address: string | null;
  notes: string | null;
  created_at: string;
}

export interface Invoice {
  id: string;
  invoice_number: string;
  client_id: string;
  status: 'draft' | 'sent';
  issue_date: string;
  line_items: LineItem[];
  subtotal: number;
  tax_rate: number;
  tax_amount: number;
  total: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
  sent_at: string | null;
  job_id: string;
  gst_exempt: boolean;
  quote_id: string | null;
  due_date: string | null;
  reminders_paused: boolean;
  last_reminder_at: string | null;
  reminder_count: number;
}

export type JobStatus =
  | 'quoted'
  | 'accepted'
  | 'in_progress'
  | 'completed'
  | 'paid'
  | 'declined'
  | 'cancelled'
  | 'expired';

export interface Job {
  id: string;
  client_id: string;
  site_address: string | null;
  status: JobStatus;
  sketches: Sketch[];
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Payment {
  id: string;
  job_id: string;
  invoice_id: string | null;
  quote_id: string | null;
  amount: number;
  method: 'etransfer' | 'cheque' | 'stripe';
  status: 'pending' | 'received' | 'refunded';
  received_at: string;
  reference: string | null;
  recorded_by: 'don' | 'webhook';
  created_at: string;
}

export interface InvoiceEmailLog {
  id: string;
  invoice_id: string;
  sent_at: string;
  resend_message_id: string | null;
  recipient_email: string;
  snapshot: {
    line_items: LineItem[];
    subtotal: number;
    tax_rate: number;
    tax_amount: number;
    total: number;
  };
  pdf_path: string | null;
  status: string;
}

export interface InvoiceWithClient extends Invoice {
  clients: Client;
}

export interface Sketch {
  path: string;
  name: string;
  type: string;
  sha256: string;
  // Pixel size of images (set at upload) so the signature stamp lands on the corner
  width?: number;
  height?: number;
}

export interface JobCostItem {
  description: string;
  supplier: string | null;
  cost: number;
  multiplier: number;
  markup_pct: number;
  notes: string | null;
}

export interface BusinessSettings {
  gst_number: string | null;
  etransfer_email: string | null;
  phone: string | null;
  email: string | null;
  notify_email: boolean;
}

// Business details printed on documents, frozen into each snapshot
export type BusinessInfo = Pick<BusinessSettings, 'gst_number' | 'phone' | 'email'>;

export interface Quote {
  id: string;
  quote_number: string;
  job_id: string;
  client_id: string;
  status: 'draft' | 'sent' | 'changes_requested' | 'accepted' | 'declined' | 'cancelled';
  issue_date: string;
  line_items: LineItem[];
  subtotal: number;
  tax_rate: number;
  tax_amount: number;
  total: number;
  notes: string | null;
  gst_exempt: boolean;
  deposit_rate: number;
  token: string;
  sent_at: string | null;
  expires_at: string | null;
  viewed_at: string | null;
  accepted_at: string | null;
  signature_name: string | null;
  accepted_ip: string | null;
  accepted_user_agent: string | null;
  accepted_snapshot: QuoteSnapshot | null;
  declined_at: string | null;
  decline_reason: string | null;
  decline_note: string | null;
  signed_pdf_path: string | null;
  reminders_paused: boolean;
  last_reminder_at: string | null;
  reminder_count: number;
  cancelled_at: string | null;
  cancel_fee: number;
  share_rate: number;
  change_request_note: string | null;
  change_requested_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Activity {
  id: string;
  job_id: string;
  quote_id: string | null;
  invoice_id: string | null;
  type: string;
  message: string;
  created_at: string;
  read_at: string | null;
}

export interface QuoteSnapshot extends Omit<InvoiceSnapshot, 'invoice_number'> {
  quote_number: string;
  deposit_amount: number;
  // Split quotes: this party's share of the job subtotal (absent = whole job)
  share_rate?: number;
  job_subtotal?: number;
  expires_at: string;
  sketches: Sketch[];
  terms: { version: string; items: string[] };
}

export interface QuoteEmailLog {
  id: string;
  quote_id: string;
  sent_at: string;
  resend_message_id: string | null;
  recipient_email: string;
  snapshot: QuoteSnapshot;
  pdf_path: string | null;
  status: string;
}

export interface InvoiceSnapshot {
  invoice_number: string;
  issue_date: string;
  subtotal: number;
  tax_rate: number;
  tax_amount: number;
  total: number;
  notes: string | null;
  line_items: LineItem[];
  // Optional: snapshots sent before these existed don't have them
  gst_exempt?: boolean;
  business?: BusinessInfo;
  // Set on invoices made from an accepted quote: the balance request
  due_date?: string | null;
  paid?: number;
  etransfer_email?: string | null;
  client: {
    name: string;
    email: string;
    phone: string | null;
    address: string | null;
  };
}

export type EmailKind =
  | 'deposit_request'
  | 'deposit_reminder'
  | 'balance_request'
  | 'balance_reminder'
  | 'cancellation';

// Autosaved, unsubmitted form state (form_drafts), summarized for list pages
export interface ListDrafts<V> {
  // The draft of a not-yet-created item ('<kind>:new'), if any
  newDraft: { updated_at: string; values: Partial<V> } | null;
  // Ids of existing items with unsaved edits
  editedIds: string[];
}
