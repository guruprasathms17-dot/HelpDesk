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
import { TicketDetailResponse, TicketStatus } from '@/types/helpdesk';

export default function CustomerTicketDetailPage() {
  const params = useParams<{ id: string }>();
  const ticketId = params.id;
  const { user, loading, logout } = useAuth({ allowedRoles: ['customer'] });
  const userId = user?.id ?? null;
  const [detail, setDetail] = useState<TicketDetailResponse | null>(null);
  const [error, setError] = useState('');
  const [fetching, setFetching] = useState(true);

  const loadDetail = useCallback(async () => {
    setError('');
    try {
      const data = await apiRequest<TicketDetailResponse>(`/tickets/${ticketId}`);
      setDetail(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load ticket.');
    } finally {
      setFetching(false);
    }
  }, [ticketId]);

  useEffect(() => {
    if (userId && ticketId) {
      loadDetail();
    }
  }, [userId, ticketId, loadDetail]);

  async function handleTransition(toStatus: TicketStatus, reason?: string) {
    await apiRequest(`/tickets/${ticketId}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ to_status: toStatus, reason }),
    });
    await loadDetail();
  }

  async function handleSendMessage(messageBody: string) {
    await apiRequest(`/tickets/${ticketId}/messages`, {
      method: 'POST',
      body: JSON.stringify({ message_body: messageBody, is_internal_note: false }),
    });
    await loadDetail();
  }

  async function handleUpload(file: File) {
    const formData = new FormData();
    formData.append('file', file);
    await apiRequest(`/tickets/${ticketId}/attachments`, {
      method: 'POST',
      body: formData,
    });
    await loadDetail();
  }

  async function handleDeleteAttachment(attachmentId: string) {
    await apiRequest(`/attachments/${attachmentId}`, { method: 'DELETE' });
    await loadDetail();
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
      title={detail ? `${detail.ticket.ticket_number}: ${detail.ticket.title}` : 'Ticket Detail'}
      subtitle={detail ? `Category: ${detail.ticket.category}` : undefined}
      actions={
        <Link
          href="/customer"
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          Back to My Tickets
        </Link>
      }
    >
      {fetching ? (
        <div className="p-8 text-center text-sm text-slate-500 dark:text-slate-400">
          Loading ticket...
        </div>
      ) : error || !detail ? (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-900 dark:bg-rose-950/50 dark:text-rose-300">
          {error || 'Ticket not found.'}
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <StatusBadge status={detail.ticket.status} />
                <PriorityBadge priority={detail.ticket.priority} />
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  Created {new Date(detail.ticket.created_at).toLocaleString()}
                </span>
              </div>
              <p className="whitespace-pre-wrap text-sm text-slate-800 dark:text-slate-200">
                {detail.ticket.description}
              </p>
            </div>

            <div>
              <h2 className="mb-3 text-base font-semibold text-slate-900 dark:text-white">
                Conversation
              </h2>
              <MessageThread
                messages={detail.messages}
                currentUserRole={user.role}
                onSendMessage={handleSendMessage}
              />
            </div>
          </div>

          <div className="space-y-6">
            <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-slate-900">
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Actions
              </h3>
              <StatusTransitionBar
                currentStatus={detail.ticket.status}
                userRole={user.role}
                onTransition={handleTransition}
              />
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
                Status History
              </h3>
              <StatusHistoryTimeline history={detail.status_history} />
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
