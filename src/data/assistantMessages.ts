import { getYearMonth } from "../game/calculations";
import type { AssistantExpression, AssistantState, CommandId, GameState } from "../game/types";

export const titleMessage =
  "ようこそ『University Library Maker』へ。これから3年間、あなたのそばで運営をお手伝いします。一緒に素敵な図書館を育てましょう。";

type Month = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12;
type AcademicYear = Record<Month, AssistantState>;

const monthMessages: Record<1 | 2 | 3, AcademicYear> = {
  1: {
    4: { expression: "cheer", message: "おはようございます。今日から一緒に、新入生を迎えましょう。私も少し緊張しています。" },
    5: { expression: "explain", message: "そろそろ初めてのレポートが出る頃です。授業で使う本から、選んでみませんか？" },
    6: { expression: "normal", message: "雨の日は、本を入れる袋が一枚あると安心です。貸出のときに、ひと声かけておきますね。" },
    7: { expression: "explain", message: "前期の定期試験が近づいてきました。忙しい時期こそ、職員の休みも大切にしましょう。" },
    8: { expression: "normal", message: "夏休みの図書館は、ずいぶん静かですよね。今のうちに館内を整えておきましょうか。" },
    9: { expression: "explain", message: "後期の授業に向けて、シラバスを開いてみましょう。教科書のほかに、参考書も載っているんですよ。" },
    10: { expression: "smile", message: "学園祭には、学外の方もいらっしゃいます。入口にどんな本を並べたら、足を止めてくださるでしょうね。" },
    11: { expression: "normal", message: "卒業論文の相談では、まずテーマをじっくり伺います。本を探す手がかりが、そこにあるんです。" },
    12: { expression: "explain", message: "冬休みに帰省する学生もいますから、本の返却日を早めにお知らせしておきたいですね。" },
    1: { expression: "smile", message: "あけましておめでとうございます。今月は後期試験ですね。まずは閲覧席の様子を見に行きましょうか。" },
    2: { expression: "explain", message: "入試の時期ですね。休館の案内は、入口まで来なくても読めるように、大きな字で書きましょう。" },
    3: { expression: "smile", message: "卒業式が済むと、もう新入生を迎える準備です。初めての年度末、一緒に一年を振り返りましょう。" },
  },
  2: {
    4: { expression: "smile", message: "新入生のガイダンス、懐かしいです。私、書庫で迷わないように、先輩の背中ばかり見ていました。" },
    5: { expression: "normal", message: "連休明けは、つい曜日を間違えそうになります。……今日はちゃんと、朝一番に確かめましたよ。" },
    6: { expression: "normal", message: "雨の日が続きますね。図書館の中で聞く雨の音って、なんだか落ち着きませんか？" },
    7: { expression: "smile", message: "試験前の閲覧室って、静かなのに、鉛筆の走る音でなんだか忙しそうに聞こえるんです。" },
    8: { expression: "normal", message: "夏休みですね。書架の間を歩くと、自分の足音がよく聞こえて。私、この静けさも好きなんです。" },
    9: { expression: "smile", message: "後期が始まりますね。カウンターで「お久しぶりです」って声をかけてもらえるのが、楽しみなんです。" },
    10: { expression: "smile", message: "読書の秋ですね。読みたい本が増える一方で……もう、秋がいくつあっても足りませんね。" },
    11: { expression: "explain", message: "修士論文の資料を一緒に探していて、「これです！」って言ってもらえると、私まで嬉しくなります。" },
    12: { expression: "normal", message: "日が暮れるのが早くなりましたね。帰りに振り返ると、図書館の窓の明かりがとても暖かそうなんです。" },
    1: { expression: "smile", message: "あけましておめでとうございます。冬休みはいかがでしたか？　今年もどうぞよろしくお願いしますね。" },
    2: { expression: "normal", message: "入試の朝は、私まで少し早く目が覚めてしまいます。受験生の皆さん、暖かくして来られるといいですね。" },
    3: { expression: "smile", message: "卒業式の袴姿を見かけると、つい目で追ってしまいます。図書館の前も、写真を撮るのにいい場所ですよね。" },
  },
  3: {
    4: { expression: "cheer", message: "ここで一緒に迎える春も、もう三度目ですね。さあ、今年はどんな新入生に会えるでしょうか。" },
    5: { expression: "smile", message: "レポートの資料を探していると、お目当ての本の隣に、もっとぴったりの一冊があったりするんですよ。" },
    6: { expression: "normal", message: "あら、雨が上がっていますね。本にラベルを貼るのに夢中で、雨音がやんだのに気づきませんでした。" },
    7: { expression: "explain", message: "そろそろ試験ですね。私、閲覧室をひと回りして、空いている席を確かめてきますね。" },
    8: { expression: "normal", message: "夏休みは書架の整理がはかどります。……時々、手を止めて読みふけってしまうんですけれど。" },
    9: { expression: "smile", message: "後期が始まりますね。久しぶりに廊下から授業帰りの話し声が聞こえると、なんだかほっとします。" },
    10: { expression: "smile", message: "学園祭の季節ですね。窓の外から、今日も合唱の練習が聞こえます。……私、もう歌えそうです。" },
    11: { expression: "normal", message: "卒論の時期ですね。春には書庫の場所を尋ねていた人が、秋には後輩を案内していたりするんですよ。" },
    12: { expression: "smile", message: "来年の開館カレンダーを広げました。祝日より先に、試験の時期に目が行くのは、職業柄でしょうか。" },
    1: { expression: "normal", message: "あけましておめでとうございます。休み明けにここの鍵を開けると、ああ、帰ってきたなあって思うんです。" },
    2: { expression: "normal", message: "外はすっかり寒くなりましたね。暖かい図書館で本を読んでいると、つい眠くなってしまいそうです。" },
    3: { expression: "smile", message: "いよいよ最後のひと月ですね。……ふふっ、なんだか実感が湧きませんね。今月も、いつもどおり頑張りましょう！" },
  },
};

