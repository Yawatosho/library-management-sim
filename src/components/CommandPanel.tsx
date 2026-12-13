import { useState } from "react";
import { commandById } from "../data/commands";
import { calculateAppliedCommand, formatEffect } from "../game/calculations";
import type { CommandId, PolicyId, StatKey } from "../game/types";

interface CommandPanelProps {
  selectedCommandIds: CommandId[];
  apRemaining: number;
  selectedPolicyId: PolicyId | null;
  onToggle: (commandId: CommandId) => void;
  onExecute: () => void;
  onClear: () => void;
  month: number;
  staffMorale: number;
  disabled?: boolean;
}

const formatBudgetCost = (cost: number) => {
  if (cost === 0) return "予算±0";
  return cost > 0 ? `予算-${cost}` : `予算+${Math.abs(cost)}`;
};

const budgetCostClass = (cost: number) => {
  if (cost < 0) return "cost-chip cost-chip--gain";
  if (cost > 0) return "cost-chip cost-chip--spend";
  return "cost-chip";
};

interface CommandCategory {
  id: string;
  name: string;
  icon: string;
  commandIds: CommandId[];
}

const commandCategories: CommandCategory[] = [
  {
    id: "collection",
    name: "資料・契約",
    icon: "local_library",
    commandIds: ["buy_books", "trial_database", "review_journals"],
  },
  {
    id: "student",
    name: "学生支援",
    icon: "school",
    commandIds: ["guidance", "long_loan", "student_survey"],
  },
  {
    id: "research",
    name: "研究・教員",
    icon: "science",
    commandIds: ["reference_boost", "faculty_visit", "oa_workshop", "repository"],
  },
  {
    id: "publicity",
    name: "広報・展示",
    icon: "campaign",
    commandIds: ["sns", "seasonal_exhibit", "poster"],
  },
  {
    id: "facility",
    name: "施設改善",
    icon: "apartment",
    commandIds: ["seats", "signage", "air_conditioning"],
  },
  {
    id: "staff",
    name: "職員ケア",
    icon: "volunteer_activism",
    commandIds: ["staff_training", "workflow_review", "rest"],
  },
  {
    id: "dx",
    name: "DX改革",
    icon: "memory",
    commandIds: ["opac", "automation"],
  },
];

// Seasonal opportunities, with a management suggestion for months without a boost.
const monthlyPicks: Record<number, CommandId[]> = {
  4: ["guidance", "sns", "signage"],
  5: ["reference_boost", "buy_books"],
  6: ["sns", "poster", "seasonal_exhibit"],
  7: ["rest", "workflow_review", "seats"],
  8: ["seats", "air_conditioning", "signage", "workflow_review"],
  9: ["buy_books", "guidance"],
  10: ["seasonal_exhibit", "sns"],
  11: ["reference_boost", "oa_workshop", "repository", "trial_database"],
  12: ["buy_books", "seats", "faculty_visit"],
  1: ["air_conditioning", "seats", "signage"],
  2: ["workflow_review", "poster", "sns", "signage"],
  3: ["faculty_visit", "student_survey", "rest"],
};

