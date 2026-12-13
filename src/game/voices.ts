import { useEffect, useRef } from "react";
import { AUDIO_MUTED, loadBgmPreference, setSpeaking } from "../components/SeasonalBgm";
import { checkGameOver, finalEvaluationTarget, getYearMonth } from "./calculations";
import { forecastMonth } from "./eventResolver";
import { getSeason } from "./seasons";
import type { GameState, Stats, TurnResult } from "./types";

type Clip = 1|2|3|4|5|6|7|8|9|10|11|12|13|14|15|16|17|18|19|20|21|22|23|24|25|26|27|28|29|30|31|32;

let audio: HTMLAudioElement | undefined;
let lastStarted = -Infinity;
let fadeFrame = 0;

export function stopVoice(fade = true) {
  cancelAnimationFrame(fadeFrame);
  if (audio) audio.onended = null;
  const current = audio;
  if (!fade || !current || current.paused) {
    current?.pause();
    setSpeaking(false);
    return;
  }
  const start = performance.now();
  const initial = current.volume;
  const step = () => {
    const remaining = Math.max(0, 1 - (performance.now() - start) / 85);
    current.volume = initial * remaining;
    if (remaining) fadeFrame = requestAnimationFrame(step);
    else {
      current.pause();
      setSpeaking(false);
    }
  };
  step();
}

export function playVoice(clip: Clip, onEnd?: () => void) {
  if (!loadBgmPreference()) return;
  stopVoice(false);
  if (!audio) {
    audio = new Audio();
    audio.onplaying = () => setSpeaking(true);
    audio.onerror = () => setSpeaking(false);
  }
  audio.onended = () => {
    setSpeaking(false);
    onEnd?.();
  };
  audio.volume = 0.88;
  lastStarted = performance.now();
  audio.src = `${import.meta.env.BASE_URL}assets/voice/lib_${String(clip).padStart(2, "0")}.wav`;
  void audio.play().catch(() => { if (audio?.paused) setSpeaking(false); });
}

const warning = (s: Stats) => s.budget <= 5 || s.staffFatigue >= 80 ||
  Math.min(s.studentSatisfaction, s.reputation, s.facultyTrust) <= 20;

const reportClips = [20, 25, 26, 27, 28] as const;
const seasonalClips = { spring: 29, summer: 30, autumn: 31, winter: 32 } as const;

function reportComment(result: TurnResult): Clip | undefined {
  const { statsBefore: start, statsAfter: end } = result;
  if (checkGameOver(end) || result.month === 3) return;
  if (!warning(start) && warning(end)) return 8;
  if (warning(start) && !warning(end)) return 17;
  const reached = (Object.keys(end) as (keyof Stats)[]).some(key =>
    !["budget", "staffFatigue", "staffMorale"].includes(key) &&
    start[key] < finalEvaluationTarget && end[key] >= finalEvaluationTarget);
  if (reached) return 9;
  if (start.staffFatigue - end.staffFatigue >= 8) return 19;
}

export function useReportVoice(report: TurnResult | null, closing: boolean) {
  const comments = useRef(new Map<Clip, number>());
  useEffect(() => {
    if (!report || closing) return;
    let reading = true;
    const { turn } = report;
    const clip = reportClips[(turn - 1) % reportClips.length]!;
    playVoice(clip, () => {
      // A short follow-up is only relevant while the same report is still open.
      if (!reading) return;
      const extra = reportComment(report);
      if (!extra || turn - (comments.current.get(extra) ?? -10) <= 3) return;
      comments.current.set(extra, turn);
      playVoice(extra);
    });
    return () => { reading = false; };
  }, [report, closing]);
}

export function useLibrarianVoice(state: GameState) {
  useEffect(() => {
    const mute = () => stopVoice(false);
    window.addEventListener(AUDIO_MUTED, mute);
    return () => window.removeEventListener(AUDIO_MUTED, mute);
  }, []);

  const previous = useRef(state);
  const recent = useRef(new Map<Clip, number>());
  const reactionTurn = useRef(0);
  const pendingSeason = useRef<Clip | null>(null);

  useEffect(() => {
    const before = previous.current;
    previous.current = state;
    if (before === state) return;
    const { screen, turn, lastResult: result } = state;
    const newScreen = before.screen !== screen;
    const ready = performance.now() - lastStarted > 4000;
    const say = (...options: Clip[]) => {
      const choices = options.filter(id => turn - (recent.current.get(id) ?? -10) > 3);
      const id = choices[Math.floor(Math.random() * choices.length)];
      if (!id || !loadBgmPreference()) return;
      recent.current.set(id, turn);
      playVoice(id);
    };

    if (newScreen || before.turn !== turn || state.pendingMilestoneEventId) stopVoice();
    if (screen === "title" || screen === "help" || before.screen === "help") return;
    if (newScreen && screen === "intro" && state.introMessageIndex === 0) {
      recent.current.clear();
      reactionTurn.current = 0;
      pendingSeason.current = null;
      return playVoice(1);
    }
    if (newScreen && screen === "yearEnd") return playVoice(state.pendingYearEnd?.annualObjective?.completed ? 9 : 10);
    if (newScreen && screen === "ending") return playVoice(12);
    if (newScreen && screen === "gameOver") return playVoice(11);
    if (screen !== "main") return;
    if (before.turn !== turn && before.screen === "main") {
      const season = getSeason(getYearMonth(turn).month);
      if (season !== getSeason(getYearMonth(before.turn).month)) {
        pendingSeason.current = seasonalClips[season];
      }
    }
    // Let the visiting student or professor finish before the librarian speaks.
    if (state.pendingMilestoneEventId) return;
    if (pendingSeason.current) {
      const clip = pendingSeason.current;
      pendingSeason.current = null;
      return playVoice(clip);
    }
    if (newScreen && !result) {
      if (before.screen === "intro") return playVoice(13);
      if (before.screen === "yearEnd" && ready) return playVoice(23);
      if (before.screen === "title" && !state.debugRandomEventMode) return playVoice(2);
    }

    if (result && !before.lastResult && !newScreen) {
      const event = result.randomEvent?.event;
      if (event) {
        stopVoice();
        if (event.tone === "choice") {
          if (event.id === "extended_hours_request" || event.id === "learning_space_conflict") return say(21, 5, 16);
          return say(5, 16);
        }
        return event.tone === "good" ? say(6, 17) : say(7, 18);
      }
      // Report narration follows the visible report, including after event choices.
      return;
    }
    if (result?.randomEvent?.choiceId && !before.lastResult?.randomEvent?.choiceId) {
      stopVoice();
      return;
    }
    if (result || newScreen || before.turn !== turn || !ready || reactionTurn.current === turn) return;

    let options: Clip[] = [];
    if (!before.selectedPolicyId && state.selectedPolicyId) options = [3, 14];
    if (before.selectedCommandIds.length && !state.selectedCommandIds.length) options = [15];
    if (state.selectedPolicyId && state.selectedCommandIds.length > before.selectedCommandIds.length) {
      const plan = forecastMonth(state);
      const last = plan.appliedCommands.at(-1);
      if (checkGameOver(plan.monthlyStats)) return;
      if (last?.commandId === "buy_books") options = [22];
      else if (last?.notes.includes("季節イベント補正あり")) options = [4];
    }
    if (options.length && Math.random() < 0.25) {
      reactionTurn.current = turn;
      say(...options);
    }
  }, [state]);
}
