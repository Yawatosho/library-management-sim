import { useReportVoice } from "../game/voices";
import { FullscreenButton } from "./FullscreenButton";
import type { CSSProperties, Dispatch } from "react";
import { useEffect, useRef, useState } from "react";
import { forecastMonth } from "../game/eventResolver";
import { milestoneEventById } from "../data/milestoneEvents";
import { policyById } from "../data/policies";
import { seasonalEventByMonth } from "../data/seasonalEvents";
import { finalEvaluationTarget, statLabels, formatEffect, getYearMonth, statKeys } from "../game/calculations";
import { evaluateAnnualObjective } from "../game/annualObjectives";
import type { GameAction } from "../game/reducer";
import { getSeason, seasonMeta } from "../game/seasons";
import { playSoundEffect } from "../game/soundEffects";
import type { GameState, StatKey } from "../game/types";
import { CommandPanel } from "./CommandPanel";
import { AnnualObjectiveBadge, AnnualObjectiveModal } from "./AnnualObjectivePanel";
import { getMonthTransitionDuration } from "./MonthTransition";
import { PolicyModal } from "./PolicyModal";
import { ResultModal } from "./ResultModal";
import { SeasonalBgm } from "./SeasonalBgm";
import { StatsPanel } from "./StatsPanel";

// Midpoint between the eyes, measured on the centered 240 × 1000 crop of a 750 × 1000 reference canvas.
// Each row uses the same normalized frame, including the transparent margins.
const librarianEyes = {
  librarian: { normal: [137, 114], explain: [138, 107], cheer: [141, 114], worried: [124, 112] },
  librarian_summer: { normal: [137, 114], explain: [144, 108], cheer: [132, 113], worried: [129, 119] },
  librarian_winter: { normal: [137, 114], explain: [136, 112], cheer: [130, 112], worried: [130, 110] },
} as const;

interface MainScreenProps {
  state: GameState;
  dispatch: Dispatch<GameAction>;
}

type MobileManagementPanel = "commands" | "stats";

interface StatusPillProps {
  icon: string;
  label: string;
  value: string | number;
  className?: string;
  meterValue?: number;
  previewDelta?: number;
  previewTone?: "good" | "bad";
  onClick?: () => void;
  disabled?: boolean;
}

const getStatusClass = (value: number, dangerPoint: number, warningPoint: number, inverse = false) => {
  if (inverse) {
    if (value >= dangerPoint) return "status-pill status-pill--danger";
    if (value >= warningPoint) return "status-pill status-pill--warn";
    return "status-pill";
  }

  if (value <= dangerPoint) return "status-pill status-pill--danger";
  if (value <= warningPoint) return "status-pill status-pill--warn";
  return "status-pill";
};

const meterWidth = (value: number) => Math.max(0, Math.min(100, value));

const formatPreviewDelta = (value: number) => `${value > 0 ? "+" : ""}${value}`;

const getHudPreviewTone = (key: "budget" | "staffFatigue", value?: number) => {
  if (value === undefined || value === 0) {
    return undefined;
  }

  if (key === "budget") {
    return value > 0 ? "good" : "bad";
  }

  return value < 0 ? "good" : "bad";
};

const effectList = (effects: Partial<Record<StatKey, number>>) =>
  statKeys
    .filter((key) => effects[key] !== undefined && effects[key] !== 0)
    .map((key) => formatEffect(key, effects[key] ?? 0));

const StatusPill = ({
  icon,
  label,
  value,
  className = "status-pill",
  meterValue,
  previewDelta,
  previewTone,
  onClick,
  disabled,
}: StatusPillProps) => {
  const content = (
    <>
      <span className="status-pill__label">
        <span className="material-symbols-rounded status-pill__icon" aria-hidden="true">
          {icon}
        </span>
        {label}{previewDelta ? "予測" : ""}
      </span>
      <span className="status-pill__value">
        <strong>{value}</strong>
        {previewDelta !== undefined && previewDelta !== 0 && previewTone && (
          <span className={`status-pill__preview status-pill__preview--${previewTone}`}>
            {formatPreviewDelta(previewDelta)}
          </span>
        )}
      </span>
      {meterValue !== undefined && (
        <span className="status-pill__meter" aria-hidden="true">
          <span style={{ width: `${meterWidth(meterValue)}%` }} />
        </span>
      )}
    </>
  );

  if (onClick) {
    return (
      <button type="button" className={`${className} status-pill--button`} onClick={onClick} disabled={disabled}>
        {content}
      </button>
    );
  }

  return <div className={className}>{content}</div>;
};