export const CommandPanel = ({
  selectedCommandIds,
  apRemaining,
  selectedPolicyId,
  onToggle,
  onExecute,
  onClear,
  month,
  staffMorale,
  disabled = false,
}: CommandPanelProps) => {
  const [activeCategoryId, setActiveCategoryId] = useState("month");
  const selectedCount = selectedCommandIds.length;
  const monthly: CommandCategory = { id: "month", name: "今月向き", icon: "auto_awesome", commandIds: monthlyPicks[month] ?? [] };
  const categories = [monthly, ...commandCategories];
  const activeCategory = categories.find(category => category.id === activeCategoryId) ?? monthly;
  const selectedCommands = selectedCommandIds.map((commandId) => commandById[commandId]);

  return (
    <section className="panel command-panel" aria-labelledby="command-heading">
      <div className="panel__header panel__header--sticky command-panel__header">
        <div>
          <h2 id="command-heading">コマンド</h2>
          <span>残り {apRemaining} / 3 AP</span>
        </div>
        <div className="ap-meter" aria-label={`残りAP ${apRemaining} / 3`}>
          {[0, 1, 2].map((index) => (
            <span key={index} className={index < apRemaining ? "is-active" : ""} />
          ))}
        </div>
        <div className="command-actions">
          <button type="button" className="ghost-button" onClick={onClear} disabled={disabled || selectedCount === 0}>
            選択解除
          </button>
          <button
            type="button"
            className="primary-button command-execute-button"
            onClick={onExecute}
            disabled={disabled || !selectedPolicyId}
          >
            <span className="material-symbols-rounded" aria-hidden="true">
              {selectedCount > 0 ? "play_arrow" : "event_available"}
            </span>
            {selectedCount > 0 ? "実行" : "月を進める"}
          </button>
        </div>
      </div>

      <div className="command-panel__body">
        <div className="command-category-grid" aria-label="コマンドカテゴリ">
          {categories.map((category) => {
            const categorySelectedCount = category.commandIds.filter((commandId) =>
              selectedCommandIds.includes(commandId),
            ).length;

            return (
              <button
                key={category.id}
                type="button"
                className={`command-category ${category.id === activeCategory.id ? "is-active" : ""} ${
                  categorySelectedCount > 0 ? "has-selected" : ""
                }`}
                onClick={() => setActiveCategoryId(category.id)}
                aria-pressed={category.id === activeCategory.id}
              >
                <span className="material-symbols-rounded command-category__icon" aria-hidden="true">
                  {category.icon}
                </span>
                <strong>{category.name.replace("・", "")}</strong>
                {category.id !== "month" && categorySelectedCount > 0 && <span className="command-category__badge">{categorySelectedCount}</span>}
              </button>
            );
          })}
        </div>

        <div className="selected-command-strip" aria-label="選択中のコマンド">
          {!selectedCount && <small>{selectedPolicyId ? "今月の行動を選んでください" : "重点方針を選んでください。"}</small>}
          {selectedCommands.map((command) => (
            <button
              key={command.id}
              type="button"
              className="selected-command-chip"
              aria-label={`${command.shortName}を外す`}
              onClick={() => onToggle(command.id)}
              disabled={disabled}
            >
              <span>{command.shortName}</span>
              <small>×</small>
            </button>
          ))}
        </div>

        <div className="command-grid" aria-label={activeCategory.name}>
          {activeCategory.commandIds.map((commandId) => {
            const command = commandById[commandId];
            const selected = selectedCommandIds.includes(command.id);
            const cannotSelect = !selected && command.apCost > apRemaining;
            const applied = selectedPolicyId ? calculateAppliedCommand(command.id, selectedPolicyId, month, staffMorale) : null;
            const cost = applied ? -applied.budgetDelta : command.budgetCost;
            const effectEntries = Object.entries(applied?.effects ?? command.effects) as [StatKey, number][];

            return (
              <button
                key={command.id}
                type="button"
                className={`command-card ${selected ? "is-selected" : ""} ${cannotSelect ? "is-ap-locked" : ""}`}
                onClick={() => {
                  if (!cannotSelect) {
                    onToggle(command.id);
                  }
                }}
                aria-pressed={selected}
                disabled={disabled}
                aria-disabled={cannotSelect}
              >
                <span className="command-card__cost">
                  <span className="cost-chip cost-chip--ap">AP{command.apCost}</span>
                  <span className={budgetCostClass(cost)}>{formatBudgetCost(cost)}</span>
                </span>
                <strong>{command.shortName}</strong>
                {selected && <span className="command-card__selected">選択中</span>}
                {cannotSelect && <span className="command-card__locked">AP不足</span>}
                <span className="command-effects">
                  {effectEntries.map(([key, value]) => (
                    <span key={key}>{formatEffect(key, value)}</span>
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
