import { z } from 'zod';
import { AppError } from './errors.js';
export function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse({ body: req.body, params: req.params, query: req.query });
    if (!result.success) return next(new AppError(422, 'VALIDATION_ERROR', 'Invalid request data', result.error.flatten()));
    req.validated = result.data;
    next();
  };
}
