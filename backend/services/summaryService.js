import { Chroma } from "@langchain/community/vectorstores/chroma";
import { GoogleGenerativeAIEmbeddings, ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { PromptTemplate } from "@langchain/core/prompts";
import { StringOutputParser } from "@langchain/core/output_parsers";
import { RunnableSequence } from "@langchain/core/runnables";

export const generateSummary = async (documentId, userId) => {
    try {
        const embeddings = new GoogleGenerativeAIEmbeddings({
            apiKey: process.env.GOOGLE_API_KEY,
            modelName: "gemini-embedding-001",
        });

        const vectorStore = new Chroma(embeddings, {
            collectionName: "learning-assistant",
            url: "http://localhost:8000",
        });

        const llm = new ChatGoogleGenerativeAI({
            apiKey: process.env.GOOGLE_API_KEY,
            model: "gemini-2.5-flash",
            temperature: 0.3, // Slightly higher than Q&A to allow for better synthesis/flow
        });

        // 1. Fetch ALL chunks for this specific document and user
        console.log(`🔍 Fetching all chunks for document: ${documentId}`);
        const retrievedChunks = await vectorStore.similaritySearch(
            "", // Empty search string because we aren't looking for a specific answer
            10000, // Arbitrarily high number to ensure we grab every chunk
            { 
                "$and": [
                    { "userId": userId },
                    { "documentId": documentId }
                ]
            }
        );

        if (retrievedChunks.length === 0) {
            throw new Error("Document not found or no chunks available.");
        }

        // 2. Sort chunks chronologically by chunkNumber
        retrievedChunks.sort((a, b) => a.metadata.chunkNumber - b.metadata.chunkNumber);

        // 3. Reassemble the document (Stuffing)
        let fullDocumentText = "";
        retrievedChunks.forEach(chunk => {
            fullDocumentText += `\n${chunk.pageContent}`;
        });

        console.log(`✅ Reassembled document. Total length: ${fullDocumentText.length} characters.`);

        // 4. Prompt Engineering for Summarization
        const promptTemplate = PromptTemplate.fromTemplate(`
You are an expert academic summarizer. Read the following document and provide a comprehensive summary.
Structure your response strictly using the following format:

## High-Level Overview
(A 2-3 sentence summary of the entire document)

## Key Concepts
(Bullet points of the 5-7 most important topics discussed)

## Conclusion
(A brief summary of the final thoughts or takeaways)

Document Text:
{context}
`);

        const chain = RunnableSequence.from([
            promptTemplate,
            llm,
            new StringOutputParser()
        ]);

        const summary = await chain.invoke({
            context: fullDocumentText
        });

        return summary;

    } catch (error) {
        console.error("Summary Service Error:", error);
        throw new Error("Failed to generate document summary.");
    }
};