import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from 'recharts';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from '@/components/ui/chart';

const CONFIG = { count: { label: '건수', color: 'var(--chart-2)' } } satisfies ChartConfig;

interface Props {
  title: string;
  data: { label: string; count: number }[];
  isHorizontal?: boolean;
}

export function CountChart({ title, data, isHorizontal = false }: Props) {
  const isEmpty = data.every(({ count }) => count === 0);

  return (
    <Card className="shadow-xs">
      <CardHeader>
        <CardTitle className="leading-none">{title}</CardTitle>
      </CardHeader>
      <CardContent>
        {isEmpty && (
          <p className="flex h-48 items-center justify-center text-muted-foreground">
            기간에 실행이 없습니다.
          </p>
        )}
        {!isEmpty && (
          <ChartContainer className="aspect-auto h-48 w-full" config={CONFIG}>
            <BarChart data={data} layout={isHorizontal ? 'vertical' : 'horizontal'}>
              <CartesianGrid
                horizontal={!isHorizontal}
                strokeOpacity={0.5}
                vertical={isHorizontal}
              />
              {isHorizontal && <XAxis allowDecimals={false} hide type="number" />}
              {isHorizontal && (
                <YAxis
                  axisLine={false}
                  dataKey="label"
                  tickLine={false}
                  type="category"
                  width={96}
                />
              )}
              {!isHorizontal && (
                <XAxis
                  axisLine={false}
                  dataKey="label"
                  minTickGap={16}
                  tickLine={false}
                  tickMargin={8}
                />
              )}
              <ChartTooltip content={<ChartTooltipContent />} />
              <Bar dataKey="count" fill="var(--color-count)" radius={4} />
            </BarChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}
