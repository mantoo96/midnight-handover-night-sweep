import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent as ReactMouseEvent,
} from 'react';
import {
  defaultLevel,
  levels,
  type BoardSide,
  type Hotspot,
  type Language,
  type Level,
} from './data/levels';
import { isScoreChange, readBestScore, readLanguage, recordScore, restoreSharedBest, retryPendingBest, saveLanguage, type RecordBadge } from './storage';
import { startRoundClock } from './roundClock';

type Screen = 'start' | 'game' | 'result';
type Outcome = 'success' | 'timeout';
type Feedback = { type: 'hit'; spot: Hotspot } | { type: 'miss'; penalty: number } | { type: 'finish' };
type PhotoState = 'loading' | 'ready' | 'error';

type UiCopy = {
  offline: string;
  round: (number: string, total: string) => string;
  footerDate: string;
  footerData: string;
  startEyebrow: string;
  titleLead: string;
  missionLabel: string;
  missionTarget: string;
  missionTargetDetail: string;
  missionTime: (seconds: number) => string;
  missionTimeDetail: string;
  chooseScene: string;
  scenesOpen: (count: number) => string;
  startButton: string;
  keyboardStart: string;
  personalBest: string;
  noScore: string;
  archive: string;
  previewDate: string;
  previewPrivate: string;
  pendingReview: string;
  gameEyebrow: string;
  gameTitle: string;
  gameMeta: string;
  gameMetaDetail: string;
  remainingTime: string;
  anomalyClues: string;
  currentScore: string;
  errors: (count: number) => string;
  boardInstruction: string;
  clickHotspot: string;
  missPenalty: string;
  foundBonus: (points: number) => string;
  handover: string;
  anomalyLog: string;
  clueIntro: string;
  unconfirmed: string;
  searchClue: string;
  found: string;
  hint: string;
  hintDetail: string;
  finishFeedback: string;
  foundFeedback: (clue: string) => string;
  missFeedback: (points: number) => string;
  resultSuccessEyebrow: string;
  resultTimeoutEyebrow: string;
  resultSuccessTitle: string;
  resultTimeoutTitle: string;
  resultSuccessSubtitle: string;
  resultTimeoutSubtitle: string;
  scoreLabel: string;
  points: string;
  rankAce: string;
  rankReliable: string;
  rankTrainee: string;
  rankReview: string;
  summary: string;
  archived: string;
  pending: string;
  foundClues: string;
  timeUsed: string;
  errorCount: string;
  bestScore: string;
  newRecord: string;
  replay: string;
  home: string;
  keyboardReplay: string;
  nextLevel: (location: string) => string;
  restartSequence: (location: string) => string;
  confirmed: string;
  clueMissed: string;
};

