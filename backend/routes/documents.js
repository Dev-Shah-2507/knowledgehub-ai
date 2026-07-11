import express from 'express';
import { ChromaClient } from 'chromadb';
import fs from 'fs';
import path from 'path';
import { verifyToken } from '../middleware/verifyToken.js';

const router = express.Router();
const chromaClient = new ChromaClient({ path: "http://localhost:8000" });

// Route 1: GET all uploaded documents for a specific user
router.get('/',  verifyToken, async (req, res) => {
    try {
        const userId = req.userId; // Replace with req.user.id once JWT is connected

        const collection = await chromaClient.getCollection({ name: "learning-assistant" });
        
        const collections = await chromaClient.listCollections();

        console.log("Collections:");
        console.log(collections);
        console.log(userId);

        // Query ChromaDB for all metadata belonging to this user
        const response = await collection.get({
            where: { userId: userId },
        });
        console.log(response);
        // Loop through the thousands of chunks and extract just the unique files
        const uniqueDocs = new Map();
        response.metadatas.forEach(meta => {
            if (meta && meta.documentId && !uniqueDocs.has(meta.documentId)) {
                uniqueDocs.set(meta.documentId, {
                    documentId: meta.documentId,
                    sourceName: meta.sourceName,
                });
            }
        });

        // Convert the Map back to a clean JSON array for the frontend sidebar
        res.status(200).json({
         documents: Array.from(uniqueDocs.values())
        });

    } catch (error) {
        console.error('Fetch Documents Error:', error);
        res.status(500).json({ error: 'Failed to fetch user documents' });
    }
});

// Route 2: DELETE a document (Wipe vectors + physical file)
router.delete('/:documentId', verifyToken, async (req, res) => {
    try {
        const { documentId } = req.params;
        const userId = req.userId; // Replace with req.user.id

        const collection = await chromaClient.getCollection({ name: "learning-assistant" });

        // 1. Delete all vector chunks associated with this file from ChromaDB
        await collection.delete({
            where: {
                "$and": [
                    { "userId": userId },
                    { "documentId": documentId }
                ]
            }
        });

        console.log(`🗑️ Deleted all vector chunks for ${documentId} from ChromaDB.`);

        // 2. Delete the physical PDF file from the local 'uploads/' folder (if it's not a YouTube link)
        if (!documentId.startsWith('yt_')) {
            const filePath = path.join(process.cwd(), 'uploads', documentId);
            if (fs.existsSync(filePath)) {
                fs.unlinkSync(filePath);
                console.log(`🗑️ Deleted physical file: ${filePath}`);
            }
        }

        res.status(200).json({ message: "Document deleted successfully" });

    } catch (error) {
        console.error('Delete Document Error:', error);
        res.status(500).json({ error: 'Failed to delete document' });
    }
});

export default router;