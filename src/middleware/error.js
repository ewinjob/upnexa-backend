export function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  if (error.name === 'MulterError') {
    const message =
      error.code === 'LIMIT_FILE_SIZE'
        ? 'Image must be 5 MB or smaller.'
        : 'Image upload failed. Please try again.';
    return res.status(400).json({ message });
  }

  if (error.name === 'ValidationError') {
    const firstError = Object.values(error.errors)[0];
    return res
      .status(400)
      .json({ message: firstError?.message || 'Please check the submitted data.' });
  }

  if (error.name === 'CastError') {
    return res.status(400).json({ message: 'Invalid identifier.' });
  }

  if (error.code === 11000) {
    const field = Object.keys(error.keyValue || {})[0] || 'value';
    return res.status(409).json({ message: `That ${field} is already in use.` });
  }

  if (error.type === 'entity.too.large') {
    return res.status(413).json({ message: 'Request body is too large.' });
  }

  console.error('[error]', error);

  const status = error.status || 500;
  res.status(status).json({
    message:
      status >= 500
        ? 'Something went wrong on the server. Please try again.'
        : error.message,
  });
}