const UI_COPY: Record<Language, UiCopy> = {
  zh: {
    offline: '离线可玩',
    round: (number, total) => `第 ${number} / ${total} 关`,
    footerDate: '夜班记录 · 2026.10.31',
    footerData: '午夜巡查 · 鬼屋档案室',
    startEyebrow: '夜班巡查 · 现场档案',
    titleLead: '今晚，谁动过',
    missionLabel: '本关目标',
    missionTarget: '找出 3 处异常',
    missionTargetDetail: '两张照片里藏着三条访客线索',
    missionTime: (seconds) => `限时 ${seconds} 秒`,
    missionTimeDetail: '每次误点会扣除 25 分',
    chooseScene: '选择现场',
    scenesOpen: (count) => `${count} 个场景已开放`,
    startButton: '开始巡查',
    keyboardStart: '或 开始',
    personalBest: '最高通关分',
    noScore: '—',
    archive: '现场照片 / ARCHIVE',
    previewDate: 'OCT 31 · 00:05',
    previewPrivate: '仅供夜班人员查看',
    pendingReview: '待核验',
    gameEyebrow: '正在巡查',
    gameTitle: '找出午夜留下的痕迹',
    gameMeta: '点击任意一张照片中的不同之处',
    gameMetaDetail: '找到全部线索即可完成交接',
    remainingTime: '剩余时间',
    anomalyClues: '异常线索',
    currentScore: '当前分数',
    errors: (count) => `误点 ${count} 次`,
    boardInstruction: '两张照片的拍摄时间相差 10 分钟',
    clickHotspot: '点击热点确认',
    missPenalty: '误点扣 25 分',
    foundBonus: (points) => `每找到一处 +${points}`,
    handover: '交接单',
    anomalyLog: '异常记录',
    clueIntro: '找到画面里的异常，它们会自动记录在这里。',
    unconfirmed: '未确认的异常',
    searchClue: '在照片中寻找线索',
    found: '已找到',
    hint: '提示',
    hintDetail: '点任一张照片都能记录线索，同一处只计一次分。',
    finishFeedback: '三处异常已确认，交接单正在封存…',
    foundFeedback: (clue) => `找到线索：${clue}`,
    missFeedback: (points) => points ? `没有异常，扣 ${points} 分` : '没有异常',
    resultSuccessEyebrow: '夜班记录已更新',
    resultTimeoutEyebrow: '夜班记录已更新',
    resultSuccessTitle: '交接完成',
    resultTimeoutTitle: '天亮前还差一点',
    resultSuccessSubtitle: '三处异常都已记录，午夜访客留下的路线清晰了。',
    resultTimeoutSubtitle: '时间到了。把漏掉的线索记下来，再巡查一次吧。',
    scoreLabel: '本次得分',
    points: 'PTS',
    rankAce: '午夜王牌',
    rankReliable: '可靠巡查员',
    rankTrainee: '见习夜班员',
    rankReview: '需要复盘',
    summary: '巡查摘要',
    archived: '已封存',
    pending: '待补录',
    foundClues: '已发现线索',
    timeUsed: '本次用时',
    errorCount: '误点次数',
    bestScore: '最高通关分',
    newRecord: '新纪录',
    replay: '再巡查一次',
    home: '返回门厅',
    keyboardReplay: '重新开始',
    nextLevel: (location) => `进入下一关 · ${location}`,
    restartSequence: (location) => `从第一关开始 · ${location}`,
    confirmed: '已确认',
    clueMissed: '本次未能确认',
  },
  en: {
    offline: 'PLAYABLE OFFLINE',
    round: (number, total) => `CASE ${number} / ${total}`,
    footerDate: 'NIGHT LOG · 2026.10.31',
    footerData: 'MIDNIGHT HANDOVER · FIELD ARCHIVE',
    startEyebrow: 'NIGHT SHIFT · FIELD ARCHIVE',
    titleLead: 'What changed in the',
    missionLabel: 'MISSION',
    missionTarget: 'Find 3 anomalies',
    missionTargetDetail: 'Three visitor clues are hidden in both photos',
    missionTime: (seconds) => `${seconds} seconds`,
    missionTimeDetail: 'Each wrong click costs 25 points',
    chooseScene: 'SELECT A SCENE',
    scenesOpen: (count) => `${count} SCENES OPEN`,
    startButton: 'Start sweep',
    keyboardStart: 'or start',
    personalBest: 'BEST COMPLETED SWEEP',
    noScore: '—',
    archive: 'FIELD PHOTOS / ARCHIVE',
    previewDate: 'OCT 31 · 00:05',
    previewPrivate: 'NIGHT SHIFT EYES ONLY',
    pendingReview: 'PENDING\nREVIEW',
    gameEyebrow: 'SWEEP IN PROGRESS',
    gameTitle: 'Trace what midnight left behind',
    gameMeta: 'Click an anomaly in either photo',
    gameMetaDetail: 'Confirm every clue to close the handover',
    remainingTime: 'TIME LEFT',
    anomalyClues: 'CLUES',
    currentScore: 'CURRENT SCORE',
    errors: (count) => `${count} wrong`,
    boardInstruction: 'The photos were taken ten minutes apart',
    clickHotspot: 'click to confirm',
    missPenalty: 'wrong click −25',
    foundBonus: (points) => `each clue +${points}`,
    handover: 'HANDOVER',
    anomalyLog: 'ANOMALY LOG',
    clueIntro: 'Confirmed anomalies are recorded here automatically.',
    unconfirmed: 'Unconfirmed anomaly',
    searchClue: 'Search both photos',
    found: 'FOUND',
    hint: 'NOTE',
    hintDetail: 'Use either photo. Each difference counts once.',
    finishFeedback: 'All three anomalies confirmed. Sealing the handover…',
    foundFeedback: (clue) => `Clue found: ${clue}`,
    missFeedback: (points) => points ? `No anomaly here. −${points} points` : 'No anomaly here.',
    resultSuccessEyebrow: 'NIGHT LOG UPDATED',
    resultTimeoutEyebrow: 'NIGHT LOG UPDATED',
    resultSuccessTitle: 'Handover complete',
    resultTimeoutTitle: 'Almost, before dawn',
    resultSuccessSubtitle: 'All three anomalies are logged. The visitor’s route is clear.',
    resultTimeoutSubtitle: 'Time is up. Keep the missed clues in mind and sweep again.',
    scoreLabel: 'FINAL SCORE',
    points: 'PTS',
    rankAce: 'MIDNIGHT ACE',
    rankReliable: 'RELIABLE SWEEPER',
    rankTrainee: 'NIGHT SHIFT TRAINEE',
    rankReview: 'REVIEW REQUIRED',
    summary: 'SWEEP SUMMARY',
    archived: 'ARCHIVED',
    pending: 'TO BE LOGGED',
    foundClues: 'CLUES FOUND',
    timeUsed: 'TIME USED',
    errorCount: 'WRONG CLICKS',
    bestScore: 'BEST COMPLETED SWEEP',
    newRecord: 'NEW RECORD',
    replay: 'Sweep again',
    home: 'Back to lobby',
    keyboardReplay: 'restart',
    nextLevel: (location) => `Continue · ${location}`,
    restartSequence: (location) => `Restart sequence · ${location}`,
    confirmed: 'confirmed',
    clueMissed: 'Not confirmed this round',
  },
};

const HOTSPOT_BONUS = 120;
const MISS_PENALTY = 25;
const TIME_BONUS = 10;

function formatTime(seconds: number) {
  return `${String(Math.max(seconds, 0)).padStart(2, '0')}s`;
}

