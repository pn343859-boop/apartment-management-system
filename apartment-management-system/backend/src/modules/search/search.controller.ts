import { Request, Response, Router } from 'express';
import { authenticateJwt } from '../../middleware/auth.middleware';
import { searchService } from './search.service';
import { successResponse, errorResponse } from '../../utils/apiResponse';

const router = Router();

// Enforce JWT authentication on search endpoint
router.use(authenticateJwt);

/**
 * GET /api/search
 * Query across society entities according to caller permissions
 */
router.get('/', async (req: Request, res: Response) => {
  try {
    const q = req.query.q as string;
    if (!q || typeof q !== 'string' || q.trim().length < 2) {
      return successResponse(res, { query: q || '', results: [] }, 'Search executed');
    }

    const results = await searchService.globalSearch(q.trim(), req.user!);
    return successResponse(
      res,
      {
        query: q.trim(),
        count: results.length,
        results,
      },
      'Search executed successfully'
    );
  } catch (error: any) {
    return errorResponse(res, error.message || 'Failed to execute search', 500);
  }
});

export const searchRouter = router;
