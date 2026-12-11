export class HttpError extends Error {
  constructor(status, message, errors) {
    super(message);
    this.status = status;
    this.errors = errors;
  }
}
export function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success)
      throw new HttpError(
        400,
        'Validation failed',
        result.error.issues.map((i) => ({
          field: i.path.join('.'),
          message: i.message,
        })),
      );
    req.input = result.data;
    next();
  };
}
// Express identifies error middleware by its four-argument signature.
export function handleError(err, req, res, next) {
  if (res.headersSent) return next(err);
  let status = 500,
    message = 'Internal server error';
  if (err instanceof HttpError) {
    status = err.status;
    message = err.message;
  } else if (err.code === 11000) {
    status = 409;
    message = 'Record already exists';
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Invalid JSON';
  } else if (err.type === 'entity.too.large') {
    status = 413;
    message = 'Request body too large';
  } else if (
    [
      'MongoServerSelectionError',
      'MongoNetworkError',
      'MongoNotConnectedError',
      'MongooseServerSelectionError',
    ].includes(err.name)
  ) {
    status = 503;
    message = 'Database unavailable';
  }
  if (status >= 500)
    req.log?.error({ errorType: err.name, status }, 'Request failed');
  res.status(status).json({
    success: false,
    message,
    ...(err instanceof HttpError && err.errors && { errors: err.errors }),
  });
}
