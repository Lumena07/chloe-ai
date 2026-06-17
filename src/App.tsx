/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import {
  BookOpen,
  MessageSquare,
  Trophy,
  Settings,
  Mic,
  Volume2,
  CheckCircle2,
  XCircle,
  ArrowRight,
  ChevronRight,
  User as UserIcon,
  LogOut,
  Zap,
  Star,
  BarChart3,
  Languages,
  NotebookPen,
  Layers,
  Send,
  Plus,
  Eye,
  RotateCcw,
  Sparkles
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { auth, db, signInWithGoogle, signInWithGoogleRedirect, getGoogleRedirectResult, logout, getAuthErrorMessage, handleFirestoreError, OperationType } from './firebase';
import { onAuthStateChanged, User } from 'firebase/auth';
import { doc, getDoc, setDoc, updateDoc, collection, query, where, onSnapshot, addDoc, serverTimestamp } from 'firebase/firestore';
import { UserProfile, LearnerLevel, LearningGoal, LessonContent, Exercise, VocabularyItem, ProgressStats, TextAnalysis, Flashcard, WordToken } from './types';
import { generateLesson, getFeedback, generatePlacementAssessment, analyzeText, getConversationTurn } from './services/gemini';
import { createFlashcard, getDueFlashcards, reviewFlashcard } from './services/flashcards';
import { LiveService } from './services/live';
import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<'dashboard' | 'lesson' | 'assessment' | 'onboarding' | 'voice' | 'notes' | 'flashcards'>('dashboard');
  const [stats, setStats] = useState<ProgressStats | null>(null);
  const [dueCount, setDueCount] = useState(0);

  useEffect(() => {
    getGoogleRedirectResult()
      .then((result) => {
        if (result?.user) setUser(result.user);
      })
      .catch((err) => console.error('Redirect sign-in error:', err));

    const unsubscribe = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (u) {
        await fetchProfile(u.uid);
      } else {
        setProfile(null);
        setLoading(false);
      }
    });
    return unsubscribe;
  }, []);

  const fetchProfile = async (uid: string) => {
    try {
      const docRef = doc(db, 'users', uid);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists()) {
        const data = docSnap.data() as UserProfile;
        setProfile(data);
        if (!data.onboardingComplete) setView('onboarding');
        else if (!data.assessmentComplete) setView('assessment');
        else {
          setView('dashboard');
          fetchStats(uid);
          refreshDueCount(uid);
        }
      } else {
        setView('onboarding');
      }
    } catch (error) {
      setView('onboarding');
      handleFirestoreError(error, OperationType.GET, `users/${uid}`);
    } finally {
      setLoading(false);
    }
  };

  const fetchStats = async (uid: string) => {
    try {
      // In a real app, we'd query the vocabulary and lessons collections
      // For now, we'll use the stats stored in the profile or calculate them
      // Let's simulate fetching from Firestore
      const vocabRef = collection(db, 'vocabulary');
      const q = query(vocabRef, where('uid', '==', uid));
      onSnapshot(q, (snapshot) => {
        const vocabCount = snapshot.size;
        setStats({
          vocabularyCount: vocabCount,
          grammarMastery: profile?.level === 'A1' ? 20 : 45, // Simulated
          speakingScore: profile?.level === 'A1' ? 15 : 35, // Simulated
          lessonsCompleted: 0 // We'd fetch this from a lessons collection
        });
      }, (error) => handleFirestoreError(error, OperationType.LIST, 'vocabulary'));
    } catch (error) {
      console.error("Error fetching stats:", error);
    }
  };

  const refreshDueCount = async (uid: string) => {
    try {
      const due = await getDueFlashcards(uid);
      setDueCount(due.length);
    } catch (error) {
      console.error('Error fetching due flashcards:', error);
    }
  };

  const handleLessonComplete = async () => {
    if (!user || !profile) return;
    
    try {
      const newXP = (profile.xp || 0) + 15;
      const lastLessonDate = profile.lastLessonDate;
      const today = new Date().toISOString().split('T')[0];
      let newStreak = profile.streak || 0;

      if (lastLessonDate !== today) {
        newStreak += 1;
      }

      const userRef = doc(db, 'users', user.uid);
      await updateDoc(userRef, {
        xp: newXP,
        streak: newStreak,
        lastLessonDate: today
      });

      // Update local state
      setProfile({ ...profile, xp: newXP, streak: newStreak, lastLessonDate: today });
      refreshDueCount(user.uid);
      setView('dashboard');
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[#FDFCFB] flex items-center justify-center">
        <motion.div 
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
        >
          <Zap className="w-12 h-12 text-indigo-600" />
        </motion.div>
      </div>
    );
  }

  if (!user) return <AuthView />;

  if (!profile) {
    return <OnboardingView onComplete={fetchProfile} />;
  }

  return (
    <div className="min-h-screen bg-[#FDFCFB] text-[#1A1A1A] font-sans">
      <nav className="border-b border-black/5 px-4 sm:px-6 py-3 sm:py-4 flex items-center justify-between gap-2 bg-white/80 backdrop-blur-md sticky top-0 z-50">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-9 h-9 sm:w-10 sm:h-10 bg-indigo-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-indigo-200 flex-shrink-0">
            <Zap className="w-5 h-5 sm:w-6 sm:h-6" />
          </div>
          <span className="font-bold text-lg sm:text-xl tracking-tight truncate">Chloe</span>
        </div>
        
        <div className="flex items-center gap-2 sm:gap-6 flex-shrink-0">
          {profile && (
            <div className="flex items-center gap-2 sm:gap-4 px-2 sm:px-4 py-1.5 sm:py-2 bg-indigo-50 rounded-full">
              <div className="flex items-center gap-1 sm:gap-1.5">
                <Star className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-500 fill-amber-500 flex-shrink-0" />
                <span className="text-xs sm:text-sm font-semibold text-indigo-900 whitespace-nowrap">{profile.streak}d</span>
              </div>
              <div className="w-px h-3 sm:h-4 bg-indigo-200 hidden sm:block" />
              <span className="text-xs sm:text-sm font-bold text-indigo-700 hidden sm:inline">{profile.level}</span>
            </div>
          )}
          <button 
            onClick={logout}
            className="p-2 hover:bg-red-50 rounded-full transition-colors text-gray-400 hover:text-red-600 touch-manipulation"
            aria-label="Log out"
          >
            <LogOut className="w-5 h-5" />
          </button>
        </div>
      </nav>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-5 sm:py-8">
        <AnimatePresence mode="wait">
          {view === 'onboarding' && <OnboardingView onComplete={fetchProfile} />}
          {view === 'assessment' && <AssessmentView profile={profile!} onComplete={fetchProfile} />}
          {view === 'dashboard' && <DashboardView profile={profile!} stats={stats} dueCount={dueCount} onStartLesson={() => setView('lesson')} onStartVoice={() => setView('voice')} onOpenNotes={() => setView('notes')} onReviewCards={() => setView('flashcards')} />}
          {view === 'lesson' && <LessonView profile={profile!} onComplete={handleLessonComplete} />}
          {view === 'voice' && <VoiceView profile={profile!} onBack={() => setView('dashboard')} />}
          {view === 'notes' && <NotesView profile={profile!} onBack={() => { refreshDueCount(profile!.uid); setView('dashboard'); }} />}
          {view === 'flashcards' && <FlashcardReviewView profile={profile!} onBack={() => { refreshDueCount(profile!.uid); setView('dashboard'); }} />}
        </AnimatePresence>
      </main>
    </div>
  );
}