function hotspotStyle(spot: Hotspot): CSSProperties {
  return {
    left: `${(spot.x / 480) * 100}%`,
    top: `${(spot.y / 320) * 100}%`,
    width: `${((spot.radius * 2) / 480) * 100}%`,
    height: `${((spot.radius * 2) / 320) * 100}%`,
  };
}

function App() {
  const [screen, setScreen] = useState<Screen>('start');
  const [outcome, setOutcome] = useState<Outcome>('success');
  const [foundIds, setFoundIds] = useState<string[]>([]);
  const [score, setScore] = useState(0);
  const [errors, setErrors] = useState(0);
  const [timeLeft, setTimeLeft] = useState(defaultLevel.timeLimit);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [missedSide, setMissedSide] = useState<BoardSide | null>(null);
  const [bestScore, setBestScore] = useState(readBestScore);
  const [recordBadge, setRecordBadge] = useState<RecordBadge>(null);
  const [photos, setPhotos] = useState<PhotoState>('loading');
  const [roundNumber, setRoundNumber] = useState(0);
  const [selectedLevelId, setSelectedLevelId] = useState(defaultLevel.id);
  const [language, setLanguage] = useState<Language>(readLanguage);

  const activeLevel = useMemo(
    () => levels.find((candidate) => candidate.id === selectedLevelId) ?? defaultLevel,
    [selectedLevelId],
  );
  const activeLevelIndex = Math.max(0, levels.findIndex((candidate) => candidate.id === activeLevel.id));
  const nextLevel = levels[(activeLevelIndex + 1) % levels.length];
  const isLastLevel = activeLevelIndex === levels.length - 1;
  const copy = UI_COPY[language];

  useEffect(() => {
    document.documentElement.lang = language === 'en' ? 'en' : 'zh-CN';
    document.title = language === 'en'
      ? 'Midnight Handover · Night Sweep'
      : '鬼屋交接班 · 午夜巡查';
  }, [language]);

  const foundRef = useRef<Set<string>>(new Set());
  const scoreRef = useRef(0);
  const bestRef = useRef(bestScore);
  const roundIdRef = useRef(0);
  const clockRef = useRef<ReturnType<typeof startRoundClock> | null>(null);
  const loadedSides = useRef(new Set<BoardSide>());
  const mainRef = useRef<HTMLElement>(null);
  const previousPage = useRef('start');
  const roundFinishedRef = useRef(false);
  const feedbackTimerRef = useRef<number | undefined>(undefined);
  const finishTimerRef = useRef<number | undefined>(undefined);
  const missTimerRef = useRef<number | undefined>(undefined);

  const clearTimers = useCallback(() => {
    window.clearTimeout(feedbackTimerRef.current);
    window.clearTimeout(finishTimerRef.current);
    window.clearTimeout(missTimerRef.current);
  }, []);

  const updateBest = useCallback((value: number) => {
    bestRef.current = Math.max(bestRef.current, value);
    setBestScore(bestRef.current);
  }, []);

  useEffect(() => {
    let mounted = true;
    const restore = () => {
      retryPendingBest();
      void restoreSharedBest().then(value => { if (mounted) updateBest(value); });
    };
    const refresh = (event: StorageEvent) => {
      if (isScoreChange(event.key)) updateBest(readBestScore());
    };
    restore();
    window.addEventListener('storage', refresh);
    window.addEventListener('focus', restore);
    window.addEventListener('pagehide', retryPendingBest);
    return () => {
      mounted = false;
      window.removeEventListener('storage', refresh);
      window.removeEventListener('focus', restore);
      window.removeEventListener('pagehide', retryPendingBest);
    };
  }, [updateBest]);

  useLayoutEffect(() => {
    const page = screen === 'game' ? `game-${roundNumber}` : screen;
    if (previousPage.current === page) return;
    previousPage.current = page;
    mainRef.current?.querySelector('h1')?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }, [screen, roundNumber]);

  const finishRound = useCallback(
    (nextOutcome: Outcome, finalScore: number) => {
      if (roundFinishedRef.current) return;
      roundFinishedRef.current = true;
      clockRef.current = null;
      clearTimers();
      scoreRef.current = finalScore;
      setScore(finalScore);
      setOutcome(nextOutcome);
      if (nextOutcome === 'success') {
        const finishedId = roundIdRef.current;
        const { best, confirmation } = recordScore(finalScore, bestRef.current);
        updateBest(best);
        void confirmation.then(result => {
          updateBest(result.best);
          if (roundIdRef.current === finishedId) setRecordBadge(result.badge);
        });
        setFeedback({ type: 'finish' });
        finishTimerRef.current = window.setTimeout(() => {
          setFeedback(null);
          setScreen('result');
        }, 720);
      } else {
        setFeedback(null);
        setScreen('result');
      }
    },
    [clearTimers, updateBest],
  );

  const beginLevel = useCallback((levelId: string) => {
    const selectedLevel = levels.find((candidate) => candidate.id === levelId) ?? defaultLevel;
    clearTimers();
    setSelectedLevelId(selectedLevel.id);
    foundRef.current = new Set();
    scoreRef.current = 0;
    clockRef.current = null;
    loadedSides.current.clear();
    setPhotos('loading');
    setRecordBadge(null);
    roundFinishedRef.current = false;
    setFoundIds([]);
    setScore(0);
    setErrors(0);
    setTimeLeft(selectedLevel.timeLimit);
    setFeedback(null);
    setMissedSide(null);
    setRoundNumber(++roundIdRef.current);
    setScreen('game');
  }, [clearTimers]);

  const startGame = useCallback(() => {
    beginLevel(activeLevel.id);
  }, [activeLevel.id, beginLevel]);

  const goHome = useCallback(() => {
    clearTimers();
    roundFinishedRef.current = true;
    clockRef.current = null;
    setFeedback(null);
    setMissedSide(null);
    setScreen('start');
  }, [clearTimers]);

  const goToNextLevel = useCallback(() => {
    beginLevel(nextLevel.id);
  }, [beginLevel, nextLevel.id]);

  const toggleLanguage = useCallback(() => {
    const next = language === 'zh' ? 'en' : 'zh';
    setLanguage(next);
    saveLanguage(next);
  }, [language]);

  const photoLoaded = (side: BoardSide) => {
    if (roundNumber !== roundIdRef.current || roundFinishedRef.current || photos !== 'loading' || clockRef.current !== null) return;
    loadedSides.current.add(side);
    if (loadedSides.current.size === 2) {
      clockRef.current = startRoundClock(activeLevel.timeLimit, document.hidden);
      setPhotos('ready');
    }
  };

  const syncClock = useCallback((suspended?: boolean) => {
    if (!clockRef.current || roundFinishedRef.current) return null;
    const milliseconds = clockRef.current(suspended);
    setTimeLeft(Math.ceil(milliseconds / 1000));
    if (milliseconds === 0) {
      finishRound('timeout', scoreRef.current);
      return null;
    }
    return milliseconds;
  }, [finishRound]);

  const showFeedback = useCallback((nextFeedback: Feedback) => {
    window.clearTimeout(feedbackTimerRef.current);
    setFeedback(nextFeedback);
    feedbackTimerRef.current = window.setTimeout(() => setFeedback(null), 1300);
  }, []);

  const handleHotspot = useCallback(
    (spot: Hotspot, event: ReactMouseEvent<HTMLButtonElement>) => {
      event.stopPropagation();
      const milliseconds = syncClock();
      if (milliseconds === null || foundRef.current.has(spot.id)) return;

      const nextFound = new Set(foundRef.current);
      nextFound.add(spot.id);
      foundRef.current = nextFound;
      setFoundIds(Array.from(nextFound));

      const nextScore = scoreRef.current + HOTSPOT_BONUS;
      scoreRef.current = nextScore;
      setScore(nextScore);

      if (nextFound.size === activeLevel.hotspots.length) {
        finishRound('success', nextScore + Math.ceil(milliseconds / 1000) * TIME_BONUS);
        return;
      }

      showFeedback({ type: 'hit', spot });
    },
    [activeLevel.hotspots.length, finishRound, showFeedback, syncClock],
  );

  const handleBoardMiss = useCallback(
    (side: BoardSide) => {
      if (syncClock() === null) return;
      const penalty = Math.min(scoreRef.current, MISS_PENALTY);
      const nextScore = scoreRef.current - penalty;
      scoreRef.current = nextScore;
      setScore(nextScore);
      setErrors((previous) => previous + 1);
      setMissedSide(side);
      showFeedback({ type: 'miss', penalty });
      if (missTimerRef.current) window.clearTimeout(missTimerRef.current);
      missTimerRef.current = window.setTimeout(() => setMissedSide(null), 420);
    },
    [showFeedback, syncClock],
  );

  useEffect(() => {
    if (screen !== 'game' || photos !== 'ready') return;
    let timer: number;
    const tick = (suspended?: boolean) => {
      window.clearTimeout(timer);
      const milliseconds = syncClock(suspended);
      if (milliseconds !== null) timer = window.setTimeout(tick, Math.ceil(milliseconds % 1000 || 1000));
    };
    const onVisibility = () => tick(document.hidden);
    const onSuspend = () => tick(true);
    onVisibility();
    window.addEventListener('pageshow', onVisibility);
    window.addEventListener('pagehide', onSuspend);
    document.addEventListener('visibilitychange', onVisibility);
    document.addEventListener('freeze', onSuspend);
    document.addEventListener('resume', onVisibility);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('pageshow', onVisibility);
      window.removeEventListener('pagehide', onSuspend);
      document.removeEventListener('visibilitychange', onVisibility);
      document.removeEventListener('freeze', onSuspend);
      document.removeEventListener('resume', onVisibility);
    };
  }, [screen, roundNumber, photos, syncClock]);

  useEffect(() => {
    const handleKeyboard = (event: KeyboardEvent) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      if (event.defaultPrevented || event.repeat || event.isComposing || event.ctrlKey || event.altKey || event.metaKey) return;
      if (event.target instanceof Element && event.target.closest('button, a[href], input, select, textarea, [contenteditable]:not([contenteditable="false"]), [role="button"]')) return;
      if (screen === 'start' || screen === 'result') {
        event.preventDefault();
        startGame();
      }
    };
    window.addEventListener('keydown', handleKeyboard);
    return () => window.removeEventListener('keydown', handleKeyboard);
  }, [screen, startGame]);

  useEffect(() => () => clearTimers(), [clearTimers]);

  return (
    <div className="app-shell">
      <div className="ambient-glow ambient-glow-left" aria-hidden="true" />
      <div className="ambient-glow ambient-glow-right" aria-hidden="true" />
      <div className="grain" aria-hidden="true" />

      <header className="site-header">
        <button className="brand" type="button" onClick={goHome}>
          <span className="brand-seal" aria-hidden="true">
            <svg viewBox="0 0 42 42" role="presentation">
              <path d="M21 4 36 12.5v17L21 38 6 29.5v-17L21 4Z" />
              <path d="M13.5 24.5c2.1-4.3 4.6-6.4 7.5-6.4s5.4 2.1 7.5 6.4" />
              <circle cx="16.5" cy="18" r="1.8" />
              <circle cx="25.5" cy="18" r="1.8" />
            </svg>
          </span>
          <span>
            <strong>{language === 'en' ? 'Midnight Handover' : '鬼屋交接班'}</strong>
            <small>MIDNIGHT HANDOVER</small>
          </span>
        </button>
        <div className="header-actions">
          <button
            className="language-toggle"
            type="button"
            onClick={toggleLanguage}
            aria-label={language === 'zh' ? 'Switch to English' : '切换到中文'}
          >
            <span className={language === 'zh' ? 'language-active' : ''}>中</span>
            <i>/</i>
            <span className={language === 'en' ? 'language-active' : ''}>EN</span>
          </button>
          <div className="header-status">
          <span className="status-dot" aria-hidden="true" />
          <span>{copy.offline}</span>
          <span className="status-divider" aria-hidden="true" />
          <span>{copy.round(String(activeLevelIndex + 1).padStart(2, '0'), String(levels.length).padStart(2, '0'))}</span>
          </div>
        </div>
      </header>

      <main className="main-content" ref={mainRef}>
        {screen === 'start' && (
          <StartScreen
            level={activeLevel}
            levels={levels}
            bestScore={bestScore}
            onSelectLevel={setSelectedLevelId}
            onStart={startGame}
            language={language}
          />
        )}

        {screen === 'game' && (
          <GameScreen
            key={roundNumber}
            level={activeLevel}
            language={language}
            foundIds={foundIds}
            score={score}
            errors={errors}
            timeLeft={timeLeft}
            photos={photos}
            onPhotoLoad={photoLoaded}
            onPhotoError={() => { clockRef.current = null; setPhotos('error'); }}
            onRetry={startGame}
            feedback={feedback}
            missedSide={missedSide}
            onBoardMiss={handleBoardMiss}
            onHotspot={handleHotspot}
          />
        )}

        {screen === 'result' && (
          <ResultScreen
            level={activeLevel}
            language={language}
            outcome={outcome}
            score={score}
            bestScore={bestScore}
            recordBadge={recordBadge}
            errors={errors}
            timeUsed={activeLevel.timeLimit - timeLeft}
            foundIds={foundIds}
            onReplay={startGame}
            onHome={goHome}
            nextLevel={nextLevel}
            isLastLevel={isLastLevel}
            onNextLevel={goToNextLevel}
          />
        )}
      </main>

      <footer className="site-footer">
        <span>{copy.footerDate}</span>
        <span>{copy.footerData}</span>
      </footer>
    </div>
  );
}

