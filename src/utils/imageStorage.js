import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cloudinary, isCloudinaryConfigured } from '../config/cloudinary.js';

const currentDir = path.dirname(fileURLToPath(import.meta.url));

export const uploadsDir = path.resolve(currentDir, '../../uploads');

const EXTENSIONS = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

export async function saveImage(file) {
  if (isCloudinaryConfigured) {
    return new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        { folder: 'upnexa/products', resource_type: 'image' },
        (error, result) => {
          if (error) {
            reject(error);
            return;
          }

          resolve({
            url: result.secure_url,
            publicId: result.public_id,
          });
        }
      );

      stream.end(file.buffer);
    });
  }

  await fs.mkdir(uploadsDir, { recursive: true });

  const extension = EXTENSIONS[file.mimetype] || '.jpg';
  const filename = `product-${Date.now()}-${crypto
    .randomBytes(4)
    .toString('hex')}${extension}`;

  await fs.writeFile(path.join(uploadsDir, filename), file.buffer);

  return {
    url: `/uploads/${filename}`,
    publicId: `local:${filename}`,
  };
}

export async function deleteImage(publicId) {
  if (!publicId) return;

  if (publicId.startsWith('local:')) {
    const filename = path.basename(publicId.slice('local:'.length));

    try {
      await fs.unlink(path.join(uploadsDir, filename));
    } catch {
      // The file may already be gone; deleting the product should still succeed.
    }
    return;
  }

  if (isCloudinaryConfigured) {
    try {
      await cloudinary.uploader.destroy(publicId);
    } catch {
      // Ignore remote cleanup failures so the product action still completes.
    }
  }
}
