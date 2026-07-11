import { Chroma } from "@langchain/community/vectorstores/chroma";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { PromptTemplate } from "@langchain/core/prompts";
import { StringOutputParser } from "@langchain/core/output_parsers";
import { RunnableSequence } from "@langchain/core/runnables";
import { OllamaEmbeddings } from "@langchain/ollama";
import { ChatOllama } from "@langchain/ollama";

export const generateAnswer = async (question, chatHistory = [], documentIds, userId) => {
    try {
         // 1. Initialize Connections
        const embeddings = new OllamaEmbeddings({
          model: "nomic-embed-text",
           baseUrl: "http://127.0.0.1:11434",
        });

        const vectorStore = new Chroma(embeddings, {
            collectionName: "learning-assistant",
            url: "http://localhost:8000",
        });
        console.log(process.env.GOOGLE_API_KEY);

        const queryLLM = new ChatOllama({
         model: "qwen2.5:3b",
         baseUrl: "http://127.0.0.1:11434",
         temperature: 0.2
        });

        const llm = new ChatGoogleGenerativeAI({
            apiKey: process.env.GOOGLE_API_KEY,
            model: "gemini-2.5-flash",
            temperature: 0.1, // 0 keeps the AI factual and prevents hallucination
        });

        // 2. Multi-Source Retrieval with User Isolation (Phases 6 & 10)
        // This queries ChromaDB but strictly filters for the current user's JWT ID.
        // Because we don't specify a documentId, it searches across ALL their uploaded files.
        let filter = { userId };

        if (documentIds && documentIds.length > 0) {
          filter = {
            $and: [
            { userId },
            {   documentId: {
                    $in: documentIds
                }
            }]
          };
        }


        console.log("🧠 Generating alternative queries for better retrieval...");
        const queryGeneratorPrompt = PromptTemplate.fromTemplate(`You are an AI assistant helping to search a document database.
Generate 3 different versions of the given user question to retrieve relevant documents.
Consider the following conversation history when formulating the queries, as the user's question might reference past topics (e.g., "what are its advantages?").

Conversation History:
{chat_history}

Original Question: {question}

Output ONLY the 3 alternative queries, separated by newlines. Do not number them or add any other text.
        `);

        // --- NEW: FORMAT CHAT HISTORY ---
        const formattedHistory = chatHistory.slice(-10).map(msg => `${msg.role === 'user' ? 'User' : 'Assistant'}: ${msg.text}`).join('\n');

        const queryChain = RunnableSequence.from([queryGeneratorPrompt, queryLLM, new StringOutputParser()]);
        const generatedQueriesText = await queryChain.invoke({ 
            chat_history: formattedHistory || "No previous history.",
            question: question 
        });

        // Split the LLM output into an array of queries, filter out empty lines, and add the original question
        const generatedQueries = generatedQueriesText.split('\n').map(q => q.trim()).filter(q => q.length > 0);
        const allQueries = [question, ...generatedQueries];
        
        console.log(`🔍 Running Search across ${allQueries.length} queries:`, allQueries);
        // Run standard vector searches for ALL 4 queries simultaneously

        const searchPromises = allQueries.map(q => 
            vectorStore.similaritySearchWithScore(q, 5, filter) // Fetch 3 chunks per query
        );
        
        const searchResults = await Promise.all(searchPromises);
        
        // --- NEW: DEDUPLICATE AND SORT BY SCORE ---
        const uniqueChunksMap = new Map();
        searchResults.flat().forEach(([chunk, score]) => {
            const uniqueKey = `${chunk.metadata.sourceName || chunk.metadata.source}_${chunk.metadata.chunkNumber}`;
            // Only add if it's new, OR if this query found the same chunk with a *better* (lower) distance score
            if (!uniqueChunksMap.has(uniqueKey) || uniqueChunksMap.get(uniqueKey).score > score) {
                uniqueChunksMap.set(uniqueKey, { chunk, score });
            }
        });

        // Convert map back to array, SORT by best mathematical score, and limit to top 8
        let retrievedChunks = Array.from(uniqueChunksMap.values())
            .sort((a, b) => a.score - b.score) // Sort ascending (lower Chroma L2 distance = closer match)
            .slice(0, 20)
            .map(item => item.chunk); // Extract just the document back out
        
        
        if (retrievedChunks.length === 0) {
            return {
                answer: "I couldn't find any context for this. Please ensure you have uploaded a document.",
                citations: []
            };
        }
        
        // --- NEW: CHUNK ID ASSIGNMENT & CONTEXT FORMATTING ---
        let contextText = "";
        const chunkIdMap = new Map(); // We use this internal map to remember what C1, C2 etc. actually point to

        retrievedChunks.forEach((chunk, index) => {
            const chunkId = `C${index + 1}`; // e.g., C1, C2, C3
            const sourceName = chunk.metadata.sourceName || "Unknown Source";
            const pageNumber = chunk.metadata.pageNumber || "N/A";

            // Save the exact source and page info securely in the backend
            chunkIdMap.set(chunkId, { sourceName, pageNumber });

            // Format block with structured delimiters for the LLM
            contextText += `
----- START CHUNK -----
Chunk ID: ${chunkId}
Document: ${sourceName}
Page: ${pageNumber}

Content:
${chunk.pageContent}
----- END CHUNK -----
`;
        });

        console.log("📝 Asking LLM to generate answer and grounded citations...");
        
        // --- NEW: STRICT JSON PROMPT WITH MARKDOWN RULES ---
        // Note: We use double curly braces {{ }} so LangChain doesn't confuse them with template variables
        // 4. Prompt Engineering (Phase 7)
        console.log(contextText)
        
        const promptTemplate = PromptTemplate.fromTemplate(`
You are an AI-powered Learning Assistant.

Your task is to answer the user's question ONLY using the provided document context.

Instructions:
1. Write the answer in clear, standard Markdown format. 
2. FORMATTING RULES: Use standard dash '-' for bullet points. Avoid using excessive or messy asterisks (like * **Text** *). Keep the layout clean and readable.
3. Provide a highly detailed, comprehensive explanation. Expand on the topics thoroughly, using analogies if helpful, and ensure the user deeply understands the concept.
4. IMPORTANT: While writing the answer,
internally track every Chunk ID whose information contributed to your answer.

At the end,
return ONLY those Chunk IDs.

Never include a Chunk ID that did not contribute information.
5. You MUST return your response as a valid, parsable JSON object with this exact structure:
{{
  "answer": "Your cleanly formatted markdown answer goes here...",
  "used_chunks": ["C1", "C3"]
}}
6. Only include a Chunk ID in "used_chunks" if you ACTUALLY used information from that chunk.
7. If the provided context DOES NOT contain enough information, start your 'answer' EXACTLY with:
"The uploaded documents do not cover this topic completely. The explanation below is generated using general AI knowledge and is not taken from the uploaded documents."
And then proceed to answer using your general knowledge, leaving "used_chunks" as an empty array [].

Previous Conversation History:
{chat_history}

Context:
{context}

Question:
{question}

Return ONLY the JSON object. Do not include markdown ticks like \`\`\`json around the output.
        `);

        
        // 5. Execute LangChain Pipeline
        const chain = RunnableSequence.from([
            promptTemplate,
            llm,
            new StringOutputParser()
        ]);

        const rawJsonString = await chain.invoke({
            chat_history: formattedHistory || "",
            context: contextText,
            question: question
        });
        
        // --- NEW: PARSE JSON AND RESOLVE HALLUCINATION-FREE CITATIONS ---
        try {
            // Strip out potential markdown code blocks returned by Gemini
            const cleanedJsonString = rawJsonString.replace(/```json/gi, '').replace(/```/gi, '').trim();
            const parsedResponse = JSON.parse(cleanedJsonString);
            
            const finalSourceMap = new Map();

            // Re-map the "used_chunks" (e.g., "C1") back to the real file and page
            if (Array.isArray(parsedResponse.used_chunks)) {
                parsedResponse.used_chunks.forEach(chunkId => {
                    const chunkData = chunkIdMap.get(chunkId); // Look up our internal memory
                    
                    if (chunkData) {
                        if (!finalSourceMap.has(chunkData.sourceName)) {
                            finalSourceMap.set(chunkData.sourceName, new Set());
                        }
                        if (chunkData.pageNumber && chunkData.pageNumber !== "N/A") {
                            finalSourceMap.get(chunkData.sourceName).add(chunkData.pageNumber);
                        }
                    }
                });
            }

            // Format into the clean array your frontend expects
            const citations = Array.from(finalSourceMap.entries()).map(([sourceName, pages]) => ({
                source: sourceName,
                pagesUsed: Array.from(pages).sort((a, b) => a - b)
            }));

            return {
                answer: parsedResponse.answer,
                citations: citations
            };

        } catch (parseError) {
            console.error("Failed to parse LLM JSON response:", rawJsonString);
            // Safe fallback if the LLM breaks the JSON schema
            return {
                answer: rawJsonString, 
                citations: [] 
            };
        }

    } catch (error) {
        console.error("Chat Service Error:", error);
        throw new Error("Failed to generate answer from vector context.");
    }
};