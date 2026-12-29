'use client';

import { useState } from 'react';
import { TicketMessage, UserRole } from '@/types/helpdesk';

interface MessageThreadProps {
  messages: TicketMessage[];
  currentUserRole: UserRole;
  onSendMessage: (body: string, isInternalNote: boolean) => Promise<void>;
}

export function MessageThread({
  messages,
  currentUserRole,
  onSendMessage,
}: MessageThreadProps) {
  const [body, setBody] = useState('');
  const [isInternalNote, setIsInternalNote] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const canPostInternalNotes = currentUserRole !== 'customer';

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!body.trim()) {
      setError('Please enter a message before sending.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await onSendMessage(body.trim(), canPostInternalNotes ? isInternalNote : false);
      setBody('');
      setIsInternalNote(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="space-y-3">
        {messages.length === 0 ? (
          <div className="rounded-md border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">
            No replies yet. Start the conversation below.
          </div>
        ) : (
          messages.map((msg) => {
            const internal = msg.is_internal_note;
            return (
              <div
                key={msg.id}
                className={`rounded-lg border p-4 ${
                  internal
                    ? 'border-amber-300 bg-amber-50'
                    : msg.sender_role === 'customer'
                    ? 'border-slate-200 bg-white'
                    : 'border-blue-200 bg-blue-50/60'
                }`}
              >
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">
                      {msg.sender_name}
                    </span>
                    <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium uppercase text-slate-700">
                      {msg.sender_role}
                    </span>
                    {internal && (
                      <span className="rounded bg-amber-200 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-900">
                        Internal Note
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-slate-500">
                    {new Date(msg.created_at).toLocaleString()}
                  </span>
                </div>
                <p className="whitespace-pre-wrap text-sm text-slate-800">
                  {msg.message_body}
                </p>
              </div>
            );
          })
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className={`rounded-lg border p-4 space-y-3 ${
          isInternalNote
            ? 'border-amber-300 bg-amber-50/60'
            : 'border-slate-200 bg-white'
        }`}
      >
        <div className="flex items-center justify-between">
          <label className="text-sm font-medium text-slate-800">
            {isInternalNote ? 'Add Internal Note (Hidden from customer)' : 'Post a Reply'}
          </label>
          {canPostInternalNotes && (
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-amber-900">
              <input
                type="checkbox"
                checked={isInternalNote}
                onChange={(e) => setIsInternalNote(e.target.checked)}
                className="h-4 w-4 rounded border-amber-400 text-amber-600 focus:ring-amber-500"
              />
              Internal note
            </label>
          )}
        </div>

        <textarea
          rows={3}
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder={
            isInternalNote
              ? 'Write a private note for agents and admins...'
              : 'Write your reply...'
          }
          className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
        />

        {error && <p className="text-xs font-medium text-rose-600">{error}</p>}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className={`rounded-md px-4 py-2 text-sm font-medium text-white disabled:opacity-50 ${
              isInternalNote
                ? 'bg-amber-600 hover:bg-amber-700'
                : 'bg-blue-600 hover:bg-blue-700'
            }`}
          >
            {submitting
              ? 'Sending...'
              : isInternalNote
              ? 'Save Internal Note'
              : 'Send Reply'}
          </button>
        </div>
      </form>
    </div>
  );
}
