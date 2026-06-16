import { GoogleGenAI, Type } from "@google/genai";
import { LessonContent, LearnerLevel, LearningGoal, Exercise, TextAnalysis, ConversationTurn } from "../types";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });

export const generateLesson = async (
  level: LearnerLevel,
  goal: LearningGoal,
  targetLanguage: string,
  nativeLanguage: string,
  knownVocabulary: string[]
): Promise<LessonContent> => {
  const response = await ai.models.generateContent({
    model: "gemini-3.1-pro-preview",
    contents: `Generate a language lesson for a ${level} learner with the goal of ${goal}. 
    Target Language: ${targetLanguage}. Native Language: ${nativeLanguage}.
    Known Vocabulary: ${knownVocabulary.join(", ")}.
    Follow these business rules:
    - Max 10 new words for beginners, 15-20 for intermediate.
    - All vocab in sentence context.
    - Grammar must include explanation, 5 examples, and guided exercises.
    - Include at least 3 different exercise types (vocab, grammar, listening, speaking, comprehension).
    - Include a real-world conversation scenario.`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          review: { type: Type.ARRAY, items: { type: Type.STRING } },
          newConcept: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              explanation: { type: Type.STRING },
              examples: { type: Type.ARRAY, items: { type: Type.STRING } }
            },
            required: ["title", "explanation", "examples"]
          },
          exercises: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                type: { type: Type.STRING, enum: ["vocabulary", "grammar", "listening", "speaking", "comprehension"] },
                question: { type: Type.STRING },
                options: { type: Type.ARRAY, items: { type: Type.STRING } },
                correctAnswer: { type: Type.STRING },
                explanation: { type: Type.STRING }
              },
              required: ["type", "question", "correctAnswer", "explanation"]
            }
          },
          conversationScenario: { type: Type.STRING }
        },
        required: ["title", "review", "newConcept", "exercises", "conversationScenario"]
      }
    }
  });

  return JSON.parse(response.text);
};

export const getFeedback = async (
  userInput: string,
  correctAnswer: string,
  targetLanguage: string
): Promise<{ isCorrect: boolean; feedback: string; correction: string }> => {
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `Evaluate the following language learner input.
    Correct Answer: ${correctAnswer}
    User Input: ${userInput}
    Target Language: ${targetLanguage}
    Provide feedback and a correction if needed.`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          isCorrect: { type: Type.BOOLEAN },
          feedback: { type: Type.STRING },
          correction: { type: Type.STRING }
        },
        required: ["isCorrect", "feedback", "correction"]
      }
    }
  });

  return JSON.parse(response.text);
};

/**
 * Analyze a pasted word or sentence for the note-taking tool.
 * Returns the full romanization (pinyin for Chinese), a full-sentence
 * translation, and a per-word breakdown so the learner can pick out
 * unfamiliar characters to turn into flashcards.
 */
export const analyzeText = async (
  text: string,
  targetLanguage: string,
  nativeLanguage: string
): Promise<TextAnalysis> => {
  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `You are a ${targetLanguage} language tutor. Analyze the following ${targetLanguage} text for a learner whose native language is ${nativeLanguage}.

Text: "${text}"

Rules:
- "pinyin" is the romanization of the WHOLE input (use Hanyu Pinyin with tone marks for Chinese; for other languages use the standard romanization, or repeat the text if it already uses the Latin alphabet).
- Set "isSentence" to true if the input is a phrase or sentence, false if it is a single word/character.
- "translation" is the natural ${nativeLanguage} translation of the whole input. Leave it empty for a single word.
- "tokens": break the input into meaningful words/characters. For EACH token give the word, its pinyin/romanization, and its ${nativeLanguage} meaning. For a single word, return just that one token.`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          input: { type: Type.STRING },
          isSentence: { type: Type.BOOLEAN },
          pinyin: { type: Type.STRING },
          translation: { type: Type.STRING },
          tokens: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                word: { type: Type.STRING },
                pinyin: { type: Type.STRING },
                meaning: { type: Type.STRING }
              },
              required: ["word", "pinyin", "meaning"]
            }
          }
        },
        required: ["input", "isSentence", "pinyin", "translation", "tokens"]
      }
    }
  });

  return JSON.parse(response.text);
};

/**
 * Drive one turn of the lesson conversation.
 * First checks the learner's reply for grammar mistakes. If wrong, it
 * returns a correction and feedback (the UI asks the learner to repeat
 * before continuing). If correct, "reply" continues the conversation.
 */
export const getConversationTurn = async (
  userMessage: string,
  history: { role: "chloe" | "user"; text: string }[],
  lessonContext: string,
  targetLanguage: string,
  nativeLanguage: string,
  level: LearnerLevel
): Promise<ConversationTurn> => {
  const transcript = history
    .map((m) => `${m.role === "chloe" ? "Chloe" : "Learner"}: ${m.text}`)
    .join("\n");

  const response = await ai.models.generateContent({
    model: "gemini-3-flash-preview",
    contents: `You are Chloe, a warm ${targetLanguage} teacher having a conversation with a ${level} learner (native language: ${nativeLanguage}).

This conversation is practice for today's lesson:
${lessonContext}

Conversation so far:
${transcript || "(none yet)"}

The learner just replied: "${userMessage}"

Do the following:
1. Carefully judge whether the learner's reply is grammatically correct in ${targetLanguage}. Be encouraging; ignore capitalization/punctuation nits.
2. If it is NOT correct, set "grammarCorrect" to false, put the corrected ${targetLanguage} sentence in "correction", and explain the mistake simply in ${nativeLanguage} in "grammarFeedback". In this case still write a natural "reply" that they can respond to AFTER they fix it.
3. If it IS correct, set "grammarCorrect" to true, leave "correction" empty, and put brief praise in ${nativeLanguage} in "grammarFeedback".
4. "reply" is your next line continuing the conversation in ${targetLanguage}, at a ${level} level, staying on the lesson topic. Keep it to 1-2 short sentences and usually end with a question.
5. "replyTranslation" is the ${nativeLanguage} translation of "reply".`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          grammarCorrect: { type: Type.BOOLEAN },
          correction: { type: Type.STRING },
          grammarFeedback: { type: Type.STRING },
          reply: { type: Type.STRING },
          replyTranslation: { type: Type.STRING }
        },
        required: ["grammarCorrect", "correction", "grammarFeedback", "reply", "replyTranslation"]
      }
    }
  });

  return JSON.parse(response.text);
};

export const generatePlacementAssessment = async (
  targetLanguage: string,
  nativeLanguage: string
): Promise<Exercise[]> => {
  const response = await ai.models.generateContent({
    model: "gemini-3.1-pro-preview",
    contents: `Generate a 10-question placement assessment for ${targetLanguage} (native language: ${nativeLanguage}).
    Questions should range from A1 to C1 difficulty.
    Include vocabulary, grammar, and reading comprehension.`,
    config: {
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            type: { type: Type.STRING, enum: ["vocabulary", "grammar", "comprehension"] },
            question: { type: Type.STRING },
            options: { type: Type.ARRAY, items: { type: Type.STRING } },
            correctAnswer: { type: Type.STRING },
            explanation: { type: Type.STRING }
          },
          required: ["type", "question", "correctAnswer", "explanation"]
        }
      }
    }
  });

  return JSON.parse(response.text);
};
