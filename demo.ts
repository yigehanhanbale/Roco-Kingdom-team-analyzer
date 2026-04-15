import { readFileSync } from "node:fs";
import { join } from "node:path";
import { analyzeTeam, type TeamMember, type TypeChart } from "./teamTypeAnalyzer";

const typeChart = JSON.parse(
  readFileSync(join(process.cwd(), "typeChart.json"), "utf8")
) as TypeChart;

const team: TeamMember[] = [
  { name: "示例火飞", types: ["Fire", "Flying"] },
  { name: "草毒", types: ["Grass", "Poison"] },
  { name: "水", types: ["Water"] },
  { name: "电", types: ["Electric"] },
  { name: "冰", types: ["Ice"] },
  { name: "龙", types: ["Dragon"] },
];

console.log(JSON.stringify(analyzeTeam(team, typeChart), null, 2));
