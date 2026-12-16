import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Compass,
  DoorOpen,
  LogOut,
  RotateCcw,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  BUILDINGS,
  BUILDING_LIST,
  CLASSROOMS,
  toArabicDigits,
} from '../data/academyData';
import { audioService } from '../services/audioService';
import type {
  AutoTaskSubmitResponse,
  ManualTaskSubmitRequest,
  ManualTaskSubmitResponse,
  RecordingUploadResponse,
} from '../services/apiClient';
import {
  type PendingLocalRecording,
  recordingService,
  type RecordingSubjectId,
} from '../services/recordingService';
import { CityEngine } from '../three/CityEngine';
import { BuildingPortal } from '../three/worldBuilder';
import {
  AvatarConfig,
  BuildingId,
  ClassroomId,
  EnglishAutoAnswerPayload,
  StudentRecord,
} from '../types/academy';
import { BuildingActivityModal } from './BuildingActivityModal';
import { DailyTasksModal } from './DailyTasksModal';
import { VirtualJoystick } from './VirtualJoystick';

type NoorSubmissionPayload = Extract<
  ManualTaskSubmitRequest,
  { subjectId: 'noor' }
>['submission'];
type QuranSubmissionPayload = Extract<
  ManualTaskSubmitRequest,
  { subjectId: 'quran' }
>['submission'];

interface StudentWorldViewProps {
  student: StudentRecord;
  onUpdateAvatar: (avatar: AvatarConfig) => void | Promise<void>;
  onSelectDay: (day: number) => void | Promise<void>;
  onSubmitAutoTask: (
    subjectId: 'english' | 'math',
    answer: EnglishAutoAnswerPayload | { number: number }
  ) => Promise<AutoTaskSubmitResponse>;
  onSubmitManualTask: (
    subjectId: 'noor' | 'quran',
    submission: NoorSubmissionPayload | QuranSubmissionPayload
  ) => Promise<ManualTaskSubmitResponse>;
  onUploadRecording: (
    subjectId: RecordingSubjectId,
    pending: PendingLocalRecording
  ) => Promise<RecordingUploadResponse>;
  onLogout: () => void;
}

