import { RotateCcwIcon } from "lucide-react";
import { useIsZhLocale } from "~/localCustomI18n";
import { Button } from "../ui/button";
import { Switch } from "../ui/switch";
import {
  DEFAULT_OPTICAL_PREFERENCES,
  type OpticalPreferenceKey,
  useOpticalPreferencesStore,
} from "./opticalPreferences";

interface OpticalSettingItem {
  readonly key: OpticalPreferenceKey;
  readonly zhTitle: string;
  readonly enTitle: string;
  readonly zhDesc: string;
  readonly enDesc: string;
}

const OPTICAL_SETTING_ITEMS: ReadonlyArray<OpticalSettingItem> = [
  {
    key: "executionCard",
    zhTitle: "统一执行步骤卡片",
    enTitle: "Unified execution card",
    zhDesc: "把同一轮对话里的多条工具横条合并为单个圆角步骤卡片。",
    enDesc: "Merge consecutive tool bars in one turn into a single compact step card.",
  },
  {
    key: "composerBeam",
    zhTitle: "输入框思考微光",
    enTitle: "Composer thinking beam",
    zhDesc: "发送问题与模型处理期间，在输入框上方显示点阵微光动画。",
    enDesc: "Show a soft dot-grid light beam above the composer while processing.",
  },
  {
    key: "pixelCompanions",
    zhTitle: "输入框像素宠物",
    enTitle: "Composer pixel companions",
    zhDesc: "在输入框右上角显示两只随对话状态切换动作的原创像素宠物。",
    enDesc: "Show two state-reactive pixel pets on the top-right edge of the composer.",
  },
  {
    key: "modelEffortSlider",
    zhTitle: "选模型渐变思考滑块",
    enTitle: "Optical effort slider",
    zhDesc: "在选模型弹窗底部直接显示紫蓝渐变思考等级滑块。",
    enDesc: "Show a gradient reasoning level slider directly at the bottom of the model picker.",
  },
  {
    key: "telemetryBar",
    zhTitle: "四项指标胶囊与统计大盘",
    enTitle: "4-pill telemetry bar & dashboard",
    zhDesc: "在输入框底部显示吞吐、缓存命中、上下文和额度胶囊，并在顶部提供统计大盘入口。",
    enDesc: "Display throughput, cache hit, context, and quota pills plus the header dashboard button.",
  },
];

export function OpticalSettingsSection() {
  const zh = useIsZhLocale();
  const preferences = useOpticalPreferencesStore((state) => state.preferences);
  const setPreference = useOpticalPreferencesStore((state) => state.setPreference);
  const resetPreferences = useOpticalPreferencesStore((state) => state.resetPreferences);

  const isModified = OPTICAL_SETTING_ITEMS.some(
    (item) => preferences[item.key] !== DEFAULT_OPTICAL_PREFERENCES[item.key],
  );

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {zh
            ? "T3-agy 视觉与可观测增强开关，适配浅色和暗色双主题。"
            : "T3-agy optical UI and observability toggles for light and dark themes."}
        </p>
        {isModified ? (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={resetPreferences}
            className="shrink-0 gap-1 text-xs"
          >
            <RotateCcwIcon className="size-3" />
            {zh ? "恢复默认" : "Reset"}
          </Button>
        ) : null}
      </div>
      <div className="divide-y divide-border/60 rounded-lg border border-border/70 bg-card/40">
        {OPTICAL_SETTING_ITEMS.map((item) => {
          const title = zh ? item.zhTitle : item.enTitle;
          const desc = zh ? item.zhDesc : item.enDesc;
          return (
            <div key={item.key} className="flex items-center justify-between gap-4 px-3.5 py-2.5">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium text-foreground">{title}</div>
                <div className="mt-0.5 text-xs text-muted-foreground">{desc}</div>
              </div>
              <Switch
                aria-label={title}
                checked={preferences[item.key]}
                onCheckedChange={(checked) => setPreference(item.key, checked)}
              />
            </div>
          );
        })}
      </div>
    </div>
  );
}
