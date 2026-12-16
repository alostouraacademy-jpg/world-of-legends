import React, { useState } from 'react';
import {
  Volume2,
  Square,
  CheckCircle2,
  X,
  Headphones,
  Sparkles,
} from 'lucide-react';
import { audioService } from '../services/audioService';

export interface VoiceItem {
  id: string;
  key: string;
  num: number;
  title: string;
  dur: string;
  ar: string;
  en: string;
  triggerEvent: string;
  uiLocation: string;
}

export const APPROVED_SITE_VOICES: readonly VoiceItem[] = [
  {
    id: '01_academy_welcome',
    key: 'academy_welcome',
    num: 1,
    title: 'الترحيب بالأكاديمية',
    dur: '6.20 ث',
    ar: 'مَرْحَبًا بِكَ فِي أَكَادِيمِيَّةِ الأُسْطُورَةِ العَالَمِيَّةِ!',
    en: 'Welcome to World of Legends Academy!',
    triggerEvent: 'عند تسجيل دخول الطالب بنجاح، وزر الاستماع في شاشة الدخول',
    uiLocation: 'شاشة الدخول (LoginScreen) والترحيب العام بالأكاديمية',
  },
  {
    id: '02_classroom_welcome',
    key: 'classroom_welcome',
    num: 2,
    title: 'الترحيب بالفصل',
    dur: '6.56 ث',
    ar: 'أَهْلًا بِكَ فِي فَصْلِكَ، هَيَّ نَبْدَأُ رِحْلَتَنَا!',
    en: "Welcome to your classroom! Let's begin our journey!",
    triggerEvent: 'عند دخول الفصل، وزر الترحيب في ترويسة الفصل',
    uiLocation: 'مدخل الفصل الدراسي لجميع الفصول الأربعة (ClassroomHomeView)',
  },
  {
    id: '03_readiness_check',
    key: 'readiness_check',
    num: 3,
    title: 'الاستعداد للتعلم',
    dur: '5.96 ث',
    ar: 'هَلْ أَنْتَ مُسْتَعِدٌ لِلتَّعَلُّمِ؟ هَيَّ نَبْدَأُ!',
    en: "Are you ready to learn? Let's get started!",
    triggerEvent: 'عند فتح لوحة المهام اليومية، وزر الاستعداد في ترويسة المهام',
    uiLocation: 'لوحة المهام اليومية (Daily Tasks Board)',
  },
  {
    id: '04_english_intro',
    key: 'english_intro',
    num: 4,
    title: 'مدخل اللغة الإنجليزية',
    dur: '4.79 ث',
    ar: 'وَالآنَ، حَانَ وَقْتُ اللُّغَةِ الإِنْجِلِيزِيَّةِ!',
    en: "Now it's time for English!",
    triggerEvent: 'عند فتح مادة اللغة الإنجليزية (برج اللغات)',
    uiLocation: 'شريحة مدخل مادة اللغة الإنجليزية (BuildingActivityModal & Honey)',
  },
  {
    id: '05_english_explore',
    key: 'english_explore',
    num: 5,
    title: 'استكشاف الحروف والقراءة',
    dur: '5.73 ث',
    ar: 'هَيَّ نَكْتَشِفُ حُرُوفَنَا وَنَتَعَلَّمُ القِرَاءَةَ!',
    en: "Let's explore our letters and learn to read!",
    triggerEvent: 'زر استكشاف الحروف الإنجليزية والبدء بالتمارين',
    uiLocation: 'قسم الحروف الإنجليزية وقراءة الكلمات (English Section)',
  },
  {
    id: '06_quran_intro',
    key: 'quran_intro',
    num: 6,
    title: 'مدخل القرآن الكريم',
    dur: '5.14 ث',
    ar: 'وَالآنَ، مَوْعِدُنَا مَعَ القُرْآنِ الكَرِيمِ.',
    en: 'Now it\'s time for the Holy Quran.',
    triggerEvent: 'مقدمة إرشادية هادئة عند فتح قبة النور (قبل تلاوة المنشاوي)',
    uiLocation: 'مدخل مادة القرآن الكريم (دون أي مساس بتلاوة الشيخ المنشاوي)',
  },
  {
    id: '07_math_intro',
    key: 'math_intro',
    num: 7,
    title: 'مدخل الرياضيات',
    dur: '5.59 ث',
    ar: 'هَيَّ نَكْتَشِفُ الأَرْقَامَ وَنَتَعَلَّمُ الرِّيَاضِيَّاتِ!',
    en: "Let's explore numbers and learn math!",
    triggerEvent: 'عند فتح مادة الرياضيات (مدينة الأرقام)',
    uiLocation: 'مدخل مادة الحساب وتمارين الأرقام (Math Section)',
  },
  {
    id: '08_activity_success',
    key: 'activity_success',
    num: 8,
    title: 'التشجيع والنجاح',
    dur: '4.36 ث',
    ar: 'أَحْسَنْتَ، أَنْتَ بَطَلٌ!',
    en: "Well done, you're a star!",
    triggerEvent: 'عند الإجابة الصحيحة في الحساب أو مطابقة الحرف في الإنجليزية أو حل نشاط',
    uiLocation: 'تعزيز فوري في جميع الأنشطة والتمارين التفاعلية',
  },
  {
    id: '09_try_again',
    key: 'try_again',
    num: 9,
    title: 'المحاولة من جديد',
    dur: '6.52 ث',
    ar: 'لَا بَأْسَ، حَاوِلْ مَرَّةً أُخْرَى، أَنْتَ تَسْتَطِيعُ.',
    en: "That's okay, try again, you can do it!",
    triggerEvent: 'عند الخطأ في اختيار البطاقة أو الرقم، لتشجيع الطفل بلطف',
    uiLocation: 'تنبيه إعادة المحاولة في التمارين والأنشطة',
  },
  {
    id: '10_complete_activity',
    key: 'complete_activity',
    num: 10,
    title: 'إكمال النشاط',
    dur: '6.86 ث',
    ar: 'رَائِع، لَقَدْ أَكْمَلْتَ النَّشَاطَ بِنَجَاحٍ!',
    en: "Excellent, you've completed the activity!",
    triggerEvent: 'عند إنهاء نشاط تعليمي أو حل تمرين المادة بالكامل',
    uiLocation: 'شاشة إتمام النشاط في المباني ومادة التهجي',
  },
  {
    id: '11_submit_homework',
    key: 'submit_homework',
    num: 11,
    title: 'إرسال الواجب للمعلمة',
    dur: '7.30 ث',
    ar: 'أَحْسَنْتَ، أَرْسِلْ وَاجِبَكَ إِلَى مُعَلِّمَتِكْ.',
    en: 'Great job, send your homework to your teacher!',
    triggerEvent: 'زر إرشاد إرسال التسجيل الصوتي والواجب إلى المعلمة',
    uiLocation: 'قسم تسليم التسجيل الصوتي (نور البيان، القرآن، التهجي)',
  },
  {
    id: '12_teacher_approval',
    key: 'teacher_approval',
    num: 12,
    title: 'اعتماد المعلمة',
    dur: '5.70 ث',
    ar: 'تَمَّ اعْتِمَادُ إِجَابَتِكَ مِنَ المُعَلِّمَةِ.',
    en: 'Your answer has been approved by your teacher!',
    triggerEvent: 'إشعار اعتماد قراءة الطالب من المعلمة في الفصل',
    uiLocation: 'بطاقات المهام المعتمدة وشريط إشعارات الفصل',
  },
  {
    id: '13_complete_lesson',
    key: 'complete_lesson',
    num: 13,
    title: 'إكمال الدرس اليومي',
    dur: '6.46 ث',
    ar: 'مُبَارَك، لَقَدْ أَكْمَلْتَ دَرْسَكَ!',
    en: "Congratulations, you've completed your lesson!",
    triggerEvent: 'عند إكمال واجبات اليوم الدراسي الأربعة (إنجاز 100%)',
    uiLocation: 'بطاقة التهنئة اليومية ولوحة الواجبات المكتملة',
  },
  {
    id: '14_legend_progress',
    key: 'legend_progress',
    num: 14,
    title: 'شعار الأسطورة والتشجيع',
    dur: '8.24 ث',
    ar: 'أَنْتَ تَتَقَدَّمُ كُلَّ يَوْمٍ، وَتَصْنَعُ أُسْطُورَتَكَ!',
    en: "You're making progress every day and creating your legend!",
    triggerEvent: 'زر استماع الشعار في بطاقة الإنجازات والأوسمة والشهادة',
    uiLocation: 'قسم الأوسمة وبطاقة الأسطورة وشهادة التقدير',
  },
];

