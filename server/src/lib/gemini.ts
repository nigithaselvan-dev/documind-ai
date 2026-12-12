
import { GoogleGenAI } from "@google/genai";

const apiKey = process.env.GEMINI_API_KEY;

if (!apiKey) {
  throw new Error("GEMINI_API_KEY is missing from server/.env");
}

const ai = new GoogleGenAI({ apiKey });

export const EMBEDDING_MODEL = "gemini-embedding-001";
export const EMBEDDING_DIMENSIONS = 768;

export async function embedTexts(
  texts: string[],
  taskType: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY"
): Promise<number[][]> {
  if (texts.length === 0) {
    return [];
  }

  const response = await ai.models.embedContent({
    model: EMBEDDING_MODEL,
    contents: texts,
    config: {
      taskType,
      outputDimensionality: EMBEDDING_DIMENSIONS,
    },
  });

  const embeddings = response.embeddings;

  if (!embeddings || embeddings.length !== texts.length) {
    throw new Error("Gemini returned an unexpected number of embeddings.");
  }

  return embeddings.map((item) => {
    if (!item.values || item.values.length !== EMBEDDING_DIMENSIONS) {
      throw new Error("Gemini returned an invalid embedding.");
    }

    return item.values;
  });
}


export async function generateAnswer(prompt: string): Promise<string> {
  const response = await ai.models.generateContent({
    model: "gemini-3.5-flash-lite",
    contents: prompt,
  });

  const answer = response.text;

  if (!answer || !answer.trim()) {
    throw new Error("AI could not generate an answer.");
  }

  return answer.trim();
}