function AuthView() {
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const handleSignIn = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithGoogle();
    } catch (error) {
      const message = getAuthErrorMessage(error);
      setAuthError(message);
      if (error && typeof error === 'object' && 'code' in error && (error as { code: string }).code === 'auth/popup-blocked') {
        signInWithGoogleRedirect();
      }
    } finally {
      setAuthLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#FDFCFB] flex flex-col items-center justify-center p-4 sm:p-6 safe-area-pb">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-md w-full text-center space-y-6 sm:space-y-8"
      >
        <div className="space-y-3 sm:space-y-4">
          <div className="w-16 h-16 sm:w-20 sm:h-20 bg-indigo-600 rounded-2xl sm:rounded-3xl flex items-center justify-center text-white shadow-2xl shadow-indigo-200 mx-auto">
            <Zap className="w-8 h-8 sm:w-10 sm:h-10" />
          </div>
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight">Meet Chloe.</h1>
          <p className="text-gray-500 text-base sm:text-lg">Your professional AI language teacher. Personalized, adaptive, and always ready to talk.</p>
        </div>

        {authError && (
          <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-left text-sm text-red-800" role="alert">
            {authError}
          </div>
        )}

        <button 
          type="button"
          onClick={handleSignIn}
          disabled={authLoading}
          aria-busy={authLoading}
          className="w-full min-h-[48px] py-4 px-6 bg-white border border-black/10 rounded-2xl font-semibold flex items-center justify-center gap-3 hover:bg-gray-50 transition-all shadow-sm hover:shadow-md active:scale-[0.98] disabled:opacity-60 disabled:pointer-events-none touch-manipulation"
        >
          {authLoading ? (
            <span className="flex items-center gap-2">
              <motion.span animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: 'linear' }} className="inline-block w-5 h-5 border-2 border-indigo-600 border-t-transparent rounded-full" />
              Signing in…
            </span>
          ) : (
            <>
              <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" className="w-5 h-5" alt="" />
              Continue with Google
            </>
          )}
        </button>

        <button
          type="button"
          onClick={() => { setAuthError(null); signInWithGoogleRedirect(); }}
          className="text-sm text-indigo-600 hover:text-indigo-700 hover:underline"
        >
          Use redirect instead of popup
        </button>

        <div className="grid grid-cols-3 gap-3 sm:gap-4 pt-6 sm:pt-8">
          {[
            { icon: BookOpen, label: 'Adaptive' },
            { icon: Mic, label: 'Voice' },
            { icon: BarChart3, label: 'Analytics' }
          ].map((item, i) => (
            <div key={i} className="flex flex-col items-center gap-1.5 sm:gap-2">
              <div className="w-10 h-10 sm:w-12 sm:h-12 bg-gray-50 rounded-xl sm:rounded-2xl flex items-center justify-center text-gray-400">
                <item.icon className="w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <span className="text-[10px] sm:text-xs font-medium text-gray-400 uppercase tracking-widest">{item.label}</span>
            </div>
          ))}
        </div>
      </motion.div>
    </div>
  );
}

function OnboardingView({ onComplete }: { onComplete: (uid: string) => void }) {
  const [step, setStep] = useState(1);
  const [targetLanguage, setTargetLanguage] = useState('');
  const [nativeLanguage, setNativeLanguage] = useState('');
  const [goal, setGoal] = useState<LearningGoal | ''>('');

  const languages = ['English', 'Spanish', 'French', 'German', 'Italian', 'Japanese', 'Chinese', 'Korean'];
  const goals: { id: LearningGoal; label: string; icon: any }[] = [
    { id: 'travel', label: 'Travel & Culture', icon: Languages },
    { id: 'business', label: 'Business & Career', icon: BarChart3 },
    { id: 'academic', label: 'Academic Study', icon: BookOpen },
    { id: 'exam', label: 'Exam Prep', icon: Star }
  ];

  const handleFinish = async () => {
    if (!auth.currentUser) return;
    const profile: Partial<UserProfile> = {
      uid: auth.currentUser.uid,
      email: auth.currentUser.email!,
      displayName: auth.currentUser.displayName || 'Learner',
      targetLanguage,
      nativeLanguage,
      learningGoal: goal as LearningGoal,
      level: 'A1',
      streak: 0,
      xp: 0,
      lastActive: new Date().toISOString(),
      onboardingComplete: true,
      assessmentComplete: false
    };

    try {
      await setDoc(doc(db, 'users', auth.currentUser.uid), profile);
      onComplete(auth.currentUser.uid);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `users/${auth.currentUser.uid}`);
    }
  };

  return (
    <motion.div 
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: -20 }}
      className="max-w-2xl mx-auto space-y-8 sm:space-y-12 py-6 sm:py-12"
    >
      <div className="space-y-2">
        <span className="text-indigo-600 font-bold text-sm uppercase tracking-widest">Step {step} of 3</span>
        <h2 className="text-2xl sm:text-3xl md:text-4xl font-bold tracking-tight">
          {step === 1 && "What's your native language?"}
          {step === 2 && "What do you want to learn?"}
          {step === 3 && "What's your main goal?"}
        </h2>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        {step === 1 && languages.map(lang => (
          <button
            key={lang}
            onClick={() => { setNativeLanguage(lang); setStep(2); }}
            className={cn(
              "p-4 sm:p-6 rounded-xl sm:rounded-2xl border-2 text-left transition-all min-h-[48px] touch-manipulation",
              nativeLanguage === lang ? "border-indigo-600 bg-indigo-50" : "border-black/5 hover:border-indigo-200"
            )}
          >
            <span className="font-bold text-sm sm:text-lg">{lang}</span>
          </button>
        ))}

        {step === 2 && languages.filter(l => l !== nativeLanguage).map(lang => (
          <button
            key={lang}
            onClick={() => { setTargetLanguage(lang); setStep(3); }}
            className={cn(
              "p-4 sm:p-6 rounded-xl sm:rounded-2xl border-2 text-left transition-all min-h-[48px] touch-manipulation",
              targetLanguage === lang ? "border-indigo-600 bg-indigo-50" : "border-black/5 hover:border-indigo-200"
            )}
          >
            <span className="font-bold text-sm sm:text-lg">{lang}</span>
          </button>
        ))}

        {step === 3 && goals.map(g => (
          <button
            key={g.id}
            onClick={() => { setGoal(g.id); }}
            className={cn(
              "p-4 sm:p-6 rounded-xl sm:rounded-2xl border-2 text-left transition-all flex flex-col gap-2 sm:gap-4 min-h-[48px] touch-manipulation",
              goal === g.id ? "border-indigo-600 bg-indigo-50" : "border-black/5 hover:border-indigo-200"
            )}
          >
            <g.icon className={cn("w-6 h-6 sm:w-8 sm:h-8 flex-shrink-0", goal === g.id ? "text-indigo-600" : "text-gray-400")} />
            <span className="font-bold text-sm sm:text-lg">{g.label}</span>
          </button>
        ))}
      </div>

      {step === 3 && goal && (
        <motion.button
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          onClick={handleFinish}
          className="w-full min-h-[48px] py-4 bg-indigo-600 text-white rounded-xl sm:rounded-2xl font-bold text-base sm:text-lg shadow-xl shadow-indigo-200 hover:bg-indigo-700 transition-all flex items-center justify-center gap-2 touch-manipulation"
        >
          Start My Journey <ArrowRight className="w-5 h-5" />
        </motion.button>
      )}
    </motion.div>
  );
}

