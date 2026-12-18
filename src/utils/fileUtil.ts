import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  ALLOWED_MIME_EXTENSIONS,
  BLOCKED_EXTENSIONS,
} from '../constants/file.constants';
import { FileUploadError } from '../infrastructure/errors/app-error';

export function resolveSafeUploadPath(baseDir: string, storageKey: string): string {
  const resolvedBaseDir = path.resolve(process.cwd(), baseDir);
  const normalized = path.normalize(storageKey).replace(/^(\.\.(\/|\\|$))+/, '');
  const fullPath = path.resolve(resolvedBaseDir, normalized);
  if (!fullPath.startsWith(resolvedBaseDir + path.sep) && fullPath !== resolvedBaseDir) {
    throw new FileUploadError('Invalid storage path', 400, 'INVALID_STORAGE_PATH');
  }
  return fullPath;
}

export function extractSafeExtension(originalName: string): string {
  const ext = path.extname(originalName).replace('.', '').toLowerCase();
  return ext;
}

export function sanitizeOriginalFilename(originalName: string): string {
  const baseName = path.basename(originalName).replace(/[^\w.\-() ]+/g, '_').trim();
  return baseName.slice(0, 255) || 'attachment';
}

export function buildStorageKey(
  extension: string,
  prefix = ''
): {
  storedName: string;
  storageKey: string;
} {
  const now = new Date();
  const year = String(now.getUTCFullYear());
  const month = String(now.getUTCMonth() + 1).padStart(2, '0');
  const storedName = `${crypto.randomUUID()}.${extension}`;
  const cleanPrefix = prefix.replace(/^\/+|\/+$/g, '');
  const storageKey = cleanPrefix
    ? `${cleanPrefix}/${year}/${month}/${storedName}`
    : `${year}/${month}/${storedName}`;

  return {
    storedName,
    storageKey,
  };
}

/**
 * Validates file extension, MIME type pairing, and magic-byte signatures for common binary types.
 */
export async function validateUploadedFileSecurity(
  source: Buffer | string,
  originalName: string,
  mimeType: string
): Promise<{ extension: string; sanitizedName: string }> {
  const extension = extractSafeExtension(originalName);
  if (!extension || BLOCKED_EXTENSIONS.has(extension)) {
    throw new FileUploadError(
      `File extension '.${extension || 'unknown'}' is not permitted`,
      415,
      'UNSUPPORTED_FILE_EXTENSION'
    );
  }

  const allowedExtensions = ALLOWED_MIME_EXTENSIONS[mimeType];
  if (!allowedExtensions || !allowedExtensions.includes(extension)) {
    throw new FileUploadError(
      `File MIME type '${mimeType}' does not match allowed extensions for '.${extension}'`,
      415,
      'INVALID_FILE_TYPE'
    );
  }

  await verifyMagicBytes(source, mimeType);

  return {
    extension,
    sanitizedName: sanitizeOriginalFilename(originalName),
  };
}

async function verifyMagicBytes(source: Buffer | string, mimeType: string): Promise<void> {
  if (Buffer.isBuffer(source)) {
    assertMagicBytesHeader(source.subarray(0, 16), Math.min(source.length, 16), mimeType);
    return;
  }

  const handle = await fs.promises.open(source, 'r');
  try {
    const buffer = Buffer.alloc(16);
    const { bytesRead } = await handle.read(buffer, 0, 16, 0);
    assertMagicBytesHeader(buffer, bytesRead, mimeType);
  } finally {
    await handle.close();
  }
}

function assertMagicBytesHeader(buffer: Buffer, bytesRead: number, mimeType: string): void {
  if (bytesRead === 0) {
    throw new FileUploadError('Uploaded file is empty', 400, 'EMPTY_FILE');
  }

  if (mimeType === 'image/jpeg' && !(buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff)) {
    throw new FileUploadError('File content does not match JPEG signature', 415, 'INVALID_FILE_SIGNATURE');
  }

  if (
    mimeType === 'image/png' &&
    !(
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    )
  ) {
    throw new FileUploadError('File content does not match PNG signature', 415, 'INVALID_FILE_SIGNATURE');
  }

  if (mimeType === 'image/gif' && buffer.subarray(0, 4).toString('ascii') !== 'GIF8') {
    throw new FileUploadError('File content does not match GIF signature', 415, 'INVALID_FILE_SIGNATURE');
  }

  if (
    mimeType === 'image/webp' &&
    !(
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    )
  ) {
    throw new FileUploadError('File content does not match WEBP signature', 415, 'INVALID_FILE_SIGNATURE');
  }

  if (mimeType === 'application/pdf' && buffer.subarray(0, 5).toString('ascii') !== '%PDF-') {
    throw new FileUploadError('File content does not match PDF signature', 415, 'INVALID_FILE_SIGNATURE');
  }

  if (
    (mimeType === 'application/zip' ||
      mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet') &&
    !(buffer[0] === 0x50 && buffer[1] === 0x4b)
  ) {
    throw new FileUploadError('File content does not match archive/document signature', 415, 'INVALID_FILE_SIGNATURE');
  }
}