function StartScreen({
  level,
  levels,
  bestScore,
  onSelectLevel,
  onStart,
  language,
}: {
  level: Level;
  levels: Level[];
  bestScore: number;
  onSelectLevel: (levelId: string) => void;
  onStart: () => void;
  language: Language;
}) {
  const copy = UI_COPY[language];
  const location = language === 'en' ? level.locationEn : level.location;
  return (
    <section className="start-screen" aria-labelledby="start-title">
      <div className="start-copy">
        <div className="eyebrow"><span>✦</span> {copy.startEyebrow}</div>
        <h1 id="start-title" tabIndex={-1}>
          {copy.titleLead}
          <span>{location}{language === 'en' ? '?' : '？'}</span>
        </h1>
        <p className="start-lede">{language === 'en' ? level.hookEn : level.hook}</p>

        <div className="mission-card">
          <div className="mission-card-header">
            <span className="label-caps">{copy.missionLabel}</span>
            <span className="case-number">{level.code}</span>
          </div>
          <div className="mission-items">
            <div className="mission-item">
              <span className="mission-icon">◎</span>
              <span><b>{copy.missionTarget}</b><small>{copy.missionTargetDetail}</small></span>
            </div>
            <div className="mission-item">
              <span className="mission-icon">◷</span>
              <span><b>{copy.missionTime(level.timeLimit)}</b><small>{copy.missionTimeDetail}</small></span>
            </div>
          </div>
        </div>

        <div className="level-picker" aria-label={copy.chooseScene}>
          <div className="level-picker-heading"><span className="label-caps">{copy.chooseScene}</span><span>{copy.scenesOpen(levels.length)}</span></div>
          <div className="level-picker-list">
            {levels.map((candidate, index) => (
              <button
                className={`level-option ${candidate.id === level.id ? 'level-option-active' : ''}`}
                key={candidate.id}
                type="button"
                onClick={() => onSelectLevel(candidate.id)}
                aria-pressed={candidate.id === level.id}
              >
                <span className="level-option-number">0{index + 1}</span>
                <span className="level-option-copy"><strong>{language === 'en' ? candidate.locationEn : candidate.location}</strong><small>{language === 'en' ? candidate.difficultyEn : candidate.difficulty}</small></span>
                <span className="level-option-time">{candidate.timeLimit}s</span>
              </button>
            ))}
          </div>
        </div>

        <div className="start-actions">
          <button className="primary-button start-button" type="button" onClick={onStart}>
            <span>{copy.startButton}</span>
            <span className="button-arrow" aria-hidden="true">↗</span>
          </button>
          <span className="keyboard-hint"><kbd>Enter</kbd> / <kbd>Space</kbd> {copy.keyboardStart}</span>
        </div>

        <div className="personal-best">
          <span className="best-star" aria-hidden="true">✦</span>
          <span>{copy.personalBest}</span>
          <strong>{bestScore > 0 ? bestScore : copy.noScore}</strong>
          {import.meta.env.PROD && window.location.protocol !== 'file:' &&
            <a className="offline-download" href="./offline.html" download="Midnight-Handover.html">
              {language === 'en' ? 'Download offline edition' : '保存离线试玩版'} ↓
            </a>}
        </div>
      </div>

      <div className="start-preview" aria-label={copy.archive}>
        <div className="preview-topline">
          <span className="label-caps">{copy.archive}</span>
          <span className="preview-date">{copy.previewDate}</span>
        </div>
        <div className="preview-stage">
          <div className="preview-photo preview-photo-before">
            <img src={level.images.before} alt={`${language === 'en' ? level.beforeLabelEn : level.beforeLabel} · ${location}`} />
            <span className="photo-caption">23:55</span>
          </div>
          <div className="preview-photo preview-photo-after">
            <img src={level.images.after} alt={`${language === 'en' ? level.afterLabelEn : level.afterLabel} · ${location}`} />
            <span className="photo-caption">00:05</span>
          </div>
          <div className="preview-connector" aria-hidden="true">↔</div>
        </div>
        <div className="preview-bottomline">
          <span><i className="tiny-dot" /> {language === 'en' ? level.titleEn : level.title}</span>
          <span>{copy.previewPrivate}</span>
        </div>
        <div className="stamp" aria-hidden="true">
          {copy.pendingReview.split('\n').map((line) => <span key={line}>{line}</span>)}
        </div>
      </div>
    </section>
  );
}

