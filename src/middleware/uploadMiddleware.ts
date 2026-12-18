import multer from 'multer';
import { env } from '../config/env';
import { ALLOWED_MIME_TYPES, BLOCKED_EXTENSIONS } from '../constants/file.constants';
import { FileUploadError } from '../infrastructure/errors/app-error';
import { extractSafeExtension } from '../utils/fileUtil';

const PROFILE_IMAGE_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/gif',
  'image/webp',
]);

function createMimeFilter(
  allowedMimeTypes: ReadonlySet<string> | readonly string[],
  errorCode: string,
  errorMessagePrefix: string
): multer.Options['fileFilter'] {
  const mimeSet = allowedMimeTypes instanceof Set ? allowedMimeTypes : new Set(allowedMimeTypes);
  return (_req, file, cb) => {
    const ext = extractSafeExtension(file.originalname);
    if (!ext || BLOCKED_EXTENSIONS.has(ext) || !mimeSet.has(file.mimetype)) {
      cb(
        new FileUploadError(
          `${errorMessagePrefix} '${file.mimetype}' (.${ext || 'unknown'}) is not supported`,
          415,
          errorCode
        )
      );
      return;
    }
    cb(null, true);
  };
}

export const attachmentMulterOptions: multer.Options = {
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.MAX_FILE_SIZE_MB * 1024 * 1024,
    files: env.MAX_FILES_PER_MESSAGE,
  },
  fileFilter: createMimeFilter(ALLOWED_MIME_TYPES, 'UNSUPPORTED_FILE_TYPE', 'File type'),
};

export const profileImageMulterOptions: multer.Options = {
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.MAX_FILE_SIZE_MB * 1024 * 1024,
    files: 1,
  },
  fileFilter: createMimeFilter(
    PROFILE_IMAGE_MIME_TYPES,
    'UNSUPPORTED_IMAGE_TYPE',
    'Profile image type'
  ),
};
