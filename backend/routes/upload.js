import express from 'express';
import multer from 'multer';
import fs from 'fs';
import { embedAndStorePDF } from '../services/vectorService.js';
import { YoutubeTranscript } from 'youtube-transcript';
// The modern named import for v2
import { PDFLoader } from "@langchain/community/document_loaders/fs/pdf";
import { verifyToken } from '../middleware/verifyToken.js';

const router = express.Router();

const uploadDir = 'uploads/';
if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir);
}

const upload = multer({ dest: uploadDir });

router.post('/pdf', verifyToken, upload.single('file'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        // Extract raw text from the file system
        const loader = new PDFLoader(req.file.path);

        const pages = await loader.load();

        console.log(`✅ Extracted text from ${req.file.originalname}`);

        // Mocking a user ID since we're integrating your JWT system next.
        // Once your verifyToken middleware is active, replace this with req.user.id

        const userId = req.userId;

        // Hand off the data to the Vector Service pipeline
        await embedAndStorePDF(pages, {
            userId: userId, 
            documentId: req.file.filename,
            sourceName: req.file.originalname
        });
        
        res.status(200).json({ 
            message: 'PDF successfully processed, chunked, and vectorized into ChromaDB.',
            documentId: req.file.filename,
            sourceName: req.file.originalname
        });

    } catch (error) {
        console.error('Upload Route Error:', error);
        res.status(500).json({ error: 'Failed to process document through the pipeline' });
    }
});

// Phase 9: YouTube Ingestion Pipeline
router.post('/youtube', verifyToken, async (req, res) => {
    try {
        // Notice we are using req.body.url instead of req.file
        const { url } = req.body;
        
        if (!url) {
            return res.status(400).json({ error: 'YouTube URL is required' });
        }

        console.log(`🎥 Fetching transcript for: ${url}`);
        
        // Fetch the transcript. This returns an array of objects containing the text and timestamps.
        const transcriptResponse = await YoutubeTranscript.fetchTranscript(url);
        
        // Combine all the tiny caption chunks into one massive string
        const extractedText = transcriptResponse.map(item => item.text).join(' ');
        
        console.log(`✅ Extracted ${extractedText.length} characters of text from YouTube.`);

        const userId = req.userId;

        // Extract the unique Video ID from the URL to use as our document ID
        // Handles standard URLs (youtube.com/watch?v=XXXXX) or short URLs (youtu.be/XXXXX)
        let videoId = "unknown_video";
        if (url.includes('v=')) videoId = url.split('v=')[1].split('&')[0];
        else if (url.includes('youtu.be/')) videoId = url.split('youtu.be/')[1].split('?')[0];

        const simulatedPages = [{
            pageContent: extractedText,
            metadata: { loc: { pageNumber: -1 } }
        }];
        // Hand off the raw text to your existing Vector Service pipeline!
        await embedAndStorePDF(simulatedPages, {
            userId: userId, 
            documentId: `yt_${videoId}`,
            sourceName: `YouTube: ${videoId}`
        });
        
        res.status(200).json({ 
            message: 'YouTube transcript successfully processed, chunked, and vectorized into ChromaDB.',
            documentId: `yt_${videoId}`,
            sourceName: `YouTube: ${videoId}`
        });

    } catch (error) {
        console.error('YouTube Route Error:', error);
        // Usually fails if the video has no captions or captions are disabled by the creator
        res.status(500).json({ error: 'Failed to process YouTube video. Ensure the video has English closed captions available.' });
    }
});

export default router;