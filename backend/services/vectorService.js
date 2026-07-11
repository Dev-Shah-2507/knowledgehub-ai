import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";
import { GoogleGenerativeAIEmbeddings } from "@langchain/google-genai";
import { Chroma } from "@langchain/community/vectorstores/chroma";
import { Document } from "@langchain/core/documents";
import { OllamaEmbeddings } from "@langchain/ollama";

export const embedAndStorePDF = async (pages, metadata) => {
    try {
        const splitter = new RecursiveCharacterTextSplitter({
            chunkSize: 900,       
            chunkOverlap: 175,    
        });

        let allChunks = [];
        let globalChunk = 1;
        // 1. Loop through each page individually
        for (const page of pages) {
            let chunks = await splitter.splitText(page.pageContent);
            chunks = chunks.filter(chunk => chunk.trim().length > 5);

            // 2. Extract page number (LangChain PDFLoader stores it here)
            const pageNum = page.metadata?.loc?.pageNumber || "N/A";

            const chunkDocs = chunks.map((chunk) => {
                const doc = new Document({
                    pageContent: chunk,
                    metadata: {
                        ...metadata,
                        pageNumber: pageNum,       // Save page number
                        chunkNumber: globalChunk,    // Save local chunk number within this page
                    },
                });
                globalChunk++;
                return doc;
            });

            allChunks.push(...chunkDocs);
        }

        console.log(`✂️ Cleaned and split text into ${allChunks.length} valid chunks with page numbers.`);


        // Added maxRetries to automatically handle minor API hiccups
        const embeddings = new OllamaEmbeddings({
            model: "nomic-embed-text", // The local model you downloaded
            baseUrl: "http://127.0.0.1:11434",
        });

        const vectorStore = new Chroma(embeddings, {
            collectionName: "learning-assistant",
            url: "http://localhost:8000", 
        });

        console.log(`⏳ Instantly saving ${allChunks.length} chunks to ChromaDB (No rate limits!)...`);

        console.log("Generating embeddings...");

const vectors = await embeddings.embedDocuments(
    allChunks.map(doc => doc.pageContent)
);

console.log("Generated", vectors.length, "embeddings");

console.log("Saving to Chroma...");

await vectorStore.addVectors(
    vectors,
    allChunks
);

console.log("Saved successfully.");

        console.log(`✅ Successfully vectorized and stored all chunks.`);
        return true;

    } catch (error) {
        console.error("Vector Service Error:", error);
        throw new Error("Failed to process and store document embeddings.");
    }
};  