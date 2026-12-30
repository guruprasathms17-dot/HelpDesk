/**
 * Helper class for throwing structured HTTP errors from services/controllers.
 */
class HttpError extends Error {
  constructor(status, error, message) {
    super(message);
    this.status = status;
    this.error = error;
  }
}

/**
 * Fallback 404 handler for unknown routes.
 */
function notFoundHandler(req, res) {
  return res.status(404).json({
    error: 'NotFound',
    message: `Route ${req.method} ${req.originalUrl} does not exist.`,
  });
}

/**
 * Central Express error handler.
 * Always returns consistent { error, message } JSON payloads.
 */
function errorHandler(err, req, res, next) {
  // Handle known Multer upload errors cleanly
  if (err && err.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({
      error: 'FileTooLarge',
      message: 'Uploaded file exceeds the maximum allowed size of 5 MB.',
    });
  }

  if (err instanceof HttpError) {
    return res.status(err.status).json({
      error: err.error,
      message: err.message,
    });
  }

  // Handle common PostgreSQL error codes
  if (err && err.code === '22P02') {
    return res.status(400).json({
      error: 'InvalidIdentifier',
      message: 'One or more provided IDs or values have an invalid format.',
    });
  }
  if (err && err.code === '23505') {
    return res.status(409).json({
      error: 'Conflict',
      message: 'A record with that unique value already exists.',
    });
  }
  if (err && err.code === '23503') {
    return res.status(400).json({
      error: 'InvalidReference',
      message: 'Referenced record does not exist.',
    });
  }

  console.error('Unhandled API Error:', err);
  const status = err && Number.isInteger(err.status) ? err.status : 500;
  return res.status(status).json({
    error: status === 500 ? 'InternalServerError' : 'RequestError',
    message:
      status === 500
        ? 'An unexpected error occurred on the server.'
        : err.message || 'Request could not be processed.',
  });
}

module.exports = {
  HttpError,
  notFoundHandler,
  errorHandler,
};
