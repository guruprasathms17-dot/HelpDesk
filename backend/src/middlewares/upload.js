const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const env = require('../config/env');
const { HttpError } = require('./errorHandler');

// Ensure upload directory exists before Multer tries to write files
if (!fs.existsSync(env.uploadDir)) {
  fs.mkdirSync(env.uploadDir, { recursive: true });
}

// Explicit allowlist prevents executable/script uploads (.html, .js, .exe, etc.)
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'text/plain',
]);

const ALLOWED_EXTENSIONS = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.txt']);

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, env.uploadDir);
  },
  filename: (req, file, cb) => {
    // Use a random filename on disk to avoid path traversal and name collisions
    const ext = path.extname(file.originalname || '').toLowerCase();
    const safeExt = ALLOWED_EXTENSIONS.has(ext) ? ext : '';
    const uniqueName = `${Date.now()}-${crypto.randomUUID()}${safeExt}`;
    cb(null, uniqueName);
  },
});

function fileFilter(req, file, cb) {
  const ext = path.extname(file.originalname || '').toLowerCase();
  const isAllowedMime = ALLOWED_MIME_TYPES.has(file.mimetype);
  const isAllowedExt = ALLOWED_EXTENSIONS.has(ext);

  if (!isAllowedMime || !isAllowedExt) {
    return cb(
      new HttpError(
        400,
        'InvalidFileType',
        'Only PDF, PNG, JPG/JPEG, and TXT files are allowed.'
      )
    );
  }

  return cb(null, true);
}

// Enforce a hard 5 MB file size limit to protect server memory and disk space
const uploadSingleAttachment = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: env.maxUploadSizeBytes,
  },
}).single('file');

module.exports = {
  uploadSingleAttachment,
  ALLOWED_MIME_TYPES,
  ALLOWED_EXTENSIONS,
};
