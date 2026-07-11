import express from 'express';
import { generateAnswer } from '../services/chatService.js';
import { verifyToken } from '../middleware/verifyToken.js';
const router = express.Router();

// TODO: Import your existing JWT validation middleware

router.post('/', verifyToken, async (req, res) => {
    try {
        const {question, chatHistory, documentIds} = req.body;
        
        if (!question) {
            return res.status(400).json({ error: 'Question is required' });
        }

        // Replace this mock ID with your JWT payload extraction (e.g., req.user.id)
        // Make sure it matches the mock ID you used when testing the upload route!
        const userId = req.userId;

        const result = await generateAnswer(question, chatHistory, documentIds, userId);

        res.status(200).json(result);

    } catch (error) {
        console.error('Chat Route Error:', error);
        res.status(500).json({ error: 'Failed to process question' });
    }
});

export default router;