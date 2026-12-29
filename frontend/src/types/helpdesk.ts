export type UserRole = 'customer' | 'agent' | 'admin';

export type TicketPriority = 'low' | 'medium' | 'high' | 'urgent';

export type TicketStatus =
  | 'open'
  | 'in_progress'
  | 'waiting_on_customer'
  | 'resolved'
  | 'closed'
  | 'reopened';

export interface User {
  id: string;
  full_name: string;
  email: string;
  role: UserRole;
  is_active: boolean;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface Ticket {
  id: string;
  ticket_number: string;
  title: string;
  description: string;
  category: string;
  priority: TicketPriority;
  status: TicketStatus;
  customer_id: string;
  assigned_agent_id: string | null;
  customer_name?: string;
  customer_email?: string;
  assigned_agent_name?: string | null;
  assigned_agent_email?: string | null;
  sla_due_at: string | null;
  resolved_at: string | null;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface TicketMessage {
  id: string;
  ticket_id: string;
  sender_id: string;
  message_body: string;
  is_internal_note: boolean;
  created_at: string;
  sender_name: string;
  sender_email: string;
  sender_role: UserRole;
}

export interface TicketAttachment {
  id: string;
  ticket_id: string;
  message_id: string | null;
  uploaded_by: string;
  uploaded_by_name?: string;
  file_name: string;
  file_url: string;
  mime_type: string;
  file_size_bytes: number;
  created_at: string;
}

export interface TicketStatusHistory {
  id: string;
  ticket_id: string;
  changed_by: string;
  changed_by_name: string;
  changed_by_role: UserRole;
  from_status: TicketStatus | null;
  to_status: TicketStatus;
  reason: string | null;
  created_at: string;
}

export interface TicketDetailResponse {
  ticket: Ticket;
  messages: TicketMessage[];
  attachments: TicketAttachment[];
  status_history: TicketStatusHistory[];
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  total_pages: number;
}

export interface TicketListResponse {
  tickets: Ticket[];
  pagination: Pagination;
}

export interface MetricsSummary {
  total: number;
  by_status: Record<TicketStatus, number>;
  by_priority: Record<TicketPriority, number>;
  unassigned: number;
  overdue_sla: number;
}

export interface ApiErrorPayload {
  error: string;
  message: string;
}