export const MainScreen = ({ state, dispatch }: MainScreenProps) => {
  const [librarianImageFailed, setLibrarianImageFailed] = useState(false);
  const [librarianExpressionImageFailed, setLibrarianExpressionImageFailed] = useState(false);
  const [randomEventImageFailed, setRandomEventImageFailed] = useState(false);
  const [policyModalOpen, setPolicyModalOpen] = useState(false);
  const [objectiveModalOpen, setObjectiveModalOpen] = useState(false);
  const eventRef = useRef<HTMLElement>(null);
  const [planExpanded, setPlanExpanded] = useState(false);
  const [viewedRandomEventKey, setViewedRandomEventKey] = useState<string | null>(null);
  const [isMonthTransitioning, setIsMonthTransitioning] = useState(false);
  const [mobilePanel, setMobilePanel] = useState<MobileManagementPanel>("commands");
  const [mobileActionPanelVisible, setMobileActionPanelVisible] = useState(false);
  const [mobileCompactHudVisible, setMobileCompactHudVisible] = useState(false);
  const monthTransitionTimerRef = useRef<number | null>(null);
  const mobileActionPanelRef = useRef<HTMLElement | null>(null);
  const mobileStatusStripRef = useRef<HTMLElement | null>(null);
  const announcedResultKeyRef = useRef<string | null>(null);
  const announcedMilestoneEventRef = useRef<string | null>(null);
  const { year, month } = getYearMonth(state.turn);
  const annualObjective = evaluateAnnualObjective(year, state.stats);
  const seasonalEvent = seasonalEventByMonth[month];
  const season = getSeason(month);
  const seasonInfo = seasonMeta[season];
  const selectedPolicyName = state.selectedPolicyId ? policyById[state.selectedPolicyId].name : "方針を選択";
  const resultOpen = state.lastResult !== null;
  const milestoneEvent = state.pendingMilestoneEventId
    ? milestoneEventById[state.pendingMilestoneEventId]
    : null;
  const interactionLocked = resultOpen || milestoneEvent !== null;
  const randomEventKey = state.lastResult?.randomEvent
    ? `${state.lastResult.turn}:${state.lastResult.randomEvent.event.id}`
    : null;
  const showRandomEventScene =
    state.lastResult?.randomEvent !== null &&
    state.lastResult?.randomEvent !== undefined &&
    randomEventKey !== null &&
    viewedRandomEventKey !== randomEventKey;
  const visibleReport = showRandomEventScene ? null : state.lastResult;
  useReportVoice(visibleReport, isMonthTransitioning);
  const activeRandomEvent = showRandomEventScene ? state.lastResult?.randomEvent : null;
  const activeRandomEventChoices =
    activeRandomEvent?.event.choices && !activeRandomEvent.choiceId
      ? activeRandomEvent.event.choices
      : null;
  const activeRandomEventEffects = activeRandomEvent ? effectList(activeRandomEvent.effects) : [];
  const forecast = state.selectedPolicyId && !interactionLocked ? forecastMonth(state) : null;
  const projected = forecast?.monthlyStats ?? state.stats;
  const previewEffects: Partial<Record<StatKey, number>> = {};
  for (const key of statKeys) {
    const delta = projected[key] - state.stats[key];
    if (delta) previewEffects[key] = delta;
  }

  useEffect(() => {
    if (!activeRandomEvent && !milestoneEvent) return;
    const panel = eventRef.current;
    panel?.focus({ preventScroll: true });
    if (window.matchMedia("(max-width: 820px)").matches) {
      panel?.scrollIntoView({ block: "start" });
    }
  }, [activeRandomEvent, milestoneEvent]);

  useEffect(() => {
    setPlanExpanded(false);
  }, [state.turn, interactionLocked]);

  const backgroundUrl = `${import.meta.env.BASE_URL}assets/images/background.webp`;
  const librarianImagePrefix =
    season === "summer"
      ? "librarian_summer"
      : season === "winter"
        ? "librarian_winter"
        : "librarian";
  const { expression } = state.assistant;
  const portrait = expression === "cheer" || expression === "worried" || expression === "explain"
    ? expression : "normal";
  const librarianImageName = portrait === "normal"
    ? `${librarianImagePrefix}.webp`
    : `${librarianImagePrefix}_${portrait}.webp`;
  const [eyeX, eyeY] = librarianEyes[librarianImagePrefix][librarianExpressionImageFailed ? "normal" : portrait];
  const librarianUrl = `${import.meta.env.BASE_URL}assets/images/${librarianImageName}`;
  const librarianFallbackUrl = `${import.meta.env.BASE_URL}assets/images/${librarianImagePrefix}.webp`;
  const displayedLibrarianUrl = librarianExpressionImageFailed ? librarianFallbackUrl : librarianUrl;
  const randomEventImageUrl = activeRandomEvent
    ? `${import.meta.env.BASE_URL}assets/images/random-events/${activeRandomEvent.event.imageId ?? activeRandomEvent.event.id}.webp`
    : "";
  const milestoneEventImageUrl = milestoneEvent
    ? `${import.meta.env.BASE_URL}assets/images/${milestoneEvent.imageName}`
    : "";
  const screenStyle = {
    "--game-background": `url(${backgroundUrl})`,
  } as CSSProperties;
  const nextTurn = Math.min(36, state.turn + 1);
  const nextDate = getYearMonth(nextTurn);
  const nextSeason = getSeason(nextDate.month);
  const nextSeasonInfo = seasonMeta[nextSeason];
  const monthTransition = state.gameOver
    ? {
        currentLabel: `${year}年目 ${month}月`,
        nextLabel: "運営記録へ",
        icon: "menu_book",
        season,
        progress: state.turn,
      }
    : state.ending
      ? {
          currentLabel: `${year}年目 ${month}月`,
          nextLabel: "最終評価へ",
          icon: "workspace_premium",
          season,
          progress: 36,
        }
      : state.pendingYearEnd
        ? {
            currentLabel: `${year}年目 ${month}月`,
            nextLabel: `${year}年目 年度末評価`,
            icon: "fact_check",
            season,
            progress: state.turn,
          }
        : {
            currentLabel: `${year}年目 ${month}月`,
            nextLabel: `${nextDate.year}年目 ${nextDate.month}月`,
            icon: nextSeasonInfo.icon,
            season: nextSeason,
            progress: nextTurn,
          };

  useEffect(() => {
    setLibrarianImageFailed(false);
    setLibrarianExpressionImageFailed(false);
  }, [librarianUrl, librarianFallbackUrl]);

  useEffect(() => {
    setRandomEventImageFailed(false);
  }, [randomEventKey]);

  useEffect(() => {
    if (!state.lastResult) {
      announcedResultKeyRef.current = null;
      return;
    }

    const resultKey = `${state.lastResult.turn}:${state.lastResult.randomEvent?.event.id ?? "report"}`;
    if (announcedResultKeyRef.current === resultKey) return;

    announcedResultKeyRef.current = resultKey;
    playSoundEffect(state.lastResult.randomEvent ? "event" : "report_open");
  }, [state.lastResult]);

  useEffect(() => {
    if (!milestoneEvent || announcedMilestoneEventRef.current === milestoneEvent.id) return;
    announcedMilestoneEventRef.current = milestoneEvent.id;
    playSoundEffect("event");
  }, [milestoneEvent]);

  useEffect(() => {
    if (!milestoneEvent) return;
    setPolicyModalOpen(false);
    setObjectiveModalOpen(false);
  }, [milestoneEvent]);

  useEffect(() => {
    if (resultOpen) setObjectiveModalOpen(false);
  }, [resultOpen]);

  useEffect(() => () => {
    if (monthTransitionTimerRef.current !== null) {
      window.clearTimeout(monthTransitionTimerRef.current);
    }
  }, []);

  useEffect(() => {
    const hud = mobileStatusStripRef.current;
    if (!hud || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(([entry]) => {
      setMobileCompactHudVisible(!(entry?.isIntersecting ?? true));
    }, { threshold: 0.05 });
    observer.observe(hud);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const panel = mobileActionPanelRef.current;
    if (!panel) return;

    if (typeof IntersectionObserver === "undefined") {
      setMobileActionPanelVisible(true);
      return;
    }

    const observer = new IntersectionObserver(([entry]) => {
      setMobileActionPanelVisible(entry?.isIntersecting ?? false);
    }, { threshold: 0.05 });
    observer.observe(panel);
    return () => observer.disconnect();
  }, []);

  const dismissResultWithMonthTransition = () => {
    if (isMonthTransitioning || state.lastResult === null) return;

    playSoundEffect("calendar_advance");
    setIsMonthTransitioning(true);
    monthTransitionTimerRef.current = window.setTimeout(() => {
      monthTransitionTimerRef.current = null;
      setIsMonthTransitioning(false);
      dispatch({ type: "DISMISS_RESULT" });
    }, getMonthTransitionDuration());
  };

  return (
    <div className={`screen main-screen sim-screen sim-screen--${season}`} style={screenStyle}>
      <header className="sim-topbar">
        <div className={`sim-title-block sim-calendar sim-calendar--${season}`} aria-label={`${year}年目${month}月`}>
          <div className="sim-calendar__leaf" aria-hidden="true">
            <span className="material-symbols-rounded">{seasonInfo.icon}</span>
          </div>
          <div className="sim-calendar__body">
            <h1>
              {year}年目 {month}月
            </h1>
            <div className="sim-calendar__season">
              <span className="material-symbols-rounded" aria-hidden="true">
                {seasonInfo.icon}
              </span>
              <strong>{seasonInfo.label}</strong>
              <small>
                {seasonInfo.range} / {seasonInfo.term}
              </small>
            </div>
          </div>
        </div>

        <section ref={mobileStatusStripRef} className="status-strip sim-hud" aria-label="運営状況">
          <StatusPill
            icon="flag"
            label="重点方針"
            value={selectedPolicyName}
            className={`status-pill status-pill--wide ${state.selectedPolicyId ? "" : "status-pill--prompt"}`}
            onClick={() => setPolicyModalOpen(true)}
            disabled={interactionLocked}
          />
          <StatusPill
            icon="account_balance_wallet"
            label="予算"
            value={projected.budget}
            meterValue={projected.budget}
            previewDelta={previewEffects.budget}
            previewTone={getHudPreviewTone("budget", previewEffects.budget)}
            className={`${getStatusClass(projected.budget, 5, 20)} status-pill--meter`}
          />
          <StatusPill
            icon="battery_alert"
            label="職員疲労"
            value={projected.staffFatigue}
            meterValue={projected.staffFatigue}
            previewDelta={previewEffects.staffFatigue}
            previewTone={getHudPreviewTone("staffFatigue", previewEffects.staffFatigue)}
            className={`${getStatusClass(projected.staffFatigue, 80, 60, true)} status-pill--meter`}
          />
          <StatusPill
            icon="volunteer_activism"
            label="職員士気"
            value={projected.staffMorale}
            meterValue={projected.staffMorale / finalEvaluationTarget * 100}
            previewDelta={previewEffects.staffMorale}
            previewTone={
              previewEffects.staffMorale === undefined || previewEffects.staffMorale === 0
                ? undefined
                : previewEffects.staffMorale > 0
                  ? "good"
                  : "bad"
            }
            className={`${getStatusClass(projected.staffMorale, 20, 40)} status-pill--meter`}
          />
        </section>

        <div className="sim-topbar-tools">
          <AnnualObjectiveBadge
            result={annualObjective}
            onOpen={() => setObjectiveModalOpen(true)}
            disabled={interactionLocked}
            variant="topbar"
          />
          <div className="topbar__actions">
            <FullscreenButton />
            <SeasonalBgm season={season} />
            <button type="button" className="ghost-button sim-utility-button" onClick={() => dispatch({ type: "OPEN_HELP" })}>
              <span className="material-symbols-rounded" aria-hidden="true">menu_book</span>
              <span>ヘルプ</span>
            </button>
            <button
              type="button"
              className="ghost-button sim-utility-button"
              onClick={() => dispatch({ type: "GO_TITLE" })}
              disabled={interactionLocked || isMonthTransitioning}
            >
              <span className="material-symbols-rounded" aria-hidden="true">home</span>
              <span>タイトル</span>
            </button>
          </div>
        </div>
      </header>

      {mobileCompactHudVisible && (
        <section className="mobile-compact-hud" aria-label="運営状況の概要">
          <p>{year}年目 {month}月　{seasonalEvent?.effectNote}</p>
          <button type="button" onClick={() => setPolicyModalOpen(true)} disabled={interactionLocked}>
            <span className="material-symbols-rounded" aria-hidden="true">flag</span>
            <span><small>方針</small><strong>{selectedPolicyName}</strong></span>
          </button>
          <div>
            <span className="material-symbols-rounded" aria-hidden="true">account_balance_wallet</span>
            <span><small>予算</small><strong>{state.stats.budget}</strong></span>
          </div>
          <div className={state.stats.staffFatigue >= 80 ? "is-danger" : state.stats.staffFatigue >= 60 ? "is-warn" : ""}>
            <span className="material-symbols-rounded" aria-hidden="true">battery_alert</span>
            <span><small>疲労</small><strong>{state.stats.staffFatigue}</strong></span>
          </div>
          <div className={state.stats.staffMorale <= 20 ? "is-danger" : state.stats.staffMorale <= 40 ? "is-warn" : ""}>
            <span className="material-symbols-rounded" aria-hidden="true">volunteer_activism</span>
            <span><small>士気</small><strong>{state.stats.staffMorale}</strong></span>
          </div>
        </section>
      )}

      <main className="sim-layout">
        <aside
          ref={mobileActionPanelRef}
          className={`sim-side sim-side--left ${mobilePanel === "commands" ? "is-mobile-active" : ""}`}
        >
          <CommandPanel
            selectedCommandIds={state.selectedCommandIds}
            apRemaining={state.apRemaining}
            selectedPolicyId={state.selectedPolicyId}
            onToggle={(commandId) => {
              playSoundEffect(state.selectedCommandIds.includes(commandId) ? "ui_cancel" : "ui_select");
              dispatch({ type: "TOGGLE_COMMAND", commandId });
            }}
            onExecute={() => dispatch({ type: "EXECUTE_TURN" })}
            onClear={() => {
              playSoundEffect("ui_cancel");
              dispatch({ type: "CLEAR_COMMANDS" });
            }}
            month={month}
            staffMorale={state.stats.staffMorale}
            disabled={interactionLocked}
          />
        </aside>

        <section className="sim-stage" aria-label="図書館ロビー">
          <div className="sim-stage__shade" aria-hidden="true" />
          {seasonalEvent && !activeRandomEvent && !milestoneEvent && (
            <section className="month-event sim-stage__event">
              <div>
                <span>今月の見どころ</span>
                <h2>{seasonalEvent.title}</h2>
              </div>
              <p>{seasonalEvent.description}</p>
              <strong>{seasonalEvent.effectNote}</strong>
            </section>
          )}

          {activeRandomEvent ? (
            <div
              className={`sim-stage__random-event sim-stage__random-event--${activeRandomEvent.event.tone}`}
              aria-label={activeRandomEvent.event.title}
            >
              {!randomEventImageFailed ? (
                <img
                  src={randomEventImageUrl}
                  alt={activeRandomEvent.event.title}
                  onError={() => setRandomEventImageFailed(true)}
                />
              ) : (
                <div className="sim-stage__random-placeholder">
                  <span className="material-symbols-rounded" aria-hidden="true">
                    {activeRandomEvent.event.tone === "good"
                      ? "auto_awesome"
                      : activeRandomEvent.event.tone === "choice"
                        ? "multiple_stop"
                        : "warning"}
                  </span>
                  <strong>{activeRandomEvent.event.title}</strong>
                  <small>assets/images/random-events/{activeRandomEvent.event.id}.webp</small>
                </div>
              )}
            </div>
          ) : milestoneEvent ? (
            <div
              className={`sim-stage__guest sim-stage__guest--${milestoneEvent.tone}`}
              aria-label={milestoneEvent.speaker}
            >
              <img src={milestoneEventImageUrl} alt={`${milestoneEvent.speaker}のお礼`} />
            </div>
          ) : (
            <div className="sim-stage__character" aria-label="司書さん">
              {!librarianImageFailed ? (
                <img
                  src={displayedLibrarianUrl}
                  style={{ transform: `translate(${(137 - eyeX) / 750 * 100}%, ${(114 - eyeY) / 1000 * 100}%)` }}
                  alt="司書さん"
                  onError={() => {
                    if (displayedLibrarianUrl !== librarianFallbackUrl) {
                      setLibrarianExpressionImageFailed(true);
                    } else {
                      setLibrarianImageFailed(true);
                    }
                  }}
                />
              ) : (
                <div className="sim-stage__placeholder">
                  <span>司書さん</span>
                </div>
              )}
            </div>
          )}
        </section>

        <aside className={`sim-side sim-side--right ${mobilePanel === "stats" ? "is-mobile-active" : ""}`}>
          <StatsPanel
            stats={state.stats}
            title="育成パラメータ"
            objectives={annualObjective.conditions}
            planning={!!forecast}
            excludeKeys={["budget", "staffFatigue", "staffMorale"]}
            previewEffects={previewEffects}
          />
        </aside>

        <footer
          ref={eventRef}
          tabIndex={activeRandomEvent || milestoneEvent ? -1 : undefined}
          aria-live="polite"
          className={`dialogue-window ${
            activeRandomEvent
              ? `dialogue-window--event dialogue-window--event-${activeRandomEvent.event.tone}`
              : milestoneEvent
                ? `dialogue-window--milestone dialogue-window--milestone-${milestoneEvent.tone}`
              : `dialogue-window--${state.assistant.expression}`
          }`}
        >
          <div className="dialogue-window__name">
            {activeRandomEvent ? "ランダムイベント" : milestoneEvent?.speaker ?? "司書さん"}
          </div>
          {activeRandomEvent ? (
            <div className={`dialogue-window__event-content ${activeRandomEventChoices ? "dialogue-window__event-content--choice" : ""}`}>
              <div className="dialogue-window__event-text">
                {!activeRandomEvent.choiceId && <span>{activeRandomEvent.event.title}</span>}
                <p>{activeRandomEvent.choiceResultMessage ?? activeRandomEvent.event.description}</p>
                {!activeRandomEventChoices && activeRandomEventEffects.length > 0 && (
                  <div className="dialogue-window__event-effects" aria-label="イベント効果">
                    {activeRandomEventEffects.map((item) => (
                      <span key={item}>{item}</span>
                    ))}
                  </div>
                )}
              </div>
              {activeRandomEventChoices ? (
                <div className="dialogue-window__choices" aria-label="対応を選択">
                  {activeRandomEventChoices.map((choice) => (
                    <button
                      type="button"
                      key={choice.id}
                      className="dialogue-window__choice"
                      onClick={() => {
                        playSoundEffect("ui_select");
                        dispatch({ type: "RESOLVE_RANDOM_EVENT_CHOICE", choiceId: choice.id });
                      }}
                    >
                      <span className="dialogue-window__choice-heading">
                        <strong>{choice.label}</strong>
                        <span className="material-symbols-rounded" aria-hidden="true">arrow_forward</span>
                      </span>
                      <span className="dialogue-window__choice-description">{choice.description}</span>
                      <span className="dialogue-window__choice-effects">
                        {effectList(choice.effects).map((item) => <small key={item}>{item}</small>)}
                      </span>
                    </button>
                  ))}
                </div>
              ) : (
                <button
                  type="button"
                  className="primary-button dialogue-window__event-button"
                  onClick={() => {
                    playSoundEffect("report_open");
                    setViewedRandomEventKey(randomEventKey);
                  }}
                >
                  月次レポートへ
                </button>
              )}
            </div>
          ) : milestoneEvent ? (
            <div className="dialogue-window__event-content dialogue-window__milestone-content">
              <div className="dialogue-window__event-text">
                <span>{milestoneEvent.title}</span>
                <p>{milestoneEvent.message}</p>
              </div>
              <button
                type="button"
                className="primary-button dialogue-window__event-button"
                onClick={() => {
                  playSoundEffect("ui_select");
                  dispatch({ type: "DISMISS_MILESTONE_EVENT" });
                }}
              >
                今月の運営へ
              </button>
            </div>
          ) : (
            <p>{state.assistant.message}</p>
          )}
        </footer>

        <nav className="mobile-management-tabs" aria-label="運営画面の切り替え">
          <button
            type="button"
            className={mobilePanel === "commands" ? "is-active" : ""}
            onClick={() => setMobilePanel("commands")}
            aria-pressed={mobilePanel === "commands"}
          >
            <span className="material-symbols-rounded" aria-hidden="true">touch_app</span>
            <span><strong>行動</strong><small>{state.selectedCommandIds.length > 0 ? `${state.selectedCommandIds.length}件選択` : `残りAP ${state.apRemaining}`}</small></span>
          </button>
          <button
            type="button"
            className={mobilePanel === "stats" ? "is-active" : ""}
            onClick={() => setMobilePanel("stats")}
            aria-pressed={mobilePanel === "stats"}
          >
            <span className="material-symbols-rounded" aria-hidden="true">monitoring</span>
            <span><strong>状況</strong><small>育成パラメータ</small></span>
          </button>
        </nav>
      </main>

      {!interactionLocked && mobilePanel === "commands" && mobileActionPanelVisible && (
        <div className="mobile-turn-dock" aria-label="今月の行動を決定">
          {forecast && (
            <div className="mobile-plan">
              <button type="button" aria-expanded={planExpanded} onClick={() => setPlanExpanded(!planExpanded)}>
                月末予測　予算 {projected.budget}　疲労 {projected.staffFatigue}　士気 {projected.staffMorale} {planExpanded ? "▾" : "▴"}
              </button>
              {planExpanded && <div className="mobile-plan__details">
                {statKeys.filter(key => previewEffects[key] || annualObjective.conditions.some(c => c.key === key)).map(key => {
                  const target = annualObjective.conditions.find(c => c.key === key)?.target;
                  return <span key={key}>{statLabels[key]} {state.stats[key]} → <b>{projected[key]}</b>{target && ` / 目標${target}`}</span>;
                })}
                <small>季節効果込み</small>
              </div>}
            </div>
          )}
          <button
            type="button"
            className="mobile-turn-dock__clear"
            onClick={() => {
              playSoundEffect("ui_cancel");
              dispatch({ type: "CLEAR_COMMANDS" });
            }}
            disabled={state.selectedCommandIds.length === 0}
            aria-label="コマンドの選択を解除"
            title="選択解除"
          >
            <span className="material-symbols-rounded" aria-hidden="true">deselect</span>
          </button>
          <div className="mobile-turn-dock__ap" aria-label={`残りAP ${state.apRemaining} / 3`}>
            <small>残り {state.apRemaining} / 3 AP</small>
            <span>
              {[0, 1, 2].map((index) => <i key={index} className={index < state.apRemaining ? "is-active" : ""} />)}
            </span>
          </div>
          <button
            type="button"
            className="mobile-turn-dock__execute"
            onClick={() => dispatch({ type: "EXECUTE_TURN" })}
            disabled={!state.selectedPolicyId}
          >
            <span className="material-symbols-rounded" aria-hidden="true">
              {state.selectedCommandIds.length > 0 ? "play_arrow" : "event_available"}
            </span>
            {state.selectedCommandIds.length > 0 ? "コマンド実行" : "月を進める"}
          </button>
        </div>
      )}

      {policyModalOpen && (
        <PolicyModal
          selectedPolicyId={state.selectedPolicyId}
          onSelect={(policyId) => {
            playSoundEffect("ui_select");
            dispatch({ type: "SELECT_POLICY", policyId });
          }}
          onClose={() => setPolicyModalOpen(false)}
        />
      )}

      {objectiveModalOpen && (
        <AnnualObjectiveModal result={annualObjective} onClose={() => setObjectiveModalOpen(false)} />
      )}
      <ResultModal
        result={visibleReport}
        transition={monthTransition}
        isClosing={isMonthTransitioning}
        onClose={dismissResultWithMonthTransition}
      />
    </div>
  );
};