type GameScreenProps = {
  level: Level;
  language: Language;
  foundIds: string[];
  score: number;
  errors: number;
  timeLeft: number;
  photos: PhotoState;
  onPhotoLoad: (side: BoardSide) => void;
  onPhotoError: () => void;
  onRetry: () => void;
  feedback: Feedback | null;
  missedSide: BoardSide | null;
  onBoardMiss: (side: BoardSide) => void;
  onHotspot: (spot: Hotspot, event: ReactMouseEvent<HTMLButtonElement>) => void;
};

function GameScreen({
  level,
  language,
  foundIds,
  score,
  errors,
  timeLeft,
  photos,
  onPhotoLoad,
  onPhotoError,
  onRetry,
  feedback,
  missedSide,
  onBoardMiss,
  onHotspot,
}: GameScreenProps) {
  const copy = UI_COPY[language];
  const [hintSpot, setHintSpot] = useState<Hotspot | null>(null);
  const nextClue = level.hotspots.find(spot => !foundIds.includes(spot.id));
  const beforeLabel = language === 'en' ? level.beforeLabelEn : level.beforeLabel;
  const afterLabel = language === 'en' ? level.afterLabelEn : level.afterLabel;
  const timerUrgent = timeLeft <= 10;
  const progress = (foundIds.length / level.hotspots.length) * 100;
  const feedbackText = feedback?.type === 'hit' ? copy.foundFeedback(language === 'en' ? feedback.spot.clueEn : feedback.spot.clue)
    : feedback?.type === 'miss' ? copy.missFeedback(feedback.penalty) : copy.finishFeedback;

  return (
    <section className="game-screen" aria-labelledby="game-title">
      <div className="game-heading-row">
        <div>
          <div className="eyebrow"><span>✦</span> {copy.gameEyebrow} · {language === 'en' ? level.locationEn : level.location} · {level.code}</div>
          <h1 id="game-title" tabIndex={-1}>{copy.gameTitle}</h1>
        </div>
        <div className="game-meta-note">{copy.gameMeta}<br /><span>{copy.gameMetaDetail}</span></div>
      </div>

      <div className="game-stats" aria-label={copy.gameTitle}>
        <div className={`timer-stat ${timerUrgent ? 'timer-urgent' : ''}`}>
          <span className="stat-icon" aria-hidden="true">◷</span>
          <span><small>{copy.remainingTime}</small><strong>{photos === 'ready' ? formatTime(timeLeft) : '—'}</strong></span>
        </div>
        <div className="progress-stat">
          <div className="progress-label"><span>{copy.anomalyClues}</span><strong>{foundIds.length} / {level.hotspots.length}</strong></div>
          <div className="progress-track"><span style={{ width: `${progress}%` }} /></div>
        </div>
        <div className="score-stat">
          <span><small>{copy.currentScore}</small><strong>{score}</strong></span>
          <span className="score-delta">{copy.errors(errors)}</span>
        </div>
      </div>

      <div className="game-layout">
        <div className="boards-panel">
          {photos !== 'ready' && (
            <div className="photo-status" role="status">
              {photos === 'loading'
                ? (language === 'en' ? 'Loading both photos…' : '正在载入两张现场照片…')
                : (language === 'en' ? 'The photos could not be opened. The clock has not started.' : '照片未能打开，倒计时尚未开始。')}
              {photos === 'error' && <button className="secondary-button" onClick={onRetry}>{language === 'en' ? 'Retry' : '重新载入'}</button>}
            </div>
          )}
          <div className="board-toolbar">
            <div className="board-instruction"><span className="instruction-line" /> {copy.boardInstruction}</div>
            <button type="button" className="hint-button" disabled={photos !== 'ready' || !nextClue || !!hintSpot}
              onClick={() => nextClue && setHintSpot(nextClue)}>
              {hintSpot ? (language === 'en' ? 'Hint used' : '本关提示已用') : (language === 'en' ? 'One free hint' : '看一条免费提示')}
            </button>
          </div>
          <div role="status" className="hint-region">{hintSpot &&
            <p className="field-hint"><strong>{language === 'en' ? 'SHIFT NOTE' : '夜班笔记'}</strong>{language === 'en' ? hintSpot.hintEn : hintSpot.hint}</p>}
          </div>
          <div className="scene-grid">
            <SceneCard
              level={level}
              language={language}
              side="before"
              ready={photos === 'ready'}
              onLoad={onPhotoLoad}
              onError={onPhotoError}
              label={beforeLabel}
              image={level.images.before}
              foundIds={foundIds}
              missed={missedSide === 'before'}
              onBoardMiss={onBoardMiss}
              onHotspot={onHotspot}
            />
            <SceneCard
              level={level}
              language={language}
              side="after"
              ready={photos === 'ready'}
              onLoad={onPhotoLoad}
              onError={onPhotoError}
              label={afterLabel}
              image={level.images.after}
              foundIds={foundIds}
              missed={missedSide === 'after'}
              onBoardMiss={onBoardMiss}
              onHotspot={onHotspot}
            />
          </div>
          <div className="board-legend">
            <span><i className="legend-ring" />{copy.clickHotspot}</span>
            <span><i className="legend-cross" />{copy.missPenalty}</span>
            <span className="board-score-tip">{copy.foundBonus(HOTSPOT_BONUS)}</span>
          </div>
        </div>

        <aside className="clue-panel" aria-label={copy.anomalyClues}>
          <div className="clue-panel-head">
            <div><span className="label-caps">{copy.handover}</span><h2>{copy.anomalyLog}</h2></div>
            <span className="clue-panel-mark">{language === 'en' ? level.locationEn : level.location}</span>
          </div>
          <p className="clue-intro">{copy.clueIntro}</p>
          <div className="clue-list">
            {level.hotspots.map((spot, index) => {
              const found = foundIds.includes(spot.id);
              const clue = language === 'en' ? spot.clueEn : spot.clue;
              const detail = language === 'en' ? spot.detailEn : spot.detail;
              return (
                <div className={`clue-row ${found ? 'clue-found' : ''}`} key={spot.id}>
                  <span className="clue-index">0{index + 1}</span>
                  <span className="clue-copy"><strong>{found ? clue : copy.unconfirmed}</strong><small>{found ? detail : copy.searchClue}</small></span>
                  <span className="clue-check" aria-label={found ? copy.found : copy.unconfirmed}>{found ? '✓' : '·'}</span>
                </div>
              );
            })}
          </div>
          <div className="clue-footer"><span>{copy.hint}</span><p>{copy.hintDetail}</p></div>
        </aside>
      </div>

      <div className="feedback-region" aria-live="polite" aria-atomic="true">
        {feedback && <div className={`feedback-toast feedback-${feedback.type}`}>{feedbackText}</div>}
      </div>
    </section>
  );
}

