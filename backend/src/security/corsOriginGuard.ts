import type { RequestHandler } from 'express';

/** Reject before cors()/preflight handling; do not echo the untrusted Origin. */
export const corsOriginGuard = (isAllowed: (origin?: string) => boolean): RequestHandler =>
  (req, res, next) => {
    res.vary('Origin');
    if (!isAllowed(req.headers.origin)) {
      res.setHeader('Cache-Control', 'no-store');
      res.status(403).json({ code: 'ORIGIN_NOT_ALLOWED', error: 'Origin không được phép.' });
      return;
    }
    next();
  };
