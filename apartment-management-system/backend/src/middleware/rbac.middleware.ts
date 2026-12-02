import { Request, Response, NextFunction } from 'express';
import { Role } from '@prisma/client';
import { errorResponse } from '../utils/apiResponse';
import { assertBuildingAccess } from '../utils/tenantScope';

export const requireRoles = (allowedRoles: Role[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return errorResponse(res, 'Unauthorized: User authentication required', 401);
    }

    if (!allowedRoles.includes(req.user.role)) {
      return errorResponse(res, 'Forbidden: Insufficient role permissions', 403);
    }

    next();
  };
};

export const requireBuildingAccess = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  if (!req.user) {
    return errorResponse(res, 'Unauthorized', 401);
  }

  const requestedBuildingId =
    (req.params.buildingId as string | undefined) ||
    (req.query.buildingId as string | undefined) ||
    (req.body?.buildingId as string | undefined);

  if (!requestedBuildingId) {
    return next();
  }

  try {
    await assertBuildingAccess(req.user, requestedBuildingId);
    return next();
  } catch (err: any) {
    return errorResponse(
      res,
      err.message || 'Forbidden: Cross-building data access is strictly prohibited',
      err.statusCode || 403
    );
  }
};