type SceneCardProps = {
  level: Level;
  language: Language;
  side: BoardSide;
  ready: boolean;
  onLoad: (side: BoardSide) => void;
  onError: () => void;
  label: string;
  image: string;
  foundIds: string[];
  missed: boolean;
  onBoardMiss: (side: BoardSide) => void;
  onHotspot: (spot: Hotspot, event: ReactMouseEvent<HTMLButtonElement>) => void;
};

function SceneCard({ level, language, side, label, image, ready, onLoad, onError, foundIds, missed, onBoardMiss, onHotspot }: SceneCardProps) {
  return (
    <article className={`scene-card ${missed ? 'scene-missed' : ''}`}>
      <div className="scene-card-label">
        <span className="scene-side-dot" />
        <strong>{label}</strong>
        <span className="scene-camera">CAM 01</span>
      </div>
      <div
        className="scene-stage"
        role="group"
        aria-label={`${label} · ${language === 'en' ? 'click to search for anomalies' : '点击照片寻找异常'}`}
        onClick={() => onBoardMiss(side)}
      >
        <img src={image} alt="" draggable="false" onLoad={() => onLoad(side)} onError={onError} />
        <div className="hotspot-layer">
          {level.hotspots.map((spot) => {
            const found = foundIds.includes(spot.id);
            const clue = language === 'en' ? spot.clueEn : spot.clue;
            return (
              <button
                className={`hotspot-button ${found ? 'hotspot-found' : ''}`}
                key={spot.id}
                type="button"
                style={hotspotStyle(spot)}
                aria-label={found ? `${clue} · ${language === 'en' ? 'confirmed' : '已确认'}` : language === 'en' ? 'Check this area' : '检查此处'}
                aria-pressed={found}
                disabled={!ready}
                onClick={(event) => onHotspot(spot, event)}
              >
                {found && <span className="hotspot-mark" aria-hidden="true"><span className="hotspot-check">✓</span></span>}
              </button>
            );
          })}
        </div>
        <span className="scanline" aria-hidden="true" />
      </div>
    </article>
  );
}

