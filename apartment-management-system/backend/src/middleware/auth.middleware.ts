import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config/environment';
import { errorResponse } from '../utils/apiResponse';
import { AuthUserPayload } from '../@types/express';
import prisma from '../config/prisma';

export const authenticateJwt = async (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return errorResponse(res, 'Authentication token missing or invalid', 401);
  }

  const token = authHeader.split(' ')[1];

  try {
    const decoded = jwt.verify(token, config.jwt.secret) as AuthUserPayload;
    
    // Fast verification of user active status in database
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: { id: true, isActive: true, role: true, buildingId: true },
    });

    if (!user || !user.isActive) {
      return errorResponse(res, 'User account is inactive or no longer exists', 401);
    }

    req.user = {
      userId: user.id,
      email: decoded.email,
      role: user.role,
      buildingId: user.buildingId,
      flatId: decoded.flatId || null,
    };

    next();
  } catch (error: any) {
    if (error.name === 'TokenExpiredError') {
      return errorResponse(res, 'Session has expired. Please log in again.', 401);
    }
    return errorResponse(res, 'Invalid authentication token', 401);
  }
};
