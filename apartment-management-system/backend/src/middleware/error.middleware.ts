import { Request, Response, NextFunction } from 'express';
import { errorResponse } from '../utils/apiResponse';
import { config } from '../config/environment';
import { Prisma } from '@prisma/client';

export const notFoundHandler = (req: Request, res: Response) => {
  return errorResponse(res, `Route not found: ${req.method} ${req.originalUrl}`, 404);
};

export const errorHandler = (
  err: any,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  console.error(`[Error] ${req.method} ${req.originalUrl}:`, err);

  // Prisma Known Request Errors
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    switch (err.code) {
      case 'P2002': {
        const target = (err.meta?.target as string[])?.join(', ') || 'field';
        return errorResponse(
          res,
          `A record with this ${target} already exists.`,
          409
        );
      }
      case 'P2025':
        return errorResponse(res, 'The requested resource was not found.', 404);
      case 'P2003':
        return errorResponse(
          res,
          'Operation violates relational foreign key integrity constraint.',
          400
        );
      default:
        return errorResponse(res, 'Database operation error.', 400);
    }
  }

  // Prisma Validation Errors
  if (err instanceof Prisma.PrismaClientValidationError) {
    return errorResponse(res, 'Invalid data provided for database operation.', 400);
  }

  const statusCode = err.statusCode || 500;
  const message = err.message || 'Internal Server Error';

  return errorResponse(
    res,
    message,
    statusCode,
    config.nodeEnv === 'development' ? err.stack : undefined
  );
};