function AssessmentView({ profile, onComplete }: { profile: UserProfile, onComplete: (uid: string) => void }) {
  const [questions, setQuestions] = useState<Exercise[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [answers, setAnswers] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      const q = await generatePlacementAssessment(profile.targetLanguage, profile.nativeLanguage);
      setQuestions(q);
      setLoading(false);
    };
    load();
  }, []);

  const handleAnswer = (answer: string) => {
    const newAnswers = [...answers, answer];
    setAnswers(newAnswers);
    if (currentIndex < questions.length - 1) {
      setCurrentIndex(currentIndex + 1);
    } else {
      finishAssessment(newAnswers);
    }
  };

  const finishAssessment = async (finalAnswers: string[]) => {
    setLoading(true);
    let correctCount = 0;
    finalAnswers.forEach((ans, i) => {
      if (ans === questions[i].correctAnswer) correctCount++;
    });

    let level: LearnerLevel = 'A1';
    if (correctCount >= 9) level = 'C1';
    else if (correctCount >= 7) level = 'B2';
    else if (correctCount >= 5) level = 'B1';
    else if (correctCount >= 3) level = 'A2';

    try {
      await updateDoc(doc(db, 'users', profile.uid), {
        level,
        assessmentComplete: true
      });
      onComplete(profile.uid);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${profile.uid}`);
    }
  };

  if (loading) return (
    <div className="flex flex-col items-center justify-center py-16 sm:py-24 gap-6">
      <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }}>
        <Zap className="w-12 h-12 text-indigo-600" />
      </motion.div>
      <p className="text-gray-500 font-medium text-center text-sm sm:text-base">Chloe is preparing your placement test...</p>
    </div>
  );

  const current = questions[currentIndex];

  return (
    <SelectionSaver profile={profile} className="max-w-2xl mx-auto space-y-8 sm:space-y-12 py-6 sm:py-12">
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <span className="text-indigo-600 font-bold text-sm uppercase tracking-widest">Question {currentIndex + 1} of {questions.length}</span>
          <div className="w-full sm:w-48 h-2 bg-gray-100 rounded-full overflow-hidden">
            <motion.div
              className="h-full bg-indigo-600"
              initial={{ width: 0 }}
              animate={{ width: `${((currentIndex + 1) / questions.length) * 100}%` }}
            />
          </div>
        </div>
        <h2 className="text-xl sm:text-2xl md:text-3xl font-bold tracking-tight">{current.question}</h2>
        <p className="text-xs text-gray-400">Tip: highlight any characters to save them to Notes &amp; Flashcards.</p>
      </div>

      <div className="grid gap-3 sm:gap-4">
        {current.options?.map(opt => (
          <button
            key={opt}
            onClick={() => { if (hasActiveSelection()) return; handleAnswer(opt); }}
            className="p-4 sm:p-6 rounded-xl sm:rounded-2xl border-2 border-black/5 text-left hover:border-indigo-600 hover:bg-indigo-50 transition-all font-medium text-base sm:text-lg min-h-[48px] touch-manipulation"
          >
            {opt}
          </button>
        ))}
      </div>
    </SelectionSaver>
  );
}

function DashboardView({ profile, stats, dueCount, onStartLesson, onStartVoice, onOpenNotes, onReviewCards }: { profile: UserProfile, stats: ProgressStats | null, dueCount: number, onStartLesson: () => void, onStartVoice: () => void, onOpenNotes: () => void, onReviewCards: () => void }) {
  const displayStats = [
    { label: 'Vocabulary', value: stats?.vocabularyCount || 0, icon: BookOpen, color: 'text-blue-600' },
    { label: 'Grammar', value: `${stats?.grammarMastery || 0}%`, icon: Star, color: 'text-amber-600' },
    { label: 'Speaking', value: `${stats?.speakingScore || 0}%`, icon: Mic, color: 'text-green-600' },
    { label: 'Lessons', value: stats?.lessonsCompleted || 0, icon: Zap, color: 'text-indigo-600' },
  ];

  return (
    <div className="space-y-8 sm:space-y-12">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1 sm:space-y-2">
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-bold tracking-tight">Hello, {profile.displayName.split(' ')[0]}!</h1>
          <p className="text-gray-500 text-base sm:text-xl">Ready for your daily {profile.targetLanguage} practice?</p>
        </div>
        <div className="text-left sm:text-right">
          <span className="text-xs sm:text-sm font-bold text-gray-400 uppercase tracking-widest">Current Level</span>
          <div className="text-2xl sm:text-4xl font-black text-indigo-600">{profile.level}</div>
        </div>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
        <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
          <button 
            onClick={onStartLesson}
            className="group p-5 sm:p-8 bg-indigo-600 rounded-2xl sm:rounded-[2.5rem] text-white space-y-4 sm:space-y-6 text-left shadow-2xl shadow-indigo-200 hover:scale-[1.01] sm:hover:scale-[1.02] active:scale-[0.99] transition-all touch-manipulation"
          >
            <div className="w-12 h-12 sm:w-14 sm:h-14 bg-white/20 rounded-xl sm:rounded-2xl flex items-center justify-center backdrop-blur-md">
              <BookOpen className="w-6 h-6 sm:w-8 sm:h-8" />
            </div>
            <div className="space-y-1 sm:space-y-2">
              <h3 className="text-xl sm:text-2xl font-bold">Daily Lesson</h3>
              <p className="text-indigo-100 text-sm sm:text-base">Personalized curriculum based on your progress.</p>
            </div>
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold uppercase tracking-widest opacity-0 group-hover:opacity-100 group-active:opacity-100 sm:group-hover:opacity-100 transition-opacity">
              Start Now <ChevronRight className="w-4 h-4" />
            </div>
          </button>

          <button 
            onClick={onStartVoice}
            className="group p-5 sm:p-8 bg-white border border-black/5 rounded-2xl sm:rounded-[2.5rem] space-y-4 sm:space-y-6 text-left shadow-sm hover:shadow-xl hover:scale-[1.01] sm:hover:scale-[1.02] active:scale-[0.99] transition-all touch-manipulation"
          >
            <div className="w-12 h-12 sm:w-14 sm:h-14 bg-indigo-50 rounded-xl sm:rounded-2xl flex items-center justify-center text-indigo-600">
              <Mic className="w-6 h-6 sm:w-8 sm:h-8" />
            </div>
            <div className="space-y-1 sm:space-y-2">
              <h3 className="text-xl sm:text-2xl font-bold">Voice Practice</h3>
              <p className="text-gray-500 text-sm sm:text-base">Real-time conversation with Chloe to boost fluency.</p>
            </div>
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold uppercase tracking-widest text-indigo-600 opacity-0 group-hover:opacity-100 group-active:opacity-100 sm:group-hover:opacity-100 transition-opacity">
              Talk to Chloe <ChevronRight className="w-4 h-4" />
            </div>
          </button>

          <button
            onClick={onOpenNotes}
            className="group p-5 sm:p-8 bg-white border border-black/5 rounded-2xl sm:rounded-[2.5rem] space-y-4 sm:space-y-6 text-left shadow-sm hover:shadow-xl hover:scale-[1.01] sm:hover:scale-[1.02] active:scale-[0.99] transition-all touch-manipulation"
          >
            <div className="w-12 h-12 sm:w-14 sm:h-14 bg-emerald-50 rounded-xl sm:rounded-2xl flex items-center justify-center text-emerald-600">
              <NotebookPen className="w-6 h-6 sm:w-8 sm:h-8" />
            </div>
            <div className="space-y-1 sm:space-y-2">
              <h3 className="text-xl sm:text-2xl font-bold">Notes</h3>
              <p className="text-gray-500 text-sm sm:text-base">Paste a word or sentence for pinyin, word-by-word and full translation.</p>
            </div>
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold uppercase tracking-widest text-emerald-600 opacity-0 group-hover:opacity-100 group-active:opacity-100 sm:group-hover:opacity-100 transition-opacity">
              Take Notes <ChevronRight className="w-4 h-4" />
            </div>
          </button>

          <button
            onClick={onReviewCards}
            className="group relative p-5 sm:p-8 bg-white border border-black/5 rounded-2xl sm:rounded-[2.5rem] space-y-4 sm:space-y-6 text-left shadow-sm hover:shadow-xl hover:scale-[1.01] sm:hover:scale-[1.02] active:scale-[0.99] transition-all touch-manipulation"
          >
            {dueCount > 0 && (
              <span className="absolute top-4 right-4 sm:top-6 sm:right-6 min-w-[28px] h-7 px-2 bg-rose-500 text-white text-xs sm:text-sm font-bold rounded-full flex items-center justify-center shadow-lg shadow-rose-200">
                {dueCount}
              </span>
            )}
            <div className="w-12 h-12 sm:w-14 sm:h-14 bg-amber-50 rounded-xl sm:rounded-2xl flex items-center justify-center text-amber-600">
              <Layers className="w-6 h-6 sm:w-8 sm:h-8" />
            </div>
            <div className="space-y-1 sm:space-y-2">
              <h3 className="text-xl sm:text-2xl font-bold">Flashcards</h3>
              <p className="text-gray-500 text-sm sm:text-base">
                {dueCount > 0 ? `${dueCount} card${dueCount === 1 ? '' : 's'} due for review.` : 'Memorize the characters you saved.'}
              </p>
            </div>
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold uppercase tracking-widest text-amber-600 opacity-0 group-hover:opacity-100 group-active:opacity-100 sm:group-hover:opacity-100 transition-opacity">
              Review Now <ChevronRight className="w-4 h-4" />
            </div>
          </button>
        </div>

        <div className="bg-white border border-black/5 rounded-2xl sm:rounded-[2.5rem] p-5 sm:p-8 space-y-6 sm:space-y-8">
          <h3 className="text-lg sm:text-xl font-bold flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-indigo-600 flex-shrink-0" />
            Your Stats
          </h3>
          <div className="space-y-4 sm:space-y-6">
            {displayStats.map((stat, i) => (
              <div key={i} className="flex items-center justify-between">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 sm:w-10 sm:h-10 bg-gray-50 rounded-lg sm:rounded-xl flex items-center justify-center flex-shrink-0">
                    <stat.icon className={cn("w-4 h-4 sm:w-5 sm:h-5", stat.color)} />
                  </div>
                  <span className="font-medium text-gray-600 text-sm sm:text-base truncate">{stat.label}</span>
                </div>
                <span className="font-bold text-base sm:text-lg flex-shrink-0 ml-2">{stat.value}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function LessonView({ profile, onComplete }: { profile: UserProfile, onComplete: () => void }) {
  const [lesson, setLesson] = useState<LessonContent | null>(null);
  const [step, setStep] = useState<'intro' | 'warmup' | 'review' | 'concept' | 'practice' | 'conversation' | 'cards' | 'summary'>('intro');
  const [exerciseIndex, setExerciseIndex] = useState(0);
  const [feedback, setFeedback] = useState<{ isCorrect: boolean; feedback: string; correction: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [dueCards, setDueCards] = useState<Flashcard[]>([]);

  useEffect(() => {
    const load = async () => {
      try {
        // Cards from previous classes that are due — reviewed at the start
        // of this class (beginning) and again at the end.
        getDueFlashcards(profile.uid).then(setDueCards).catch(() => {});
        const l = await generateLesson(profile.level, profile.learningGoal, profile.targetLanguage, profile.nativeLanguage, []);
        setLesson(l);
      } catch (error) {
        console.error("Error loading lesson:", error);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading) return (
    <div className="flex flex-col items-center justify-center py-16 sm:py-24 gap-6">
      <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: "linear" }}>
        <Zap className="w-12 h-12 text-indigo-600" />
      </motion.div>
      <p className="text-gray-500 font-medium text-center text-sm sm:text-base">Chloe is crafting your lesson...</p>
    </div>
  );

  if (!lesson) return null;

  return (
    <SelectionSaver profile={profile} className="max-w-3xl mx-auto py-6 sm:py-12">
      <AnimatePresence mode="wait">
        {step === 'intro' && (
          <motion.div 
            key="intro"
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 1.05 }}
            className="text-center space-y-6 sm:space-y-8"
          >
            <div className="w-20 h-20 sm:w-24 sm:h-24 bg-indigo-600 rounded-2xl sm:rounded-[2rem] flex items-center justify-center text-white mx-auto shadow-2xl shadow-indigo-200">
              <BookOpen className="w-10 h-10 sm:w-12 sm:h-12" />
            </div>
            <div className="space-y-3 sm:space-y-4">
              <h2 className="text-2xl sm:text-4xl md:text-5xl font-black tracking-tight">{lesson.title}</h2>
              <p className="text-gray-500 text-base sm:text-xl">Today we'll focus on {lesson.newConcept.title}.</p>
            </div>
            {dueCards.length > 0 && (
              <p className="text-sm sm:text-base text-amber-600 font-semibold">
                First, a quick review of {dueCards.length} card{dueCards.length === 1 ? '' : 's'} from previous classes.
              </p>
            )}
            <button
              onClick={() => setStep(dueCards.length > 0 ? 'warmup' : 'review')}
              className="min-h-[48px] px-8 sm:px-12 py-4 bg-indigo-600 text-white rounded-xl sm:rounded-2xl font-bold text-base sm:text-lg hover:bg-indigo-700 transition-all shadow-xl shadow-indigo-200 touch-manipulation"
            >
              Let's Begin
            </button>
          </motion.div>
        )}

        {step === 'warmup' && (
          <motion.div key="warmup" className="space-y-6 sm:space-y-8">
            <div className="space-y-2">
              <span className="text-amber-600 font-bold text-sm uppercase tracking-widest">Warm-up · Spaced Repetition</span>
              <h2 className="text-2xl sm:text-4xl font-bold tracking-tight">Cards from before</h2>
            </div>
            <FlashcardReview
              cards={dueCards}
              onDone={() => setStep('review')}
              doneLabel="Start the lesson"
            />
          </motion.div>
        )}

        {step === 'review' && (
          <motion.div key="review" className="space-y-6 sm:space-y-8">
            <div className="space-y-2">
              <span className="text-indigo-600 font-bold text-sm uppercase tracking-widest">Review</span>
              <h2 className="text-2xl sm:text-4xl font-bold tracking-tight">Quick Recap</h2>
            </div>
            <div className="grid gap-3 sm:gap-4">
              {lesson.review.map((item, i) => (
                <div key={i} className="p-4 sm:p-6 bg-white border border-black/5 rounded-xl sm:rounded-2xl flex items-center gap-3 sm:gap-4">
                  <div className="w-7 h-7 sm:w-8 sm:h-8 bg-green-50 rounded-full flex items-center justify-center text-green-600 flex-shrink-0">
                    <CheckCircle2 className="w-4 h-4 sm:w-5 sm:h-5" />
                  </div>
                  <span className="text-base sm:text-lg font-medium break-words">{item}</span>
                </div>
              ))}
            </div>
            <button onClick={() => setStep('concept')} className="w-full min-h-[48px] py-4 bg-indigo-600 text-white rounded-xl sm:rounded-2xl font-bold touch-manipulation">Next</button>
          </motion.div>
        )}

        {step === 'concept' && (
          <motion.div key="concept" className="space-y-6 sm:space-y-8">
            <div className="space-y-2">
              <span className="text-indigo-600 font-bold text-sm uppercase tracking-widest">New Concept</span>
              <h2 className="text-2xl sm:text-4xl font-bold tracking-tight">{lesson.newConcept.title}</h2>
            </div>
            <div className="p-4 sm:p-8 bg-indigo-50 rounded-xl sm:rounded-[2rem] space-y-4 sm:space-y-6">
              <p className="text-base sm:text-xl text-indigo-900 leading-relaxed">{lesson.newConcept.explanation}</p>
              <div className="space-y-3">
                <span className="text-xs font-bold text-indigo-400 uppercase tracking-widest">Examples</span>
                {lesson.newConcept.examples.map((ex, i) => (
                  <div key={i} className="p-3 sm:p-4 bg-white rounded-lg sm:rounded-xl font-medium border border-indigo-100 italic text-sm sm:text-base">
                    "{ex}"
                  </div>
                ))}
              </div>
            </div>
            <button onClick={() => setStep('practice')} className="w-full min-h-[48px] py-4 bg-indigo-600 text-white rounded-xl sm:rounded-2xl font-bold touch-manipulation">Practice Time</button>
          </motion.div>
        )}

        {step === 'practice' && (
          <div className="space-y-6 sm:space-y-8">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <span className="text-indigo-600 font-bold text-sm uppercase tracking-widest">Practice {exerciseIndex + 1}/{lesson.exercises.length}</span>
              <div className="w-full sm:w-32 h-2 bg-gray-100 rounded-full overflow-hidden">
                <div className="h-full bg-indigo-600 transition-all" style={{ width: `${((exerciseIndex + 1) / lesson.exercises.length) * 100}%` }} />
              </div>
            </div>
            
            <div className="space-y-4 sm:space-y-6">
              <h3 className="text-xl sm:text-2xl md:text-3xl font-bold tracking-tight">{lesson.exercises[exerciseIndex].question}</h3>
              <div className="grid gap-2 sm:gap-3">
                {lesson.exercises[exerciseIndex].options?.map(opt => (
                  <button
                    key={opt}
                    onClick={async () => {
                      if (hasActiveSelection()) return;
                      const f = await getFeedback(opt, lesson.exercises[exerciseIndex].correctAnswer, profile.targetLanguage);
                      setFeedback(f);
                    }}
                    className="p-4 sm:p-6 border-2 border-black/5 rounded-xl sm:rounded-2xl text-left hover:border-indigo-600 hover:bg-indigo-50 transition-all font-medium text-base sm:text-lg min-h-[48px] touch-manipulation"
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>

            {feedback && (
              <motion.div 
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className={cn(
                  "p-4 sm:p-6 rounded-xl sm:rounded-2xl space-y-3 sm:space-y-4",
                  feedback.isCorrect ? "bg-green-50 border border-green-100" : "bg-red-50 border border-red-100"
                )}
              >
                <div className="flex items-center gap-3">
                  {feedback.isCorrect ? <CheckCircle2 className="w-5 h-5 sm:w-6 sm:h-6 text-green-600 flex-shrink-0" /> : <XCircle className="w-5 h-5 sm:w-6 sm:h-6 text-red-600 flex-shrink-0" />}
                  <span className={cn("font-bold text-base sm:text-lg", feedback.isCorrect ? "text-green-900" : "text-red-900")}>
                    {feedback.isCorrect ? "Excellent!" : "Not quite."}
                  </span>
                </div>
                <p className="text-gray-700 text-sm sm:text-base">{feedback.feedback}</p>
                {!feedback.isCorrect && (
                  <div className="p-3 sm:p-4 bg-white rounded-lg sm:rounded-xl border border-red-100 font-medium text-sm sm:text-base">
                    Correct: {feedback.correction}
                  </div>
                )}
                <button 
                  onClick={() => {
                    setFeedback(null);
                    if (exerciseIndex < lesson.exercises.length - 1) {
                      setExerciseIndex(exerciseIndex + 1);
                    } else {
                      setStep('conversation');
                    }
                  }}
                  className="w-full min-h-[44px] py-3 bg-white border border-black/10 rounded-xl font-bold hover:bg-gray-50 transition-all touch-manipulation"
                >
                  Continue
                </button>
              </motion.div>
            )}
          </div>
        )}

        {step === 'conversation' && (
          <motion.div key="conversation" className="space-y-6 sm:space-y-8">
            <div className="space-y-2">
              <span className="text-indigo-600 font-bold text-sm uppercase tracking-widest">Application · Talk with Chloe</span>
              <h2 className="text-2xl sm:text-4xl font-bold tracking-tight">Let's talk about it</h2>
            </div>
            <LessonConversation
              profile={profile}
              lesson={lesson}
              onDone={async () => {
                const due = await getDueFlashcards(profile.uid);
                setDueCards(due);
                setStep(due.length > 0 ? 'cards' : 'summary');
              }}
            />
          </motion.div>
        )}

        {step === 'cards' && (
          <motion.div key="cards" className="space-y-6 sm:space-y-8">
            <div className="space-y-2">
              <span className="text-amber-600 font-bold text-sm uppercase tracking-widest">End of class · Flashcards</span>
              <h2 className="text-2xl sm:text-4xl font-bold tracking-tight">Say the meaning</h2>
            </div>
            <FlashcardReview
              cards={dueCards}
              onDone={() => setStep('summary')}
              doneLabel="Finish lesson"
            />
          </motion.div>
        )}

        {step === 'summary' && (
          <motion.div key="summary" className="text-center space-y-6 sm:space-y-8">
            <div className="w-20 h-20 sm:w-24 sm:h-24 bg-green-500 rounded-2xl sm:rounded-[2rem] flex items-center justify-center text-white mx-auto shadow-2xl shadow-green-200">
              <Trophy className="w-10 h-10 sm:w-12 sm:h-12" />
            </div>
            <div className="space-y-3 sm:space-y-4">
              <h2 className="text-2xl sm:text-4xl md:text-5xl font-black tracking-tight">Lesson Complete!</h2>
              <p className="text-gray-500 text-base sm:text-xl">You've mastered {lesson.newConcept.title} and expanded your vocabulary.</p>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:gap-4 max-w-sm mx-auto">
              <div className="p-4 sm:p-6 bg-gray-50 rounded-xl sm:rounded-2xl">
                <div className="text-2xl sm:text-3xl font-black text-indigo-600">+15</div>
                <div className="text-xs font-bold text-gray-400 uppercase tracking-widest">XP Gained</div>
              </div>
              <div className="p-4 sm:p-6 bg-gray-50 rounded-xl sm:rounded-2xl">
                <div className="text-2xl sm:text-3xl font-black text-indigo-600">100%</div>
                <div className="text-xs font-bold text-gray-400 uppercase tracking-widest">Mastery</div>
              </div>
            </div>
            <button 
              onClick={onComplete}
              className="min-h-[48px] px-8 sm:px-12 py-4 bg-indigo-600 text-white rounded-xl sm:rounded-2xl font-bold text-base sm:text-lg hover:bg-indigo-700 transition-all shadow-xl shadow-indigo-200 touch-manipulation"
            >
              Back to Dashboard
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </SelectionSaver>
  );
}

function VoiceView({ profile, onBack }: { profile: UserProfile, onBack: () => void }) {
  const [isListening, setIsListening] = useState(false);
  const [messages, setMessages] = useState<{ role: 'chloe' | 'user'; text: string }[]>([]);
  const liveServiceRef = useRef<LiveService | null>(null);

  useEffect(() => {
    return () => {
      liveServiceRef.current?.disconnect();
    };
  }, []);

  const handleTalk = async () => {
    if (isListening) {
      liveServiceRef.current?.disconnect();
      setIsListening(false);
      return;
    }

    setIsListening(true);
    if (!liveServiceRef.current) {
      liveServiceRef.current = new LiveService(process.env.GEMINI_API_KEY!);
    }

    try {
      await liveServiceRef.current.connect(
        {
          onMessage: (text) => {
            setMessages(prev => [...prev, { role: 'chloe', text }]);
          },
          onInterrupted: () => {
            console.log("Chloe was interrupted");
          },
          onError: (err) => {
            console.error("Live API Error:", err);
            setIsListening(false);
          }
        },
        profile
      );
    } catch (error) {
      console.error("Failed to connect to Live API:", error);
      setIsListening(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-4 sm:space-y-8 py-4 sm:py-12">
      <header className="flex items-center justify-between">
        <button onClick={onBack} className="p-2 -ml-2 hover:bg-gray-100 rounded-full touch-manipulation" aria-label="Back to dashboard"><ChevronRight className="w-6 h-6 rotate-180" /></button>
        <h2 className="text-lg sm:text-2xl font-bold">Talk to Chloe</h2>
        <div className="w-10" />
      </header>

      <div className="h-[50vh] min-h-[280px] max-h-[400px] sm:h-[400px] bg-white border border-black/5 rounded-2xl sm:rounded-[2.5rem] p-4 sm:p-8 overflow-y-auto space-y-4 sm:space-y-6 shadow-sm">
        {messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-center space-y-4 opacity-50 px-4">
            <MessageSquare className="w-10 h-10 sm:w-12 sm:h-12" />
            <p className="font-medium text-sm sm:text-base">Start a conversation with Chloe.<br />She's ready to help you practice.</p>
          </div>
        )}
        {messages.map((msg, i) => (
          <motion.div 
            key={i}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className={cn(
              "flex gap-3 sm:gap-4",
              msg.role === 'user' ? "flex-row-reverse" : "flex-row"
            )}
          >
            <div className={cn(
              "w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl flex items-center justify-center flex-shrink-0",
              msg.role === 'chloe' ? "bg-indigo-600 text-white" : "bg-gray-100 text-gray-600"
            )}>
              {msg.role === 'chloe' ? <Zap className="w-4 h-4 sm:w-5 sm:h-5" /> : <UserIcon className="w-4 h-4 sm:w-5 sm:h-5" />}
            </div>
            <div className={cn(
              "p-3 sm:p-4 rounded-xl sm:rounded-2xl max-w-[85%] sm:max-w-[80%] font-medium text-sm sm:text-base break-words",
              msg.role === 'chloe' ? "bg-indigo-50 text-indigo-900" : "bg-gray-50 text-gray-900"
            )}>
              {msg.text}
            </div>
          </motion.div>
        ))}
      </div>

      <div className="flex flex-col items-center gap-4 sm:gap-6 pb-4 sm:pb-0">
        <motion.button
          animate={isListening ? { scale: [1, 1.1, 1] } : {}}
          transition={isListening ? { duration: 1.5, repeat: Infinity } : {}}
          onClick={handleTalk}
          className={cn(
            "w-20 h-20 sm:w-24 sm:h-24 rounded-full flex items-center justify-center shadow-2xl transition-all touch-manipulation",
            isListening ? "bg-red-500 text-white shadow-red-200" : "bg-indigo-600 text-white shadow-indigo-200"
          )}
          aria-label={isListening ? 'Stop listening' : 'Start speaking'}
        >
          {isListening ? <Volume2 className="w-8 h-8 sm:w-10 sm:h-10" /> : <Mic className="w-8 h-8 sm:w-10 sm:h-10" />}
        </motion.button>
        <p className="text-gray-500 font-bold uppercase tracking-widest text-xs sm:text-sm">
          {isListening ? "Chloe is listening..." : "Tap to speak"}
        </p>
      </div>
    </div>
  );
}

// Best-effort BCP-47 code for browser speech synthesis.
const SPEECH_LANGS: Record<string, string> = {
  Chinese: 'zh-CN',
  English: 'en-US',
  Spanish: 'es-ES',
  French: 'fr-FR',
  German: 'de-DE',
  Italian: 'it-IT',
  Japanese: 'ja-JP',
  Korean: 'ko-KR',
};

function speak(text: string, language: string) {
  if (typeof window === 'undefined' || !window.speechSynthesis) return;
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = SPEECH_LANGS[language] || 'en-US';
  window.speechSynthesis.cancel();
  window.speechSynthesis.speak(utterance);
}

function BackHeader({ title, onBack }: { title: string, onBack: () => void }) {
  return (
    <header className="flex items-center justify-between">
      <button onClick={onBack} className="p-2 -ml-2 hover:bg-gray-100 rounded-full touch-manipulation" aria-label="Back to dashboard">
        <ChevronRight className="w-6 h-6 rotate-180" />
      </button>
      <h2 className="text-lg sm:text-2xl font-bold">{title}</h2>
      <div className="w-10" />
    </header>
  );
}

/** True when the user currently has text selected (used to avoid firing
 *  answer-button clicks while they are highlighting characters to save). */
export function hasActiveSelection(): boolean {
  return !!window.getSelection()?.toString().trim();
}

/**
 * Wrap any region of text so the learner can highlight characters and save
 * them straight to Notes + Flashcards. On selection a small "Save" bubble
 * appears; tapping it looks up the pinyin and meaning and creates a card,
 * using the surrounding sentence as the example.
 */
function SelectionSaver({ profile, children, className }: { profile: UserProfile, children: React.ReactNode, className?: string }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [sel, setSel] = useState<{ text: string; context: string; x: number; y: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<{ text: string; ok: boolean } | null>(null);

  const captureSelection = () => {
    const selection = window.getSelection();
    if (!selection || selection.isCollapsed) { setSel(null); return; }
    const text = selection.toString().trim();
    const anchor = selection.anchorNode;
    if (!text || !containerRef.current || !anchor || !containerRef.current.contains(anchor)) {
      setSel(null);
      return;
    }
    const rect = selection.getRangeAt(0).getBoundingClientRect();
    const context = anchor.parentElement?.textContent?.trim() || '';
    setSel({
      text,
      context: context && context !== text ? context : '',
      x: rect.left + rect.width / 2,
      y: rect.top,
    });
  };

  const save = async () => {
    if (!sel) return;
    setSaving(true);
    try {
      const analysis = await analyzeText(sel.text, profile.targetLanguage, profile.nativeLanguage);
      const meaning = analysis.translation?.trim()
        || analysis.tokens.map((t) => t.meaning).filter(Boolean).join(', ')
        || sel.text;
      await createFlashcard(
        profile.uid,
        { word: sel.text, pinyin: analysis.pinyin, meaning },
        profile.targetLanguage,
        sel.context || undefined
      );
      setToast({ text: `Saved “${sel.text}” to Notes & Flashcards`, ok: true });
    } catch (err) {
      console.error('Highlight save error:', err);
      setToast({ text: "Couldn't save that — try again.", ok: false });
    } finally {
      setSaving(false);
      setSel(null);
      window.getSelection()?.removeAllRanges();
      setTimeout(() => setToast(null), 2600);
    }
  };

  return (
    <div ref={containerRef} onMouseUp={captureSelection} onTouchEnd={captureSelection} className={className}>
      {children}

      {sel && (
        <button
          onMouseDown={(e) => e.preventDefault()}
          onClick={save}
          style={{ position: 'fixed', left: sel.x, top: sel.y - 10, transform: 'translate(-50%, -100%)', zIndex: 60 }}
          className="px-3 py-2 bg-indigo-600 text-white rounded-full text-sm font-bold shadow-xl shadow-indigo-300 flex items-center gap-1.5 whitespace-nowrap touch-manipulation animate-in"
        >
          {saving ? (
            <><motion.span animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: 'linear' }} className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full" /> Saving…</>
          ) : (
            <><Plus className="w-4 h-4" /> Save “{sel.text.length > 8 ? sel.text.slice(0, 8) + '…' : sel.text}”</>
          )}
        </button>
      )}

      {toast && (
        <div
          style={{ position: 'fixed', left: '50%', bottom: 24, transform: 'translateX(-50%)', zIndex: 70 }}
          className={cn(
            'px-4 py-3 rounded-2xl text-sm font-semibold shadow-2xl flex items-center gap-2',
            toast.ok ? 'bg-green-600 text-white' : 'bg-rose-600 text-white'
          )}
        >
          {toast.ok ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
          {toast.text}
        </div>
      )}
    </div>
  );
}

/**
 * Note-taking tool. Paste a word or sentence and Chloe returns the pinyin,
 * a word-by-word breakdown, and the full translation. Any token can be
 * saved as a flashcard for spaced-repetition review.
 */
function NotesView({ profile, onBack }: { profile: UserProfile, onBack: () => void }) {
  const [text, setText] = useState('');
  const [analysis, setAnalysis] = useState<TextAnalysis | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedWords, setSavedWords] = useState<Set<string>>(new Set());

  const handleAnalyze = async () => {
    const trimmed = text.trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    setAnalysis(null);
    setSavedWords(new Set());
    try {
      const result = await analyzeText(trimmed, profile.targetLanguage, profile.nativeLanguage);
      setAnalysis(result);
    } catch (err) {
      console.error('Analyze error:', err);
      setError("Chloe couldn't analyze that. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleAddCard = async (token: WordToken) => {
    if (savedWords.has(token.word)) return;
    try {
      await createFlashcard(profile.uid, token, profile.targetLanguage, analysis?.isSentence ? analysis.input : undefined);
      setSavedWords(prev => new Set(prev).add(token.word));
    } catch (err) {
      console.error('Add card error:', err);
    }
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6 sm:space-y-8 py-4 sm:py-8">
      <BackHeader title="Notes" onBack={onBack} />

      <div className="space-y-3">
        <label className="text-sm font-bold text-gray-500 uppercase tracking-widest">Paste a word or sentence</label>
        <textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={`Type or paste ${profile.targetLanguage} here…`}
          rows={3}
          className="w-full p-4 rounded-2xl border-2 border-black/5 focus:border-indigo-400 outline-none text-base sm:text-lg resize-none"
        />
        <button
          onClick={handleAnalyze}
          disabled={loading || !text.trim()}
          className="w-full min-h-[48px] py-4 bg-indigo-600 text-white rounded-2xl font-bold flex items-center justify-center gap-2 hover:bg-indigo-700 transition-all disabled:opacity-50 disabled:pointer-events-none touch-manipulation"
        >
          {loading ? (
            <><motion.span animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: 'linear' }} className="inline-block w-5 h-5 border-2 border-white border-t-transparent rounded-full" /> Analyzing…</>
          ) : (
            <><Sparkles className="w-5 h-5" /> Analyze</>
          )}
        </button>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-800">{error}</div>
      )}

      {analysis && (
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="space-y-5">
          {/* Whole-input pinyin + translation */}
          <div className="p-5 sm:p-6 bg-indigo-50 rounded-2xl space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="text-xl sm:text-2xl font-bold text-indigo-900 break-words">{analysis.input}</div>
                <div className="text-indigo-500 font-medium">{analysis.pinyin}</div>
              </div>
              <button onClick={() => speak(analysis.input, profile.targetLanguage)} className="p-2 bg-white rounded-full text-indigo-600 hover:bg-indigo-100 flex-shrink-0" aria-label="Play pronunciation">
                <Volume2 className="w-5 h-5" />
              </button>
            </div>
            {analysis.isSentence && analysis.translation && (
              <p className="text-indigo-800 text-base sm:text-lg border-t border-indigo-100 pt-3">{analysis.translation}</p>
            )}
          </div>

          {/* Per-word breakdown */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-gray-500 uppercase tracking-widest">Word by word</span>
              <span className="text-xs text-gray-400">Tap + to save a card</span>
            </div>
            {analysis.tokens.map((token, i) => {
              const saved = savedWords.has(token.word);
              return (
                <div key={i} className="flex items-center gap-3 p-3 sm:p-4 bg-white border border-black/5 rounded-xl">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-baseline gap-2 flex-wrap">
                      <span className="text-lg font-bold break-words">{token.word}</span>
                      <span className="text-sm text-indigo-500">{token.pinyin}</span>
                    </div>
                    <div className="text-gray-600 text-sm break-words">{token.meaning}</div>
                  </div>
                  <button
                    onClick={() => handleAddCard(token)}
                    disabled={saved}
                    className={cn(
                      "flex-shrink-0 w-10 h-10 rounded-full flex items-center justify-center transition-all touch-manipulation",
                      saved ? "bg-green-100 text-green-600" : "bg-indigo-50 text-indigo-600 hover:bg-indigo-100"
                    )}
                    aria-label={saved ? 'Saved as flashcard' : 'Save as flashcard'}
                  >
                    {saved ? <CheckCircle2 className="w-5 h-5" /> : <Plus className="w-5 h-5" />}
                  </button>
                </div>
              );
            })}
          </div>

          {savedWords.size > 0 && (
            <p className="text-sm text-green-600 font-semibold text-center">
              {savedWords.size} card{savedWords.size === 1 ? '' : 's'} saved — review them at the end of your next class.
            </p>
          )}
        </motion.div>
      )}
    </div>
  );
}

/**
 * Reusable spaced-repetition review. Shows each card front (word + pinyin),
 * the learner says the meaning out loud, reveals it, then grades themselves.
 */
function FlashcardReview({ cards, onDone, doneLabel = 'Done' }: { cards: Flashcard[], onDone: () => void, doneLabel?: string }) {
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState(false);
  const [remembered, setRemembered] = useState(0);

  if (cards.length === 0) {
    return (
      <div className="text-center space-y-6 py-8">
        <div className="w-16 h-16 bg-green-50 rounded-2xl flex items-center justify-center text-green-600 mx-auto">
          <CheckCircle2 className="w-8 h-8" />
        </div>
        <p className="text-gray-500 font-medium">No cards due right now. Great job staying on top of it!</p>
        <button onClick={onDone} className="min-h-[48px] px-8 py-4 bg-indigo-600 text-white rounded-2xl font-bold touch-manipulation">{doneLabel}</button>
      </div>
    );
  }

  if (index >= cards.length) {
    return (
      <div className="text-center space-y-6 py-8">
        <div className="w-20 h-20 bg-amber-500 rounded-2xl flex items-center justify-center text-white mx-auto shadow-xl shadow-amber-200">
          <Trophy className="w-10 h-10" />
        </div>
        <div className="space-y-1">
          <h3 className="text-2xl font-black">Review complete!</h3>
          <p className="text-gray-500 font-medium">You remembered {remembered} of {cards.length} cards.</p>
        </div>
        <button onClick={onDone} className="min-h-[48px] px-8 py-4 bg-indigo-600 text-white rounded-2xl font-bold touch-manipulation">{doneLabel}</button>
      </div>
    );
  }

  const card = cards[index];

  const grade = async (didRemember: boolean) => {
    if (didRemember) setRemembered(r => r + 1);
    await reviewFlashcard(card, didRemember);
    setRevealed(false);
    setIndex(i => i + 1);
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <span className="text-sm font-bold text-gray-400 uppercase tracking-widest">Card {index + 1} / {cards.length}</span>
        <div className="w-32 h-2 bg-gray-100 rounded-full overflow-hidden">
          <div className="h-full bg-amber-500 transition-all" style={{ width: `${((index + 1) / cards.length) * 100}%` }} />
        </div>
      </div>

      <div className="p-6 sm:p-10 bg-white border border-black/5 rounded-[2rem] shadow-sm text-center space-y-4 min-h-[220px] flex flex-col items-center justify-center">
        <div className="text-4xl sm:text-5xl font-black break-words">{card.word}</div>
        <div className="flex items-center gap-2">
          <span className="text-lg text-indigo-500 font-medium">{card.pinyin}</span>
          <button onClick={() => speak(card.word, card.language)} className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-full" aria-label="Play pronunciation">
            <Volume2 className="w-5 h-5" />
          </button>
        </div>

        {revealed ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-2 border-t border-black/5 pt-4 w-full">
            <div className="text-xl sm:text-2xl font-bold text-gray-900 break-words">{card.meaning}</div>
            {card.example && <div className="text-gray-500 text-sm italic break-words">{card.example}</div>}
          </motion.div>
        ) : (
          <p className="text-gray-400 text-sm">Say the meaning out loud, then reveal.</p>
        )}
      </div>

      {revealed ? (
        <div className="grid grid-cols-2 gap-3">
          <button onClick={() => grade(false)} className="min-h-[48px] py-4 bg-rose-50 text-rose-700 rounded-2xl font-bold flex items-center justify-center gap-2 hover:bg-rose-100 transition-all touch-manipulation">
            <RotateCcw className="w-5 h-5" /> Forgot
          </button>
          <button onClick={() => grade(true)} className="min-h-[48px] py-4 bg-green-600 text-white rounded-2xl font-bold flex items-center justify-center gap-2 hover:bg-green-700 transition-all touch-manipulation">
            <CheckCircle2 className="w-5 h-5" /> Got it
          </button>
        </div>
      ) : (
        <button onClick={() => setRevealed(true)} className="w-full min-h-[48px] py-4 bg-indigo-600 text-white rounded-2xl font-bold flex items-center justify-center gap-2 hover:bg-indigo-700 transition-all touch-manipulation">
          <Eye className="w-5 h-5" /> Show meaning
        </button>
      )}
    </div>
  );
}

/** Standalone flashcard review reached from the dashboard. */
function FlashcardReviewView({ profile, onBack }: { profile: UserProfile, onBack: () => void }) {
  const [cards, setCards] = useState<Flashcard[] | null>(null);

  useEffect(() => {
    getDueFlashcards(profile.uid).then(setCards).catch(() => setCards([]));
  }, []);

  return (
    <div className="max-w-2xl mx-auto space-y-6 sm:space-y-8 py-4 sm:py-8">
      <BackHeader title="Flashcards" onBack={onBack} />
      {cards === null ? (
        <div className="flex justify-center py-16">
          <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}>
            <Zap className="w-10 h-10 text-indigo-600" />
          </motion.div>
        </div>
      ) : (
        <FlashcardReview cards={cards} onDone={onBack} doneLabel="Back to dashboard" />
      )}
    </div>
  );
}

/**
 * Interactive lesson conversation. Chloe opens in the target language and
 * the learner replies by text. Each reply is grammar-checked first: if it's
 * wrong, Chloe shows a correction and asks the learner to repeat before the
 * conversation continues. The full transcript stays visible.
 */
function LessonConversation({ profile, lesson, onDone }: { profile: UserProfile, lesson: LessonContent, onDone: () => Promise<void> | void }) {
  type Msg = { role: 'chloe' | 'user'; text: string; translation?: string };
  const [messages, setMessages] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [booting, setBooting] = useState(true);
  const [correction, setCorrection] = useState<{ correction: string; feedback: string } | null>(null);
  const [revealedTrans, setRevealedTrans] = useState<Set<number>>(new Set());
  const [finishing, setFinishing] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  const lessonContext = `Lesson: ${lesson.title}. Today's concept: ${lesson.newConcept.title} — ${lesson.newConcept.explanation} Scenario: ${lesson.conversationScenario}`;

  useEffect(() => {
    const open = async () => {
      try {
        const turn = await getConversationTurn('', [], lessonContext, profile.targetLanguage, profile.nativeLanguage, profile.level);
        setMessages([{ role: 'chloe', text: turn.reply, translation: turn.replyTranslation }]);
      } catch (err) {
        console.error('Conversation open error:', err);
        setMessages([{ role: 'chloe', text: lesson.conversationScenario }]);
      } finally {
        setBooting(false);
      }
    };
    open();
  }, []);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages, correction, sending]);

  const history = () => messages.map(m => ({ role: m.role, text: m.text }));

  const handleSend = async () => {
    const reply = input.trim();
    if (!reply || sending) return;
    setInput('');
    setCorrection(null);
    const userMsg: Msg = { role: 'user', text: reply };
    setMessages(prev => [...prev, userMsg]);
    setSending(true);
    try {
      const turn = await getConversationTurn(reply, history(), lessonContext, profile.targetLanguage, profile.nativeLanguage, profile.level);
      if (!turn.grammarCorrect && turn.correction) {
        // Hold the conversation: show the correction and ask them to repeat.
        setCorrection({ correction: turn.correction, feedback: turn.grammarFeedback });
      } else {
        const chloeMsg: Msg = { role: 'chloe', text: turn.reply, translation: turn.replyTranslation };
        setMessages(prev => [...prev, chloeMsg]);
      }
    } catch (err) {
      console.error('Conversation turn error:', err);
      setMessages(prev => [...prev, { role: 'chloe', text: '…' }]);
    } finally {
      setSending(false);
    }
  };

  const toggleTrans = (i: number) => {
    setRevealedTrans(prev => {
      const next = new Set(prev);
      next.has(i) ? next.delete(i) : next.add(i);
      return next;
    });
  };

  const handleFinish = async () => {
    setFinishing(true);
    await onDone();
  };

  return (
    <div className="space-y-4">
      <div ref={scrollRef} className="h-[46vh] min-h-[300px] max-h-[460px] bg-white border border-black/5 rounded-[2rem] p-4 sm:p-6 overflow-y-auto space-y-4 shadow-sm">
        {booting && (
          <div className="h-full flex flex-col items-center justify-center gap-3 text-gray-400">
            <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}>
              <Zap className="w-8 h-8 text-indigo-600" />
            </motion.div>
            <p className="text-sm font-medium">Chloe is starting the conversation…</p>
          </div>
        )}
        {messages.map((msg, i) => (
          <motion.div key={i} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className={cn("flex gap-3", msg.role === 'user' ? "flex-row-reverse" : "flex-row")}>
            <div className={cn("w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0", msg.role === 'chloe' ? "bg-indigo-600 text-white" : "bg-gray-100 text-gray-600")}>
              {msg.role === 'chloe' ? <Zap className="w-4 h-4" /> : <UserIcon className="w-4 h-4" />}
            </div>
            <div className={cn("max-w-[82%] space-y-1", msg.role === 'user' ? "items-end" : "items-start")}>
              <div className={cn("p-3 rounded-2xl font-medium text-sm sm:text-base break-words", msg.role === 'chloe' ? "bg-indigo-50 text-indigo-900" : "bg-gray-100 text-gray-900")}>
                {msg.text}
              </div>
              {msg.role === 'chloe' && (
                <div className="flex items-center gap-3 px-1">
                  <button onClick={() => speak(msg.text, profile.targetLanguage)} className="text-indigo-400 hover:text-indigo-600" aria-label="Play">
                    <Volume2 className="w-4 h-4" />
                  </button>
                  {msg.translation && (
                    <button onClick={() => toggleTrans(i)} className="text-xs text-gray-400 hover:text-gray-600 font-medium">
                      {revealedTrans.has(i) ? 'Hide translation' : 'Show translation'}
                    </button>
                  )}
                </div>
              )}
              {msg.role === 'chloe' && msg.translation && revealedTrans.has(i) && (
                <div className="text-xs text-gray-500 px-1 break-words">{msg.translation}</div>
              )}
            </div>
          </motion.div>
        ))}

        {sending && (
          <div className="flex gap-3">
            <div className="w-8 h-8 rounded-lg bg-indigo-600 text-white flex items-center justify-center flex-shrink-0"><Zap className="w-4 h-4" /></div>
            <div className="p-3 rounded-2xl bg-indigo-50 text-indigo-400 text-sm">Chloe is thinking…</div>
          </div>
        )}
      </div>

      {/* Grammar correction gate */}
      {correction && (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="p-4 rounded-2xl bg-amber-50 border border-amber-200 space-y-2">
          <div className="flex items-center gap-2 text-amber-800 font-bold text-sm">
            <XCircle className="w-5 h-5" /> Let's fix the grammar first
          </div>
          <p className="text-amber-900 text-sm">{correction.feedback}</p>
          <div className="flex items-center gap-2 p-3 bg-white rounded-xl border border-amber-100">
            <span className="font-semibold text-gray-900 break-words flex-1">{correction.correction}</span>
            <button onClick={() => speak(correction.correction, profile.targetLanguage)} className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-full flex-shrink-0" aria-label="Play correct version">
              <Volume2 className="w-4 h-4" />
            </button>
          </div>
          <p className="text-amber-700 text-xs">Type the corrected sentence to continue the conversation.</p>
        </motion.div>
      )}

      <div className="flex items-end gap-2">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSend(); } }}
          placeholder={`Reply in ${profile.targetLanguage}…`}
          rows={1}
          disabled={booting || sending}
          className="flex-1 p-3 rounded-2xl border-2 border-black/5 focus:border-indigo-400 outline-none text-base resize-none disabled:opacity-50"
        />
        <button
          onClick={handleSend}
          disabled={booting || sending || !input.trim()}
          className="w-12 h-12 bg-indigo-600 text-white rounded-2xl flex items-center justify-center hover:bg-indigo-700 transition-all disabled:opacity-50 disabled:pointer-events-none touch-manipulation flex-shrink-0"
          aria-label="Send"
        >
          <Send className="w-5 h-5" />
        </button>
      </div>

      <button
        onClick={handleFinish}
        disabled={finishing || messages.length < 2}
        className="w-full min-h-[48px] py-4 bg-white border border-black/10 rounded-2xl font-bold hover:bg-gray-50 transition-all disabled:opacity-50 touch-manipulation"
      >
        {finishing ? 'Wrapping up…' : 'Finish conversation'}
      </button>
    </div>
  );
}
