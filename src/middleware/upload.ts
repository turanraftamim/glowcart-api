import multer from 'multer';
import { createRequire } from 'node:module';
import cloudinary from '../config/cloudinary.js';
import { env } from '../config/env.js';
import { AppError } from '../utils/AppError.js';

const require = createRequire(import.meta.url);
const CloudinaryStorageModule = require('multer-storage-cloudinary');
const CloudinaryStorage = CloudinaryStorageModule.CloudinaryStorage || CloudinaryStorageModule;

const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

const storage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: env.CLOUDINARY_FOLDER,
    allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'gif'],
    transformation: [{ width: 1000, height: 1000, crop: 'limit' }],
  },
});

/** Image uploads go straight to Cloudinary; max 5 MB per file. */
export const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (ALLOWED_MIME_TYPES.includes(file.mimetype)) cb(null, true);
    else cb(AppError.badRequest('Invalid file type. Only JPEG, PNG, WEBP and GIF are allowed.'));
  },
});
