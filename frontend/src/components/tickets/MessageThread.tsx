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
          <div className="rounded-lg border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500 dark:border-slate-700 dark:bg-slate-900/50 dark:text-slate-400">
            No replies yet. Start the conversation below.
          </div>
        ) : (
          messages.map((msg) => {
            const internal = msg.is_internal_note;
            return (
              <div
                key={msg.id}
                className={`rounded-xl border p-4 ${
                  internal
                    ? 'border-amber-300 bg-amber-50 dark:border-amber-700/70 dark:bg-amber-950/35'
                    : msg.sender_role === 'customer'
                    ? 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
                    : 'border-blue-200 bg-blue-50/60 dark:border-blue-900/70 dark:bg-blue-950/35'
                }`}
              >
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                      {msg.sender_name}
                    </span>
                    <span className="rounded bg-slate-200 px-1.5 py-0.5 text-[10px] font-medium uppercase text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                      {msg.sender_role}
                    </span>
                    {internal && (
                      <span className="rounded bg-amber-200 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-900 dark:bg-amber-900/70 dark:text-amber-200">
                        Internal Note
                      </span>
                    )}
                  </div>
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {new Date(msg.created_at).toLocaleString()}
                  </span>
                </div>
                <p className="whitespace-pre-wrap text-sm text-slate-800 dark:text-slate-200">
                  {msg.message_body}
                </p>
              </div>
            );
          })
        )}
      </div>

      <form
        data-tour="reply-area"
        onSubmit={handleSubmit}
        className={`space-y-3 rounded-xl border p-4 ${
          isInternalNote
            ? 'border-amber-300 bg-amber-50/60 dark:border-amber-700/70 dark:bg-amber-950/25'
            : 'border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900'
        }`}
      >
        <div className="flex items-center justify-between">
          <label className="text-sm font-medium text-slate-800 dark:text-slate-200">
            {isInternalNote ? 'Add Internal Note (Hidden from customer)' : 'Post a Reply'}
          </label>
          {canPostInternalNotes && (
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-amber-900 dark:text-amber-300">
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
          className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-500 focus:outline-none dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:placeholder:text-slate-400"
        />

        {error && (
          <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
            {error}
          </p>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className={`rounded-lg px-4 py-2 text-sm font-semibold text-white disabled:opacity-50 ${
              isInternalNote
                ? 'bg-amber-600 hover:bg-amber-700'
                : 'bg-resolvedesk-navy hover:bg-[#173a5c] dark:bg-resolvedesk-sky dark:text-resolvedesk-navy dark:hover:bg-sky-400'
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
