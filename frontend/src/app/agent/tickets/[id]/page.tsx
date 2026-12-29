'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { AppShell } from '@/components/layout/AppShell';
import { AttachmentDropzone } from '@/components/tickets/AttachmentDropzone';
import { MessageThread } from '@/components/tickets/MessageThread';
import { PriorityBadge, StatusBadge } from '@/components/tickets/StatusBadge';
import { StatusHistoryTimeline } from '@/components/tickets/StatusHistoryTimeline';
import { StatusTransitionBar } from '@/components/tickets/StatusTransitionBar';
import { useAuth } from '@/hooks/useAuth';
import { apiRequest } from '@/lib/apiClient';
import {
  TicketDetailResponse,
  TicketPriority,
  TicketStatus,
  User,
} from '@/types/helpdesk';

export default function AgentTicketDetailPage() {
  const params = useParams<{ id: string }>();
  const ticketId = params.id;
  const { user, loading, logout } = useAuth({ allowedRoles: ['agent', 'admin'] });
  const userId = user?.id ?? null;
  const [detail, setDetail] = useState<TicketDetailResponse | null>(null);
  const [agents, setAgents] = useState<User[]>([]);
  const [fetching, setFetching] = useState(true);
  const [error, setError] = useState('');
  const [savingMeta, setSavingMeta] = useState(false);

  const loadData = useCallback(async () => {
    setError('');
    try {
      const [ticketRes, agentsRes] = await Promise.all([
        apiRequest<TicketDetailResponse>(`/tickets/${ticketId}`),
        apiRequest<{ users: User[] }>('/users?role=agent'),
      ]);
      setDetail(ticketRes);
      setAgents(agentsRes.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load ticket.');
    } finally {
      setFetching(false);
    }
  }, [ticketId]);

  useEffect(() => {
    if (userId && ticketId) {
      loadData();
    }
  }, [userId, ticketId, loadData]);

  async function handleAssign(agentId: string) {
    setSavingMeta(true);
    setError('');
    try {
      await apiRequest(`/tickets/${ticketId}/assign`, {
        method: 'PATCH',
        body: JSON.stringify({ assigned_agent_id: agentId || null }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to assign ticket.');
    } finally {
      setSavingMeta(false);
    }
  }

  async function handlePriorityChange(priority: TicketPriority) {
    setSavingMeta(true);
    setError('');
    try {
      await apiRequest(`/tickets/${ticketId}/priority`, {
        method: 'PATCH',
        body: JSON.stringify({ priority }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update priority.');
    } finally {
      setSavingMeta(false);
    }
  }

  async function handleTransition(toStatus: TicketStatus, reason?: string) {
    await apiRequest(`/tickets/${ticketId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ to_status: toStatus, reason }),
    });
    await loadData();
  }

  async function handleSendMessage(messageBody: string, isInternalNote: boolean) {
    await apiRequest(`/tickets/${ticketId}/messages`, {
      method: 'POST',
      body: JSON.stringify({
        message_body: messageBody,
        is_internal_note: isInternalNote,
      }),
    });
    await loadData();
  }

  async function handleUpload(file: File) {
    const formData = new FormData();
    formData.append('file', file);
    await apiRequest(`/tickets/${ticketId}/attachments`, {
      method: 'POST',
      body: formData,
    });
    await loadData();
  }

  async function handleDeleteAttachment(attachmentId: string) {
    await apiRequest(`/attachments/${attachmentId}`, { method: 'DELETE' });
    await loadData();
  }

  if (loading || !user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500 dark:bg-slate-950 dark:text-slate-400">
        Loading...
      </div>
    );
  }

  return (
    <AppShell
      user={user}
      onLogout={logout}
      title={detail ? `${detail.ticket.ticket_number}: ${detail.ticket.title}` : 'Ticket Workspace'}
      subtitle={
        detail
          ? `Customer: ${detail.ticket.customer_name} (${detail.ticket.customer_email})`
          : undefined
      }
      actions={
        <Link
          href="/agent"
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          Back to Queue
        </Link>
      }
    >
      {error && (
        <div className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
          {error}
        </div>
      )}

      {fetching || !detail ? (
        <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          {fetching ? 'Loading ticket workspace...' : 'Ticket not found.'}
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <StatusBadge status={detail.ticket.status} />
                <PriorityBadge priority={detail.ticket.priority} />
                <span className="rounded bg-slate-100 px-2 py-0.5 text-xs text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {detail.ticket.category}
                </span>
                {detail.ticket.sla_due_at && (
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    SLA due: {new Date(detail.ticket.sla_due_at).toLocaleString()}
                  </span>
                )}
              </div>
              <p className="whitespace-pre-wrap text-sm text-slate-800 dark:text-slate-200">
                {detail.ticket.description}
              </p>
            </div>

            <div>
              <h2 className="mb-3 text-base font-semibold text-slate-900 dark:text-white">
                Conversation & Internal Notes
              </h2>
              <MessageThread
                messages={detail.messages}
                currentUserRole={user.role}
                onSendMessage={handleSendMessage}
              />
            </div>
          </div>

          <div className="space-y-6">
            <div
              data-tour="ticket-controls"
              className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900"
            >
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Ticket Controls
              </h3>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Assigned Agent
                </label>
                <select
                  disabled={savingMeta}
                  value={detail.ticket.assigned_agent_id || ''}
                  onChange={(e) => handleAssign(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="">Unassigned</option>
                  {agents.map((agent) => (
                    <option key={agent.id} value={agent.id}>
                      {agent.full_name}
                    </option>
                  ))}
                  {user.role === 'admin' &&
                    !agents.some((a) => a.id === user.id) && (
                      <option value={user.id}>{user.full_name} (Me)</option>
                    )}
                </select>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Priority
                </label>
                <select
                  disabled={savingMeta}
                  value={detail.ticket.priority}
                  onChange={(e) =>
                    handlePriorityChange(e.target.value as TicketPriority)
                  }
                  className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-500 focus:outline-none disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="urgent">Urgent</option>
                </select>
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-slate-600 dark:text-slate-400">
                  Status Workflow
                </label>
                <StatusTransitionBar
                  currentStatus={detail.ticket.status}
                  userRole={user.role}
                  onTransition={handleTransition}
                />
              </div>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <AttachmentDropzone
                attachments={detail.attachments}
                currentUserId={user.id}
                currentUserRole={user.role}
                onUpload={handleUpload}
                onDelete={handleDeleteAttachment}
              />
            </div>

            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Status History Timeline
              </h3>
              <StatusHistoryTimeline history={detail.status_history} />
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
