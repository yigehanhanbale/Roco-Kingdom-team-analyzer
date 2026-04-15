import { readFileSync } from "node:fs";
import { join } from "node:path";
import { analyzeTeam, type TeamMember, type TypeChart } from "./teamTypeAnalyzer";

const typeChart = JSON.parse(
  readFileSync(join(process.cwd(), "typeChart.json"), "utf8")
) as TypeChart;

const team: TeamMember[] = [
  { name: "示例火飞", types: ["火", "翼"] },
  { name: "草毒", types: ["草", "毒"] },
  { name: "水", types: ["水"] },
  { name: "电", types: ["电"] },
  { name: "冰", types: ["冰"] },
  { name: "龙", types: ["龙"] },
];

console.log(JSON.stringify(analyzeTeam(team, typeChart), null, 2));
