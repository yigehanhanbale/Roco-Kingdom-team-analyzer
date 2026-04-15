import typeChartJson from "../typeChart.json";
import {
  analyzeTeam,
  getAllTypesFromChart,
  type TeamAnalysisResult,
  type TeamMember,
  type TypeChart,
} from "../teamTypeAnalyzer";
import "./style.css";

const typeChart = typeChartJson as TypeChart;
const allTypes = getAllTypesFromChart(typeChart);

const app = document.querySelector<HTMLDivElement>("#app");
if (!app) {
  throw new Error("缺少 #app 根节点");
}

function escapeHtml(text: string): string {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

function buildTeamRowsHtml(): string {
  return Array.from({ length: 6 }, (_, index) => {
    const slot = index + 1;
    return `
      <div class="team-row" data-slot="${slot}">
        <div class="field">
          <span class="team-row-label">精灵 ${slot} · 名称</span>
          <input type="text" class="poke-name" placeholder="例如：喷火龙" maxlength="32" />
        </div>
        <div class="field">
          <span class="team-row-label">属性 1</span>
          <select class="poke-type1" required>
            <option value="">— 请选择 —</option>
            ${allTypes.map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join("")}
          </select>
        </div>
        <div class="field">
          <span class="team-row-label">属性 2（可选）</span>
          <select class="poke-type2">
            <option value="">（无）</option>
            ${allTypes.map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join("")}
          </select>
        </div>
      </div>
    `;
  }).join("");
}

app.innerHTML = `
  <header class="page-header">
    <h1>队伍属性分析器</h1>
    <p>基于完整克制表，分析 6 只精灵的进攻覆盖面、防御分布、共同弱点风险与属性盲区。</p>
  </header>

  <section class="panel" id="team-panel">
    <h2 class="panel-title">阵容编辑</h2>
    <div class="team-grid" id="team-grid">
      ${buildTeamRowsHtml()}
    </div>
    <div class="actions">
      <button type="button" class="btn btn-primary" id="btn-analyze">分析阵容</button>
      <button type="button" class="btn btn-ghost" id="btn-fill-demo">填入示例阵容</button>
    </div>
    <div id="form-error" class="alert" style="display:none" role="alert"></div>
  </section>

  <div id="results-root" style="display:none" class="results"></div>
`;

const teamGrid = document.querySelector("#team-grid");
const btnAnalyze = document.querySelector<HTMLButtonElement>("#btn-analyze");
const btnFillDemo = document.querySelector<HTMLButtonElement>("#btn-fill-demo");
const formError = document.querySelector<HTMLDivElement>("#form-error");
const resultsRoot = document.querySelector<HTMLDivElement>("#results-root");

function showError(message: string): void {
  if (!formError) {
    return;
  }
  formError.textContent = message;
  formError.style.display = "block";
}

function hideError(): void {
  if (!formError) {
    return;
  }
  formError.style.display = "none";
  formError.textContent = "";
}

function readTeamFromDom(): TeamMember[] {
  if (!teamGrid) {
    return [];
  }
  const rows = teamGrid.querySelectorAll<HTMLDivElement>(".team-row");
  const team: TeamMember[] = [];
  rows.forEach((row, index) => {
    const nameInput = row.querySelector<HTMLInputElement>(".poke-name");
    const type1 = row.querySelector<HTMLSelectElement>(".poke-type1")?.value.trim() ?? "";
    const type2Raw = row.querySelector<HTMLSelectElement>(".poke-type2")?.value.trim() ?? "";
    const displayName = nameInput?.value.trim() || `精灵 ${index + 1}`;
    const types: string[] = [];
    if (type1) {
      types.push(type1);
    }
    if (type2Raw && type2Raw !== type1) {
      types.push(type2Raw);
    }
    team.push({ name: displayName, types });
  });
  return team;
}

function validateTeam(team: TeamMember[]): string | null {
  for (let index = 0; index < team.length; index += 1) {
    if (team[index].types.length === 0) {
      return `第 ${index + 1} 行：请至少选择「属性 1」。`;
    }
  }
  return null;
}

function riskLevelClass(level: string): string {
  if (level === "轻度风险") {
    return "low";
  }
  if (level === "高风险") {
    return "mid";
  }
  return "high";
}

function sortedNumericEntries(record: Record<string, number>): [string, number][] {
  return Object.entries(record).sort((entryA, entryB) => entryB[1] - entryA[1]);
}

function renderResults(result: TeamAnalysisResult): void {
  if (!resultsRoot) {
    return;
  }

  const coveredRows = sortedNumericEntries(result.offense.coveredTypes)
    .map(
      ([typeName, count]) =>
        `<tr><td>${escapeHtml(typeName)}</td><td><span class="coverage-bar">${count}</span> 层</td></tr>`
    )
    .join("");

  const uncoveredTags = result.offense.uncoveredTypes
    .map((t) => `<span class="tag warn">${escapeHtml(t)}</span>`)
    .join("");

  const weakRows = sortedNumericEntries(result.defense.weakCount)
    .filter(([, count]) => count > 0)
    .map(
      ([typeName, count]) =>
        `<tr><td>${escapeHtml(typeName)}</td><td>${count} 只</td></tr>`
    )
    .join("");

  const resistRows = sortedNumericEntries(result.defense.resistCount)
    .filter(([, count]) => count > 0)
    .map(
      ([typeName, count]) =>
        `<tr><td>${escapeHtml(typeName)}</td><td>${count} 只</td></tr>`
    )
    .join("");

  const riskEntries = Object.entries(result.risk.stackedWeakness);
  const riskHtml =
    riskEntries.length === 0
      ? `<p class="empty-hint">暂无「≥2 只精灵共同弱于同一进攻属性」的情况。</p>`
      : riskEntries
          .sort((entryA, entryB) => entryB[1].pokemonWeakCount - entryA[1].pokemonWeakCount)
          .map(
            ([attackType, info]) => `
        <div class="risk-card">
          <span><strong>${escapeHtml(attackType)}</strong> · ${info.pokemonWeakCount} 只弱</span>
          <span class="risk-level ${riskLevelClass(info.riskLevel)}">${escapeHtml(info.riskLevel)}</span>
        </div>`
          )
          .join("");

  const noSwitchTags = result.holes.noSwitchIn
    .map((t) => `<span class="tag danger">${escapeHtml(t)}</span>`)
    .join("");
  const noOffenseTags = result.holes.noOffense
    .map((t) => `<span class="tag muted">${escapeHtml(t)}</span>`)
    .join("");

  resultsRoot.innerHTML = `
    <section class="panel">
      <h2 class="panel-title">进攻覆盖面</h2>
      <p class="subheading">克制打击层数（越高表示越多精灵/属性层能打出克制）</p>
      <table class="stat-table">
        <thead><tr><th>目标属性</th><th>覆盖层数</th></tr></thead>
        <tbody>${coveredRows || `<tr><td colspan="2" class="empty-hint">暂无覆盖数据</td></tr>`}</tbody>
      </table>
      <p class="subheading" style="margin-top:1rem">未覆盖属性（全队 attack.strong 未命中）</p>
      <div class="tag-list">${uncoveredTags || `<span class="tag">无</span>`}</div>
    </section>

    <div class="result-grid-2">
      <section class="panel">
        <h2 class="panel-title">防御 · 弱点分布</h2>
        <p class="subheading">受该属性攻击时倍率 ≥2 的精灵数</p>
        <table class="stat-table">
          <thead><tr><th>进攻属性</th><th>弱</th></tr></thead>
          <tbody>${weakRows || `<tr><td colspan="2" class="empty-hint">无</td></tr>`}</tbody>
        </table>
      </section>
      <section class="panel">
        <h2 class="panel-title">防御 · 抗性分布</h2>
        <p class="subheading">受该属性攻击时倍率 ≤0.5 的精灵数</p>
        <table class="stat-table">
          <thead><tr><th>进攻属性</th><th>抗</th></tr></thead>
          <tbody>${resistRows || `<tr><td colspan="2" class="empty-hint">无</td></tr>`}</tbody>
        </table>
      </section>
    </div>

    <section class="panel">
      <h2 class="panel-title">弱点集中度</h2>
      ${riskHtml}
    </section>

    <section class="panel">
      <h2 class="panel-title">属性盲区</h2>
      <p class="subheading">无换人抗性（全队无人对该属性 ≤0.5 倍）</p>
      <div class="tag-list" style="margin-bottom:1rem">${noSwitchTags || `<span class="tag">无</span>`}</div>
      <p class="subheading">无有效克制进攻（与上表「未覆盖」一致）</p>
      <div class="tag-list">${noOffenseTags || `<span class="tag">无</span>`}</div>
    </section>
  `;
  resultsRoot.style.display = "grid";
}

function fillDemoTeam(): void {
  if (!teamGrid) {
    return;
  }
  const demo: Array<{ name: string; types: [string] | [string, string] }> = [
    { name: "示例火飞", types: ["Fire", "Flying"] },
    { name: "草毒", types: ["Grass", "Poison"] },
    { name: "水", types: ["Water"] },
    { name: "电", types: ["Electric"] },
    { name: "冰", types: ["Ice"] },
    { name: "龙", types: ["Dragon"] },
  ];
  const rows = teamGrid.querySelectorAll<HTMLDivElement>(".team-row");
  rows.forEach((row, index) => {
    const sample = demo[index];
    const nameInput = row.querySelector<HTMLInputElement>(".poke-name");
    const type1 = row.querySelector<HTMLSelectElement>(".poke-type1");
    const type2 = row.querySelector<HTMLSelectElement>(".poke-type2");
    if (nameInput) {
      nameInput.value = sample.name;
    }
    if (type1) {
      type1.value = sample.types[0];
    }
    if (type2) {
      type2.value = sample.types[1] ?? "";
    }
  });
  hideError();
}

btnAnalyze?.addEventListener("click", () => {
  hideError();
  const team = readTeamFromDom();
  const validationError = validateTeam(team);
  if (validationError) {
    showError(validationError);
    if (resultsRoot) {
      resultsRoot.style.display = "none";
    }
    return;
  }
  try {
    const result = analyzeTeam(team, typeChart);
    renderResults(result);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    showError(message);
    if (resultsRoot) {
      resultsRoot.style.display = "none";
    }
  }
});

btnFillDemo?.addEventListener("click", () => {
  fillDemoTeam();
});
