import {
  collection,
  addDoc,
  getDocs,
  doc,
  updateDoc,
} from "firebase/firestore";
import { db, handleFirestoreError, OperationType } from "../firebase";
import type { Flashcard, WordToken } from "../types";

/** Firestore path for a user's flashcard deck. */
const deckPath = (userId: string) => collection(db, "users", userId, "flashcards");

function todayISO(): string {
  return new Date().toISOString().split("T")[0];
}

function addDays(iso: string, days: number): string {
  const d = new Date(iso);
  d.setDate(d.getDate() + days);
  return d.toISOString().split("T")[0];
}

/**
 * Create a flashcard from a note token. The card is due immediately so it
 * shows up in the review at the end of the current class.
 */
export async function createFlashcard(
  userId: string,
  token: WordToken,
  language: string,
  example?: string
): Promise<Flashcard> {
  const card: Flashcard = {
    userId,
    word: token.word,
    pinyin: token.pinyin,
    meaning: token.meaning,
    example: example || "",
    language,
    createdAt: todayISO(),
    interval: 0,
    ease: 2.5,
    repetitions: 0,
    nextReview: todayISO(),
  };

  try {
    const ref = await addDoc(deckPath(userId), card);
    return { ...card, id: ref.id };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `users/${userId}/flashcards`);
    throw error;
  }
}

/** Fetch every flashcard in the user's deck. */
export async function getAllFlashcards(userId: string): Promise<Flashcard[]> {
  try {
    const snap = await getDocs(deckPath(userId));
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as Flashcard) }));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, `users/${userId}/flashcards`);
    return [];
  }
}

/**
 * Cards that are due for review (nextReview on or before today).
 * This is what "pops up" at the end of a class and at the start of the next.
 */
export async function getDueFlashcards(userId: string): Promise<Flashcard[]> {
  const today = todayISO();
  const all = await getAllFlashcards(userId);
  return all.filter((c) => c.nextReview <= today);
}

/**
 * Apply an SM-2-style update after the learner grades a card.
 * `remembered` = they said the meaning correctly.
 */
export async function reviewFlashcard(card: Flashcard, remembered: boolean): Promise<Flashcard> {
  let { interval, ease, repetitions } = card;

  if (remembered) {
    repetitions += 1;
    if (repetitions === 1) interval = 1;
    else if (repetitions === 2) interval = 6;
    else interval = Math.round(interval * ease);
    ease = Math.max(1.3, ease + 0.1);
  } else {
    repetitions = 0;
    interval = 1; // see it again next class
    ease = Math.max(1.3, ease - 0.2);
  }

  const updated: Flashcard = {
    ...card,
    interval,
    ease,
    repetitions,
    lastReviewed: todayISO(),
    nextReview: addDays(todayISO(), interval),
  };

  if (card.id) {
    try {
      const ref = doc(db, "users", card.userId, "flashcards", card.id);
      await updateDoc(ref, {
        interval,
        ease,
        repetitions,
        lastReviewed: updated.lastReviewed,
        nextReview: updated.nextReview,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${card.userId}/flashcards/${card.id}`);
    }
  }

  return updated;
}
