import { OllamaEmbeddings } from "@langchain/ollama";

const embeddings = new OllamaEmbeddings({
  model: "nomic-embed-text",
  baseUrl: "http://127.0.0.1:11434",
});

try {
  const result = await embeddings.embedQuery("Hello world");
  console.log("Embedding length:", result.length);
} catch (err) {
  console.error(err);
}