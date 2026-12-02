import { Request, Response, Router } from 'express';
import { authenticateJwt } from '../../middleware/auth.middleware';
import { aiService } from './ai.service';
import { aiToolDeclarations } from './ai.tools';
import { successResponse, errorResponse } from '../../utils/apiResponse';

const router = Router();

/**
 * GET /api/ai/status
 * Check availability and configuration of the Gemini AI service
 */
router.get('/status', authenticateJwt, async (_req: Request, res: Response) => {
  return successResponse(res, {
    isAvailable: aiService.isAvailable(),
    model: aiService.getModelName(),
    toolsCount: aiToolDeclarations.length,
  });
});

/**
 * POST /api/ai/configure-key
 * Configure or update Gemini API key and model dynamically
 */
router.post('/configure-key', authenticateJwt, async (req: Request, res: Response) => {
  try {
    const { apiKey, model } = req.body;
    if (!apiKey || typeof apiKey !== 'string' || !apiKey.trim()) {
      return errorResponse(res, 'A valid Google Gemini API key is required', 400);
    }

    const success = aiService.updateApiKey(apiKey.trim(), model?.trim());
    if (!success) {
      return errorResponse(res, 'Failed to update Gemini API key', 400);
    }

    return successResponse(
      res,
      {
        isAvailable: aiService.isAvailable(),
        model: aiService.getModelName(),
        toolsCount: aiToolDeclarations.length,
      },
      'Gemini API key configured and activated successfully!'
    );
  } catch (err: any) {
    return errorResponse(res, err.message || 'Failed to configure API key', 500);
  }
});

/**
 * POST /api/ai/chat
 * Natural-language conversation with dynamic tool calling over PostgreSQL
 */
router.post('/chat', authenticateJwt, async (req: Request, res: Response) => {
  try {
    const { prompt, history, language } = req.body;
    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      return errorResponse(res, 'Prompt is required and must be non-empty', 400);
    }

    const conversationHistory = Array.isArray(history) ? history : [];
    const result = await aiService.processChat(
      prompt.trim(),
      req.user!,
      conversationHistory,
      typeof language === 'string' ? language.trim() : undefined
    );
    return successResponse(res, result, 'AI response generated');
  } catch (error: any) {
    return errorResponse(res, error.message || 'Failed to process AI chat', 500);
  }
});

export const aiRouter = router;
