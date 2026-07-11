import express from 'express';
import { generateSummary } from '../services/summaryService.js';
import { verifyToken } from '../middleware/verifyToken.js';
const router = express.Router();

// TODO: Hook in your existing JWT middleware later
router.post('/:documentId', verifyToken, async (req, res) => {
    try {
        const { documentId } = req.params;
        
        const userId = req.userId;

        const summaryText = await generateSummary(documentId, userId);

        res.status(200).json({
            documentId: documentId,
            summary: summaryText
        });

    } catch (error) {
        console.error('Summary Route Error:', error);
        res.status(500).json({ error: 'Failed to generate summary' });
    }
});

export default router;