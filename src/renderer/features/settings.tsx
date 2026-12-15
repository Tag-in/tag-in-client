import { useState } from 'react';
import { TriangleAlert } from 'lucide-react';
import { Tabs } from 'radix-ui';
import type { Snapshot } from '../../shared/ipc/index.ts';
import { AgentSettingsPanel } from './settings-agent.tsx';
import { DataSettings } from './settings-data.tsx';
import { FolderSettings } from './settings-folders.tsx';
import { InfoSettings } from './settings-info.tsx';
import { StartSettings, ThemeSettings } from './settings-preferences.tsx';
import { ProgramSettings } from './settings-programs.tsx';
import { RuntimeSettings } from './settings-runtime.tsx';

interface Props {
  snapshot: Snapshot;
  run: (command: () => Promise<void>) => void;
  initialTab?: SettingsTab;
}

export type SettingsTab = 'general' | 'access' | 'agent' | 'data';

const TABS: { value: SettingsTab; label: string }[] = [
  { value: 'general', label: '일반' },
  { value: 'access', label: '폴더와 프로그램' },
  { value: 'agent', label: 'AI 도우미' },
  { value: 'data', label: '데이터와 정보' },
];

const PANEL =
  'flex flex-col gap-4 outline-none motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-bottom-1 motion-safe:duration-200';

export function Settings({ snapshot, run, initialTab = 'general' }: Props) {
  const { deniedFolders, missingAllowedFolders, programsError, settingsError } = snapshot;
  const [tab, setTab] = useState<string>(initialTab);
  const index = TABS.findIndex((candidate) => candidate.value === tab);

  const hasFolderProblem = deniedFolders.length > 0 || missingAllowedFolders.length > 0;
  const troubled: Record<string, boolean> = {
    access: hasFolderProblem || programsError !== undefined,
    data: settingsError !== undefined,
  };

  return (
    <section className="mx-auto flex w-full max-w-4xl shrink-0 flex-col gap-4 p-4 break-keep md:p-6">
      <div>
        <h1 className="text-xl font-semibold">설정</h1>
        <p className="text-muted-foreground">앱이 파일을 다루는 범위와 화면 동작을 정합니다.</p>
      </div>

      <Tabs.Root className="flex flex-col gap-4" onValueChange={setTab} value={tab}>
        <div className="border-b border-border">
          <Tabs.List aria-label="설정 분류" className="relative -mb-px grid max-w-xl grid-cols-4">
            {TABS.map(({ value, label }) => (
              <Tabs.Trigger
                className="flex h-9 items-center justify-center gap-1.5 rounded-md whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring data-active:font-medium data-active:text-foreground"
                key={value}
                value={value}
              >
                {label}
                {troubled[value] === true && (
                  <>
                    <TriangleAlert aria-hidden className="size-3.5 shrink-0 text-warning" />
                    <span className="sr-only">확인 필요</span>
                  </>
                )}
              </Tabs.Trigger>
            ))}
            <span
              aria-hidden
              className="absolute bottom-0 left-0 h-0.5 w-1/4 bg-foreground motion-safe:transition-transform motion-safe:duration-200"
              style={{ transform: `translateX(${index * 100}%)` }}
            />
          </Tabs.List>
        </div>

        <Tabs.Content className={PANEL} value="general">
          <ThemeSettings preferences={snapshot.preferences} run={run} />
          <StartSettings preferences={snapshot.preferences} run={run} />
          <RuntimeSettings preferences={snapshot.preferences} run={run} />
        </Tabs.Content>

        <Tabs.Content className={PANEL} value="access">
          <FolderSettings snapshot={snapshot} run={run} />
          <ProgramSettings snapshot={snapshot} run={run} />
        </Tabs.Content>

        <Tabs.Content className={PANEL} value="agent">
          <AgentSettingsPanel />
        </Tabs.Content>

        <Tabs.Content className={PANEL} value="data">
          <DataSettings run={run} />
          <InfoSettings run={run} />
        </Tabs.Content>
      </Tabs.Root>
    </section>
  );
}