export const getMonthAssistant = (turn: number): AssistantState => {
  const { year, month } = getYearMonth(turn);
  return monthMessages[year as 1 | 2 | 3][month as Month];
};

// 旧セーブの月初文も更新し、操作中の案内や警告、結果はそのまま残す。
export const restoreMonthAssistant = (state: GameState): AssistantState =>
  state.selectedPolicyId || state.selectedCommandIds.length || state.lastResult ||
  state.pendingYearEnd || state.ending || state.gameOver || state.assistant.expression === "worried"
    ? state.assistant
    : getMonthAssistant(state.turn);

export const commandAdvice: Record<CommandId, string> = {
  buy_books: "授業やレポートを支える資料が、少しずつ充実していきます。5月と9月には、より喜んでもらえそうですね。",
  trial_database: "先生方の研究を支える選択ですね。予算の残りも、一緒に確かめておきましょう。",
  review_journals: "予算にゆとりができますが、先生方への影響もありそうです。様子を見ながら選びたいですね。",
  guidance: "学生が図書館を身近に感じられる機会ですね。新入生の多い4月にもよく合いそうです。",
  reference_boost: "先生方との信頼と研究支援を、どちらも丁寧に育てられそうです。職員の疲れも見守っていきましょう。",
  long_loan: "少ないAPで、学生が資料を使いやすくなります。今月の予定にも合わせやすそうですね。",
  sns: "図書館のことを、気軽に知ってもらえそうです。雨の多い6月のご案内にも役立ちますね。",
  seasonal_exhibit: "季節の展示で、図書館を身近に感じてもらえそうです。10月にもよく合いますね。",
  poster: "少ない予算で、館内のご案内をわかりやすくできます。あと1APの時にも選びやすいですね。",
  seats: "学生がゆっくり過ごせる場所を増やせます。試験期の前に整えられると安心ですね。",
  signage: "初めて来る方にも、館内を歩きやすくできそうです。新入生や入試の時期にも喜ばれますね。",
  air_conditioning: "予算は多めに使いますが、過ごしやすい図書館に近づきます。今月取り組むか、一緒に考えましょう。",
  staff_training: "職員のみなさんの学びが、これからの研究支援やDXにつながっていきます。先々が楽しみですね。",
  workflow_review: "忙しさを少し整えて、職員のみなさんに余裕を戻せそうです。夏や2月にも取り組みやすいですね。",
  faculty_visit: "先生方のお話を直接うかがえる機会ですね。執行部とのつながりも、少しずつ深まりそうです。",
  student_survey: "学生の声を丁寧に集める一歩ですね。これからの改善のヒントが見つかりそうです。",
  oa_workshop: "研究支援のことを知っていただく良い機会ですね。先生方との信頼も少しずつ育ちそうです。",
  repository: "大学の研究成果を、より多くの方へ届けられそうです。DXも少しずつ進んでいきますね。",
  opac: "学生にも先生方にも、資料を探しやすくできます。使いやすい検索環境を一緒に整えましょう。",
  automation: "日々の仕事に少し余裕を作れそうです。予算とAPを確認しながら選びましょう。",
  rest: "ひと息つくことも、大切な運営のひとつです。職員のみなさんと一緒に、ゆっくり整えましょう。",
};

export const warningMessages = {
  budget: "予算の残りが少し心配です。-20以下になる前に、使い方を一緒に見直しましょう。",
  fatigue: "職員のみなさんの疲れがたまっています。100に達する前に、今月は少し休める時間を作りませんか。",
  reputation: "図書館の評判が少し心配です。みなさんの声を聞きながら、信頼をゆっくり取り戻していきましょう。",
  student: "学生のみなさんの満足度が下がっています。今月は学生の声に、一緒に耳を傾けてみませんか。",
  faculty: "先生方との信頼が少し心配です。研究支援や訪問を通して、少しずつお話しする機会を作りましょう。",
};

export const resultExpressions: Record<"good" | "bad" | "choice" | "normal", AssistantExpression> = {
  good: "smile",
  bad: "worried",
  choice: "explain",
  normal: "normal",
};
