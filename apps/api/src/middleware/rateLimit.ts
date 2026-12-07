import rateLimit from 'express-rate-limit';

export function createAuthRateLimiter(maxRequests = 25) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: maxRequests,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      code: 'RATE_LIMITED',
      message: 'Too many authentication attempts. Please try again later.',
    },
  });
}

export function createPublicMutationRateLimiter(maxRequests = 20) {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: maxRequests,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    message: {
      code: 'RATE_LIMITED',
      message: 'Too many requests. Please wait a few minutes before retrying.',
    },
  });
}
