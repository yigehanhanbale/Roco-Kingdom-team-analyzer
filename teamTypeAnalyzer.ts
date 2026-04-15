/**
 * 队伍属性分析器：基于 typeChart 分析 6 只精灵阵容的进攻/防御/风险与盲区。
 */

export interface TypeChartAttack {
  strong: string[];
  weak: string[];
}

export interface TypeChartDefense {
  weak: string[];
  resist: string[];
}

export interface TypeChartEntry {
  attack: TypeChartAttack;
  defense: TypeChartDefense;
}

export type TypeChart = Record<string, TypeChartEntry>;

export interface TeamMember {
  name: string;
  types: string[];
}

export interface StackedWeaknessInfo {
  /** 对该属性（作为进攻方属性）呈 ≥2 倍受伤的精灵数量 */
  pokemonWeakCount: number;
  riskLevel: "轻度风险" | "高风险" | "致命漏洞";
}

export interface TeamAnalysisResult {
  offense: {
    /** 属性 -> 被全队「克制打击」累计次数（每个精灵的每个属性各算一层） */
    coveredTypes: Record<string, number>;
    uncoveredTypes: string[];
  };
  defense: {
    /** 属性 -> 全队中有多少只精灵受该属性攻击时倍率 ≥ 2 */
    weakCount: Record<string, number>;
    /** 属性 -> 全队中有多少只精灵受该属性攻击时倍率 ≤ 0.5 */
    resistCount: Record<string, number>;
  };
  risk: {
    /** 仅包含 ≥2 只精灵共同弱点的属性 */
    stackedWeakness: Record<string, StackedWeaknessInfo>;
  };
  holes: {
    /** 全队没有任何一只精灵对该属性有抗性（倍率 ≤ 0.5） */
    noSwitchIn: string[];
    /** 全队没有任何一层属性将该属性列入 attack.strong */
    noOffense: string[];
  };
}

const RISK_LEVEL_BY_COUNT: ReadonlyArray<{
  minCount: number;
  level: StackedWeaknessInfo["riskLevel"];
}> = [
  { minCount: 4, level: "致命漏洞" },
  { minCount: 3, level: "高风险" },
  { minCount: 2, level: "轻度风险" },
];

export function getAllTypesFromChart(typeChart: TypeChart): string[] {
  return Object.keys(typeChart).sort();
}

function assertKnownTypes(typeChart: TypeChart, types: string[], context: string): void {
  for (const typeName of types) {
    if (!Object.prototype.hasOwnProperty.call(typeChart, typeName)) {
      throw new Error(`${context}: 未知属性 "${typeName}"`);
    }
  }
}

/**
 * 单体精灵受某一进攻属性时的防御倍率：weak -> 2，resist -> 0.5，否则 1。
 */
export function singleTypeDefenseMultiplier(
  defenderType: string,
  attackType: string,
  typeChart: TypeChart
): number {
  const entry = typeChart[defenderType];
  if (!entry) {
    throw new Error(`singleTypeDefenseMultiplier: 未知防御属性 "${defenderType}"`);
  }
  const { weak, resist } = entry.defense;
  if (weak.includes(attackType)) {
    return 2;
  }
  if (resist.includes(attackType)) {
    return 0.5;
  }
  return 1;
}

/**
 * 双属性（或多属性）叠乘：例如 2 × 2 = 4，0.5 × 0.5 = 0.25。
 */
export function combinedDefenseMultiplier(
  defenderTypes: string[],
  attackType: string,
  typeChart: TypeChart
): number {
  const uniqueTypes = [...new Set(defenderTypes)];
  assertKnownTypes(typeChart, uniqueTypes, "combinedDefenseMultiplier");
  return uniqueTypes.reduce(
    (product, defenderType) =>
      product * singleTypeDefenseMultiplier(defenderType, attackType, typeChart),
    1
  );
}

/**
 * 汇总全队进攻面：每个精灵的每个属性上的 attack.strong 各贡献一次计数。
 */
export function buildOffensiveCoverage(
  team: TeamMember[],
  typeChart: TypeChart
): Record<string, number> {
  const coveredTypes: Record<string, number> = {};
  for (const member of team) {
    const uniqueTypes = [...new Set(member.types)];
    assertKnownTypes(typeChart, uniqueTypes, `精灵「${member.name}」`);
    for (const attackerType of uniqueTypes) {
      for (const targetType of typeChart[attackerType].attack.strong) {
        coveredTypes[targetType] = (coveredTypes[targetType] ?? 0) + 1;
      }
    }
  }
  return coveredTypes;
}

function buildWeakAndResistCounts(
  team: TeamMember[],
  allTypes: string[],
  typeChart: TypeChart
): { weakCount: Record<string, number>; resistCount: Record<string, number> } {
  const weakCount: Record<string, number> = Object.fromEntries(
    allTypes.map((attackType) => [attackType, 0])
  ) as Record<string, number>;
  const resistCount: Record<string, number> = Object.fromEntries(
    allTypes.map((attackType) => [attackType, 0])
  ) as Record<string, number>;

  for (const member of team) {
    const uniqueTypes = [...new Set(member.types)];
    assertKnownTypes(typeChart, uniqueTypes, `精灵「${member.name}」`);
    for (const attackType of allTypes) {
      const multiplier = combinedDefenseMultiplier(uniqueTypes, attackType, typeChart);
      if (multiplier >= 2) {
        weakCount[attackType] += 1;
      }
      if (multiplier <= 0.5) {
        resistCount[attackType] += 1;
      }
    }
  }

  return { weakCount, resistCount };
}

function riskLevelForWeakStack(pokemonWeakCount: number): StackedWeaknessInfo["riskLevel"] | null {
  if (pokemonWeakCount < 2) {
    return null;
  }
  for (const { minCount, level } of RISK_LEVEL_BY_COUNT) {
    if (pokemonWeakCount >= minCount) {
      return level;
    }
  }
  return null;
}

function buildStackedWeakness(weakCount: Record<string, number>): Record<string, StackedWeaknessInfo> {
  const stackedWeakness: Record<string, StackedWeaknessInfo> = {};
  for (const [attackType, count] of Object.entries(weakCount)) {
    const riskLevel = riskLevelForWeakStack(count);
    if (riskLevel !== null) {
      stackedWeakness[attackType] = {
        pokemonWeakCount: count,
        riskLevel,
      };
    }
  }
  return stackedWeakness;
}

/**
 * 分析阵容。team 建议长度为 6，也可用于任意长度数组。
 */
export function analyzeTeam(team: TeamMember[], typeChart: TypeChart): TeamAnalysisResult {
  const allTypes = getAllTypesFromChart(typeChart);
  const coveredTypes = buildOffensiveCoverage(team, typeChart);
  const uncoveredTypes = allTypes.filter((typeName) => (coveredTypes[typeName] ?? 0) === 0);

  const { weakCount, resistCount } = buildWeakAndResistCounts(team, allTypes, typeChart);
  const stackedWeakness = buildStackedWeakness(weakCount);

  const noSwitchIn = allTypes.filter((attackType) => resistCount[attackType] === 0);
  const noOffense = [...uncoveredTypes];

  return {
    offense: {
      coveredTypes,
      uncoveredTypes,
    },
    defense: {
      weakCount,
      resistCount,
    },
    risk: {
      stackedWeakness,
    },
    holes: {
      noSwitchIn,
      noOffense,
    },
  };
}
