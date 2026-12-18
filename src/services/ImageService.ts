import { Service } from 'typedi';
import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import { env } from '../config/env';
import { FileUploadError, NotFoundError } from '../infrastructure/errors/app-error';
import {
  buildStorageKey,
  extractSafeExtension,
  resolveSafeUploadPath,
  validateUploadedFileSecurity,
} from '../utils/fileUtil';

export interface UploadedImageResult {
  imageName: string;
  imagePath: string;
  storedName: string;
  mimeType: string;
  fileExtension: string;
  fileSize: number;
}

export interface RetrievedImageResult {
  stream: Readable;
  size: number;
  mimeType: string;
  fileName: string;
}

const IMAGE_MIME_BY_EXTENSION: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
};

/**
 * Handles image uploads, retrieval, and deletion on the local filesystem using `fs`.
 */
@Service()
export class ImageService {
  private readonly uploadDir = env.UPLOAD_DIR;

  private resolveSafePath(relativeImagePath: string): string {
    return resolveSafeUploadPath(this.uploadDir, relativeImagePath);
  }

  public async imageUpload(
    file: Express.Multer.File,
    folder = 'profiles'
  ): Promise<UploadedImageResult> {
    if (!file || !file.buffer) {
      throw new FileUploadError('Image file is required', 400, 'IMAGE_REQUIRED');
    }

    const { extension, sanitizedName } = await validateUploadedFileSecurity(
      file.buffer,
      file.originalname,
      file.mimetype
    );

    if (!IMAGE_MIME_BY_EXTENSION[extension]) {
      throw new FileUploadError(
        `Image extension '.${extension}' is not supported`,
        415,
        'UNSUPPORTED_IMAGE_TYPE'
      );
    }

    const { storedName, storageKey } = buildStorageKey(extension, folder);
    const targetPath = this.resolveSafePath(storageKey);

    await fs.promises.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.promises.writeFile(targetPath, file.buffer);

    return {
      imageName: sanitizedName,
      imagePath: storageKey.replace(/\\/g, '/'),
      storedName,
      mimeType: file.mimetype,
      fileExtension: extension,
      fileSize: file.size,
    };
  }

  public async getImage(imagePath: string): Promise<RetrievedImageResult> {
    const fullPath = this.resolveSafePath(imagePath);

    try {
      await fs.promises.access(fullPath, fs.constants.R_OK);
    } catch {
      throw new NotFoundError('Image file not found', 'IMAGE_NOT_FOUND');
    }

    const stats = await fs.promises.stat(fullPath);
    const ext = extractSafeExtension(fullPath);
    const mimeType = IMAGE_MIME_BY_EXTENSION[ext] ?? 'application/octet-stream';

    return {
      stream: fs.createReadStream(fullPath),
      size: stats.size,
      mimeType,
      fileName: path.basename(fullPath),
    };
  }

  public async deleteImage(imagePath: string): Promise<void> {
    const fullPath = this.resolveSafePath(imagePath);
    await fs.promises.unlink(fullPath).catch((error: NodeJS.ErrnoException) => {
      if (error.code !== 'ENOENT') {
        throw error;
      }
    });
  }
}
