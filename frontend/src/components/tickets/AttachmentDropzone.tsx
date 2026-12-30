'use client';

import { useRef, useState } from 'react';
import { BACKEND_ORIGIN } from '@/lib/apiClient';
import { TicketAttachment } from '@/types/helpdesk';

interface AttachmentDropzoneProps {
  attachments: TicketAttachment[];
  currentUserId: string;
  currentUserRole: string;
  onUpload: (file: File) => Promise<void>;
  onDelete: (attachmentId: string) => Promise<void>;
}

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_EXT = ['.pdf', '.png', '.jpg', '.jpeg', '.txt'];

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AttachmentDropzone({
  attachments,
  currentUserId,
  currentUserRole,
  onUpload,
  onDelete,
}: AttachmentDropzoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  async function handleFileSelect(file: File | undefined) {
    if (!file) return;
    setError('');

    const lowerName = file.name.toLowerCase();
    const validExt = ALLOWED_EXT.some((ext) => lowerName.endsWith(ext));
    if (!validExt) {
      setError('Only PDF, PNG, JPG, and TXT files are allowed.');
      return;
    }
    if (file.size > MAX_BYTES) {
      setError('File exceeds the 5 MB limit.');
      return;
    }

    setUploading(true);
    try {
      await onUpload(file);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  }

  async function handleDelete(attachmentId: string) {
    setError('');
    try {
      await onDelete(attachmentId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not delete attachment.');
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
          Attachments ({attachments.length})
        </h3>
        <button
          type="button"
          disabled={uploading}
          onClick={() => inputRef.current?.click()}
          className="rounded-md border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
        >
          {uploading ? 'Uploading...' : 'Upload file'}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,.txt"
          className="hidden"
          onChange={(e) => handleFileSelect(e.target.files?.[0])}
        />
      </div>

      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        Allowed: PDF, PNG, JPG, TXT (max 5 MB)
      </p>

      {error && (
        <p className="text-xs font-medium text-rose-600 dark:text-rose-400">
          {error}
        </p>
      )}

      {attachments.length === 0 ? (
        <p className="text-xs italic text-slate-400 dark:text-slate-500">
          No files attached yet.
        </p>
      ) : (
        <ul className="divide-y divide-slate-200 rounded-md border border-slate-200 bg-slate-50 dark:divide-slate-700 dark:border-slate-700 dark:bg-slate-800/60">
          {attachments.map((att) => {
            const canDelete =
              currentUserRole !== 'customer' || att.uploaded_by === currentUserId;
            return (
              <li
                key={att.id}
                className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <a
                    href={`${BACKEND_ORIGIN}${att.file_url}`}
                    target="_blank"
                    rel="noreferrer"
                    className="block truncate font-medium text-blue-700 hover:underline dark:text-blue-400"
                  >
                    {att.file_name}
                  </a>
                  <span className="text-slate-500 dark:text-slate-400">
                    {formatBytes(att.file_size_bytes)}
                    {att.uploaded_by_name ? ` • ${att.uploaded_by_name}` : ''}
                  </span>
                </div>
                {canDelete && (
                  <button
                    type="button"
                    onClick={() => handleDelete(att.id)}
                    className="shrink-0 text-rose-600 hover:underline dark:text-rose-400"
                  >
                    Delete
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
