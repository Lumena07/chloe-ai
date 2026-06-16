export type LearningGoal = 'academic' | 'travel' | 'business' | 'exam';
export type LearnerLevel = 'A1' | 'A2' | 'B1' | 'B2' | 'C1';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  targetLanguage: string;
  nativeLanguage: string;
  learningGoal: LearningGoal;
  level: LearnerLevel;
  streak: number;
  xp: number;
  lastActive: string;
  lastLessonDate?: string;
  onboardingComplete: boolean;
  assessmentComplete: boolean;
}

export interface VocabularyItem {
  id?: string;
  userId: string;
  word: string;
  translation: string;
  example: string;
  language: string;
  mastery: number; // 0-100
  nextReview: string;
  reviewCount: number;
  lastCorrect: boolean;
}

export interface LessonSession {
  id?: string;
  userId: string;
  timestamp: string;
  type: 'lesson' | 'assessment' | 'conversation';
  duration: number; // in seconds
  score: number;
  topicsCovered: string[];
  wordsLearned: string[];
}

export interface ProgressStats {
  vocabularyCount: number;
  grammarMastery: number;
  speakingScore: number;
  lessonsCompleted: number;
}

export interface Exercise {
  type: 'vocabulary' | 'grammar' | 'listening' | 'speaking' | 'comprehension';
  question: string;
  options?: string[];
  correctAnswer: string;
  explanation: string;
  audioUrl?: string; // For listening/speaking
}

export interface LessonContent {
  title: string;
  review: string[];
  newConcept: {
    title: string;
    explanation: string;
    examples: string[];
  };
  exercises: Exercise[];
  conversationScenario: string;
}

// ── Note-taking ──────────────────────────────────────────────
// One word/character within a pasted note: the script, its
// romanization (pinyin for Chinese), and its meaning.
export interface WordToken {
  word: string;
  pinyin: string;
  meaning: string;
}

// Result of analyzing a pasted word or sentence.
export interface TextAnalysis {
  input: string;
  isSentence: boolean;
  pinyin: string;        // full romanization of the whole input
  translation: string;   // full-sentence translation (empty for a single word)
  tokens: WordToken[];   // per-word breakdown
}

// ── Flashcards (spaced repetition) ───────────────────────────
// A card the learner created from a note. Scheduling uses an
// SM-2-style algorithm (interval / ease / repetitions).
export interface Flashcard {
  id?: string;
  userId: string;
  word: string;
  pinyin: string;
  meaning: string;
  example?: string;     // optional source sentence the card came from
  language: string;
  createdAt: string;
  interval: number;     // days until the next review
  ease: number;         // ease factor (>= 1.3)
  repetitions: number;  // consecutive successful reviews
  nextReview: string;   // ISO date the card is next due
  lastReviewed?: string;
}

// One turn of the lesson conversation, after grammar checking.
export interface ConversationTurn {
  grammarCorrect: boolean;
  correction: string;        // corrected version of the learner's reply
  grammarFeedback: string;   // explanation of the mistake (native language)
  reply: string;             // Chloe's reply that continues the conversation
  replyTranslation: string;  // translation of the reply (native language)
}
