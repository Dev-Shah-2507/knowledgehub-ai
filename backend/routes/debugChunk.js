import express from 'express';
import { Chroma } from "@langchain/community/vectorstores/chroma";
import { GoogleGenerativeAIEmbeddings } from "@langchain/google-genai";
import { verifyToken } from '../middleware/verifyToken.js';

const router = express.Router();

router.get("/chunks", verifyToken, async (req, res) => {
    const embeddings = new GoogleGenerativeAIEmbeddings({
        apiKey: process.env.GOOGLE_API_KEY,
        modelName: "gemini-embedding-001",
    });

    const vectorStore = new Chroma(embeddings, {
        collectionName: "learning-assistant",
        url: "http://localhost:8000",
    });

    const collection = await vectorStore.ensureCollection();

    const results = await collection.get();

    console.log("Total chunks:", results.documents.length);

    results.documents.forEach((doc, i) => {
        console.log(`\n===== Chunk ${i + 1} =====`);
        console.log(doc);
    });

    res.json({
        totalChunks: results.documents.length,
        chunks: results.documents
    });
});

export default router;