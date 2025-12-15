import { GoogleGenAI, Type } from "@google/genai";
import { OutfitAnalysis, AccessorySuggestion } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY });

/**
 * Analyzes the uploaded outfit image and suggests matching accessories.
 */
export const analyzeOutfitAndSuggest = async (base64Image: string): Promise<OutfitAnalysis> => {
  try {
    const prompt = `
      You are a professional fashion stylist creating a "Get the Look" style board.
      Analyze the uploaded outfit.
      Create a moodboard list of exactly 4 distinct items to recreate this style.
      
      You MUST provide exactly one item for each of the following categories (identify from image or suggest if missing):
      1. Main Garment (The dominant piece, e.g., Dress, Coat, Blazer, or a matching Top & Skirt set)
      2. Shoes
      3. Handbag
      4. Jewelry or Accessory (Sunglasses, Scarf, Necklace, etc.)
      
      For each item provide:
      1. Name (in Russian).
      2. Why it works (in Russian).
      3. 'visualPrompt': A detailed description for a realistic product photo.
         CRITICAL RULES FOR VISUAL PROMPT:
         - MUST specify "Ghost mannequin" or "Flat lay" style.
         - NO PEOPLE, NO MODELS, NO BODY PARTS, NO FACES.
         - Item must be isolated on a pure white background.
         - Example: "Beige trench coat, ghost mannequin style, front view, isolated on white background, realistic texture".
    `;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: {
        parts: [
          { inlineData: { mimeType: 'image/jpeg', data: base64Image } },
          { text: prompt }
        ]
      },
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            style: { type: Type.STRING, description: "Elegant name for this style (e.g. 'Parisian Chic') in Russian" },
            suggestions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  description: { type: Type.STRING },
                  visualPrompt: { type: Type.STRING }
                },
                required: ["name", "description", "visualPrompt"]
              }
            }
          },
          required: ["style", "suggestions"]
        }
      }
    });

    const jsonText = response.text || "{}";
    const data = JSON.parse(jsonText);

    // Add IDs to suggestions
    const suggestionsWithIds = data.suggestions.map((item: any, index: number) => ({
      ...item,
      id: `suggestion-${Date.now()}-${index}`,
      isLoading: true
    }));

    return {
      style: data.style,
      suggestions: suggestionsWithIds
    };

  } catch (error) {
    console.error("Error analyzing outfit:", error);
    throw error;
  }
};

/**
 * Generates an image for a specific accessory using its visual prompt.
 */
export const generateAccessoryImage = async (visualPrompt: string): Promise<string> => {
  try {
    // Enforce product photography style
    const enhancedPrompt = `
      Professional fashion product photography: ${visualPrompt}. 
      High resolution, realistic texture, studio lighting.
      Completely isolated on pure white background (#FFFFFF). 
      NO PEOPLE, NO MODELS, NO BODY PARTS VISIBLE.
      The item should be centered and look like a high-end e-commerce product shot (ghost mannequin or flat lay).
    `;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash-image',
      contents: {
        parts: [{ text: enhancedPrompt }]
      },
      config: {
        imageConfig: {
          aspectRatio: "1:1"
        }
      }
    });

    // Extract image
    const part = response.candidates?.[0]?.content?.parts?.find(p => p.inlineData);
    if (part && part.inlineData && part.inlineData.data) {
      return part.inlineData.data;
    }

    // Log the full response if no image found for debugging
    console.warn("No image data in response:", response);
    throw new Error("No image data returned from model");
  } catch (error) {
    console.error("Error generating accessory image:", error);
    throw error;
  }
};