export const StudentWorldView: React.FC<StudentWorldViewProps> = ({
  student,
  onUpdateAvatar,
  onSelectDay,
  onSubmitAutoTask,
  onSubmitManualTask,
  onUploadRecording,
  onLogout,
}) => {
  const canvasMountRef = useRef<HTMLDivElement>(null);
  const engineRef = useRef<CityEngine | null>(null);

  const [nearbyPortal, setNearbyPortal] = useState<BuildingPortal | null>(null);
  const [currentDistrict, setCurrentDistrict] = useState<string>('الساحة المركزية');
  const [activeBuilding, setActiveBuilding] = useState<BuildingId | null>(null);
  const [showDailyBoard, setShowDailyBoard] = useState(false);
  const [isMuted, setIsMuted] = useState<boolean>(() => audioService.getMuted());
  const [dockExpanded, setDockExpanded] = useState(true);
  const [webglError, setWebglError] = useState(false);
  const hasPlayedReadinessRef = useRef(false);

  useEffect(() => {
    setIsMuted(audioService.getMuted());
  }, []);

  useEffect(() => {
    hasPlayedReadinessRef.current = false;
  }, [student.id]);

  const handleOpenDailyBoard = () => {
    audioService.playClick();
    setShowDailyBoard(true);
    if (!hasPlayedReadinessRef.current) {
      hasPlayedReadinessRef.current = true;
      audioService.playCatalogClip('readiness_check', {
        dedupeWindowMs: 4000,
      });
    }
  };

  // Mount Three.js CityEngine once and keep callbacks reactive via ref/state setters
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    try {
      const engine = new CityEngine(
        container,
        student.avatar,
        student.classroomId,
        {
          onNearbyBuildingChange: (portal) => {
            setNearbyPortal(portal);
          },
          onBuildingClick: (bId) => {
            audioService.playClick();
            setActiveBuilding(bId);
          },
          onDistrictChange: (district) => {
            setCurrentDistrict(district);
          },
        }
      );
      engineRef.current = engine;

      const handleKeyEnter = (e: KeyboardEvent) => {
        if (e.code === 'KeyE' || e.code === 'Enter') {
          setNearbyPortal((current) => {
            if (current) {
              audioService.playClick();
              setActiveBuilding(current.id);
            }
            return current;
          });
        }
      };
      window.addEventListener('keydown', handleKeyEnter);

      return () => {
        window.removeEventListener('keydown', handleKeyEnter);
        engine.dispose();
        engineRef.current = null;
      };
    } catch {
      setWebglError(true);
    }
    // Intentionally initialize once per student session; avatar updates handled via updateAvatar below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [student.id]);

  // Sync live avatar changes to 3D character without recreating WebGL context
  useEffect(() => {
    engineRef.current?.updateAvatar(student.avatar);
  }, [student.avatar]);

  const handleToggleMute = () => {
    const next = !audioService.getMuted();
    audioService.setMuted(next);
    setIsMuted(audioService.getMuted());
  };

  const handleLogout = () => {
    recordingService.clearSessionResources();
    audioService.stopAll();
    onLogout();
  };

  const handleTeleportToBuilding = (bId: BuildingId) => {
    const b = BUILDINGS[bId];
    const [bx, bz] = b.position;
    engineRef.current?.teleportTo(bx, bz + 7.2);
    audioService.playClick();
  };

  const handleTeleportToDistrict = (cId: ClassroomId) => {
    const [dx, dz] = CLASSROOMS[cId].spawnPos;
    engineRef.current?.teleportTo(dx * 1.4, dz * 1.4);
    audioService.playClick();
  };

  const handleSubmitAutoAndCelebrate = async (
    subjectId: 'english' | 'math',
    answer: EnglishAutoAnswerPayload | { number: number }
  ): Promise<AutoTaskSubmitResponse> => {
    const response = await onSubmitAutoTask(subjectId, answer);
    if (response.approved) {
      engineRef.current?.triggerCelebration();
    }
    return response;
  };

  const handleSubmitManualAndCelebrate = async (
    subjectId: 'noor' | 'quran',
    submission: NoorSubmissionPayload | QuranSubmissionPayload
  ): Promise<ManualTaskSubmitResponse> => {
    const response = await onSubmitManualTask(subjectId, submission);
    if (response.submitted) {
      engineRef.current?.triggerCelebration();
    }
    return response;
  };

  const classroom = CLASSROOMS[student.classroomId];

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-sky-200 select-none">
      {/* Isolated WebGL Viewport Container */}
      <div ref={canvasMountRef} className="w-full h-full" />

      {webglError && (
        <div className="absolute inset-0 bg-sky-100 flex items-center justify-center p-6 text-center">
          <div className="max-w-md bg-white rounded-2xl p-6 border border-slate-200 shadow-lg">
            <h2 className="text-xl font-bold text-slate-900 mb-2">
              تعذّر تشغيل العرض ثلاثي الأبعاد
            </h2>
            <p className="text-sm text-slate-600 mb-4">
              يرجى التأكد من تفعيل تسريع الرسوميات في المتصفح أو تجربة متصفح حديث.
            </p>
            <button
              type="button"
              onClick={handleOpenDailyBoard}
              className="px-4 py-2.5 rounded-xl bg-amber-500 text-white font-bold text-sm"
            >
              فتح لوحة الواجبات
            </button>
          </div>
        </div>
      )}

      {/* Top Compact Bar (1 row, solid/crisp surface without backdrop-filter) */}
      <header className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between gap-3 pointer-events-none">
        <div className="pointer-events-auto bg-slate-900/90 text-white rounded-2xl px-4 py-2.5 flex items-center gap-4 border border-white/15 shadow-lg max-w-full overflow-x-auto">
          <div className="whitespace-nowrap shrink-0">
            <div className="text-sm font-extrabold font-display">
              {student.name}
            </div>
            <div className="text-xs text-slate-300">
              {classroom.name} ({classroom.grade}) · الموقع: {currentDistrict}
            </div>
          </div>

          <div className="h-6 w-px bg-white/15 shrink-0" />

          <div className="flex items-center gap-1.5 text-amber-400 font-bold text-sm whitespace-nowrap shrink-0 tabular-nums">
            <Star className="w-4 h-4 fill-amber-400" />
            <span>{toArabicDigits(student.stars)}</span>
          </div>

          <div className="text-xs text-sky-300 font-bold whitespace-nowrap shrink-0 tabular-nums">
            اليوم {toArabicDigits(student.currentDay)} / ١٠
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleOpenDailyBoard}
            className="px-3.5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs sm:text-sm flex items-center gap-2 shadow-lg cursor-pointer whitespace-nowrap"
          >
            <ClipboardList className="w-4 h-4" />
            <span className="hidden sm:inline">لوحة الواجبات</span>
          </button>

          <button
            type="button"
            onClick={handleToggleMute}
            aria-label={isMuted ? 'تشغيل الصوت' : 'كتم الصوت'}
            className="p-2.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 text-white border border-white/15 shadow-lg cursor-pointer"
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => engineRef.current?.resetCamera()}
            aria-label="إعادة ضبط الكاميرا"
            title="إعادة ضبط الكاميرا"
            className="p-2.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 text-white border border-white/15 shadow-lg cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={handleLogout}
            aria-label="تسجيل الخروج"
            className="p-2.5 rounded-xl bg-slate-900/90 hover:bg-rose-700 text-white border border-white/15 shadow-lg cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Proximity Portal Action Prompt */}
      {nearbyPortal && !activeBuilding && !showDailyBoard && (
        <div className="absolute top-20 sm:top-auto sm:bottom-28 left-1/2 -translate-x-1/2 z-20">
          <button
            type="button"
            onClick={() => {
              audioService.playClick();
              setActiveBuilding(nearbyPortal.id);
            }}
            className="px-5 py-3 sm:px-6 sm:py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-500 text-white font-extrabold text-sm sm:text-base shadow-xl border-2 border-white flex items-center gap-2.5 cursor-pointer whitespace-nowrap"
          >
            <DoorOpen className="w-5 h-5" />
            دخول {nearbyPortal.name}
          </button>
        </div>
      )}

      {/* Virtual Joystick & Mobile Touch Controls (Bottom Right) */}
      <div
        className={`absolute right-3 sm:right-4 z-20 transition-transform ${
          dockExpanded ? 'bottom-24 sm:bottom-24' : 'bottom-12 sm:bottom-14'
        }`}
      >
        <VirtualJoystick
          onMove={(x, y) => {
            engineRef.current?.setJoystick(x, y);
          }}
        />
      </div>

      {/* Collapsible Bottom Control & Quick Teleport Dock */}
      <div className="fixed bottom-2 sm:bottom-4 left-1/2 -translate-x-1/2 z-20 w-[96vw] md:w-auto max-w-[96vw] md:max-w-[94vw]">
        <div className="flex justify-center mb-1">
          <button
            type="button"
            onClick={() => setDockExpanded(!dockExpanded)}
            className="px-3.5 py-1 rounded-t-xl bg-slate-900/90 text-white text-xs font-bold border border-white/15 flex items-center gap-1.5 cursor-pointer"
          >
            {dockExpanded ? (
              <>
                <ChevronDown className="w-3.5 h-3.5" /> إخفاء شريط التنقل
              </>
            ) : (
              <>
                <ChevronUp className="w-3.5 h-3.5" /> إظهار المباني والتحكم
              </>
            )}
          </button>
        </div>

        {dockExpanded && (
          <div className="bg-slate-900/92 text-white rounded-2xl px-3 py-2.5 sm:px-4 sm:py-3 border border-white/15 shadow-xl flex flex-nowrap md:flex-wrap items-center justify-start md:justify-center gap-2 overflow-x-auto">
            <span className="hidden md:flex items-center gap-1.5 text-xs text-slate-300 pl-2 border-l border-white/15">
              <Compass className="w-4 h-4 text-amber-400" />
              الأسهم / WASD للحركة · اسحب لتدوير الكاميرا · اضغط على أي مبنى
            </span>

            {BUILDING_LIST.map((b) => (
              <button
                key={b.id}
                type="button"
                onClick={() => handleTeleportToBuilding(b.id)}
                className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-amber-500 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {b.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Daily Homework Modal */}
      {showDailyBoard && (
        <DailyTasksModal
          student={student}
          onSelectDay={onSelectDay}
          onTeleportToBuilding={handleTeleportToBuilding}
          onClose={() => setShowDailyBoard(false)}
        />
      )}

      {/* Building Activity Modal */}
      {activeBuilding && (
        <BuildingActivityModal
          buildingId={activeBuilding}
          student={student}
          onUpdateAvatar={onUpdateAvatar}
          onSubmitAutoTask={handleSubmitAutoAndCelebrate}
          onSubmitManualTask={handleSubmitManualAndCelebrate}
          onUploadRecording={onUploadRecording}
          onTeleportToDistrict={handleTeleportToDistrict}
          onTeleportToBuilding={handleTeleportToBuilding}
          onSelectDay={onSelectDay}
          onClose={() => setActiveBuilding(null)}
        />
      )}
    </div>
  );
};
