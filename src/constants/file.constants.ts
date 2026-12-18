/**
 * Supported storage backends for message attachments.
 */
export enum StorageProviderType {
  LOCAL = 'LOCAL',
  S3 = 'S3',
}

/**
 * Strict allowlist mapping safe MIME types to permitted file extensions.
 */
export const ALLOWED_MIME_EXTENSIONS: Record<string, string[]> = {
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
  'image/gif': ['gif'],
  'image/webp': ['webp'],
  'application/pdf': ['pdf'],
  'text/plain': ['txt'],
  'text/csv': ['csv'],
  'application/msword': ['doc'],
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': ['docx'],
  'application/vnd.ms-excel': ['xls'],
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet': ['xlsx'],
  'application/zip': ['zip'],
};

export const ALLOWED_MIME_TYPES = Object.keys(ALLOWED_MIME_EXTENSIONS);

/**
 * File extensions explicitly blocked regardless of reported MIME header.
 */
export const BLOCKED_EXTENSIONS = new Set([
  'exe',
  'bat',
  'cmd',
  'sh',
  'ps1',
  'js',
  'mjs',
  'cjs',
  'ts',
  'html',
  'htm',
  'svg',
  'php',
  'py',
  'jar',
  'msi',
  'dll',
]);
