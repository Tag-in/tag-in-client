import { Area, AreaChart, CartesianGrid, XAxis } from 'recharts';
import type { RunStats, StatsDays } from '../../../shared/ipc/index.ts';
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart';
import { Select } from '@/components/ui/select';

const CONFIG = {
  succeeded: { label: '성공', color: 'var(--chart-2)' },
  failed: { label: '실패', color: 'var(--destructive)' },
} satisfies ChartConfig;

const PERIODS = [
  { value: '7', label: '7일' },
  { value: '30', label: '30일' },
  { value: '90', label: '90일' },
];

interface Props {
  daily: RunStats['daily'];
  days: StatsDays;
  onDaysChange: (days: StatsDays) => void;
}

function shortDay(day: string): string {
  const [, month, date] = day.split('-');

  return `${Number(month)}/${Number(date)}`;
}

export function RunTrend({ daily, days, onDaysChange }: Props) {
  return (
    <Card className="shadow-xs">
      <CardHeader>
        <CardTitle className="leading-none">실행 추이</CardTitle>
        <CardDescription>최근 {days}일의 성공과 실패</CardDescription>
        <CardAction>
          <Select
            aria-label="기간"
            className="w-24"
            onValueChange={(value) => onDaysChange(Number(value) as StatsDays)}
            options={PERIODS}
            value={String(days)}
          />
        </CardAction>
      </CardHeader>
      <CardContent>
        <ChartContainer className="aspect-auto h-72 w-full" config={CONFIG}>
          <AreaChart data={daily} margin={{ top: 0, left: 8, right: 8 }}>
            <defs>
              <linearGradient id="fillSucceeded" x1="0" x2="0" y1="0" y2="1">
                <stop offset="5%" stopColor="var(--color-succeeded)" stopOpacity={0.36} />
                <stop offset="95%" stopColor="var(--color-succeeded)" stopOpacity={0.04} />
              </linearGradient>
            </defs>
            <CartesianGrid strokeOpacity={0.5} vertical={false} />
            <XAxis
              axisLine={false}
              dataKey="day"
              minTickGap={32}
              tickFormatter={shortDay}
              tickLine={false}
              tickMargin={8}
            />
            <ChartTooltip
              content={<ChartTooltipContent className="w-40" indicator="line" />}
              cursor={false}
            />
            <ChartLegend
              content={<ChartLegendContent className="mb-5 justify-end" />}
              verticalAlign="top"
            />
            <Area
              dataKey="succeeded"
              fill="url(#fillSucceeded)"
              fillOpacity={1}
              stroke="var(--color-succeeded)"
              strokeWidth={1.25}
              type="monotone"
            />
            <Area
              dataKey="failed"
              fill="var(--color-failed)"
              fillOpacity={0.1}
              stroke="var(--color-failed)"
              strokeWidth={1.25}
              type="monotone"
            />
          </AreaChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}
