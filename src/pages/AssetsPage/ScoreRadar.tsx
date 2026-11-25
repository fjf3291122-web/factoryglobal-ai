import {
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ResponsiveContainer,
} from 'recharts';
import { INDUSTRY_DIMENSIONS } from '@/lib/assetScore';

/** 六维得分雷达图：数据直接来自录入分数，改分即变图 */
export default function ScoreRadar({ values }: { values: number[] }) {
  const data = INDUSTRY_DIMENSIONS.map((d, i) => ({
    dim: d.label.replace('得分', ''),
    value: values[i] ?? 0,
  }));

  return (
    <div style={{ width: '100%', height: 300 }}>
      <ResponsiveContainer width="100%" height="100%">
        <RadarChart data={data} outerRadius="66%">
          <PolarGrid stroke="#e2e8f0" />
          <PolarAngleAxis dataKey="dim" tick={{ fontSize: 11, fill: '#64748b' }} />
          <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
          <Radar
            name="六维得分"
            dataKey="value"
            stroke="#2563eb"
            strokeWidth={2}
            fill="#2563eb"
            fillOpacity={0.22}
            isAnimationActive={false}
          />
        </RadarChart>
      </ResponsiveContainer>
    </div>
  );
}