type ResultScreenProps = {
  level: Level;
  language: Language;
  outcome: Outcome;
  score: number;
  bestScore: number;
  recordBadge: RecordBadge;
  errors: number;
  timeUsed: number;
  foundIds: string[];
  onReplay: () => void;
  onHome: () => void;
  nextLevel: Level;
  isLastLevel: boolean;
  onNextLevel: () => void;
};

function ResultScreen({
  level,
  language,
  outcome,
  score,
  bestScore,
  recordBadge,
  errors,
  timeUsed,
  foundIds,
  onReplay,
  onHome,
  nextLevel,
  isLastLevel,
  onNextLevel,
}: ResultScreenProps) {
  const copy = UI_COPY[language];
  const success = outcome === 'success';
  const title = success ? copy.resultSuccessTitle : copy.resultTimeoutTitle;
  const subtitle = success ? (language === 'en' ? level.closingEn : level.closing) : copy.resultTimeoutSubtitle;
  const rank = success ? (score >= 600 ? copy.rankAce : score >= 350 ? copy.rankReliable : copy.rankTrainee) : copy.rankReview;

  return (
    <section className="result-screen" aria-labelledby="result-title">
      <div className={`result-hero ${success ? 'result-success' : 'result-timeout'}`}>
        <div className="result-orbit" aria-hidden="true"><span>✦</span><i /></div>
        <div className="eyebrow"><span>{success ? '✦' : '◷'}</span> {success ? copy.resultSuccessEyebrow : copy.resultTimeoutEyebrow} · {level.code}</div>
        <h1 id="result-title" tabIndex={-1}>{title}</h1>
        <p>{subtitle}</p>
        <div className="result-score"><small>{copy.scoreLabel}</small><strong>{score}</strong><span>{copy.points}</span></div>
        <div className="rank-pill">{rank}</div>
      </div>

      <div className="result-body">
        <div className="result-summary-card">
          <div className="summary-card-head"><span className="label-caps">{copy.summary}</span><span>{level.code}</span></div>
          <div className="summary-stats">
            <div><strong>{foundIds.length}<small> / {level.hotspots.length}</small></strong><span>{copy.foundClues}</span></div>
            <div><strong>{timeUsed}<small>s</small></strong><span>{copy.timeUsed}</span></div>
            <div><strong>{errors}</strong><span>{copy.errorCount}</span></div>
          </div>
          <div className="best-score-row"><span>{copy.bestScore}</span><strong>{bestScore || copy.noScore}</strong>{recordBadge && score === bestScore && <em>{recordBadge === 'new' ? copy.newRecord : language === 'en' ? 'SESSION BEST' : '本页新高'}</em>}</div>
        </div>

        <div className="result-clues-card">
          <div className="summary-card-head"><span className="label-caps">{language === 'en' ? 'CLUE REPLAY' : '异常回放'}</span><span>{success ? copy.archived : copy.pending}</span></div>
          <div className="result-clue-list">
            {level.hotspots.map((spot) => {
              const found = foundIds.includes(spot.id);
              const clue = language === 'en' ? spot.clueEn : spot.clue;
              const detail = language === 'en' ? spot.detailEn : spot.detail;
              return (
                <div className={`result-clue ${found ? 'result-clue-found' : ''}`} key={spot.id}>
                  <span className="result-clue-icon">{found ? '✓' : '×'}</span>
                  <span><strong>{clue}</strong><small>{found ? detail : copy.clueMissed}</small></span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="result-actions">
        {success && (
          <button className="primary-button next-level-button" type="button" onClick={onNextLevel}>
            <span>{isLastLevel ? copy.restartSequence(language === 'en' ? nextLevel.locationEn : nextLevel.location) : copy.nextLevel(language === 'en' ? nextLevel.locationEn : nextLevel.location)}</span>
            <span className="button-arrow" aria-hidden="true">↗</span>
          </button>
        )}
        <button className="secondary-button" type="button" onClick={onReplay}>{copy.replay}</button>
        <button className="text-button" type="button" onClick={onHome}>{copy.home}</button>
        <span className="keyboard-hint"><kbd>Enter</kbd> {copy.keyboardReplay}</span>
      </div>
    </section>
  );
}

export default App;