export interface VoiceTestingActor {
  role?: string;
  active?: boolean;
}

export function isSupervisorVoiceTestingAuthorized(
  actor?: VoiceTestingActor | null
): boolean {
  return Boolean(actor && actor.role === 'supervisor' && actor.active !== false);
}

interface VoiceTestingDrawerProps {
  isOpen: boolean;
  actor?: VoiceTestingActor | null;
  onClose: () => void;
}

export const VoiceTestingDrawer: React.FC<VoiceTestingDrawerProps> = ({
  isOpen,
  actor,
  onClose,
}) => {
  const [playingKey, setPlayingKey] = useState<string | null>(null);

  if (!isOpen) return null;

  const isAuthorized = isSupervisorVoiceTestingAuthorized(actor);

  const handleCloseDrawer = () => {
    audioService.stopAllSpeech();
    setPlayingKey(null);
    onClose();
  };

  if (!isAuthorized) {
    return (
      <div
        role="alert"
        aria-modal="true"
        data-testid="voice-testing-access-denied"
        aria-label="رفض الوصول إلى لوحة اختبار الأصوات"
        className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs"
      >
        <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl border border-rose-200 p-6 text-slate-800 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-base sm:text-lg font-extrabold text-rose-800 font-display">
              تم رفض الوصول إلى لوحة اختبار الأصوات
            </h2>
            <button
              type="button"
              onClick={handleCloseDrawer}
              aria-label="إغلاق"
              className="w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <p className="text-sm text-slate-600 leading-relaxed">
            لوحة اختبار أصوات المنصة متاحة لحساب المشرفة العامة الموثّق فقط، ولا يمكن فتحها من حسابات الطلاب أو المعلمات أو الزوار.
          </p>
          <div className="flex justify-end">
            <button
              type="button"
              onClick={handleCloseDrawer}
              className="px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
            >
              إغلاق
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handlePlayClip = (key: string) => {
    if (!isSupervisorVoiceTestingAuthorized(actor)) {
      return;
    }

    if (playingKey === key) {
      audioService.stopAllSpeech();
      setPlayingKey(null);
      return;
    }

    setPlayingKey(key);
    audioService.playCatalogClip(key, {
      mode: 'replace',
      onComplete: () => setPlayingKey(null),
      onError: () => setPlayingKey(null),
    });
  };

  const handleStopAll = () => {
    audioService.stopAllSpeech();
    setPlayingKey(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="نافذة تجربة واختبار التسجيلات الصوتية الأربعة عشر"
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-xs animate-in fade-in"
    >
      <div className="relative w-full max-w-4xl max-h-[92vh] bg-white rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden text-slate-800">
        {/* Drawer Header */}
        <div className="px-5 py-4 sm:px-6 sm:py-5 border-b border-slate-200 bg-slate-50 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-indigo-600 text-white flex items-center justify-center shadow-xs">
              <Headphones className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 font-display">
                منصة تجربة التسجيلات الصوتية (١٤ عبارة معتمدة)
              </h2>
              <p className="text-xs text-slate-500">
                تسجيلات فعلية نقية مرتبطة بمواضعها التفاعلية في الموقع
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {playingKey && (
              <button
                type="button"
                onClick={handleStopAll}
                className="px-3 py-1.5 rounded-xl bg-rose-50 text-rose-700 hover:bg-rose-100 text-xs font-bold transition-colors cursor-pointer flex items-center gap-1"
              >
                <Square className="w-3.5 h-3.5 fill-rose-600" />
                <span>إيقاف الصوت</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleCloseDrawer}
              aria-label="إغلاق"
              className="w-10 h-10 rounded-xl bg-slate-200 hover:bg-slate-300 text-slate-700 flex items-center justify-center transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Info Banner */}
        <div className="px-5 py-3 bg-indigo-50/60 border-b border-indigo-100 text-xs text-indigo-900 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-600 shrink-0" />
            <span>
              <strong>جميع العبارات الـ 14 مربوطة بنجاح:</strong> تعمل تلقائيًا عند أحداث الموقع ويمكن تشغيل كل عبارة بزر مباشر.
            </span>
          </div>
          <span className="font-bold text-emerald-700 bg-emerald-100/80 px-2.5 py-0.5 rounded-full text-[11px]">
            تلاوة المنشاوي لم تتغير ومحمية
          </span>
        </div>

        {/* Scrollable Clips List */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3.5">
          {APPROVED_SITE_VOICES.map((voice) => {
            const isPlaying = playingKey === voice.key;

            return (
              <div
                key={voice.key}
                className={`p-4 rounded-2xl border transition-all ${
                  isPlaying
                    ? 'border-indigo-500 bg-indigo-50/40 shadow-sm'
                    : 'border-slate-200 bg-slate-50/50 hover:bg-white hover:border-slate-300'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="w-6 h-6 rounded-full bg-indigo-100 text-indigo-800 text-xs font-bold flex items-center justify-center">
                        {voice.num}
                      </span>
                      <h3 className="font-bold text-slate-900 text-sm sm:text-base">
                        {voice.title}
                      </h3>
                      <code className="text-[11px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded font-mono">
                        {voice.key}
                      </code>
                      <span className="text-[11px] font-semibold text-slate-500 bg-white border border-slate-200 px-2 py-0.5 rounded-full">
                        ⏱️ {voice.dur}
                      </span>
                    </div>

                    <div className="space-y-0.5 pr-2 border-r-2 border-indigo-200">
                      <p className="text-sm font-bold text-slate-900 leading-relaxed font-arabic" dir="rtl">
                        {voice.ar}
                      </p>
                      <p className="text-xs text-indigo-700 font-medium tracking-wide">
                        {voice.en}
                      </p>
                    </div>

                    <div className="text-[11px] text-slate-500 pt-1 space-y-0.5">
                      <p>
                        <span className="font-bold text-slate-700">الحدث المبرمج:</span> {voice.triggerEvent}
                      </p>
                      <p>
                        <span className="font-bold text-slate-700">موضع الاستخدام:</span> {voice.uiLocation}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                    <button
                      type="button"
                      onClick={() => handlePlayClip(voice.key)}
                      aria-label={`تشغيل ${voice.title}`}
                      className={`min-h-[44px] px-4 py-2 rounded-xl text-xs sm:text-sm font-bold flex items-center gap-2 transition-all cursor-pointer shadow-xs active:scale-95 ${
                        isPlaying
                          ? 'bg-indigo-600 text-white hover:bg-indigo-700 ring-2 ring-indigo-300'
                          : 'bg-white border border-slate-300 text-slate-800 hover:bg-indigo-50 hover:border-indigo-300 hover:text-indigo-700'
                      }`}
                    >
                      {isPlaying ? (
                        <>
                          <Square className="w-4 h-4 fill-white" />
                          <span>إيقاف</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-4 h-4 text-indigo-600" />
                          <span>استماع للتسجيل</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Drawer Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between text-xs text-slate-500">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            <span>١٤ تسجيلًا فعليًا معتمدًا مربوطًا بنجاح في المنصة</span>
          </div>
          <button
            type="button"
            onClick={handleCloseDrawer}
            className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white font-bold transition-colors cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
